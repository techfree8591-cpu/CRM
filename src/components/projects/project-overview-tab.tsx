'use client';

import { useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import {
  CalendarDays,
  CalendarClock,
  DollarSign,
  Hourglass,
  Clock,
  Flag,
  Building2,
  Mail,
  Loader2,
  TrendingUp,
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
import { useProjectDetail, projectDetailKeys } from '@/hooks/use-project-detail';
import { useUpdateProjectStatus, useUpdateProjectProgress } from '@/hooks/use-projects';
import { formatCurrencyPrecise } from '@/lib/format';
import { useAuth } from '@/components/providers/auth-provider';
import { projectStatusConfig, projectPriorityConfig } from './project-status-config';
import type { Project } from '@/types/database';

const statusOptions: Array<{ value: Project['status']; label: string }> = [
  { value: 'not_started', label: 'Not Started' },
  { value: 'planning', label: 'Planning' },
  { value: 'in_progress', label: 'In Progress' },
  { value: 'review', label: 'Review' },
  { value: 'completed', label: 'Completed' },
  { value: 'cancelled', label: 'Cancelled' },
];

export function ProjectOverviewTab({ projectId }: { projectId: string }) {
  const { profile } = useAuth();
  const currency = profile?.currency || 'USD';
  const queryClient = useQueryClient();
  const [savingProgress, setSavingProgress] = useState(false);
  const [progressError, setProgressError] = useState<string | null>(null);
  // Local draft while dragging the slider; persisted only on release.
  const [draftProgress, setDraftProgress] = useState<number | null>(null);

  const { data: project, isLoading, isError, error, refetch } = useProjectDetail(projectId);
  const updateStatus = useUpdateProjectStatus();
  const updateProgress = useUpdateProjectProgress();

  const refreshDetail = () => {
    queryClient.invalidateQueries({ queryKey: projectDetailKeys.detail(projectId) });
    queryClient.invalidateQueries({ queryKey: projectDetailKeys.activities(projectId) });
  };

  if (isLoading) {
    return (
      <div className="space-y-4">
        <Skeleton className="h-4 w-[70%]" />
        <Skeleton className="h-24 w-full rounded-xl" />
        <Skeleton className="h-6 w-full rounded-lg" />
        <div className="grid grid-cols-2 gap-3">
          <Skeleton className="h-[72px] rounded-xl" />
          <Skeleton className="h-[72px] rounded-xl" />
        </div>
      </div>
    );
  }

  if (isError || !project) {
    return (
      <ErrorState
        title="Failed to load project"
        message={error?.message || 'Could not load project details.'}
        onRetry={() => refetch()}
        className="py-8"
      />
    );
  }

  const deadline = project.deadline ? parseISO(project.deadline) : null;
  const isOverdue =
    deadline && project.status !== 'completed' && project.status !== 'cancelled'
      ? isBefore(deadline, startOfDay(new Date()))
      : false;

  const handleStatusChange = async (status: Project['status']) => {
    setProgressError(null);
    try {
      await updateStatus.mutateAsync({ id: project.id, status });
      refreshDetail();
    } catch (err) {
      setProgressError(err instanceof Error ? err.message : 'Failed to update status');
    }
  };

  const handleProgressChange = async (progress: number) => {
    setSavingProgress(true);
    setProgressError(null);
    try {
      await updateProgress.mutateAsync({ id: project.id, progress });
      refreshDetail();
    } catch (err) {
      setProgressError(err instanceof Error ? err.message : 'Failed to update progress');
    } finally {
      setSavingProgress(false);
    }
  };

  /** Range slider: keep the local draft while dragging, persist once on release. */
  const commitProgress = () => {
    if (draftProgress === null) return;
    const target = draftProgress;
    setProgressError(null);
    setSavingProgress(true);
    updateProgress
      .mutateAsync({ id: project.id, progress: target })
      .then(() => {
        refreshDetail();
        setDraftProgress(null);
      })
      .catch((err) =>
        setProgressError(err instanceof Error ? err.message : 'Failed to update progress')
      )
      .finally(() => setSavingProgress(false));
  };

  const StatusIcon = projectStatusConfig[project.status].icon;

  return (
    <div className="space-y-5">
      {/* Status & priority */}
      <div className="flex flex-wrap items-center gap-2">
        <Badge variant={projectStatusConfig[project.status].variant}>
          <StatusIcon className={`mr-1 h-3 w-3 ${projectStatusConfig[project.status].color}`} />
          {projectStatusConfig[project.status].label}
        </Badge>
        <Badge variant={projectPriorityConfig[project.priority].variant}>
          <span className={`mr-1 h-2 w-2 rounded-full ${projectPriorityConfig[project.priority].color}`} />
          {projectPriorityConfig[project.priority].label}
        </Badge>
      </div>

      {/* Description */}
      {project.description && (
        <p className="text-sm text-muted-foreground whitespace-pre-wrap">{project.description}</p>
      )}

      {/* Progress tracking */}
      <div className="space-y-2 rounded-lg border p-3">
        <div className="flex items-center justify-between">
          <span className="flex items-center gap-2 text-sm font-medium">
            <TrendingUp className="h-4 w-4 text-muted-foreground" />
            Progress
          </span>
          <span className="flex items-center gap-2 text-sm font-medium">
            {savingProgress && <Loader2 className="h-3.5 w-3.5 animate-spin text-muted-foreground" />}
            {project.progress}%
          </span>
        </div>
        <Progress value={project.progress} className="h-2" />
        <input
          type="range"
          min={0}
          max={100}
          value={draftProgress ?? project.progress}
          disabled={updateProgress.isPending || savingProgress}
          onChange={(e) => setDraftProgress(parseInt(e.target.value, 10))}
          onPointerUp={() => commitProgress()}
          onKeyUp={(e) => {
            if (['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(e.key)) commitProgress();
          }}
          onBlur={() => commitProgress()}
          className="w-full accent-primary disabled:opacity-60"
          aria-label="Project progress"
        />
        <p className="text-xs text-muted-foreground">
          Progress is also updated automatically as you complete milestones.
        </p>
      </div>

      {progressError && (
        <p role="alert" className="text-xs text-destructive">{progressError}</p>
      )}

      <Separator />

      {/* Dates */}
      <div className="grid grid-cols-2 gap-3">
        {project.start_date && (
          <div className="flex items-center gap-2 text-sm">
            <CalendarDays className="h-4 w-4 shrink-0 text-muted-foreground" />
            <span className="text-muted-foreground">Start</span>
            <span className="ml-auto font-medium">
              {format(new Date(project.start_date), 'MMM d, yyyy')}
            </span>
          </div>
        )}
        {deadline && (
          <div className={`flex items-center gap-2 text-sm ${isOverdue ? 'text-destructive' : ''}`}>
            <CalendarClock className="h-4 w-4 shrink-0 text-muted-foreground" />
            <span className="text-muted-foreground">Deadline</span>
            <span className="ml-auto font-medium">
              {format(deadline, 'MMM d, yyyy')}
              {isOverdue && <span className="ml-1 text-xs font-semibold">(overdue)</span>}
            </span>
          </div>
        )}
        {project.completed_at && (
          <div className="flex items-center gap-2 text-sm">
            <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-500" />
            <span className="text-muted-foreground">Completed</span>
            <span className="ml-auto font-medium">
              {format(new Date(project.completed_at), 'MMM d, yyyy')}
            </span>
          </div>
        )}
      </div>

      {/* Money */}
      <div className="grid grid-cols-2 gap-3">
        {project.budget !== null && project.budget !== undefined && (
          <div className="flex items-center gap-2 text-sm">
            <DollarSign className="h-4 w-4 shrink-0 text-muted-foreground" />
            <span className="text-muted-foreground">Budget</span>
            <span className="ml-auto font-medium">
              {formatCurrencyPrecise(Number(project.budget), currency)}
            </span>
          </div>
        )}
        {project.hourly_rate !== null && project.hourly_rate !== undefined && (
          <div className="flex items-center gap-2 text-sm">
            <Hourglass className="h-4 w-4 shrink-0 text-muted-foreground" />
            <span className="text-muted-foreground">Rate</span>
            <span className="ml-auto font-medium">
              {formatCurrencyPrecise(Number(project.hourly_rate), currency)}/hr
            </span>
          </div>
        )}
      </div>

      <Separator />

      {/* Client */}
      {project.client ? (
        <div className="space-y-2">
          <h4 className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">Client</h4>
          <div className="flex items-center gap-3 rounded-lg border p-3">
            <div
              className="h-9 w-9 shrink-0 rounded-full"
              style={{ backgroundColor: project.client.color }}
            />
            <div className="min-w-0">
              <p className="truncate text-sm font-medium">{project.client.name}</p>
              {project.client.company && (
                <p className="flex items-center gap-1 truncate text-xs text-muted-foreground">
                  <Building2 className="h-3 w-3 shrink-0" />
                  {project.client.company}
                </p>
              )}
              {project.client.email && (
                <a
                  href={`mailto:${project.client.email}`}
                  className="mt-0.5 flex items-center gap-1 text-xs text-primary hover:underline truncate"
                >
                  <Mail className="h-3 w-3" />
                  {project.client.email}
                </a>
              )}
            </div>
          </div>
        </div>
      ) : (
        <div className="flex items-center gap-2 text-sm text-muted-foreground">
          <Flag className="h-4 w-4" />
          No client assigned
        </div>
      )}

      <Separator />

      {/* Status quick action */}
      <div className="space-y-2">
        <h4 className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">Project Status</h4>
        <div className="flex items-center gap-2">
          <Select value={project.status} onValueChange={(v: string | null) => {
            if (v) void handleStatusChange(v as Project['status']);
          }}>
            <SelectTrigger className="w-full">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {statusOptions.map((opt) => (
                <SelectItem key={opt.value} value={opt.value}>
                  {opt.label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
        {project.created_at && (
          <p className="flex items-center gap-1.5 pt-1 text-xs text-muted-foreground">
            <Clock className="h-3 w-3" />
            Created {format(new Date(project.created_at), 'MMM d, yyyy')}
          </p>
        )}
        <Button
          variant="outline"
          size="sm"
          className="w-full"
          onClick={() => handleProgressChange(project.progress === 100 ? 0 : 100)}
        >
          {project.progress === 100 ? 'Reset progress to 0%' : 'Mark as 100% complete'}
        </Button>
      </div>
    </div>
  );
}
