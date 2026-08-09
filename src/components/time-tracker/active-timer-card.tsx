'use client';

import { useEffect, useMemo, useState } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { Loader2, Play, Square, Trash2 } from 'lucide-react';
import { formatInTimeZone } from '@/lib/timezone';
import { STALE_TIMER_CAP_MINUTES } from '@/queries/time-tracker';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Badge } from '@/components/ui/badge';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { useAuth } from '@/components/providers/auth-provider';
import { useActiveTimer, useDiscardTimer, useStartTimer, useStopTimer } from '@/hooks/use-time-tracker';
import { useProjects } from '@/hooks/use-projects';
import { useTasks } from '@/hooks/use-tasks';
import { timerStartSchema, type TimerStartFormData } from '@/validations/time-entry';

const STALE_TIMER_MS = STALE_TIMER_CAP_MINUTES * 60 * 1000;

/** Live HH:MM:SS elapsed for a running timer. */
function useElapsed(startIso: string | undefined): string {
  const [now, setNow] = useState(() => Date.now());

  useEffect(() => {
    if (!startIso) return;
    const id = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(id);
  }, [startIso]);

  if (!startIso) return '00:00:00';
  const ms = Math.max(0, now - new Date(startIso).getTime());
  const total = Math.floor(ms / 1000);
  const h = String(Math.floor(total / 3600)).padStart(2, '0');
  const m = String(Math.floor((total % 3600) / 60)).padStart(2, '0');
  const s = String(total % 60).padStart(2, '0');
  return `${h}:${m}:${s}`;
}

export function ActiveTimerCard() {
  const { profile } = useAuth();
  const timeZone = profile?.timezone || 'UTC';
  const { data: active } = useActiveTimer();
  const startMutation = useStartTimer();
  const stopMutation = useStopTimer();
  const discardMutation = useDiscardTimer();

  const { data: projects = [] } = useProjects();
  const { data: allTasks = [] } = useTasks();

  const {
    register,
    handleSubmit,
    reset,
    setValue,
    watch,
    formState: { errors, isSubmitting },
  } = useForm<TimerStartFormData>({
    resolver: zodResolver(timerStartSchema),
    defaultValues: {
      project_id: '',
      task_id: '',
      description: '',
      is_billable: true,
      hourly_rate: '',
    },
  });

  const selectedProjectId = (watch('project_id') as string) || '';
  const selectedTaskId = (watch('task_id') as string) || '';
  const isBillable = watch('is_billable') as boolean;

  // Tasks belonging to the selected project (client-side filter of the full list).
  const projectTasks = useMemo(
    () => allTasks.filter((t) => t.project_id === selectedProjectId),
    [allTasks, selectedProjectId]
  );

  // Auto-close a stale timer (> 12h) as soon as we learn about it.
  useEffect(() => {
    if (active && Date.now() - new Date(active.start_time).getTime() > STALE_TIMER_MS) {
      stopMutation.mutate(active);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [active?.id]);

  // Reset the idle form whenever a timer starts/stops.
  useEffect(() => {
    if (!active?.id) {
      reset({ project_id: '', task_id: '', description: '', is_billable: true, hourly_rate: '' });
    }
  }, [active?.id, reset]);

  const elapsed = useElapsed(active?.start_time);

  const onStart = async (data: TimerStartFormData) => {
    await startMutation.mutateAsync(data);
  };

  const onStop = async () => {
    if (active) await stopMutation.mutateAsync(active);
  };

  const onDiscard = async () => {
    if (active) await discardMutation.mutateAsync(active);
  };

  return (
    <Card className={active ? 'border-primary/40 shadow-lg' : ''}>
      <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-3">
        <CardTitle className="flex items-center gap-2 text-base font-semibold">
          {active ? (
            <span className="flex items-center gap-2 text-primary">
              <span className="relative flex h-2.5 w-2.5">
                <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-primary opacity-75" />
                <span className="relative inline-flex h-2.5 w-2.5 rounded-full bg-primary" />
              </span>
              Timer running
            </span>
          ) : (
            <span className="flex items-center gap-2">
              <Play className="h-4 w-4" /> Start a timer
            </span>
          )}
        </CardTitle>
      </CardHeader>

      <CardContent>
        {active ? (
          /* ---------------- Running state ---------------- */
          <div className="space-y-4">
            <div className="flex items-center justify-center rounded-xl bg-primary/5 py-5">
              <span className="font-mono text-5xl font-semibold tracking-tight tabular-nums text-primary">
                {elapsed}
              </span>
            </div>
            <div className="space-y-1">
              {active.description ? (
                <p className="text-lg font-medium">{active.description}</p>
              ) : (
                <p className="text-lg italic text-muted-foreground">Untitled entry</p>
              )}
              <div className="flex flex-wrap items-center gap-2 text-sm text-muted-foreground">
                {active.project && <Badge variant="outline">{active.project.name}</Badge>}
                {active.task && <Badge variant="outline">{active.task.title}</Badge>}
                {active.is_billable && <Badge variant="secondary">Billable</Badge>}
                <span>
                  Started {formatInTimeZone(new Date(active.start_time), timeZone, 'h:mm a')}
                </span>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <Button onClick={onStop} disabled={stopMutation.isPending}>
                {stopMutation.isPending ? (
                  <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                ) : (
                  <Square className="mr-2 h-4 w-4" />
                )}
                Stop &amp; Save
              </Button>
              <Button
                variant="outline"
                onClick={onDiscard}
                disabled={discardMutation.isPending}
                className="text-destructive hover:text-destructive"
              >
                <Trash2 className="mr-2 h-4 w-4" />
                Discard
              </Button>
            </div>
          </div>
        ) : (
          /* ---------------- Idle state: start form ---------------- */
          <form onSubmit={handleSubmit(onStart)} className="space-y-4">
            <div className="grid gap-4 md:grid-cols-2">
              <div className="space-y-2">
                <Label>Project</Label>
                <Select
                  value={selectedProjectId}
                  onValueChange={(v: string | null) => {
                    setValue('project_id', v || '');
                    setValue('task_id', '');
                    // Prefill the hourly rate from the linked project.
                    const project = projects.find((p) => p.id === v);
                    if (project?.hourly_rate != null) {
                      setValue('hourly_rate', String(project.hourly_rate));
                    } else {
                      setValue('hourly_rate', '');
                    }
                  }}
                >
                  <SelectTrigger className="w-full">
                    <SelectValue placeholder="None" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="">None</SelectItem>
                    {projects.map((project) => (
                      <SelectItem key={project.id} value={project.id}>
                        {project.name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>

              <div className="space-y-2">
                <Label>Task</Label>
                <Select
                  value={selectedTaskId}
                  disabled={!selectedProjectId}
                  onValueChange={(v: string | null) => setValue('task_id', v || '')}
                >
                  <SelectTrigger className="w-full">
                    <SelectValue placeholder={selectedProjectId ? 'None' : 'Pick project first'} />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="">None</SelectItem>
                    {projectTasks.map((task) => (
                      <SelectItem key={task.id} value={task.id}>
                        {task.title}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            </div>

            <div className="space-y-2">
              <Label htmlFor="start-description">What are you working on?</Label>
              <Input
                id="start-description"
                placeholder="e.g. Client onboarding call"
                {...register('description')}
              />
              {errors.description && (
                <p className="text-xs text-destructive">{String(errors.description.message)}</p>
              )}
            </div>

            <div className="grid gap-4 md:grid-cols-2">
              <div className="space-y-2">
                <Label htmlFor="start-rate">Hourly rate ($/hr)</Label>
                <Input
                  id="start-rate"
                  type="number"
                  min="0"
                  step="0.01"
                  placeholder="From project, or blank"
                  {...register('hourly_rate')}
                />
              </div>
              <div className="flex items-end pb-2">
                <label className="flex items-center gap-2 text-sm font-medium">
                  <input
                    type="checkbox"
                    checked={isBillable}
                    onChange={(e) => setValue('is_billable', e.target.checked)}
                    className="h-4 w-4 rounded border-input accent-primary"
                  />
                  Billable
                </label>
              </div>
            </div>

            {startMutation.isError && (
              <p className="text-sm text-destructive">{startMutation.error?.message}</p>
            )}

            <Button type="submit" disabled={isSubmitting || startMutation.isPending} className="w-full sm:w-auto">
              {isSubmitting || startMutation.isPending ? (
                <Loader2 className="mr-2 h-4 w-4 animate-spin" />
              ) : (
                <Play className="mr-2 h-4 w-4" />
              )}
              Start timer
            </Button>
          </form>
        )}
      </CardContent>
    </Card>
  );
}
