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
import { useProjectStore } from '@/stores/project-store';
import { useClients } from '@/hooks/use-clients';
import { useCreateProject, useUpdateProject } from '@/hooks/use-projects';
import { projectFormSchema, type ProjectFormData } from '@/validations/project';

const statusOptions = [
  { value: 'not_started', label: 'Not Started' },
  { value: 'planning', label: 'Planning' },
  { value: 'in_progress', label: 'In Progress' },
  { value: 'review', label: 'Review' },
  { value: 'completed', label: 'Completed' },
  { value: 'cancelled', label: 'Cancelled' },
];

const priorityOptions = [
  { value: 'low', label: 'Low', color: 'bg-blue-500' },
  { value: 'medium', label: 'Medium', color: 'bg-yellow-500' },
  { value: 'high', label: 'High', color: 'bg-orange-500' },
  { value: 'urgent', label: 'Urgent', color: 'bg-red-500' },
];

export function ProjectFormDialog() {
  const { isFormOpen, editingProject, formDefaults, closeForm } = useProjectStore();
  const { data: clients = [] } = useClients();
  const createProjectMutation = useCreateProject();
  const updateProjectMutation = useUpdateProject();

  const {
    register,
    handleSubmit,
    reset,
    setValue,
    watch,
    formState: { errors, isSubmitting },
  } = useForm({
    resolver: zodResolver(projectFormSchema),
    defaultValues: {
      name: '',
      description: '',
      client_id: '',
      status: 'not_started',
      priority: 'medium',
      budget: '',
      hourly_rate: '',
      start_date: '',
      deadline: '',
      progress: 0,
    },
  });

  const selectedStatus = watch('status') as string;
  const selectedPriority = watch('priority') as string;
  const selectedProgress = watch('progress') as number;

  // Reset form when dialog opens/closes or editing project changes
  useEffect(() => {
    if (isFormOpen && editingProject) {
      reset({
        name: editingProject.name,
        description: editingProject.description || '',
        client_id: editingProject.client_id || '',
        status: editingProject.status,
        priority: editingProject.priority,
        budget: editingProject.budget?.toString() || '',
        hourly_rate: editingProject.hourly_rate?.toString() || '',
        start_date: editingProject.start_date || '',
        deadline: editingProject.deadline || '',
        progress: editingProject.progress,
      });
    } else if (isFormOpen) {
      reset({
        name: '',
        description: '',
        client_id: formDefaults?.client_id || '',
        status: 'not_started',
        priority: 'medium',
        budget: '',
        hourly_rate: '',
        start_date: '',
        deadline: '',
        progress: 0,
      });
    }
  }, [isFormOpen, editingProject, formDefaults, reset]);

  const onSubmit = async (data: Record<string, unknown>) => {
    const projectData: ProjectFormData = {
      name: data.name as string,
      description: (data.description as string) || undefined,
      client_id: (data.client_id as string) || undefined,
      status: data.status as 'not_started' | 'planning' | 'in_progress' | 'review' | 'completed' | 'cancelled',
      priority: data.priority as 'low' | 'medium' | 'high' | 'urgent',
      budget: (data.budget as string) || undefined,
      hourly_rate: (data.hourly_rate as string) || undefined,
      start_date: (data.start_date as string) || undefined,
      deadline: (data.deadline as string) || undefined,
      progress: data.progress as number,
    };

    if (editingProject) {
      await updateProjectMutation.mutateAsync({ id: editingProject.id, data: projectData });
    } else {
      await createProjectMutation.mutateAsync(projectData);
    }
    closeForm();
  };

  return (
    <Dialog open={isFormOpen} onOpenChange={(open) => !open && closeForm()}>
      <DialogContent className="sm:max-w-[600px] max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>
            {editingProject ? 'Edit Project' : 'Create New Project'}
          </DialogTitle>
          <DialogDescription>
            {editingProject
              ? 'Update project details below.'
              : 'Add a new project to your portfolio.'}
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={handleSubmit(onSubmit)} className="space-y-4">
          {/* Name */}
          <div className="space-y-2">
            <Label htmlFor="name">
              Project Name <span className="text-destructive">*</span>
            </Label>
            <Input
              id="name"
              placeholder="e.g. Website Redesign"
              {...register('name')}
            />
            {errors.name && (
              <p className="text-xs text-destructive">{String(errors.name.message)}</p>
            )}
          </div>

          {/* Description */}
          <div className="space-y-2">
            <Label htmlFor="description">Description</Label>
            <Textarea
              id="description"
              placeholder="Describe the project scope and goals..."
              rows={3}
              {...register('description')}
            />
          </div>

          {/* Client & Status */}
          <div className="grid grid-cols-2 gap-4">
            <div className="space-y-2">
              <Label>Client</Label>
              <Select
                value={watch('client_id') as string}
                onValueChange={(v: string | null) => setValue('client_id', v || '')}
              >
                <SelectTrigger>
                  <SelectValue placeholder="No client" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="">No client</SelectItem>
                  {clients.map((client) => (
                    <SelectItem key={client.id} value={client.id}>
                      {client.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-2">
              <Label>Status</Label>
              <Select
                value={selectedStatus}
                onValueChange={(v: string | null) => {
                  if (v) setValue('status', v as 'not_started' | 'planning' | 'in_progress' | 'review' | 'completed' | 'cancelled');
                }}
              >
                <SelectTrigger>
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
          </div>

          {/* Priority & Progress */}
          <div className="grid grid-cols-2 gap-4">
            <div className="space-y-2">
              <Label>Priority</Label>
              <Select
                value={selectedPriority}
                onValueChange={(v: string | null) => {
                  if (v) setValue('priority', v as 'low' | 'medium' | 'high' | 'urgent');
                }}
              >
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {priorityOptions.map((opt) => (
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
            <div className="space-y-2">
              <Label>Progress: {selectedProgress}%</Label>
              <Input
                type="range"
                min={0}
                max={100}
                value={selectedProgress}
                onChange={(e) => setValue('progress', parseInt(e.target.value))}
                className="w-full"
              />
            </div>
          </div>

          {/* Budget & Hourly Rate */}
          <div className="grid grid-cols-2 gap-4">
            <div className="space-y-2">
              <Label htmlFor="budget">Budget ($)</Label>
              <Input
                id="budget"
                type="number"
                placeholder="0.00"
                {...register('budget')}
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="hourly_rate">Hourly Rate ($)</Label>
              <Input
                id="hourly_rate"
                type="number"
                placeholder="0.00"
                {...register('hourly_rate')}
              />
            </div>
          </div>

          {/* Dates */}
          <div className="grid grid-cols-2 gap-4">
            <div className="space-y-2">
              <Label htmlFor="start_date">Start Date</Label>
              <Input
                id="start_date"
                type="date"
                {...register('start_date')}
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="deadline">Deadline</Label>
              <Input
                id="deadline"
                type="date"
                {...register('deadline')}
              />
            </div>
          </div>

          <DialogFooter>
            <Button type="button" variant="outline" onClick={closeForm}>
              Cancel
            </Button>
            <Button type="submit" disabled={isSubmitting}>
              {isSubmitting && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
              {editingProject ? 'Update Project' : 'Create Project'}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
