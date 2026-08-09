'use client';

import { useMemo } from 'react';
import { Clock, Pencil, Search, Trash2 } from 'lucide-react';
import { formatHours } from '@/lib/format';
import { dateKeyInTimeZone, formatInTimeZone } from '@/lib/timezone';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { EmptyState } from '@/components/ui/empty-state';
import { Skeleton } from '@/components/ui/skeleton';
import { ErrorState } from '@/components/ui/error-state';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { useAuth } from '@/components/providers/auth-provider';
import { useProjects } from '@/hooks/use-projects';
import { useRecentEntries } from '@/hooks/use-time-tracker';
import { useTimeTrackerStore } from '@/stores/time-tracker-store';
import type { TimeEntryWithRelations } from '@/types/database';

export function TimeEntriesList() {
  const { profile } = useAuth();
  const timeZone = profile?.timezone || 'UTC';
  const { searchParams, setSearchParams, setSelectedEntry, openForm, openDelete } =
    useTimeTrackerStore();
  const { data: projects = [] } = useProjects();
  const { data, isLoading, isError, error, refetch } = useRecentEntries(searchParams, timeZone);

  // Group entries by their local calendar day (profile timezone).
  const grouped = useMemo(() => {
    const map = new Map<string, TimeEntryWithRelations[]>();
    for (const entry of data ?? []) {
      const key = dateKeyInTimeZone(new Date(entry.start_time), timeZone);
      const list = map.get(key) ?? [];
      list.push(entry);
      map.set(key, list);
    }
    return Array.from(map.entries()).sort((a, b) => (a[0] < b[0] ? 1 : -1));
  }, [data, timeZone]);

  const today = new Date();
  const todayKey = dateKeyInTimeZone(today, timeZone);
  const yesterdayKey = dateKeyInTimeZone(
    new Date(today.getTime() - 86_400_000),
    timeZone
  );

  const dayLabel = (key: string) => {
    if (key === todayKey) return 'Today';
    if (key === yesterdayKey) return 'Yesterday';
    const d = new Date(`${key}T00:00:00Z`);
    return formatInTimeZone(d, timeZone, 'EEE, MMM d');
  };

  return (
    <div className="space-y-4">
      {/* Filters */}
      <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
        <div className="relative flex-1">
          <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
          <Input
            className="pl-9"
            placeholder="Search entries..."
            value={searchParams.query ?? ''}
            onChange={(e) => setSearchParams({ query: e.target.value })}
          />
        </div>
        <Select
          value={searchParams.project_id || ''}
          onValueChange={(v: string | null) => setSearchParams({ project_id: v || '' })}
        >
          <SelectTrigger className="w-full sm:w-[220px]">
            <SelectValue placeholder="All projects" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="">All projects</SelectItem>
            {projects.map((project) => (
              <SelectItem key={project.id} value={project.id}>
                {project.name}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>

      {isLoading ? (
        <div className="space-y-3">
          {Array.from({ length: 5 }).map((_, i) => (
            <Skeleton key={i} className="h-[72px] w-full rounded-lg" />
          ))}
        </div>
      ) : isError ? (
        <ErrorState
          title="Failed to load time entries"
          message={error?.message || 'Could not load your time entries.'}
          onRetry={() => refetch()}
          className="py-8"
        />
      ) : !data || data.length === 0 ? (
        <EmptyState
          icon={Clock}
          title="No time entries yet"
          description="Start the timer above or log time manually to see entries here."
          className="py-10"
        />
      ) : (
        <div className="space-y-5">
          {grouped.map(([day, entries]) => {
            const dayMinutes = entries.reduce(
              (sum, e) => sum + (Number(e.duration_minutes) || 0),
              0
            );
            return (
              <div key={day} className="space-y-2">
                <div className="flex items-center justify-between border-b pb-1">
                  <h3 className="text-sm font-semibold">{dayLabel(day)}</h3>
                  <span className="text-xs text-muted-foreground">
                    {formatHours(dayMinutes)}
                  </span>
                </div>
                <div className="space-y-2">
                  {entries.map((entry) => (
                    <div
                      key={entry.id}
                      role="button"
                      tabIndex={0}
                      onClick={() => setSelectedEntry(entry)}
                      onKeyDown={(e) => e.key === 'Enter' && setSelectedEntry(entry)}
                      className="flex cursor-pointer items-start justify-between gap-3 rounded-lg border p-3 transition-colors hover:bg-muted/50"
                    >
                      <div className="min-w-0">
                        <div className="flex items-center gap-2">
                          {entry.description ? (
                            <p className="truncate text-sm font-medium">{entry.description}</p>
                          ) : (
                            <p className="text-sm italic text-muted-foreground">Untitled entry</p>
                          )}
                          {entry.is_billable ? (
                            <Badge variant="secondary" className="shrink-0">Billable</Badge>
                          ) : (
                            <Badge variant="outline" className="shrink-0">Non-billable</Badge>
                          )}
                        </div>
                        <div className="mt-0.5 flex flex-wrap items-center gap-1.5 text-xs text-muted-foreground">
                          <span>
                            {formatInTimeZone(new Date(entry.start_time), timeZone, 'h:mm a')}
                            {entry.end_time &&
                              ` – ${formatInTimeZone(new Date(entry.end_time), timeZone, 'h:mm a')}`}
                          </span>
                          {entry.project && <Badge variant="outline">{entry.project.name}</Badge>}
                          {entry.task && <Badge variant="outline">{entry.task.title}</Badge>}
                        </div>
                      </div>
                      <div className="flex shrink-0 items-center gap-2">
                        <p className="text-sm font-semibold tabular-nums">
                          {formatHours(Number(entry.duration_minutes) || 0)}
                        </p>
                        <Button
                          variant="ghost"
                          size="icon"
                          className="h-8 w-8"
                          onClick={(e) => {
                            e.stopPropagation();
                            openForm(entry);
                          }}
                        >
                          <Pencil className="h-3.5 w-3.5" />
                        </Button>
                        <Button
                          variant="ghost"
                          size="icon"
                          className="h-8 w-8 text-destructive hover:text-destructive"
                          onClick={(e) => {
                            e.stopPropagation();
                            openDelete(entry);
                          }}
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </Button>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
