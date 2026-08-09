import {
  Circle,
  Eye,
  Loader2,
  CheckCircle2,
  XCircle,
  type LucideIcon,
} from 'lucide-react';
import type { Project } from '@/types/database';

export const projectStatusConfig: Record<
  Project['status'],
  { label: string; variant: 'default' | 'secondary' | 'outline' | 'destructive'; icon: LucideIcon; color: string }
> = {
  not_started: { label: 'Not Started', variant: 'secondary', icon: Circle, color: 'text-muted-foreground' },
  planning: { label: 'Planning', variant: 'outline', icon: Eye, color: 'text-blue-500' },
  in_progress: { label: 'In Progress', variant: 'default', icon: Loader2, color: 'text-primary' },
  review: { label: 'Review', variant: 'secondary', icon: Eye, color: 'text-yellow-500' },
  completed: { label: 'Completed', variant: 'default', icon: CheckCircle2, color: 'text-emerald-500' },
  cancelled: { label: 'Cancelled', variant: 'outline', icon: XCircle, color: 'text-red-500' },
};

export const projectPriorityConfig: Record<
  Project['priority'],
  { label: string; variant: 'default' | 'secondary' | 'outline' | 'destructive'; color: string }
> = {
  low: { label: 'Low', variant: 'secondary', color: 'bg-blue-500' },
  medium: { label: 'Medium', variant: 'outline', color: 'bg-yellow-500' },
  high: { label: 'High', variant: 'default', color: 'bg-orange-500' },
  urgent: { label: 'Urgent', variant: 'destructive', color: 'bg-red-500' },
};
