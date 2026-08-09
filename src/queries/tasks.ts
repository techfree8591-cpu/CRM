import { addDays, addMonths, addWeeks, format } from 'date-fns';
import { createClient } from '@/lib/supabase/client';
import { logActivity } from '@/lib/activity';
import type {
  Activity,
  Subtask,
  Task,
  TaskListItem,
  TimeEntry,
} from '@/types/database';
import type { TaskFormData } from '@/validations/task';

const supabase = createClient();

type RecurringInterval = 'daily' | 'weekly' | 'monthly';

// ============================================================
// TASKS (list + detail, flattened project/client info)
// ============================================================

interface TaskProjectJoin {
  id: string;
  name: string;
  status: Task['status'];
  clients?: { id: string; name: string; color: string } | Array<{ id: string; name: string; color: string }> | null;
}

function normalizeTask(row: Record<string, unknown> & Task): TaskListItem {
  const project = (row.projects as TaskProjectJoin | null) ?? null;

  const client = Array.isArray(project?.clients) ? project.clients[0] : project?.clients ?? null;

  // Remove the raw join column; keep only the normalized shape.
  const rest: Record<string, unknown> = { ...row };
  delete rest.projects;
  return {
    ...rest,
    project: project
      ? { id: project.id, name: project.name, status: project.status, client: client ?? null }
      : null,
    client: client ?? null,
  } as TaskListItem;
}

export async function fetchTasks(): Promise<TaskListItem[]> {
  const { data, error } = await supabase
    .from('tasks')
    .select('*, projects ( id, name, status, clients ( id, name, color ) )')
    .order('created_at', { ascending: false });

  if (error) {
    console.error('Error fetching tasks:', error);
    throw new Error(error.message);
  }

  return (data || []).map(normalizeTask);
}

export async function fetchTask(taskId: string): Promise<TaskListItem | null> {
  const { data, error } = await supabase
    .from('tasks')
    .select('*, projects ( id, name, status, clients ( id, name, color ) )')
    .eq('id', taskId)
    .maybeSingle();

  if (error) {
    console.error('Error fetching task:', error);
    throw new Error(error.message);
  }

  return data ? normalizeTask(data) : null;
}

export async function createTaskRecord(input: TaskFormData): Promise<Task> {
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) throw new Error('Not authenticated');

  const { data: task, error } = await supabase
    .from('tasks')
    .insert({
      user_id: user.id,
      title: input.title,
      description: input.description || null,
      project_id: input.project_id || null,
      milestone_id: input.milestone_id || null,
      status: input.status,
      priority: input.priority,
      due_date: input.due_date || null,
      labels: parseLabels(input.labels),
      is_recurring: input.is_recurring,
      recurring_interval: input.is_recurring ? (input.recurring_interval || null) : null,
      estimated_minutes: input.estimated_minutes ? parseInt(input.estimated_minutes, 10) : null,
      completed_at: input.status === 'done' ? new Date().toISOString() : null,
    })
    .select()
    .single();

  if (error) {
    console.error('Error creating task:', error);
    throw new Error(error.message);
  }

  void logActivity({
    entityType: 'task',
    entityId: task.id,
    action: 'created',
    description: `Created task: ${task.title}`,
    metadata: { task_id: task.id, title: task.title, project_id: task.project_id },
  });

  return task;
}

export async function updateTaskRecord(id: string, input: TaskFormData): Promise<Task> {
  const { data: task, error } = await supabase
    .from('tasks')
    .update({
      title: input.title,
      description: input.description || null,
      project_id: input.project_id || null,
      milestone_id: input.milestone_id || null,
      status: input.status,
      priority: input.priority,
      due_date: input.due_date || null,
      labels: parseLabels(input.labels),
      is_recurring: input.is_recurring,
      recurring_interval: input.is_recurring ? (input.recurring_interval || null) : null,
      estimated_minutes: input.estimated_minutes ? parseInt(input.estimated_minutes, 10) : null,
      completed_at: input.status === 'done' ? new Date().toISOString() : null,
      updated_at: new Date().toISOString(),
    })
    .eq('id', id)
    .select()
    .single();

  if (error) {
    console.error('Error updating task:', error);
    throw new Error(error.message);
  }

  void logActivity({
    entityType: 'task',
    entityId: task.id,
    action: 'updated',
    description: `Updated task: ${task.title}`,
    metadata: { task_id: task.id, title: task.title },
  });

  return task;
}

export async function deleteTaskRecord(task: Task): Promise<void> {
  const { error } = await supabase.from('tasks').delete().eq('id', task.id);

  if (error) {
    console.error('Error deleting task:', error);
    throw new Error(error.message);
  }

  void logActivity({
    entityType: 'task',
    entityId: task.id,
    action: 'deleted',
    description: `Deleted task: ${task.title}`,
    metadata: { task_id: task.id, title: task.title },
  });
}

/** Update task status; auto-stamps completed_at and, for recurring tasks,
 *  creates the next occurrence when the current one is completed. */
export async function updateTaskStatus(id: string, status: Task['status']): Promise<Task> {
  // Load current task first so we can apply recurrence rules.
  const { data: current, error: fetchError } = await supabase
    .from('tasks')
    .select('*')
    .eq('id', id)
    .maybeSingle();

  if (fetchError || !current) {
    console.error('Error fetching task for status update:', fetchError);
    throw new Error(fetchError?.message || 'Task not found');
  }

  const updates: Record<string, unknown> = {
    status,
    updated_at: new Date().toISOString(),
  };

  if (status === 'done') {
    updates.completed_at = new Date().toISOString();
  } else if (current.completed_at) {
    // status !== 'done' here (narrowed by the branch above)
    updates.completed_at = null;
  }

  const { data: task, error } = await supabase
    .from('tasks')
    .update(updates)
    .eq('id', id)
    .select()
    .single();

  if (error) {
    console.error('Error updating task status:', error);
    throw new Error(error.message);
  }

  void logActivity({
    entityType: 'task',
    entityId: task.id,
    action: 'status_changed',
    description: `${task.title} moved to ${status}`,
    metadata: { task_id: task.id, title: task.title, status },
  });

  // Recurring: completing the current occurrence schedules the next one.
  // Guard against double-firing when the task is already 'done' (no duplicates).
  if (status === 'done' && current.status !== 'done' && current.is_recurring && current.recurring_interval) {
    await createNextOccurrence(current).catch((err) => {
      console.warn('Could not create next recurring occurrence for task', current.id, err);
    });
  }

  return task;
}

export async function updateTaskPriority(id: string, priority: Task['priority']): Promise<Task> {
  const { data: task, error } = await supabase
    .from('tasks')
    .update({ priority, updated_at: new Date().toISOString() })
    .eq('id', id)
    .select()
    .single();

  if (error) {
    console.error('Error updating task priority:', error);
    throw new Error(error.message);
  }

  void logActivity({
    entityType: 'task',
    entityId: task.id,
    action: 'priority_changed',
    description: `${task.title} priority set to ${priority}`,
    metadata: { task_id: task.id, title: task.title, priority },
  });

  return task;
}

/** Compute the next due date for a recurring task based on its interval. */
export function nextDueDate(task: Task): string | null {
  if (!task.recurring_interval) return null;

  const base = task.due_date ? new Date(`${task.due_date}T00:00:00`) : new Date();

  switch (task.recurring_interval as RecurringInterval) {
    case 'daily':
      return format(addDays(base, 1), 'yyyy-MM-dd');
    case 'weekly':
      return format(addWeeks(base, 1), 'yyyy-MM-dd');
    case 'monthly':
      return format(addMonths(base, 1), 'yyyy-MM-dd');
    default:
      return null;
  }
}

/** Create the next occurrence of a completed recurring task (never pre-generates). */
export async function createNextOccurrence(current: Task): Promise<Task | null> {
  const nextDue = nextDueDate(current);
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) throw new Error('Not authenticated');

  const { data: task, error } = await supabase
    .from('tasks')
    .insert({
      user_id: user.id,
      title: current.title,
      description: current.description,
      project_id: current.project_id,
      milestone_id: current.milestone_id,
      status: 'todo',
      priority: current.priority,
      due_date: nextDue,
      labels: current.labels,
      is_recurring: true,
      recurring_interval: current.recurring_interval,
      estimated_minutes: current.estimated_minutes,
    })
    .select()
    .single();

  if (error) {
    console.error('Error creating next recurring task:', error);
    throw new Error(error.message);
  }

  void logActivity({
    entityType: 'task',
    entityId: task.id,
    action: 'recurring_created',
    description: `Next occurrence created for recurring task: ${task.title}`,
    metadata: { task_id: task.id, title: task.title, due_date: nextDue },
  });

  return task;
}


function parseLabels(value: string | undefined): string[] {
  if (!value) return [];
  return value
    .split(',')
    .map((l) => l.trim())
    .filter(Boolean)
    .slice(0, 10);
}

// ============================================================
// SUBTASKS (checklist; auto-completes the parent task)
// ============================================================

export async function fetchTaskSubtasks(taskId: string): Promise<Subtask[]> {
  const { data, error } = await supabase
    .from('subtasks')
    .select('*')
    .eq('task_id', taskId)
    .order('sort_order', { ascending: true })
    .order('created_at', { ascending: true });

  if (error) {
    console.error('Error fetching subtasks:', error);
    throw new Error(error.message);
  }

  return (data || []) as Subtask[];
}

export async function createSubtask(taskId: string, title: string): Promise<Subtask> {
  const { data: existing, error: countError } = await supabase
    .from('subtasks')
    .select('sort_order')
    .eq('task_id', taskId);

  if (countError) {
    console.error('Error counting subtasks:', countError);
    throw new Error(countError.message);
  }

  const nextOrder =
    (existing || []).reduce((max, s) => Math.max(max, s.sort_order ?? 0), 0) + 1;

  const { data: subtask, error } = await supabase
    .from('subtasks')
    .insert({ task_id: taskId, title, sort_order: nextOrder })
    .select()
    .single();

  if (error) {
    console.error('Error creating subtask:', error);
    throw new Error(error.message);
  }

  // Adding an incomplete subtask to a completed task rolls it back to active work.
  await syncTaskCompletionFromSubtasks(taskId).catch((err) => {
    console.warn('Subtask added but task sync failed:', err);
  });

  void logActivity({
    entityType: 'task',
    entityId: taskId,
    action: 'subtask_added',
    description: `Added subtask: ${subtask.title}`,
    metadata: { subtask_id: subtask.id, title: subtask.title },
  });

  return subtask;
}

export async function toggleSubtask(subtask: Subtask): Promise<Subtask> {
  const { data: updated, error } = await supabase
    .from('subtasks')
    .update({ is_completed: !subtask.is_completed })
    .eq('id', subtask.id)
    .select()
    .single();

  if (error) {
    console.error('Error toggling subtask:', error);
    throw new Error(error.message);
  }

  // All subtasks complete => task done; reopening one rolls it back.
  await syncTaskCompletionFromSubtasks(subtask.task_id).catch((err) => {
    console.warn('Subtask toggled but task sync failed:', err);
  });

  void logActivity({
    entityType: 'task',
    entityId: subtask.task_id,
    action: updated.is_completed ? 'subtask_completed' : 'subtask_reopened',
    description: `${updated.title} ${updated.is_completed ? 'completed' : 'reopened'}`,
    metadata: { subtask_id: updated.id, title: updated.title },
  });

  return updated;
}

export async function deleteSubtask(subtask: Subtask): Promise<void> {
  const { error } = await supabase.from('subtasks').delete().eq('id', subtask.id);

  if (error) {
    console.error('Error deleting subtask:', error);
    throw new Error(error.message);
  }

  await syncTaskCompletionFromSubtasks(subtask.task_id).catch((err) => {
    console.warn('Subtask deleted but task sync failed:', err);
  });

  void logActivity({
    entityType: 'task',
    entityId: subtask.task_id,
    action: 'subtask_deleted',
    description: `Deleted subtask: ${subtask.title}`,
    metadata: { subtask_id: subtask.id, title: subtask.title },
  });
}

/**
 * Keep the parent task in sync with its checklist:
 * - every subtask complete (and at least one exists) => task 'done' + completed_at
 * - a reopened subtask on a 'done' task rolls it back to 'in_progress'
 * - recurring tasks also schedule their next occurrence on completion
 * No-op when the computed state matches the current one.
 */
export async function syncTaskCompletionFromSubtasks(taskId: string): Promise<void> {
  const [subtasksResult, taskResult] = await Promise.all([
    supabase.from('subtasks').select('is_completed').eq('task_id', taskId),
    supabase.from('tasks').select('*').eq('id', taskId).maybeSingle(),
  ]);

  if (subtasksResult.error) {
    console.error('Error listing subtasks for sync:', subtasksResult.error);
    throw new Error(subtasksResult.error.message);
  }
  if (taskResult.error || !taskResult.data) {
    console.error('Error fetching task for sync:', taskResult.error);
    return;
  }

  const subtasks = (subtasksResult.data || []) as Array<{ is_completed: boolean }>;
  if (subtasks.length === 0) return; // checklist absent — keep manual control

  const allDone = subtasks.every((s) => s.is_completed);
  const task = taskResult.data as Task;

  // Never auto-promote a cancelled task, and never double-complete.
  if (allDone && task.status !== 'done' && task.status !== 'cancelled') {
    await supabase
      .from('tasks')
      .update({
        status: 'done',
        completed_at: new Date().toISOString(),
        updated_at: new Date().toISOString(),
      })
      .eq('id', taskId);

    void logActivity({
      entityType: 'task',
      entityId: taskId,
      action: 'status_changed',
      description: `${task.title} auto-completed via subtasks`,
      metadata: { task_id: taskId, title: task.title, status: 'done' },
    });

    if (task.is_recurring && task.recurring_interval) {
      await createNextOccurrence(task).catch((err) => {
        console.warn('Could not create next recurring occurrence for task', task.id, err);
      });
    }
  } else if (!allDone && task.status === 'done') {
    await supabase
      .from('tasks')
      .update({
        status: 'in_progress',
        completed_at: null,
        updated_at: new Date().toISOString(),
      })
      .eq('id', taskId);

    void logActivity({
      entityType: 'task',
      entityId: taskId,
      action: 'status_changed',
      description: `${task.title} reopened to in_progress via subtasks`,
      metadata: { task_id: taskId, title: task.title, status: 'in_progress' },
    });
  }
}

// ============================================================
// ACTIVITY TIMELINE (task-scoped)
// ============================================================

export async function fetchTaskActivities(taskId: string): Promise<Activity[]> {
  const { data, error } = await supabase
    .from('activities')
    .select('*')
    .eq('entity_type', 'task')
    .eq('entity_id', taskId)
    .order('created_at', { ascending: false })
    .limit(100);

  if (error) {
    console.error('Error fetching task activities:', error);
    throw new Error(error.message);
  }

  return (data || []) as Activity[];
}

// ============================================================
// LINKED TIME ENTRIES
// ============================================================

export async function fetchTaskTimeEntries(taskId: string): Promise<TimeEntry[]> {
  const { data, error } = await supabase
    .from('time_entries')
    .select('*')
    .eq('task_id', taskId)
    .order('start_time', { ascending: false })
    .limit(100);

  if (error) {
    console.error('Error fetching task time entries:', error);
    throw new Error(error.message);
  }

  return (data || []) as TimeEntry[];
}
