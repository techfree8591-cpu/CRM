'use client';

import { useEffect } from 'react';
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
import { Textarea } from '@/components/ui/textarea';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { useTaskStore } from '@/stores/task-store';
import { useProjects } from '@/hooks/use-projects';
import { useProjectMilestones } from '@/hooks/use-project-detail';
import { useCreateTask, useUpdateTask } from '@/hooks/use-tasks';
import { taskFormSchema, type TaskFormData } from '@/validations/task';
import { taskStatusOptions, taskPriorityOptions } from './task-status-config';

export function TaskFormDialog() {
  const { isFormOpen, editingTask, formDefaults, closeForm } = useTaskStore();
  const { data: projects = [] } = useProjects();
  const createTaskMutation = useCreateTask();
  const updateTaskMutation = useUpdateTask();

  const {
    register,
    handleSubmit,
    reset,
    setValue,
    watch,
    formState: { errors, isSubmitting },
  } = useForm<TaskFormData>({
    resolver: zodResolver(taskFormSchema),
    defaultValues: {
      title: '',
      description: '',
      project_id: '',
      milestone_id: '',
      status: 'todo',
      priority: 'medium',
      due_date: '',
      labels: '',
      is_recurring: false,
      recurring_interval: '',
      estimated_minutes: '',
    },
  });

  const selectedProjectId = watch('project_id') as string;
  const selectedStatus = watch('status') as TaskFormData['status'];
  const selectedPriority = watch('priority') as TaskFormData['priority'];
  const isRecurring = watch('is_recurring') as boolean;
  const selectedMilestoneId = watch('milestone_id') as string;

  const { data: milestones = [] } = useProjectMilestones(selectedProjectId || null);

  // Reset form when dialog opens/closes or editing task changes
  useEffect(() => {
    if (isFormOpen && editingTask) {
      reset({
        title: editingTask.title,
        description: editingTask.description || '',
        project_id: editingTask.project_id || '',
        milestone_id: editingTask.milestone_id || '',
        status: editingTask.status,
        priority: editingTask.priority,
        due_date: editingTask.due_date || '',
        labels: (editingTask.labels || []).join(', '),
        is_recurring: editingTask.is_recurring,
        recurring_interval: editingTask.recurring_interval || '',
        estimated_minutes: editingTask.estimated_minutes?.toString() || '',
      });
    } else if (isFormOpen) {
      reset({
        title: '',
        description: '',
        project_id: formDefaults?.project_id || '',
        milestone_id: '',
        status: 'todo',
        priority: 'medium',
        due_date: '',
        labels: '',
        is_recurring: false,
        recurring_interval: '',
        estimated_minutes: '',
      });
    }
  }, [isFormOpen, editingTask, formDefaults, reset]);

  const onSubmit = async (data: TaskFormData) => {
    if (editingTask) {
      await updateTaskMutation.mutateAsync({ id: editingTask.id, data });
    } else {
      await createTaskMutation.mutateAsync(data);
    }
    closeForm();
  };

  return (
    <Dialog open={isFormOpen} onOpenChange={(open) => !open && closeForm()}>
      <DialogContent className="sm:max-w-[600px] max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>
            {editingTask ? 'Edit Task' : 'Create New Task'}
          </DialogTitle>
          <DialogDescription>
            {editingTask
              ? 'Update the task details below.'
              : 'Add a new task to your workload.'}
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={handleSubmit(onSubmit)} className="space-y-4">
          {/* Title */}
          <div className="space-y-2">
            <Label htmlFor="title">
              Task Title <span className="text-destructive">*</span>
            </Label>
            <Input
              id="title"
              placeholder="e.g. Draft landing page copy"
              {...register('title')}
            />
            {errors.title && (
              <p className="text-xs text-destructive">{String(errors.title.message)}</p>
            )}
          </div>

          {/* Description */}
          <div className="space-y-2">
            <Label htmlFor="description">Description</Label>
            <Textarea
              id="description"
              placeholder="Add context, acceptance criteria, or notes..."
              rows={3}
              {...register('description')}
            />
          </div>

          {/* Project & Milestone */}
          <div className="grid grid-cols-2 gap-4">
            <div className="space-y-2">
              <Label>Project</Label>
              <Select
                value={selectedProjectId}
                onValueChange={(v: string | null) => {
                  setValue('project_id', v || '');
                  setValue('milestone_id', '');
                }}
              >
                <SelectTrigger>
                  <SelectValue placeholder="No project" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="">No project</SelectItem>
                  {projects.map((project) => (
                    <SelectItem key={project.id} value={project.id}>
                      {project.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-2">
              <Label>Milestone</Label>
              <Select
                value={selectedMilestoneId}
                disabled={!selectedProjectId}
                onValueChange={(v: string | null) => setValue('milestone_id', v || '')}
              >
                <SelectTrigger>
                  <SelectValue placeholder={selectedProjectId ? 'No milestone' : 'Pick a project first'} />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="">No milestone</SelectItem>
                  {milestones.map((milestone) => (
                    <SelectItem key={milestone.id} value={milestone.id}>
                      {milestone.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          </div>

          {/* Status & Priority */}
          <div className="grid grid-cols-2 gap-4">
            <div className="space-y-2">
              <Label>Status</Label>
              <Select
                value={selectedStatus}
                onValueChange={(v: string | null) => {
                  if (v) setValue('status', v as TaskFormData['status']);
                }}
              >
                <SelectTrigger>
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
            </div>
            <div className="space-y-2">
              <Label>Priority</Label>
              <Select
                value={selectedPriority}
                onValueChange={(v: string | null) => {
                  if (v) setValue('priority', v as TaskFormData['priority']);
                }}
              >
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {taskPriorityOptions.map((opt) => (
                    <SelectItem key={opt.value} value={opt.value}>
                      <span className="flex items-center gap-2">
                        <span className={`h-2 w-2 rounded-full ${opt.color}`} />
                        {opt.label}
                      </span>
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          </div>

          {/* Due date & Estimate */}
          <div className="grid grid-cols-2 gap-4">
            <div className="space-y-2">
              <Label htmlFor="due_date">Due Date</Label>
              <Input id="due_date" type="date" {...register('due_date')} />
            </div>
            <div className="space-y-2">
              <Label htmlFor="estimated_minutes">Estimate (minutes)</Label>
              <Input
                id="estimated_minutes"
                type="number"
                min={0}
                placeholder="e.g. 90"
                {...register('estimated_minutes')}
              />
            </div>
          </div>

          {/* Labels */}
          <div className="space-y-2">
            <Label htmlFor="labels">Labels (comma-separated)</Label>
            <Input
              id="labels"
              placeholder="e.g. design, client-facing, urgent"
              {...register('labels')}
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
                  if (!e.target.checked) setValue('recurring_interval', '');
                }}
                className="h-4 w-4 rounded border-input accent-primary"
              />
              <Label htmlFor="is_recurring" className="text-sm font-medium">
                Recurring task
              </Label>
            </div>
            <div className="space-y-2">
              <Label>Repeat</Label>
              <Select
                value={(watch('recurring_interval') as string) || ''}
                disabled={!isRecurring}
                onValueChange={(v: string | null) => setValue('recurring_interval', v || '')}
              >
                <SelectTrigger>
                  <SelectValue placeholder={isRecurring ? 'Select interval' : 'Enable recurring first'} />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="daily">Daily</SelectItem>
                  <SelectItem value="weekly">Weekly</SelectItem>
                  <SelectItem value="monthly">Monthly</SelectItem>
                </SelectContent>
              </Select>
              <p className="text-xs text-muted-foreground">
                The next occurrence is created automatically when this task is completed.
              </p>
            </div>
          </div>

          <DialogFooter>
            <Button type="button" variant="outline" onClick={closeForm}>
              Cancel
            </Button>
            <Button type="submit" disabled={isSubmitting}>
              {isSubmitting && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
              {editingTask ? 'Update Task' : 'Create Task'}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
