'use client';

import { useEffect, useMemo } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { Loader2 } from 'lucide-react';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { useAuth } from '@/components/providers/auth-provider';
import { dateKeyInTimeZone } from '@/lib/timezone';
import { useTimeTrackerStore } from '@/stores/time-tracker-store';
import { useProjects } from '@/hooks/use-projects';
import { useTasks } from '@/hooks/use-tasks';
import { useCreateTimeEntry, useUpdateTimeEntry } from '@/hooks/use-time-tracker';
import { timeEntrySchema, type TimeEntryFormData } from '@/validations/time-entry';

export function TimeEntryFormDialog() {
  const { profile } = useAuth();
  const timeZone = profile?.timezone || 'UTC';
  const { isFormOpen, editingEntry, closeForm } = useTimeTrackerStore();
  const { data: projects = [] } = useProjects();
  const { data: allTasks = [] } = useTasks();
  const createMutation = useCreateTimeEntry(timeZone);
  const updateMutation = useUpdateTimeEntry(timeZone);

  const {
    register,
    handleSubmit,
    reset,
    setValue,
    watch,
    formState: { errors, isSubmitting },
  } = useForm<TimeEntryFormData>({
    resolver: zodResolver(timeEntrySchema),
    defaultValues: {
      description: '',
      project_id: '',
      task_id: '',
      date: '',
      start_time: '',
      duration_minutes: 60,
      is_billable: true,
      hourly_rate: '',
    },
  });

  const selectedProjectId = (watch('project_id') as string) || '';
  const isBillable = watch('is_billable') as boolean;

  const projectTasks = useMemo(
    () => allTasks.filter((t) => t.project_id === selectedProjectId),
    [allTasks, selectedProjectId]
  );

  // Reset when the dialog opens (create vs edit).
  useEffect(() => {
    if (!isFormOpen) return;

    if (editingEntry) {
      const start = new Date(editingEntry.start_time);
      const minutes = Number(editingEntry.duration_minutes) || 0;
      // HH:mm as seen in the profile timezone.
      const hhmm = new Intl.DateTimeFormat('en-GB', {
        timeZone,
        hour: '2-digit',
        minute: '2-digit',
        hour12: false,
      }).format(start);
      reset({
        description: editingEntry.description || '',
        project_id: editingEntry.project_id || '',
        task_id: editingEntry.task_id || '',
        date: dateKeyInTimeZone(start, timeZone),
        start_time: hhmm,
        duration_minutes: minutes || 60,
        is_billable: editingEntry.is_billable,
        hourly_rate: editingEntry.hourly_rate != null ? String(editingEntry.hourly_rate) : '',
      });
      return;
    }

    reset({
      description: '',
      project_id: '',
      task_id: '',
      date: dateKeyInTimeZone(new Date(), timeZone),
      start_time: '09:00',
      duration_minutes: 60,
      is_billable: true,
      hourly_rate: '',
    });
  }, [isFormOpen, editingEntry, reset, timeZone]);

  const onSubmit = async (data: TimeEntryFormData) => {
    if (editingEntry) {
      await updateMutation.mutateAsync({ id: editingEntry.id, data });
    } else {
      await createMutation.mutateAsync(data);
    }
    closeForm();
  };

  return (
    <Dialog open={isFormOpen} onOpenChange={(open) => !open && closeForm()}>
      <DialogContent className="sm:max-w-[560px] max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>{editingEntry ? 'Edit Time Entry' : 'Log Time Manually'}</DialogTitle>
          <DialogDescription>
            {editingEntry
              ? 'Update the entry below. Times are in your profile timezone.'
              : 'Add a past time entry. Times are in your profile timezone.'}
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={handleSubmit(onSubmit)} className="space-y-4">
          {/* Date / Start / Duration */}
          <div className="grid grid-cols-3 gap-4">
            <div className="space-y-2">
              <Label htmlFor="entry-date">Date</Label>
              <Input id="entry-date" type="date" {...register('date')} />
              {errors.date && (
                <p className="text-xs text-destructive">{String(errors.date.message)}</p>
              )}
            </div>
            <div className="space-y-2">
              <Label htmlFor="entry-start">Start time</Label>
              <Input id="entry-start" type="time" {...register('start_time')} />
              {errors.start_time && (
                <p className="text-xs text-destructive">{String(errors.start_time.message)}</p>
              )}
            </div>
            <div className="space-y-2">
              <Label htmlFor="entry-duration">Duration (min)</Label>
              <Input
                id="entry-duration"
                type="number"
                min="1"
                max="1440"
                {...register('duration_minutes')}
              />
              {errors.duration_minutes && (
                <p className="text-xs text-destructive">
                  {String(errors.duration_minutes.message)}
                </p>
              )}
            </div>
          </div>

          {/* Project / Task */}
          <div className="grid grid-cols-2 gap-4">
            <div className="space-y-2">
              <Label>Project</Label>
              <Select
                value={selectedProjectId}
                onValueChange={(v: string | null) => {
                  setValue('project_id', v || '');
                  setValue('task_id', '');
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
                value={(watch('task_id') as string) || ''}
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

          {/* Description */}
          <div className="space-y-2">
            <Label htmlFor="entry-description">Description</Label>
            <Input
              id="entry-description"
              placeholder="What was this time for?"
              {...register('description')}
            />
          </div>

          {/* Billable / Rate */}
          <div className="grid grid-cols-2 gap-4">
            <div className="space-y-2">
              <Label htmlFor="entry-rate">Hourly rate ($/hr)</Label>
              <Input
                id="entry-rate"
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

          {(createMutation.isError || updateMutation.isError) && (
            <p className="text-sm text-destructive">
              {(createMutation.error || updateMutation.error)?.message}
            </p>
          )}

          <DialogFooter>
            <Button type="button" variant="outline" onClick={closeForm}>
              Cancel
            </Button>
            <Button type="submit" disabled={isSubmitting}>
              {isSubmitting && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
              {editingEntry ? 'Update Entry' : 'Save Entry'}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
