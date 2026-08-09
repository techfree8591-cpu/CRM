'use client';

import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { Plus, Loader2, Trash2, ListChecks } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Progress } from '@/components/ui/progress';
import { EmptyState } from '@/components/ui/empty-state';
import { Skeleton } from '@/components/ui/skeleton';
import { ErrorState } from '@/components/ui/error-state';
import {
  useTaskSubtasks,
  useCreateSubtask,
  useToggleSubtask,
  useDeleteSubtask,
} from '@/hooks/use-tasks';
import { subtaskSchema, type SubtaskFormData } from '@/validations/task';
import type { Subtask } from '@/types/database';

export function TaskSubtasksTab({ taskId }: { taskId: string }) {
  const [actionError, setActionError] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);

  const { data: subtasks = [], isLoading, isError, error, refetch } = useTaskSubtasks(taskId);
  const createSubtask = useCreateSubtask(taskId);
  const toggleSubtask = useToggleSubtask(taskId);
  const deleteSubtask = useDeleteSubtask(taskId);

  const {
    register,
    handleSubmit,
    reset,
    formState: { errors },
  } = useForm<SubtaskFormData>({
    resolver: zodResolver(subtaskSchema),
    defaultValues: { title: '' },
  });

  const completedCount = subtasks.filter((s) => s.is_completed).length;
  const progress = subtasks.length > 0 ? Math.round((completedCount / subtasks.length) * 100) : 0;

  const onSubmit = async (data: SubtaskFormData) => {
    setActionError(null);
    try {
      await createSubtask.mutateAsync(data.title);
      reset();
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Failed to add subtask');
    }
  };

  const handleToggle = async (subtask: Subtask) => {
    setBusyId(subtask.id);
    setActionError(null);
    try {
      await toggleSubtask.mutateAsync(subtask);
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Failed to update subtask');
    } finally {
      setBusyId(null);
    }
  };

  const handleDelete = async (subtask: Subtask) => {
    setBusyId(subtask.id);
    setActionError(null);
    try {
      await deleteSubtask.mutateAsync(subtask);
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Failed to delete subtask');
    } finally {
      setBusyId(null);
    }
  };

  return (
    <div className="space-y-4">
      {/* Progress summary */}
      {subtasks.length > 0 && (
        <div className="space-y-1.5 rounded-lg border p-3">
          <div className="flex items-center justify-between text-sm">
            <span className="text-muted-foreground">Checklist progress</span>
            <span className="font-medium">
              {completedCount}/{subtasks.length} · {progress}%
            </span>
          </div>
          <Progress value={progress} className="h-2" />
        </div>
      )}

      {actionError && (
        <p role="alert" className="rounded-lg bg-destructive/10 p-3 text-xs text-destructive">
          {actionError}
        </p>
      )}

      {/* Add subtask */}
      <form onSubmit={handleSubmit(onSubmit)} className="flex items-center gap-2">
        <Input
          placeholder="Add a subtask..."
          {...register('title')}
          aria-label="New subtask title"
        />
        <Button type="submit" size="sm" disabled={createSubtask.isPending}>
          {createSubtask.isPending ? (
            <Loader2 className="h-4 w-4 animate-spin" />
          ) : (
            <Plus className="h-4 w-4" />
          )}
          Add
        </Button>
      </form>
      {errors.title && <p className="text-xs text-destructive">{errors.title.message}</p>}

      {/* List */}
      {isLoading ? (
        <div className="space-y-2">
          {Array.from({ length: 3 }).map((_, i) => (
            <Skeleton key={i} className="h-[52px] w-full rounded-lg" />
          ))}
        </div>
      ) : isError ? (
        <ErrorState
          title="Failed to load subtasks"
          message={error?.message || 'Could not load the checklist.'}
          onRetry={() => refetch()}
          className="py-8"
        />
      ) : subtasks.length === 0 ? (
        <EmptyState
          icon={ListChecks}
          title="No subtasks yet"
          description="Break this task into a checklist. Completing all of them marks the task done."
          className="py-8"
        />
      ) : (
        <div className="space-y-1.5">
          {subtasks.map((subtask) => (
            <div
              key={subtask.id}
              className="group flex items-center gap-3 rounded-lg border p-3 transition-colors hover:bg-muted/40"
            >
              <button
                type="button"
                disabled={busyId === subtask.id}
                onClick={() => handleToggle(subtask)}
                className="flex shrink-0 items-center gap-2 disabled:opacity-60"
                aria-label={subtask.is_completed ? 'Mark incomplete' : 'Mark complete'}
              >
                {busyId === subtask.id ? (
                  <Loader2 className="h-4 w-4 animate-spin text-muted-foreground" />
                ) : (
                  <span
                    className={`flex h-4 w-4 items-center justify-center rounded border transition-colors ${
                      subtask.is_completed
                        ? 'border-emerald-500 bg-emerald-500 text-white'
                        : 'border-input hover:border-primary'
                    }`}
                  >
                    {subtask.is_completed && (
                      <svg viewBox="0 0 12 12" className="h-3 w-3" fill="none">
                        <path
                          d="M2.5 6.5l2.5 2.5 4.5-5"
                          stroke="currentColor"
                          strokeWidth="1.8"
                          strokeLinecap="round"
                          strokeLinejoin="round"
                        />
                      </svg>
                    )}
                  </span>
                )}
              </button>
              <p
                className={`min-w-0 flex-1 text-sm ${
                  subtask.is_completed
                    ? 'line-through text-muted-foreground'
                    : ''
                }`}
              >
                {subtask.title}
              </p>
              <Button
                variant="ghost"
                size="icon-sm"
                disabled={busyId === subtask.id}
                onClick={() => handleDelete(subtask)}
                title="Delete subtask"
                className="opacity-0 group-hover:opacity-100 transition-opacity"
              >
                <Trash2 className="h-4 w-4 text-destructive" />
              </Button>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
