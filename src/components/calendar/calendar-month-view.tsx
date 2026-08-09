'use client';

import { addDays, format, isSameMonth, isToday, startOfMonth, startOfWeek } from 'date-fns';
import { Plus } from 'lucide-react';
import { cn } from '@/lib/utils';
import { DeadlineChip, EventChip, isOnLocalDate } from './calendar-view-utils';
import type {
  CalendarDeadline,
  CalendarEventWithRelations,
} from '@/types/database';

const WEEKDAY_LABELS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const MAX_CHIPS_PER_CELL = 3;

interface CalendarMonthViewProps {
  selectedDate: Date;
  events: CalendarEventWithRelations[];
  deadlines: CalendarDeadline[];
  onEventClick: (event: CalendarEventWithRelations) => void;
  onDayClick: (dateStr: string) => void;
}

export function CalendarMonthView({
  selectedDate,
  events,
  deadlines,
  onEventClick,
  onDayClick,
}: CalendarMonthViewProps) {
  const monthStart = startOfMonth(selectedDate);
  const gridStart = startOfWeek(monthStart, { weekStartsOn: 0 });

  // 42 fixed cells (6 weeks); computed directly on each render.
  const cells = Array.from({ length: 42 }, (_, i) => addDays(gridStart, i));

  return (
    <div className="overflow-hidden rounded-xl border bg-background">
      {/* Weekday header */}
      <div className="grid grid-cols-7 border-b bg-muted/40">
        {WEEKDAY_LABELS.map((label) => (
          <div
            key={label}
            className="px-2 py-2 text-center text-xs font-semibold text-muted-foreground"
          >
            {label}
          </div>
        ))}
      </div>

      {/* Day cells */}
      <div className="grid grid-cols-7">
        {cells.map((cell) => {
          const dateStr = format(cell, 'yyyy-MM-dd');
          const inMonth = isSameMonth(cell, monthStart);
          const today = isToday(cell);

          const dayEvents = events.filter((e) => isOnLocalDate(e.start_time, dateStr));
          const dayDeadlines = deadlines.filter((d) => d.date === dateStr);
          const visible = [...dayEvents, ...dayDeadlines];
          const hiddenCount = Math.max(0, visible.length - MAX_CHIPS_PER_CELL);

          return (
            <div
              key={dateStr}
              onClick={() => onDayClick(dateStr)}
              className={cn(
                'group relative flex min-h-[104px] cursor-pointer flex-col gap-1 border-b border-r p-1.5 transition-colors hover:bg-muted/40',
                !inMonth && 'bg-muted/20',
                today && 'bg-primary/5'
              )}
            >
              <div className="flex items-center justify-between">
                <span
                  className={cn(
                    'flex h-6 w-6 items-center justify-center rounded-full text-xs font-medium',
                    !inMonth && 'text-muted-foreground/60',
                    today && 'bg-primary text-primary-foreground font-semibold'
                  )}
                >
                  {format(cell, 'd')}
                </span>
                <Plus className="h-3.5 w-3.5 text-muted-foreground opacity-0 transition-opacity group-hover:opacity-100" />
              </div>

              {visible.slice(0, MAX_CHIPS_PER_CELL).map((item) =>
                'event_type' in item ? (
                  <EventChip
                    key={item.id}
                    event={item}
                    onClick={() => onEventClick(item)}
                  />
                ) : (
                  <DeadlineChip key={item.id} deadline={item} />
                )
              )}

              {hiddenCount > 0 && (
                <span className="px-1 text-[11px] font-medium text-muted-foreground">
                  +{hiddenCount} more
                </span>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}
