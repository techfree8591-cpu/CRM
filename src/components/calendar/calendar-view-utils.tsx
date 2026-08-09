'use client';

import { format } from 'date-fns';
import { CalendarClock } from 'lucide-react';
import { cn } from '@/lib/utils';
import { calendarEventTypeConfig } from './calendar-type-config';
import type {
  CalendarDeadline,
  CalendarEventWithRelations,
} from '@/types/database';

/** True when an ISO datetime falls on the given local yyyy-MM-dd date. */
export function isOnLocalDate(iso: string, dateStr: string): boolean {
  return format(new Date(iso), 'yyyy-MM-dd') === dateStr;
}

/** Compact time label for a timed event ("9:00 AM – 10:30 AM"), or "All day". */
export function formatEventTime(
  startIso: string,
  endIso: string | null,
  allDay: boolean
): string {
  if (allDay) return 'All day';
  const start = format(new Date(startIso), 'h:mm a');
  if (!endIso) return start;
  return `${start} – ${format(new Date(endIso), 'h:mm a')}`;
}

export function EventChip({
  event,
  onClick,
  className,
}: {
  event: CalendarEventWithRelations;
  onClick?: () => void;
  className?: string;
}) {
  const t = calendarEventTypeConfig[event.event_type];
  return (
    <button
      type="button"
      onClick={(e) => {
        e.stopPropagation();
        onClick?.();
      }}
      title={`${event.title} · ${t.label}`}
      className={cn(
        'flex w-full min-w-0 items-center gap-1.5 rounded-md border px-1.5 py-0.5 text-left text-xs font-medium transition-all hover:brightness-110',
        t.chip,
        className
      )}
    >
      <span className={cn('h-1.5 w-1.5 shrink-0 rounded-full', t.dot)} />
      <span className="truncate">{event.title}</span>
    </button>
  );
}

/** Read-only overlay chip for project deadlines / task due dates. */
export function DeadlineChip({
  deadline,
  className,
}: {
  deadline: CalendarDeadline;
  className?: string;
}) {
  return (
    <div
      title={`${deadline.kind === 'project_deadline' ? 'Project deadline' : 'Task due'}: ${deadline.title}`}
      className={cn(
        'flex w-full min-w-0 cursor-default items-center gap-1.5 rounded-md border border-dashed border-amber-500/40 bg-amber-500/5 px-1.5 py-0.5 text-left text-xs text-muted-foreground',
        className
      )}
    >
      <CalendarClock className="h-3 w-3 shrink-0 text-amber-500" />
      <span className="truncate">{deadline.title}</span>
    </div>
  );
}
