'use client';

import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import {
  Plus,
  Flag,
  Trash2,
  Loader2,
  Pencil,
  X,
  CalendarDays,
  Circle,
  CheckCircle2,
  CircleDot,
  Save,
} from 'lucide-react';
import { format, isBefore, parseISO, startOfDay } from 'date-fns';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { Badge } from '@/components/ui/badge';
import { Progress } from '@/components/ui/progress';
import { EmptyState } from '@/components/ui/empty-state';
import { Skeleton } from '@/components/ui/skeleton';
import { ErrorState } from '@/components/ui/error-state';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { milestoneSchema, type MilestoneFormData } from '@/validations/project';
import {
  useProjectMilestones,
  useCreateProjectMilestone,
  useUpdateProjectMilestone,
  useDeleteProjectMilestone,
} from '@/hooks/use-project-detail';
import type { Milestone } from '@/types/database';

const milestoneStatusConfig = {
  pending: { label: 'Pending', variant: 'secondary' as const, icon: Circle },
  in_progress: { label: 'In Progress', variant: 'outline' as const, icon: CircleDot },
  completed: { label: 'Completed', variant: 'default' as const, icon: CheckCircle2 },
};

const emptyForm = { name: '', description: '', due_date: '', status: 'pending' as const };

export function ProjectMilestonesTab({ projectId }: { projectId: string }) {
  const [showForm, setShowForm] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);

  const { data: milestones = [], isLoading, isError, error, refetch } = useProjectMilestones(projectId);
  const createMilestone = useCreateProjectMilestone(projectId);
  const updateMilestone = useUpdateProjectMilestone(projectId);
  const deleteMilestone = useDeleteProjectMilestone(projectId);

  const {
    register,
    handleSubmit,
    reset,
    setValue,
    watch,
    formState: { errors },
  } = useForm<MilestoneFormData>({
    resolver: zodResolver(milestoneSchema),
    defaultValues: emptyForm,
  });

  const selectedStatus = watch('status');

  const completedCount = milestones.filter((m) => m.status === 'completed').length;
  const progress = milestones.length > 0 ? Math.round((completedCount / milestones.length) * 100) : 0;

  const onSubmit = async (data: MilestoneFormData) => {
    setActionError(null);
    try {
      await createMilestone.mutateAsync(data);
      reset(emptyForm);
      setShowForm(false);
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Failed to add milestone');
    }
  };

  const onEditSubmit = async (data: MilestoneFormData) => {
    if (!editingId) return;
    setActionError(null);
    try {
      await updateMilestone.mutateAsync({ id: editingId, data });
      setEditingId(null);
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Failed to update milestone');
    }
  };

  const cycleStatus = async (milestone: Milestone) => {
    setBusyId(milestone.id);
    setActionError(null);
    const nextStatus =
      milestone.status === 'pending'
        ? 'in_progress'
        : milestone.status === 'in_progress'
          ? 'completed'
          : 'in_progress';
    try {
      await updateMilestone.mutateAsync({
        id: milestone.id,
        data: {
          name: milestone.name,
          description: milestone.description || '',
          due_date: milestone.due_date || '',
          status: nextStatus,
        },
      });
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Failed to update milestone');
    } finally {
      setBusyId(null);
    }
  };

  const handleDelete = async (milestone: Milestone) => {
    setBusyId(milestone.id);
    setActionError(null);
    try {
      await deleteMilestone.mutateAsync(milestone);
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Failed to delete milestone');
    } finally {
      setBusyId(null);
    }
  };

  return (
    <div className="space-y-4">
      {/* Progress summary */}
      {milestones.length > 0 && (
        <div className="space-y-1.5 rounded-lg border p-3">
          <div className="flex items-center justify-between text-sm">
            <span className="text-muted-foreground">Milestone progress</span>
            <span className="font-medium">
              {completedCount}/{milestones.length} · {progress}%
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

      {!showForm && !editingId && (
        <Button variant="outline" size="sm" onClick={() => setShowForm(true)}>
          <Plus className="mr-2 h-4 w-4" />
          Add Milestone
        </Button>
      )}

      {showForm && (
        <form onSubmit={handleSubmit(onSubmit)} className="space-y-3 rounded-lg border p-4">
          <div className="flex items-center justify-between">
            <Label className="text-sm font-medium">New Milestone</Label>
            <Button
              type="button"
              variant="ghost"
              size="icon-sm"
              onClick={() => {
                setShowForm(false);
                reset(emptyForm);
              }}
              aria-label="Cancel"
            >
              <X className="h-4 w-4" />
            </Button>
          </div>
          <div className="space-y-2">
            <Input placeholder="Milestone name" {...register('name')} aria-label="Milestone name" />
            {errors.name && <p className="text-xs text-destructive">{errors.name.message}</p>}
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-2">
              <Label className="text-xs">Due Date</Label>
              <Input type="date" {...register('due_date')} />
            </div>
            <div className="space-y-2">
              <Label className="text-xs">Status</Label>
              <Select
                value={selectedStatus}
                onValueChange={(v: string | null) => {
                  if (v) setValue('status', v as MilestoneFormData['status']);
                }}
              >
                <SelectTrigger className="h-9">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="pending">Pending</SelectItem>
                  <SelectItem value="in_progress">In Progress</SelectItem>
                  <SelectItem value="completed">Completed</SelectItem>
                </SelectContent>
              </Select>
            </div>
          </div>
          <Textarea
            placeholder="Optional description..."
            rows={2}
            {...register('description')}
            aria-label="Milestone description"
          />
          <div className="flex justify-end gap-2">
            <Button
              type="button"
              variant="ghost"
              size="sm"
              onClick={() => {
                setShowForm(false);
                reset(emptyForm);
              }}
            >
              Cancel
            </Button>
            <Button type="submit" size="sm" disabled={createMilestone.isPending}>
              {createMilestone.isPending && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
              Save Milestone
            </Button>
          </div>
        </form>
      )}

      {isLoading ? (
        <div className="space-y-3">
          {Array.from({ length: 3 }).map((_, i) => (
            <Skeleton key={i} className="h-[76px] w-full rounded-lg" />
          ))}
        </div>
      ) : isError ? (
        <ErrorState
          title="Failed to load milestones"
          message={error?.message || 'Could not load project milestones.'}
          onRetry={() => refetch()}
          className="py-8"
        />
      ) : milestones.length === 0 ? (
        <EmptyState
          icon={Flag}
          title="No milestones yet"
          description="Break the project into milestones to track progress automatically."
          className="py-8"
        />
      ) : (
        <div className="space-y-2">
          {milestones.map((milestone) => {
            const config = milestoneStatusConfig[milestone.status];
            const StatusIcon = config.icon;
            const isOverdue =
              milestone.due_date &&
              milestone.status !== 'completed' &&
              isBefore(parseISO(milestone.due_date), startOfDay(new Date()));

            if (editingId === milestone.id) {
              return (
                <MilestoneEditForm
                  key={milestone.id}
                  milestone={milestone}
                  isSaving={updateMilestone.isPending}
                  onCancel={() => setEditingId(null)}
                  onSubmit={onEditSubmit}
                />
              );
            }

            return (
              <div
                key={milestone.id}
                className={`flex items-start gap-3 rounded-lg border p-3 transition-colors ${
                  milestone.status === 'completed' ? 'bg-muted/30' : ''
                }`}
              >
                <button
                  type="button"
                  disabled={busyId === milestone.id}
                  onClick={() => cycleStatus(milestone)}
                  className="mt-0.5 shrink-0 rounded-full p-1 transition-colors hover:bg-muted disabled:opacity-60"
                  title={
                    milestone.status === 'pending'
                      ? 'Start milestone'
                      : milestone.status === 'in_progress'
                        ? 'Complete milestone'
                        : 'Reopen milestone'
                  }
                >
                  {busyId === milestone.id ? (
                    <Loader2 className="h-5 w-5 animate-spin text-muted-foreground" />
                  ) : (
                    <StatusIcon
                      className={`h-5 w-5 ${
                        milestone.status === 'completed'
                          ? 'text-emerald-500'
                          : milestone.status === 'in_progress'
                            ? 'text-primary'
                            : 'text-muted-foreground'
                      }`}
                    />
                  )}
                </button>

                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-2">
                    <p className={`truncate text-sm font-medium ${milestone.status === 'completed' ? 'line-through text-muted-foreground' : ''}`}>
                      {milestone.name}
                    </p>
                    <Badge variant={config.variant}>{config.label}</Badge>
                  </div>
                  {milestone.description && (
                    <p className="mt-1 text-sm text-muted-foreground line-clamp-2">{milestone.description}</p>
                  )}
                  {milestone.due_date && (
                    <p
                      className={`mt-1 flex items-center gap-1 text-xs ${
                        isOverdue ? 'text-destructive font-medium' : 'text-muted-foreground'
                      }`}
                    >
                      <CalendarDays className="h-3 w-3" />
                      {format(new Date(milestone.due_date), 'MMM d, yyyy')}
                      {isOverdue && ' · overdue'}
                    </p>
                  )}
                </div>

                <div className="flex shrink-0 items-center gap-0.5">
                  <Button
                    variant="ghost"
                    size="icon-sm"
                    disabled={busyId === milestone.id}
                    onClick={() => {
                      setEditingId(milestone.id);
                      setActionError(null);
                    }}
                    title="Edit"
                  >
                    <Pencil className="h-4 w-4" />
                  </Button>
                  <Button
                    variant="ghost"
                    size="icon-sm"
                    disabled={busyId === milestone.id}
                    onClick={() => handleDelete(milestone)}
                    title="Delete"
                  >
                    {busyId === milestone.id ? (
                      <Loader2 className="h-4 w-4 animate-spin text-destructive" />
                    ) : (
                      <Trash2 className="h-4 w-4 text-destructive" />
                    )}
                  </Button>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}

interface MilestoneEditFormProps {
  milestone: Milestone;
  isSaving: boolean;
  onCancel: () => void;
  onSubmit: (data: MilestoneFormData) => Promise<void>;
}

function MilestoneEditForm({ milestone, isSaving, onCancel, onSubmit }: MilestoneEditFormProps) {
  const {
    register,
    handleSubmit,
    setValue,
    watch,
    formState: { errors },
  } = useForm<MilestoneFormData>({
    resolver: zodResolver(milestoneSchema),
    defaultValues: {
      name: milestone.name,
      description: milestone.description || '',
      due_date: milestone.due_date || '',
      status: milestone.status,
    },
  });

  const selectedStatus = watch('status');

  return (
    <form onSubmit={handleSubmit(onSubmit)} className="space-y-3 rounded-lg border p-3">
      <div className="space-y-2">
        <Input placeholder="Milestone name" {...register('name')} aria-label="Milestone name" />
        {errors.name && <p className="text-xs text-destructive">{errors.name.message}</p>}
      </div>
      <div className="grid grid-cols-2 gap-3">
        <Input type="date" {...register('due_date')} aria-label="Due date" />
        <Select
          value={selectedStatus}
          onValueChange={(v: string | null) => {
            if (v) setValue('status', v as MilestoneFormData['status']);
          }}
        >
          <SelectTrigger className="h-9">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="pending">Pending</SelectItem>
            <SelectItem value="in_progress">In Progress</SelectItem>
            <SelectItem value="completed">Completed</SelectItem>
          </SelectContent>
        </Select>
      </div>
      <Textarea
        placeholder="Optional description..."
        rows={2}
        {...register('description')}
        aria-label="Milestone description"
      />
      <div className="flex justify-end gap-2">
        <Button type="button" variant="ghost" size="sm" onClick={onCancel}>
          Cancel
        </Button>
        <Button type="submit" size="sm" disabled={isSaving}>
          {isSaving ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <Save className="mr-2 h-4 w-4" />}
          Save
        </Button>
      </div>
    </form>
  );
}
