'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import {
  addDays,
  addMonths,
  addWeeks,
  endOfMonth,
  endOfWeek,
  format,
  parse,
  startOfDay,
  startOfMonth,
  startOfWeek,
} from 'date-fns';
import {
  CalendarDays,
  ChevronLeft,
  ChevronRight,
  Columns3,
  ListOrdered,
  Plus,
  Search,
} from 'lucide-react';
import { DashboardLayout } from '@/components/layout/dashboard-layout';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Card } from '@/components/ui/card';
import { ErrorState } from '@/components/ui/error-state';
import { PageHeader } from '@/components/ui/page-header';
import { Skeleton } from '@/components/ui/skeleton';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { CalendarMonthView } from '@/components/calendar/calendar-month-view';
import { CalendarWeekView } from '@/components/calendar/calendar-week-view';
import { CalendarAgendaView } from '@/components/calendar/calendar-agenda-view';
import { CalendarFormDialog } from '@/components/calendar/calendar-form-dialog';
import { DeleteCalendarEventDialog } from '@/components/calendar/delete-calendar-event-dialog';
import { CalendarDetailSheet } from '@/components/calendar/calendar-detail-sheet';
import { calendarEventTypeConfig } from '@/components/calendar/calendar-type-config';
import { useCalendarStore, type CalendarView } from '@/stores/calendar-store';
import { useAuth } from '@/components/providers/auth-provider';
import {
  useCalendarDeadlines,
  useCalendarEvents,
  useSyncRecurringEvents,
} from '@/hooks/use-calendar';
import { cn } from '@/lib/utils';
import type { CalendarEventWithRelations } from '@/types/database';

const VIEW_OPTIONS: Array<{ value: CalendarView; label: string; icon: typeof CalendarDays }> = [
  { value: 'month', label: 'Month', icon: CalendarDays },
  { value: 'week', label: 'Week', icon: Columns3 },
  { value: 'agenda', label: 'Agenda', icon: ListOrdered },
];

export default function CalendarPage() {
  const {
    view,
    selectedDate,
    searchParams,
    selectedEvent,
    setView,
    setSelectedDate,
    setSearchParams,
    setSelectedEvent,
    openForm,
    openDelete,
  } = useCalendarStore();
  const [detailOpen, setDetailOpen] = useState(false);

  const { data: events = [], isLoading, error } = useCalendarEvents(queryStart(queryRange()), queryEnd(queryRange()));
  const { data: deadlines = [] } = useCalendarDeadlines();
  const syncMutation = useSyncRecurringEvents();
  const { user } = useAuth();

  // One-shot recurrence sync per visible range (guarded in-memory). Runs only
  // after the auth session is hydrated so the user_id filter is never empty.
  const syncedRanges = useRef<Set<string>>(new Set());
  useEffect(() => {
    if (!user) return;
    const key = queryRange().start;
    if (!key) return;
    if (syncedRanges.current.has(key)) return;
    syncedRanges.current.add(key);
    syncMutation.mutate(undefined, { onError: () => {} });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [queryRange().start, user]);

  const filteredEvents = useMemo(() => {
    let list = events;
    if (searchParams.event_type !== 'all') {
      list = list.filter((e) => e.event_type === searchParams.event_type);
    }
    if (searchParams.query) {
      const q = searchParams.query.toLowerCase();
      list = list.filter(
        (e) =>
          e.title.toLowerCase().includes(q) ||
          (e.description ?? '').toLowerCase().includes(q) ||
          (e.location ?? '').toLowerCase().includes(q)
      );
    }
    return list;
  }, [events, searchParams]);

  const rangeLabel =
    view === 'month'
      ? format(selectedDate, 'MMMM yyyy')
      : `${format(parse(queryRange().start, 'yyyy-MM-dd', new Date()), 'MMM d')} – ${format(
          parse(queryRange().end, 'yyyy-MM-dd', new Date()),
          'MMM d, yyyy'
        )}`;

  const goToday = () => setSelectedDate(new Date());
  const goPrev = () => setSelectedDate(shiftDate(-1));
  const goNext = () => setSelectedDate(shiftDate(1));

  function shiftDate(direction: 1 | -1): Date {
    if (view === 'month') return addMonths(selectedDate, direction);
    if (view === 'week') return addWeeks(selectedDate, direction);
    return addDays(selectedDate, direction * 30);
  }

  const handleEventClick = (event: CalendarEventWithRelations) => {
    setSelectedEvent(event);
    setDetailOpen(true);
  };

  const handleDayClick = (dateStr: string) => {
    // Prefill a new event starting at 9:00 AM on the clicked day.
    openForm({
      start_time: new Date(`${dateStr}T09:00:00`).toISOString(),
      end_time: new Date(`${dateStr}T10:00:00`).toISOString(),
    });
  };

  const handleBlockCreate = (startIso: string, endIso: string) => {
    openForm({ event_type: 'deep_work', start_time: startIso, end_time: endIso });
  };

  return (
    <DashboardLayout>
      <div className="space-y-4">
        {/* Page header */}
        <PageHeader
          title="Calendar"
          description="Plan meetings, deadlines, and deep-work blocks across your month."
          actions={
            <div className="flex flex-wrap items-center gap-2">
              <div className="flex items-center rounded-lg border p-0.5">
                {VIEW_OPTIONS.map((opt) => (
                  <Button
                    key={opt.value}
                    variant={view === opt.value ? 'default' : 'ghost'}
                    size="sm"
                    className="h-8 px-3"
                    onClick={() => setView(opt.value)}
                  >
                    <opt.icon className="mr-1.5 h-4 w-4" />
                    {opt.label}
                  </Button>
                ))}
              </div>
              <Button onClick={() => openForm()}>
                <Plus className="mr-2 h-4 w-4" />
                New Event
              </Button>
            </div>
          }
        />

        {/* Toolbar */}
        <Card className="p-3">
          <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
            <div className="flex items-center gap-1">
              <Button variant="outline" size="icon-sm" onClick={goPrev} aria-label="Previous period">
                <ChevronLeft className="h-4 w-4" />
              </Button>
              <Button variant="outline" size="sm" onClick={goToday}>
                Today
              </Button>
              <Button variant="outline" size="icon-sm" onClick={goNext} aria-label="Next period">
                <ChevronRight className="h-4 w-4" />
              </Button>
              <span className="num ml-3 min-w-[160px] text-sm font-semibold">{rangeLabel}</span>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <div className="relative flex-1 lg:w-64">
                <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
                <Input
                  placeholder="Search events..."
                  className="pl-9"
                  value={searchParams.query || ''}
                  onChange={(e) => setSearchParams({ query: e.target.value })}
                />
              </div>
              <Select
                value={searchParams.event_type}
                onValueChange={(v: string | null) => {
                  if (v) {
                    setSearchParams({
                      event_type: v as typeof searchParams.event_type,
                    });
                  }
                }}
              >
                <SelectTrigger className="w-[150px]">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">All types</SelectItem>
                  {Object.entries(calendarEventTypeConfig).map(([value, config]) => (
                    <SelectItem key={value} value={value}>
                      <span className="flex items-center gap-2">
                        <span className={`h-2 w-2 rounded-full ${config.dot}`} />
                        {config.label}
                      </span>
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          </div>
        </Card>

        {/* View */}
        {isLoading ? (
          <div className="space-y-2">
            <Skeleton className="h-10 w-full" />
            <div className="grid grid-cols-7 gap-1.5">
              {Array.from({ length: 35 }).map((_, i) => (
                <Skeleton key={i} className="h-28" />
              ))}
            </div>
          </div>
        ) : error ? (
          <ErrorState
            title="Failed to load calendar"
            message={error.message || 'Something went wrong while fetching events.'}
            onRetry={() => window.location.reload()}
          />
        ) : view === 'month' ? (
          <CalendarMonthView
            selectedDate={selectedDate}
            events={filteredEvents}
            deadlines={deadlines}
            onEventClick={handleEventClick}
            onDayClick={handleDayClick}
          />
        ) : view === 'week' ? (
          <CalendarWeekView
            selectedDate={selectedDate}
            events={filteredEvents}
            deadlines={deadlines}
            onEventClick={handleEventClick}
            onDayBlockCreate={handleBlockCreate}
          />
        ) : (
          <CalendarAgendaView
            start={queryRange().start}
            end={queryRange().end}
            events={filteredEvents}
            deadlines={deadlines}
            onEventClick={handleEventClick}
          />
        )}

        <p className="text-xs text-muted-foreground">
          <span className={cn('mr-1.5 inline-block h-2 w-2 rounded-full align-middle', calendarEventTypeConfig.deep_work.dot)} />
          Tip: drag across the week grid to create a deep-work block.
        </p>
      </div>

      {/* Detail sheet + dialogs */}
      <CalendarDetailSheet
        event={selectedEvent}
        open={detailOpen}
        onOpenChange={(open) => !open && setDetailOpen(false)}
        onEdit={(event) => {
          setDetailOpen(false);
          openForm(undefined, event);
        }}
        onDelete={(event) => {
          setDetailOpen(false);
          openDelete(event);
        }}
      />
      <CalendarFormDialog />
      <DeleteCalendarEventDialog />
    </DashboardLayout>
  );

  function queryRange(): { start: string; end: string } {
    if (view === 'month') {
      const s = startOfMonth(selectedDate);
      return { start: format(s, 'yyyy-MM-dd'), end: format(endOfMonth(s), 'yyyy-MM-dd') };
    }
    if (view === 'week') {
      const s = startOfWeek(selectedDate, { weekStartsOn: 0 });
      return { start: format(s, 'yyyy-MM-dd'), end: format(endOfWeek(s, { weekStartsOn: 0 }), 'yyyy-MM-dd') };
    }
    const s = startOfDay(selectedDate);
    return { start: format(s, 'yyyy-MM-dd'), end: format(addDays(s, 29), 'yyyy-MM-dd') };
  }

  function queryStart(range: { start: string }): string {
    return format(addDays(parse(range.start, 'yyyy-MM-dd', new Date()), -1), 'yyyy-MM-dd');
  }

  function queryEnd(range: { end: string }): string {
    return `${format(addDays(parse(range.end, 'yyyy-MM-dd', new Date()), 1), 'yyyy-MM-dd')}T23:59:59`;
  }
}
