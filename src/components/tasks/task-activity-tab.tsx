'use client';

import {
  History,
  CheckSquare,
  Trash2,
  Pencil,
  ArrowRightLeft,
  ListChecks,
  Repeat,
  Flag,
} from 'lucide-react';
import { formatDistanceToNow } from 'date-fns';
import { EmptyState } from '@/components/ui/empty-state';
import { Skeleton } from '@/components/ui/skeleton';
import { ErrorState } from '@/components/ui/error-state';
import { useTaskActivities } from '@/hooks/use-tasks';

function actionIcon(action: string) {
  switch (action) {
    case 'created':
      return CheckSquare;
    case 'deleted':
      return Trash2;
    case 'updated':
      return Pencil;
    case 'status_changed':
      return ArrowRightLeft;
    case 'priority_changed':
      return Flag;
    case 'subtask_added':
    case 'subtask_completed':
    case 'subtask_reopened':
    case 'subtask_deleted':
      return ListChecks;
    case 'recurring_created':
      return Repeat;
    default:
      return History;
  }
}

export function TaskActivityTab({ taskId }: { taskId: string }) {
  const { data, isLoading, isError, error, refetch } = useTaskActivities(taskId);

  if (isLoading) {
    return (
      <div className="space-y-4">
        {Array.from({ length: 4 }).map((_, i) => (
          <div key={i} className="flex gap-3">
            <Skeleton className="h-8 w-8 rounded-full shrink-0" />
            <div className="flex-1 space-y-2">
              <Skeleton className="h-4 w-[60%]" />
              <Skeleton className="h-3 w-[30%]" />
            </div>
          </div>
        ))}
      </div>
    );
  }

  if (isError) {
    return (
      <ErrorState
        title="Failed to load activity"
        message={error?.message || 'Could not load task activity.'}
        onRetry={() => refetch()}
        className="py-8"
      />
    );
  }

  if (!data || data.length === 0) {
    return (
      <EmptyState
        icon={History}
        title="No activity yet"
        description="Status changes, subtasks, and recurring occurrences will show up here."
        className="py-10"
      />
    );
  }

  return (
    <div className="relative space-y-5 before:absolute before:left-4 before:top-1 before:bottom-1 before:w-px before:bg-border">
      {data.map((activity) => {
        const Icon = actionIcon(activity.action);
        return (
          <div key={activity.id} className="relative flex gap-3 pl-0">
            <div className="relative z-10 flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-muted">
              <Icon className="h-4 w-4 text-muted-foreground" />
            </div>
            <div className="min-w-0 pt-0.5">
              <p className="text-sm">{activity.description || activity.action}</p>
              <p className="text-xs text-muted-foreground">
                {formatDistanceToNow(new Date(activity.created_at), { addSuffix: true })}
              </p>
            </div>
          </div>
        );
      })}
    </div>
  );
}
