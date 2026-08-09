'use client';

import { useMemo, useRef, useState } from 'react';
import { addDays, format, isToday, startOfWeek } from 'date-fns';
import { cn } from '@/lib/utils';
import { calendarEventTypeConfig } from './calendar-type-config';
import {
  DeadlineChip,
  EventChip,
  formatEventTime,
  isOnLocalDate,
} from './calendar-view-utils';
import type {
  CalendarDeadline,
  CalendarEventWithRelations,
} from '@/types/database';

const HOURS = Array.from({ length: 24 }, (_, i) => i);
const HOUR_PX = 48;
const TOTAL_H = HOURS.length * HOUR_PX;
const MIN_DRAG_MINUTES = 30;
const MIN_BLOCK_PX = 14;

const GRID_COLS = 'grid-cols-[3.5rem_repeat(7,minmax(0,1fr))]';

interface DragState {
  dayIndex: number;
  startMin: number;
  curMin: number;
}

function clampMinute(m: number): number {
  return Math.max(0, Math.min(24 * 60, m));
}

interface CalendarWeekViewProps {
  selectedDate: Date;
  events: CalendarEventWithRelations[];
  deadlines: CalendarDeadline[];
  onEventClick: (event: CalendarEventWithRelations) => void;
  onDayBlockCreate: (startIso: string, endIso: string) => void;
}

export function CalendarWeekView({
  selectedDate,
  events,
  deadlines,
  onEventClick,
  onDayBlockCreate,
}: CalendarWeekViewProps) {
  const weekStart = startOfWeek(selectedDate, { weekStartsOn: 0 });
  const days = useMemo(
    () => Array.from({ length: 7 }, (_, i) => addDays(weekStart, i)),
    [weekStart]
  );

  const [drag, setDrag] = useState<DragState | null>(null);
  const dragRef = useRef<DragState | null>(null);

  const startDrag = (e: React.PointerEvent<HTMLDivElement>, dayIndex: number) => {
    e.preventDefault();
    const col = e.currentTarget;
    col.setPointerCapture(e.pointerId);
    const rect = col.getBoundingClientRect();
    const startMin = clampMinute(
      Math.round(((e.clientY - rect.top) / TOTAL_H) * 24 * 60)
    );
    const state: DragState = { dayIndex, startMin, curMin: startMin };
    dragRef.current = state;
    setDrag(state);
  };

  const moveDrag = (e: React.PointerEvent<HTMLDivElement>) => {
    const state = dragRef.current;
    if (!state) return;
    const rect = e.currentTarget.getBoundingClientRect();
    const curMin = clampMinute(
      Math.round(((e.clientY - rect.top) / TOTAL_H) * 24 * 60)
    );
    dragRef.current = { ...state, curMin };
    setDrag(dragRef.current);
  };

  const endDrag = () => {
    const state = dragRef.current;
    dragRef.current = null;
    setDrag(null);
    if (!state) return;
    const { dayIndex, startMin, curMin } = state;
    const lo = Math.min(startMin, curMin);
    const hi = Math.max(startMin, curMin);
    if (hi - lo < MIN_DRAG_MINUTES) return;

    const start = new Date(days[dayIndex]);
    start.setHours(0, lo, 0, 0);
    const end = new Date(days[dayIndex]);
    end.setHours(0, hi, 0, 0);
    onDayBlockCreate(start.toISOString(), end.toISOString());
  };

  return (
    <div className="overflow-hidden rounded-xl border bg-background">
      {/* Day headers */}
      <div className={cn('grid border-b bg-muted/40', GRID_COLS)}>
        <div />
        {days.map((day, i) => (
          <div
            key={i}
            className={cn('border-l px-2 py-2 text-center', isToday(day) && 'bg-primary/5')}
          >
            <p className="text-xs font-semibold text-muted-foreground">
              {format(day, 'EEE')}
            </p>
            <p
              className={cn(
                'mx-auto flex h-6 w-6 items-center justify-center rounded-full text-sm font-bold',
                isToday(day) && 'bg-primary text-primary-foreground'
              )}
            >
              {format(day, 'd')}
            </p>
          </div>
        ))}
      </div>

      {/* All-day lane */}
      <div className={cn('grid border-b', GRID_COLS)}>
        <div className="px-2 py-1.5 text-[10px] font-semibold uppercase tracking-wide text-muted-foreground">
          All day
        </div>
        {days.map((day, i) => {
          const dateStr = format(day, 'yyyy-MM-dd');
          const items: Array<CalendarEventWithRelations | CalendarDeadline> = [
            ...events.filter((e) => e.all_day && isOnLocalDate(e.start_time, dateStr)),
            ...deadlines.filter((d) => d.date === dateStr),
          ];
          return (
            <div key={i} className="flex min-h-[56px] flex-col gap-0.5 border-l p-1">
              {items.slice(0, 2).map((item) =>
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
              {items.length > 2 && (
                <span className="px-1 text-[10px] font-medium text-muted-foreground">
                  +{items.length - 2} more
                </span>
              )}
            </div>
          );
        })}
      </div>

      {/* Time grid */}
      <div className="flex overflow-x-auto">
        {/* Hour gutter */}
        <div className="relative w-14 shrink-0" style={{ height: TOTAL_H }}>
          {HOURS.map((h) => (
            <span
              key={h}
              className="absolute right-2 -translate-y-1/2 text-[10px] text-muted-foreground"
              style={{ top: h * HOUR_PX }}
            >
              {format(new Date(2000, 0, 1, h), 'h a')}
            </span>
          ))}
        </div>

        {days.map((day, i) => {
          const dateStr = format(day, 'yyyy-MM-dd');
          const timed = events.filter(
            (e) => !e.all_day && isOnLocalDate(e.start_time, dateStr)
          );
          const dragActive = drag?.dayIndex === i;

          return (
            <div
              key={i}
              className={cn(
                'relative min-w-[110px] flex-1 border-l',
                dragActive && 'bg-violet-500/5'
              )}
              style={{
                height: TOTAL_H,
                backgroundImage:
                  'linear-gradient(to bottom, var(--color-border) 1px, transparent 1px)',
                backgroundSize: `100% ${HOUR_PX}px`,
                touchAction: 'none',
              }}
              onPointerDown={(e) => startDrag(e, i)}
              onPointerMove={moveDrag}
              onPointerUp={endDrag}
              onPointerCancel={endDrag}
            >
              {timed.map((event) => {
                const start = new Date(event.start_time);
                const startMin = start.getHours() * 60 + start.getMinutes();
                const endMin = event.end_time
                  ? new Date(event.end_time).getHours() * 60 +
                    new Date(event.end_time).getMinutes()
                  : startMin + 60;
                const top = (startMin / 1440) * TOTAL_H;
                const height = Math.max(
                  ((endMin - startMin) / 1440) * TOTAL_H,
                  MIN_BLOCK_PX
                );
                const t = calendarEventTypeConfig[event.event_type];
                return (
                  <button
                    key={event.id}
                    type="button"
                    onPointerDown={(e) => e.stopPropagation()}
                    onClick={(e) => {
                      e.stopPropagation();
                      onEventClick(event);
                    }}
                    title={`${event.title} · ${formatEventTime(
                      event.start_time,
                      event.end_time,
                      false
                    )}`}
                    className={cn(
                      'absolute left-0.5 right-0.5 z-10 overflow-hidden rounded-md border px-1.5 py-0.5 text-left text-[11px] font-medium leading-tight transition-shadow hover:shadow-md',
                      t.chip
                    )}
                    style={{ top, height }}
                  >
                    <span className="block truncate">{event.title}</span>
                    {height > 28 && (
                      <span className="block truncate text-[10px] opacity-70">
                        {formatEventTime(event.start_time, event.end_time, false)}
                      </span>
                    )}
                  </button>
                );
              })}

              {/* Drag preview */}
              {dragActive && drag && (
                <div
                  className="pointer-events-none absolute left-0 right-0 z-20 rounded-md border border-violet-500 bg-violet-500/20"
                  style={{
                    top: (Math.min(drag.startMin, drag.curMin) / 1440) * TOTAL_H,
                    height: Math.max(
                      ((Math.max(drag.startMin, drag.curMin) -
                        Math.min(drag.startMin, drag.curMin)) /
                        1440) *
                        TOTAL_H,
                      4
                    ),
                  }}
                />
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}
