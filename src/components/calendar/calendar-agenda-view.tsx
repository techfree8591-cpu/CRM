'use client';

import { addDays, format, isTomorrow, isToday, parse } from 'date-fns';
import { CalendarClock, ChevronRight } from 'lucide-react';
import { cn } from '@/lib/utils';
import { calendarEventTypeConfig } from './calendar-type-config';
import { formatEventTime, isOnLocalDate } from './calendar-view-utils';
import type {
  CalendarDeadline,
  CalendarEventWithRelations,
} from '@/types/database';

interface CalendarAgendaViewProps {
  /** Local yyyy-MM-dd range (inclusive). */
  start: string;
  end: string;
  events: CalendarEventWithRelations[];
  deadlines: CalendarDeadline[];
  onEventClick: (event: CalendarEventWithRelations) => void;
}

function dayLabel(dateStr: string): string {
  const d = parse(dateStr, 'yyyy-MM-dd', new Date());
  if (isToday(d)) return 'Today';
  if (isTomorrow(d)) return 'Tomorrow';
  return format(d, 'EEEE, MMM d');
}

export function CalendarAgendaView({
  start,
  end,
  events,
  deadlines,
  onEventClick,
}: CalendarAgendaViewProps) {
  // Group by day within the visible range (inclusive). Computed directly on each
  // render (small 30-day window) to keep the React Compiler happy.
  const groups = new Map<
    string,
    { events: CalendarEventWithRelations[]; deadlines: CalendarDeadline[] }
  >();
  {
    const s = parse(start, 'yyyy-MM-dd', new Date());
    const e = parse(end, 'yyyy-MM-dd', new Date());
    let cursor = s;
    while (cursor <= e && cursor.getTime() <= e.getTime()) {
      const dateStr = format(cursor, 'yyyy-MM-dd');
      const dayEvents = events.filter((ev) => isOnLocalDate(ev.start_time, dateStr));
      const dayDeadlines = deadlines.filter((d) => d.date === dateStr);
      if (dayEvents.length > 0 || dayDeadlines.length > 0) {
        groups.set(dateStr, { events: dayEvents, deadlines: dayDeadlines });
      }
      cursor = addDays(cursor, 1);
    }
  }

  if (groups.size === 0) {
    return (
      <div className="flex flex-col items-center justify-center rounded-xl border border-dashed px-4 py-8 text-center">
        <CalendarClock className="h-7 w-7 text-muted-foreground/50" />
        <h3 className="mt-2.5 text-[13px] font-semibold">Nothing scheduled</h3>
        <p className="mt-1 max-w-sm text-xs text-muted-foreground">
          No events, deadlines, or time blocks in this period. Drag across the week grid
          to create a deep-work block.
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      {Array.from(groups.entries()).map(([dateStr, group]) => (
        <div key={dateStr}>
          <div className="mb-2 flex items-center gap-2">
            <h3 className="text-sm font-semibold">{dayLabel(dateStr)}</h3>
            <span className="text-xs text-muted-foreground">
              {format(parse(dateStr, 'yyyy-MM-dd', new Date()), 'MMM d, yyyy')}
            </span>
            <div className="h-px flex-1 bg-border" />
            <span className="text-xs text-muted-foreground">
              {group.events.length + group.deadlines.length} item
              {group.events.length + group.deadlines.length === 1 ? '' : 's'}
            </span>
          </div>

          <div className="space-y-2">
            {group.events.map((event) => {
              const t = calendarEventTypeConfig[event.event_type];
              return (
                <button
                  key={event.id}
                  type="button"
                  onClick={() => onEventClick(event)}
                  className="flex w-full items-center gap-3 rounded-lg border bg-background px-3 py-2.5 text-left transition-colors hover:border-primary/30 hover:bg-muted/40"
                >
                  <span className={cn('h-2.5 w-2.5 shrink-0 rounded-full', t.dot)} />
                  <div className="w-28 shrink-0 text-xs text-muted-foreground">
                    {formatEventTime(event.start_time, event.end_time, event.all_day)}
                  </div>
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-medium">{event.title}</p>
                    <p className="truncate text-xs text-muted-foreground">
                      {event.project?.name ?? (event.task?.title ?? '')}
                    </p>
                  </div>
                  <ChevronRight className="h-4 w-4 shrink-0 text-muted-foreground" />
                </button>
              );
            })}

            {group.deadlines.map((deadline) => (
              <div
                key={deadline.id}
                title={`${deadline.kind === 'project_deadline' ? 'Project deadline' : 'Task due'}: ${deadline.title}`}
                className="flex w-full cursor-default items-center gap-3 rounded-lg border border-dashed border-amber-500/40 bg-amber-500/5 px-3 py-2.5 text-left"
              >
                <CalendarClock className="h-4 w-4 shrink-0 text-amber-500" />
                <div className="w-28 shrink-0 text-xs text-muted-foreground">
                  {deadline.kind === 'project_deadline' ? 'Deadline' : 'Due'}
                </div>
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-medium">{deadline.title}</p>
                </div>
              </div>
            ))}
          </div>
        </div>
      ))}
    </div>
  );
}
