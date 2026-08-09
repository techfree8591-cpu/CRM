'use client';

import { Pencil } from 'lucide-react';
import {
  Sheet,
  SheetContent,
  SheetHeader,
  SheetTitle,
  SheetDescription,
  SheetFooter,
  SheetClose,
} from '@/components/ui/sheet';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Tabs, TabsList, TabsTrigger, TabsContent } from '@/components/ui/tabs';
import { TaskOverviewTab } from './task-overview-tab';
import { TaskSubtasksTab } from './task-subtasks-tab';
import { TaskActivityTab } from './task-activity-tab';
import { TaskTimeEntriesTab } from './task-time-entries-tab';
import { taskStatusConfig, taskPriorityConfig } from './task-status-config';
import { useTask } from '@/hooks/use-tasks';
import type { Task, TaskListItem } from '@/types/database';

interface TaskDetailSheetProps {
  task: Task | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onEdit: (task: Task) => void;
}

export function TaskDetailSheet({ task, open, onOpenChange, onEdit }: TaskDetailSheetProps) {
  const { data: detail } = useTask(open ? task?.id ?? null : null);

  if (!task) return null;

  // Prefer freshly-fetched detail so header badges reflect the latest state.
  const fresh: TaskListItem = detail ?? (task as TaskListItem);
  const statusConfig = taskStatusConfig[fresh.status];
  const StatusIcon = statusConfig.icon;

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent side="right" className="sm:max-w-2xl">
        <SheetHeader>
          <div className="min-w-0">
            <SheetTitle className="truncate">{fresh.title}</SheetTitle>
            <SheetDescription className="truncate">
              {fresh.project?.name ?? 'Standalone task'}
              {fresh.client ? ` · ${fresh.client.name}` : ''}
            </SheetDescription>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <Badge variant={statusConfig.variant}>
              <StatusIcon className={`mr-1 h-3 w-3 ${statusConfig.color}`} />
              {statusConfig.label}
            </Badge>
            <Badge variant={taskPriorityConfig[fresh.priority].variant}>
              <span className={`mr-1 h-2 w-2 rounded-full ${taskPriorityConfig[fresh.priority].color}`} />
              {taskPriorityConfig[fresh.priority].label}
            </Badge>
            {fresh.is_recurring && fresh.recurring_interval && (
              <Badge variant="outline">Recurring</Badge>
            )}
          </div>
        </SheetHeader>

        <div className="min-h-0 flex-1 overflow-y-auto px-4 pb-4">
          <Tabs defaultValue="overview">
            <TabsList className="w-full max-w-full overflow-x-auto">
              <TabsTrigger value="overview">Overview</TabsTrigger>
              <TabsTrigger value="subtasks">Checklist</TabsTrigger>
              <TabsTrigger value="activity">Activity</TabsTrigger>
              <TabsTrigger value="time">Time</TabsTrigger>
            </TabsList>
            <TabsContent value="overview" className="pt-4">
              <TaskOverviewTab taskId={task.id} />
            </TabsContent>
            <TabsContent value="subtasks" className="pt-4">
              <TaskSubtasksTab taskId={task.id} />
            </TabsContent>
            <TabsContent value="activity" className="pt-4">
              <TaskActivityTab taskId={task.id} />
            </TabsContent>
            <TabsContent value="time" className="pt-4">
              <TaskTimeEntriesTab taskId={task.id} />
            </TabsContent>
          </Tabs>
        </div>

        <SheetFooter>
          <Button variant="outline" onClick={() => onEdit(task)}>
            <Pencil className="mr-2 h-4 w-4" />
            Edit
          </Button>
          <SheetClose render={<Button />}>Close</SheetClose>
        </SheetFooter>
      </SheetContent>
    </Sheet>
  );
}
