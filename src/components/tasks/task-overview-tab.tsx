'use client';

import { useState } from 'react';
import {
  CalendarDays,
  CalendarClock,
  FolderKanban,
  Clock,
  Repeat,
  Tag,
  Timer,
  Loader2,
  CheckCircle2,
} from 'lucide-react';
import { format, isBefore, parseISO, startOfDay } from 'date-fns';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Separator } from '@/components/ui/separator';
import { Skeleton } from '@/components/ui/skeleton';
import { ErrorState } from '@/components/ui/error-state';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { Progress } from '@/components/ui/progress';
import { useTask, useUpdateTaskStatus, useTaskSubtasks } from '@/hooks/use-tasks';
import { useProjects } from '@/hooks/use-projects';
import { useProjectMilestones } from '@/hooks/use-project-detail';
import { taskStatusConfig, taskStatusOptions, taskPriorityConfig } from './task-status-config';
import type { Task } from '@/types/database';

const recurringIntervalLabels: Record<string, string> = {
  daily: 'Daily',
  weekly: 'Weekly',
  monthly: 'Monthly',
};

export function TaskOverviewTab({ taskId }: { taskId: string }) {
  const { data: task, isLoading, isError, error, refetch } = useTask(taskId);
  const { data: subtasks = [] } = useTaskSubtasks(taskId);
  const { data: projects = [] } = useProjects();
  const { data: milestones = [] } = useProjectMilestones(task?.project_id || null);
  const updateStatus = useUpdateTaskStatus();

  const [statusError, setStatusError] = useState<string | null>(null);

  if (isLoading) {
    return (
      <div className="space-y-4">
        <Skeleton className="h-4 w-[70%]" />
        <Skeleton className="h-20 w-full rounded-xl" />
        <Skeleton className="h-6 w-full rounded-lg" />
        <div className="grid grid-cols-2 gap-3">
          <Skeleton className="h-[72px] rounded-xl" />
          <Skeleton className="h-[72px] rounded-xl" />
        </div>
      </div>
    );
  }

  if (isError || !task) {
    return (
      <ErrorState
        title="Failed to load task"
        message={error?.message || 'Could not load task details.'}
        onRetry={() => refetch()}
        className="py-8"
      />
    );
  }

  const project = projects.find((p) => p.id === task.project_id);
  const milestone = milestones.find((m) => m.id === task.milestone_id);
  const dueDate = task.due_date ? parseISO(task.due_date) : null;
  const isOverdue =
    dueDate && task.status !== 'done' && task.status !== 'cancelled'
      ? isBefore(dueDate, startOfDay(new Date()))
      : false;

  const completedSubtasks = subtasks.filter((s) => s.is_completed).length;
  const subtaskProgress = subtasks.length > 0 ? Math.round((completedSubtasks / subtasks.length) * 100) : 0;

  const StatusIcon = taskStatusConfig[task.status].icon;

  const handleStatusChange = async (status: Task['status']) => {
    setStatusError(null);
    try {
      await updateStatus.mutateAsync({ id: task.id, status });
    } catch (err) {
      setStatusError(err instanceof Error ? err.message : 'Failed to update status');
    }
  };

  return (
    <div className="space-y-5">
      {/* Status & Priority */}
      <div className="flex flex-wrap items-center gap-2">
        <Badge variant={taskStatusConfig[task.status].variant}>
          <StatusIcon className={`mr-1 h-3 w-3 ${taskStatusConfig[task.status].color}`} />
          {taskStatusConfig[task.status].label}
        </Badge>
        <Badge variant={taskPriorityConfig[task.priority].variant}>
          <span className={`mr-1 h-2 w-2 rounded-full ${taskPriorityConfig[task.priority].color}`} />
          {taskPriorityConfig[task.priority].label}
        </Badge>
        {task.is_recurring && task.recurring_interval && (
          <Badge variant="outline">
            <Repeat className="mr-1 h-3 w-3" />
            {recurringIntervalLabels[task.recurring_interval] ?? task.recurring_interval}
          </Badge>
        )}
      </div>

      {/* Description */}
      {task.description && (
        <p className="text-sm text-muted-foreground whitespace-pre-wrap">{task.description}</p>
      )}

      {/* Subtask progress */}
      {subtasks.length > 0 && (
        <div className="space-y-1.5 rounded-lg border p-3">
          <div className="flex items-center justify-between text-sm">
            <span className="text-muted-foreground">Checklist progress</span>
            <span className="font-medium">
              {completedSubtasks}/{subtasks.length} · {subtaskProgress}%
            </span>
          </div>
          <Progress value={subtaskProgress} className="h-2" />
        </div>
      )}

      {/* Labels */}
      {task.labels.length > 0 && (
        <div className="flex flex-wrap items-center gap-1.5">
          <Tag className="h-3.5 w-3.5 text-muted-foreground" />
          {task.labels.map((label) => (
            <span
              key={label}
              className="rounded-full bg-muted px-2.5 py-0.5 text-xs font-medium"
            >
              {label}
            </span>
          ))}
        </div>
      )}

      {statusError && (
        <p role="alert" className="text-xs text-destructive">{statusError}</p>
      )}

      <Separator />

      {/* Dates */}
      <div className="grid grid-cols-2 gap-3">
        {dueDate && (
          <div className={`flex items-center gap-2 text-sm ${isOverdue ? 'text-destructive' : ''}`}>
            <CalendarClock className="h-4 w-4 shrink-0 text-muted-foreground" />
            <span className="text-muted-foreground">Due</span>
            <span className="ml-auto font-medium">
              {format(dueDate, 'MMM d, yyyy')}
              {isOverdue && <span className="ml-1 text-xs font-semibold">(overdue)</span>}
            </span>
          </div>
        )}
        {task.completed_at && (
          <div className="flex items-center gap-2 text-sm">
            <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-500" />
            <span className="text-muted-foreground">Completed</span>
            <span className="ml-auto font-medium">
              {format(new Date(task.completed_at), 'MMM d, yyyy')}
            </span>
          </div>
        )}
        {task.estimated_minutes !== null && task.estimated_minutes !== undefined && (
          <div className="flex items-center gap-2 text-sm">
            <Timer className="h-4 w-4 shrink-0 text-muted-foreground" />
            <span className="text-muted-foreground">Estimate</span>
            <span className="ml-auto font-medium">
              {task.estimated_minutes >= 60
                ? `${Math.floor(task.estimated_minutes / 60)}h ${task.estimated_minutes % 60}m`
                : `${task.estimated_minutes}m`}
            </span>
          </div>
        )}
        <div className="flex items-center gap-2 text-sm">
          <CalendarDays className="h-4 w-4 shrink-0 text-muted-foreground" />
          <span className="text-muted-foreground">Created</span>
          <span className="ml-auto font-medium">
            {format(new Date(task.created_at), 'MMM d, yyyy')}
          </span>
        </div>
      </div>

      <Separator />

      {/* Project & Milestone */}
      <div className="space-y-2">
        <h4 className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">Context</h4>
        <div className="flex items-center gap-3 rounded-lg border p-3">
          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-muted">
            <FolderKanban className="h-4 w-4 text-muted-foreground" />
          </div>
          <div className="min-w-0">
            <p className="truncate text-sm font-medium">
              {project?.name ?? 'No project'}
            </p>
            {milestone ? (
              <p className="truncate text-xs text-muted-foreground">
                Milestone: {milestone.name}
              </p>
            ) : project ? (
              <p className="truncate text-xs text-muted-foreground">No milestone assigned</p>
            ) : (
              <p className="truncate text-xs text-muted-foreground">Standalone task</p>
            )}
          </div>
        </div>
      </div>

      <Separator />

      {/* Quick status action */}
      <div className="space-y-2">
        <h4 className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">Task Status</h4>
        <Select
          value={task.status}
          onValueChange={(v: string | null) => {
            if (v) void handleStatusChange(v as Task['status']);
          }}
        >
          <SelectTrigger className="w-full">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {taskStatusOptions.map((opt) => (
              <SelectItem key={opt.value} value={opt.value}>
                {opt.label}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        <p className="flex items-center gap-1.5 pt-1 text-xs text-muted-foreground">
          <Clock className="h-3 w-3" />
          Completing all subtasks marks this task done automatically.
        </p>
        {task.status !== 'done' && task.status !== 'cancelled' && (
          <Button
            variant="outline"
            size="sm"
            className="w-full"
            disabled={updateStatus.isPending}
            onClick={() => handleStatusChange('done')}
          >
            {updateStatus.isPending && <Loader2 className="mr-2 h-3 w-3 animate-spin" />}
            <CheckCircle2 className="mr-2 h-3 w-3" />
            Mark as Done
          </Button>
        )}
        {task.status === 'done' && (
          <Button
            variant="outline"
            size="sm"
            className="w-full"
            disabled={updateStatus.isPending}
            onClick={() => handleStatusChange('in_progress')}
          >
            Reopen Task
          </Button>
        )}
        {task.is_recurring && (
          <p className="flex items-center gap-1.5 pt-1 text-xs text-muted-foreground">
            <Repeat className="h-3 w-3" />
            Completing this task creates the next occurrence automatically.
          </p>
        )}
      </div>
    </div>
  );
}
