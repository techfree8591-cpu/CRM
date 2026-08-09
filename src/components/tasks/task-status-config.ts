import { Circle, Loader2, Eye, CheckCircle2, XCircle } from 'lucide-react';
import type { Task } from '@/types/database';

export const taskStatusConfig: Record<
  Task['status'],
  { label: string; variant: 'secondary' | 'outline' | 'default' | 'destructive'; icon: typeof Circle; color: string }
> = {
  todo: { label: 'To Do', variant: 'secondary', icon: Circle, color: 'text-muted-foreground' },
  in_progress: { label: 'In Progress', variant: 'default', icon: Loader2, color: 'text-primary' },
  review: { label: 'Review', variant: 'secondary', icon: Eye, color: 'text-yellow-500' },
  done: { label: 'Done', variant: 'default', icon: CheckCircle2, color: 'text-emerald-500' },
  cancelled: { label: 'Cancelled', variant: 'outline', icon: XCircle, color: 'text-red-500' },
};

export const taskStatusOptions: Array<{ value: Task['status']; label: string }> = [
  { value: 'todo', label: 'To Do' },
  { value: 'in_progress', label: 'In Progress' },
  { value: 'review', label: 'Review' },
  { value: 'done', label: 'Done' },
  { value: 'cancelled', label: 'Cancelled' },
];

export const taskPriorityConfig: Record<
  Task['priority'],
  { label: string; variant: 'secondary' | 'outline' | 'default' | 'destructive'; color: string }
> = {
  low: { label: 'Low', variant: 'secondary', color: 'bg-blue-500' },
  medium: { label: 'Medium', variant: 'outline', color: 'bg-yellow-500' },
  high: { label: 'High', variant: 'default', color: 'bg-orange-500' },
  urgent: { label: 'Urgent', variant: 'destructive', color: 'bg-red-500' },
};

export const taskPriorityOptions: Array<{ value: Task['priority']; label: string; color: string }> = [
  { value: 'low', label: 'Low', color: 'bg-blue-500' },
  { value: 'medium', label: 'Medium', color: 'bg-yellow-500' },
  { value: 'high', label: 'High', color: 'bg-orange-500' },
  { value: 'urgent', label: 'Urgent', color: 'bg-red-500' },
];
