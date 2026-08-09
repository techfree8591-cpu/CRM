import { Video, Flag, Brain, Bell, CircleEllipsis, type LucideIcon } from 'lucide-react';
import type { CalendarEvent } from '@/types/database';

export interface EventTypeStyle {
  label: string;
  icon: LucideIcon;
  /** dot + chip accent color classes */
  dot: string;
  chip: string;
  text: string;
}

export const calendarEventTypeConfig: Record<
  CalendarEvent['event_type'],
  EventTypeStyle
> = {
  meeting: {
    label: 'Meeting',
    icon: Video,
    dot: 'bg-blue-500',
    chip: 'border-blue-500/30 bg-blue-500/10 text-blue-600 dark:text-blue-300',
    text: 'text-blue-500',
  },
  deadline: {
    label: 'Deadline',
    icon: Flag,
    dot: 'bg-red-500',
    chip: 'border-red-500/30 bg-red-500/10 text-red-600 dark:text-red-300',
    text: 'text-red-500',
  },
  deep_work: {
    label: 'Deep Work',
    icon: Brain,
    dot: 'bg-violet-500',
    chip: 'border-violet-500/30 bg-violet-500/10 text-violet-600 dark:text-violet-300',
    text: 'text-violet-500',
  },
  reminder: {
    label: 'Reminder',
    icon: Bell,
    dot: 'bg-amber-500',
    chip: 'border-amber-500/30 bg-amber-500/10 text-amber-600 dark:text-amber-300',
    text: 'text-amber-500',
  },
  other: {
    label: 'Other',
    icon: CircleEllipsis,
    dot: 'bg-slate-500',
    chip: 'border-slate-500/30 bg-slate-500/10 text-slate-600 dark:text-slate-300',
    text: 'text-slate-500',
  },
};

export const calendarEventTypeOptions: Array<{
  value: CalendarEvent['event_type'];
  label: string;
  dot: string;
}> = [
  { value: 'meeting', label: 'Meeting', dot: 'bg-blue-500' },
  { value: 'deadline', label: 'Deadline', dot: 'bg-red-500' },
  { value: 'deep_work', label: 'Deep Work', dot: 'bg-violet-500' },
  { value: 'reminder', label: 'Reminder', dot: 'bg-amber-500' },
  { value: 'other', label: 'Other', dot: 'bg-slate-500' },
];
