'use client';

import { Pencil, Plus } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Tabs, TabsList, TabsTrigger, TabsContent } from '@/components/ui/tabs';
import {
  RecordSheet,
  RecordSheetBody,
  RecordSheetFooter,
  RecordSheetHeader,
  RecordSheetTabBar,
} from '@/components/ui/record-sheet';
import { TaskOverviewTab } from './task-overview-tab';
import { TaskSubtasksTab } from './task-subtasks-tab';
import { TaskActivityTab } from './task-activity-tab';
import { TaskTimeEntriesTab } from './task-time-entries-tab';
import { taskStatusConfig, taskPriorityConfig } from './task-status-config';
import { useTask } from '@/hooks/use-tasks';
import { useTaskStore } from '@/stores/task-store';
import type { Task, TaskListItem } from '@/types/database';

interface TaskDetailSheetProps {
  task: Task | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onEdit: (task: Task) => void;
}

export function TaskDetailSheet({ task, open, onOpenChange, onEdit }: TaskDetailSheetProps) {
  const { data: detail } = useTask(open ? task?.id ?? null : null);
  const openTaskForm = useTaskStore((s) => s.openForm);

  if (!task) return null;

  // Prefer freshly-fetched detail so header badges reflect the latest state.
  const fresh: TaskListItem = detail ?? (task as TaskListItem);
  const statusConfig = taskStatusConfig[fresh.status];
  const StatusIcon = statusConfig.icon;
  const priorityConfig = taskPriorityConfig[fresh.priority];

  return (
    <RecordSheet open={open} onOpenChange={onOpenChange}>
      <RecordSheetHeader
        title={fresh.title}
        description={
          fresh.project?.name
            ? `${fresh.project.name}${fresh.client ? ` · ${fresh.client.name}` : ''}`
            : 'Standalone task'
        }
        media={
          <div className="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-border bg-surface-2">
            <StatusIcon className={`h-4 w-4 ${statusConfig.color}`} />
          </div>
        }
        meta={
          <>
            <Badge variant={statusConfig.variant}>{statusConfig.label}</Badge>
            <Badge variant={priorityConfig.variant}>
              <span className={`mr-1 h-2 w-2 rounded-full ${priorityConfig.color}`} />
              {priorityConfig.label}
            </Badge>
            {fresh.is_recurring && fresh.recurring_interval && (
              <Badge variant="outline">Recurring · {fresh.recurring_interval}</Badge>
            )}
            {fresh.due_date && (
              <span className="num text-[11px] text-muted-foreground">Due {fresh.due_date}</span>
            )}
          </>
        }
        actions={
          <Button
            variant="outline"
            size="sm"
            className="h-7 gap-1.5 px-2 text-xs"
            onClick={() => onEdit(task)}
          >
            <Pencil className="h-3.5 w-3.5" />
            Edit
          </Button>
        }
      />

      <Tabs defaultValue="overview" className="min-h-0 flex-1 flex-col gap-0">
        <RecordSheetTabBar>
          <TabsList
            variant="line"
            className="h-10 w-full justify-start gap-4 rounded-none bg-transparent p-0"
          >
            <TabsTrigger value="overview">Overview</TabsTrigger>
            <TabsTrigger value="subtasks">Checklist</TabsTrigger>
            <TabsTrigger value="activity">Activity</TabsTrigger>
            <TabsTrigger value="time">Time</TabsTrigger>
          </TabsList>
        </RecordSheetTabBar>

        <RecordSheetBody className="min-h-0">
          <TabsContent value="overview">
            <TaskOverviewTab taskId={task.id} />
          </TabsContent>
          <TabsContent value="subtasks">
            <TaskSubtasksTab taskId={task.id} />
          </TabsContent>
          <TabsContent value="activity">
            <TaskActivityTab taskId={task.id} />
          </TabsContent>
          <TabsContent value="time">
            <TaskTimeEntriesTab taskId={task.id} />
          </TabsContent>
        </RecordSheetBody>
      </Tabs>

      <RecordSheetFooter>
        <div className="flex items-center gap-1.5">
          <Button
            variant="ghost"
            size="sm"
            className="h-7 gap-1 px-2 text-xs"
            onClick={() =>
              openTaskForm(undefined, { project_id: fresh.project_id || undefined })
            }
          >
            <Plus className="h-3.5 w-3.5" />
            Follow-up task
          </Button>
          <span className="hidden items-center gap-1 text-[11px] text-muted-foreground sm:inline-flex">
            <kbd className="rounded border border-border px-1 font-mono text-[10px]">Esc</kbd>
            closes
          </span>
        </div>
        <Button variant="outline" size="sm" onClick={() => onOpenChange(false)}>
          Close
        </Button>
      </RecordSheetFooter>
    </RecordSheet>
  );
}
