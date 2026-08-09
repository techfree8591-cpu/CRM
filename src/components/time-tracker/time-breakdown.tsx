'use client';

import { useMemo } from 'react';
import { FolderKanban, ListChecks } from 'lucide-react';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { EmptyState } from '@/components/ui/empty-state';
import { useAuth } from '@/components/providers/auth-provider';
import { useRecentEntries } from '@/hooks/use-time-tracker';
import { useTimeTrackerStore } from '@/stores/time-tracker-store';
import { formatHours } from '@/lib/format';

export function TimeBreakdown() {
  const { profile } = useAuth();
  const timeZone = profile?.timezone || 'UTC';
  const { searchParams } = useTimeTrackerStore();
  const { data, isLoading } = useRecentEntries(searchParams, timeZone);

  const byProject = useMemo(() => {
    const map = new Map<string, { name: string; minutes: number }>();
    for (const entry of data ?? []) {
      const key = entry.project_id ?? 'unassigned';
      const name = entry.project?.name ?? 'Unassigned';
      const current = map.get(key) ?? { name, minutes: 0 };
      current.minutes += Number(entry.duration_minutes) || 0;
      map.set(key, current);
    }
    return Array.from(map.values())
      .sort((a, b) => b.minutes - a.minutes)
      .slice(0, 6);
  }, [data]);

  const byTask = useMemo(() => {
    const map = new Map<string, { name: string; minutes: number }>();
    for (const entry of data ?? []) {
      const key = entry.task_id ?? 'unassigned';
      const name = entry.task?.title ?? 'Untracked task';
      const current = map.get(key) ?? { name, minutes: 0 };
      current.minutes += Number(entry.duration_minutes) || 0;
      map.set(key, current);
    }
    return Array.from(map.values())
      .sort((a, b) => b.minutes - a.minutes)
      .slice(0, 6);
  }, [data]);

  const maxMinutes = Math.max(
    1,
    ...byProject.map((b) => b.minutes),
    ...byTask.map((b) => b.minutes)
  );

  if (isLoading) {
    return (
      <div className="grid gap-6 lg:grid-cols-2">
        <Card className="h-[220px]" />
        <Card className="h-[220px]" />
      </div>
    );
  }

  const renderBars = (rows: { name: string; minutes: number }[]) =>
    rows.length === 0 ? (
      <EmptyState
        icon={ListChecks}
        title="No data"
        description="Track some time to see the breakdown."
        className="py-6"
      />
    ) : (
      <div className="space-y-3">
        {rows.map((row) => (
          <div key={row.name} className="space-y-1">
            <div className="flex items-center justify-between text-sm">
              <span className="truncate font-medium">{row.name}</span>
              <span className="ml-3 shrink-0 text-muted-foreground tabular-nums">
                {formatHours(row.minutes)}
              </span>
            </div>
            <div className="h-1.5 w-full overflow-hidden rounded-full bg-muted">
              <div
                className="h-full rounded-full bg-primary transition-all"
                style={{ width: `${Math.min(100, (row.minutes / maxMinutes) * 100)}%` }}
              />
            </div>
          </div>
        ))}
      </div>
    );

  return (
    <div className="grid gap-6 lg:grid-cols-2">
      <Card>
        <CardHeader className="pb-2">
          <CardTitle className="flex items-center gap-2 text-sm font-semibold">
            <FolderKanban className="h-4 w-4 text-muted-foreground" /> By Project
          </CardTitle>
        </CardHeader>
        <CardContent>{renderBars(byProject)}</CardContent>
      </Card>
      <Card>
        <CardHeader className="pb-2">
          <CardTitle className="flex items-center gap-2 text-sm font-semibold">
            <ListChecks className="h-4 w-4 text-muted-foreground" /> By Task
          </CardTitle>
        </CardHeader>
        <CardContent>{renderBars(byTask)}</CardContent>
      </Card>
    </div>
  );
}
