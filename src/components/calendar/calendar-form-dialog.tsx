'use client';

import { useEffect, useMemo } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { format } from 'date-fns';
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
import { Textarea } from '@/components/ui/textarea';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { useCalendarStore } from '@/stores/calendar-store';
import { useProjects } from '@/hooks/use-projects';
import { useTasks } from '@/hooks/use-tasks';
import { useProjectMilestones } from '@/hooks/use-project-detail';
import { useCreateCalendarEvent, useUpdateCalendarEvent } from '@/hooks/use-calendar';
import {
  calendarEventSchema,
  type CalendarEventFormData,
} from '@/validations/calendar';
import { calendarEventTypeOptions } from './calendar-type-config';

/** ISO datetime -> local "yyyy-MM-dd'T'HH:mm" for <input type="datetime-local">. */
function toLocalInput(iso: string): string {
  try {
    return format(new Date(iso), "yyyy-MM-dd'T'HH:mm");
  } catch {
    return '';
  }
}

/** Round a Date up to the next half hour (used for the default start time). */
function roundUpToHalfHour(date: Date): Date {
  const d = new Date(date);
  d.setSeconds(0, 0);
  const minutes = d.getMinutes();
  if (minutes < 30) d.setMinutes(30);
  else {
    d.setMinutes(0);
    d.setHours(d.getHours() + 1);
  }
  return d;
}

export function CalendarFormDialog() {
  const { isFormOpen, editingEvent, formPrefill, closeForm } = useCalendarStore();
  const { data: projects = [] } = useProjects();
  const { data: allTasks = [] } = useTasks();
  const createEventMutation = useCreateCalendarEvent();
  const updateEventMutation = useUpdateCalendarEvent();

  const {
    register,
    handleSubmit,
    reset,
    setValue,
    watch,
    formState: { errors, isSubmitting },
  } = useForm<CalendarEventFormData>({
    resolver: zodResolver(calendarEventSchema),
    defaultValues: {
      title: '',
      description: '',
      event_type: 'deep_work',
      project_id: '',
      task_id: '',
      milestone_id: '',
      start_time: '',
      end_time: '',
      all_day: false,
      location: '',
      is_recurring: false,
      recurring_interval: '',
      recurring_end_date: '',
    },
  });

  const selectedProjectId = (watch('project_id') as string) || '';
  const selectedTaskId = (watch('task_id') as string) || '';
  const isAllDay = watch('all_day') as boolean;
  const isRecurring = watch('is_recurring') as boolean;
  const startValue = (watch('start_time') as string) || '';
  const endValue = (watch('end_time') as string) || '';

  const { data: milestones = [] } = useProjectMilestones(selectedProjectId || null);

  // Tasks belonging to the selected project (client-side filter of the full list).
  const projectTasks = useMemo(
    () => allTasks.filter((t) => t.project_id === selectedProjectId),
    [allTasks, selectedProjectId]
  );

  // Reset form when dialog opens/closes or editing event / prefill changes
  useEffect(() => {
    if (!isFormOpen) return;

    if (editingEvent) {
      reset({
        title: editingEvent.title,
        description: editingEvent.description || '',
        event_type: editingEvent.event_type,
        project_id: editingEvent.project_id || '',
        task_id: editingEvent.task_id || '',
        milestone_id: editingEvent.milestone_id || '',
        start_time: toLocalInput(editingEvent.start_time),
        end_time: editingEvent.end_time ? toLocalInput(editingEvent.end_time) : '',
        all_day: editingEvent.all_day,
        location: editingEvent.location || '',
        is_recurring: editingEvent.is_recurring,
        recurring_interval: editingEvent.recurring_interval || '',
        recurring_end_date: editingEvent.recurring_end_date || '',
      });
      return;
    }

    // Create mode — honour the drag-to-create prefill (deep-work block).
    const prefillStart = formPrefill?.start_time
      ? new Date(formPrefill.start_time)
      : roundUpToHalfHour(new Date());
    const prefillEnd = formPrefill?.end_time
      ? new Date(formPrefill.end_time)
      : new Date(prefillStart.getTime() + 60 * 60 * 1000);

    reset({
      title: '',
      description: '',
      event_type: formPrefill?.event_type || 'deep_work',
      project_id: formPrefill?.project_id || '',
      task_id: formPrefill?.task_id || '',
      milestone_id: formPrefill?.milestone_id || '',
      start_time: toLocalInput(prefillStart.toISOString()),
      end_time: toLocalInput(prefillEnd.toISOString()),
      all_day: false,
      location: '',
      is_recurring: false,
      recurring_interval: '',
      recurring_end_date: '',
    });
  }, [isFormOpen, editingEvent, formPrefill, reset]);

  const onSubmit = async (data: CalendarEventFormData) => {
    // Convert local input values to ISO for storage.
    const payload: CalendarEventFormData = {
      ...data,
      start_time: new Date(data.start_time).toISOString(),
      end_time: data.end_time ? new Date(data.end_time).toISOString() : '',
      recurring_interval: data.is_recurring ? data.recurring_interval : '',
      recurring_end_date: data.is_recurring ? data.recurring_end_date : '',
    };

    if (editingEvent) {
      await updateEventMutation.mutateAsync({ id: editingEvent.id, data: payload });
    } else {
      await createEventMutation.mutateAsync(payload);
    }
    closeForm();
  };

  return (
    <Dialog open={isFormOpen} onOpenChange={(open) => !open && closeForm()}>
      <DialogContent className="sm:max-w-[600px] max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>
            {editingEvent ? 'Edit Event' : 'Schedule Event'}
          </DialogTitle>
          <DialogDescription>
            {editingEvent
              ? 'Update the event details below.'
              : 'Add an event, deadline, or deep-work time block.'}
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={handleSubmit(onSubmit)} className="space-y-4">
          {/* Title */}
          <div className="space-y-2">
            <Label htmlFor="title">
              Title <span className="text-destructive">*</span>
            </Label>
            <Input
              id="title"
              placeholder="e.g. Client kickoff call"
              {...register('title')}
            />
            {errors.title && (
              <p className="text-xs text-destructive">{String(errors.title.message)}</p>
            )}
          </div>

          {/* Type & all-day */}
          <div className="grid grid-cols-2 gap-4">
            <div className="space-y-2">
              <Label>Type</Label>
              <Select
                value={watch('event_type') as string}
                onValueChange={(v: string | null) => {
                  if (v) setValue('event_type', v as CalendarEventFormData['event_type']);
                }}
              >
                <SelectTrigger className="w-full">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {calendarEventTypeOptions.map((opt) => (
                    <SelectItem key={opt.value} value={opt.value}>
                      <span className="flex items-center gap-2">
                        <span className={`h-2 w-2 rounded-full ${opt.dot}`} />
                        {opt.label}
                      </span>
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="flex items-end pb-2">
              <label className="flex items-center gap-2 text-sm font-medium">
                <input
                  type="checkbox"
                  checked={isAllDay}
                  onChange={(e) => {
                    setValue('all_day', e.target.checked);
                    if (e.target.checked) setValue('end_time', '');
                  }}
                  className="h-4 w-4 rounded border-input accent-primary"
                />
                All day
              </label>
            </div>
          </div>

          {/* Start / End */}
          <div className="grid grid-cols-2 gap-4">
            <div className="space-y-2">
              <Label htmlFor="start_time">Starts</Label>
              <Input
                id="start_time"
                type={isAllDay ? 'date' : 'datetime-local'}
                value={isAllDay ? startValue.slice(0, 10) : startValue}
                onChange={(e) => {
                  const raw = e.target.value;
                  if (isAllDay) {
                    setValue('start_time', raw ? `${raw}T09:00:00` : '');
                  } else {
                    setValue('start_time', raw);
                  }
                }}
              />
              {errors.start_time && (
                <p className="text-xs text-destructive">
                  {String(errors.start_time.message)}
                </p>
              )}
            </div>
            <div className="space-y-2">
              <Label htmlFor="end_time">Ends</Label>
              <Input
                id="end_time"
                type="datetime-local"
                value={endValue}
                disabled={isAllDay}
                onChange={(e) => setValue('end_time', e.target.value)}
              />
              {errors.end_time && (
                <p className="text-xs text-destructive">{String(errors.end_time.message)}</p>
              )}
            </div>
          </div>

          {/* Project / Task / Milestone */}
          <div className="grid grid-cols-3 gap-4">
            <div className="space-y-2">
              <Label>Project</Label>
              <Select
                value={selectedProjectId}
                onValueChange={(v: string | null) => {
                  setValue('project_id', v || '');
                  setValue('task_id', '');
                  setValue('milestone_id', '');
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
                  <SelectValue
                    placeholder={selectedProjectId ? 'None' : 'Pick project first'}
                  />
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
            <div className="space-y-2">
              <Label>Milestone</Label>
              <Select
                value={(watch('milestone_id') as string) || ''}
                disabled={!selectedProjectId}
                onValueChange={(v: string | null) => setValue('milestone_id', v || '')}
              >
                <SelectTrigger className="w-full">
                  <SelectValue
                    placeholder={selectedProjectId ? 'None' : 'Pick project first'}
                  />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="">None</SelectItem>
                  {milestones.map((milestone) => (
                    <SelectItem key={milestone.id} value={milestone.id}>
                      {milestone.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          </div>

          {/* Location */}
          <div className="space-y-2">
            <Label htmlFor="location">Location / Link</Label>
            <Input
              id="location"
              placeholder="e.g. Zoom, office, or meeting URL"
              {...register('location')}
            />
          </div>

          {/* Description */}
          <div className="space-y-2">
            <Label htmlFor="description">Description</Label>
            <Textarea
              id="description"
              placeholder="Agenda, notes, or context..."
              rows={3}
              {...register('description')}
            />
          </div>

          {/* Recurrence */}
          <div className="space-y-3 rounded-lg border p-3">
            <div className="flex items-center gap-2">
              <input
                id="is_recurring"
                type="checkbox"
                checked={isRecurring}
                onChange={(e) => {
                  setValue('is_recurring', e.target.checked);
                  if (!e.target.checked) {
                    setValue('recurring_interval', '');
                    setValue('recurring_end_date', '');
                  }
                }}
                className="h-4 w-4 rounded border-input accent-primary"
              />
              <Label htmlFor="is_recurring" className="text-sm font-medium">
                Recurring event
              </Label>
            </div>
            <div className="grid grid-cols-2 gap-4">
              <div className="space-y-2">
                <Label>Repeat</Label>
                <Select
                  value={(watch('recurring_interval') as string) || ''}
                  disabled={!isRecurring}
                  onValueChange={(v: string | null) =>
                    setValue('recurring_interval', v || '')
                  }
                >
                  <SelectTrigger className="w-full">
                    <SelectValue
                      placeholder={isRecurring ? 'Select interval' : 'Enable recurring first'}
                    />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="daily">Daily</SelectItem>
                    <SelectItem value="weekly">Weekly</SelectItem>
                    <SelectItem value="monthly">Monthly</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-2">
                <Label htmlFor="recurring_end_date">End date (optional)</Label>
                <Input
                  id="recurring_end_date"
                  type="date"
                  disabled={!isRecurring}
                  {...register('recurring_end_date')}
                />
              </div>
            </div>
            <p className="text-xs text-muted-foreground">
              The next occurrence is created automatically after the current one ends —
              no future duplicates are pre-generated.
            </p>
          </div>

          <DialogFooter>
            <Button type="button" variant="outline" onClick={closeForm}>
              Cancel
            </Button>
            <Button type="submit" disabled={isSubmitting}>
              {isSubmitting && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
              {editingEvent ? 'Update Event' : 'Create Event'}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
