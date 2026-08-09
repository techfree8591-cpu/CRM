'use client';

import { Clock, Timer } from 'lucide-react';
import { format, formatDistanceToNow } from 'date-fns';
import { Badge } from '@/components/ui/badge';
import { Card, CardContent } from '@/components/ui/card';
import { EmptyState } from '@/components/ui/empty-state';
import { Skeleton } from '@/components/ui/skeleton';
import { ErrorState } from '@/components/ui/error-state';
import { useProjectTimeEntries } from '@/hooks/use-project-detail';
import { useAuth } from '@/components/providers/auth-provider';
import { formatCurrencyPrecise, formatHours } from '@/lib/format';

export function ProjectTimeEntriesTab({ projectId }: { projectId: string }) {
  const { profile } = useAuth();
  const currency = profile?.currency || 'USD';
  const { data, isLoading, isError, error, refetch } = useProjectTimeEntries(projectId);

  const totalMinutes = (data ?? []).reduce(
    (sum, entry) => sum + (Number(entry.duration_minutes) || 0),
    0
  );
  const billableTotal = (data ?? [])
    .filter((entry) => entry.is_billable && entry.hourly_rate)
    .reduce((sum, entry) => {
      const hours = (Number(entry.duration_minutes) || 0) / 60;
      return sum + hours * (Number(entry.hourly_rate) || 0);
    }, 0);

  return (
    <div className="space-y-4">
      {(data ?? []).length > 0 && (
        <div className="grid grid-cols-2 gap-3">
          <Card>
            <CardContent className="p-3">
              <p className="text-xs text-muted-foreground">Total time</p>
              <p className="mt-0.5 text-lg font-bold">{formatHours(totalMinutes)}</p>
            </CardContent>
          </Card>
          <Card>
            <CardContent className="p-3">
              <p className="text-xs text-muted-foreground">Billable value</p>
              <p className="mt-0.5 text-lg font-bold">{formatCurrencyPrecise(billableTotal, currency)}</p>
            </CardContent>
          </Card>
        </div>
      )}

      {isLoading ? (
        <div className="space-y-3">
          {Array.from({ length: 3 }).map((_, i) => (
            <Skeleton key={i} className="h-[64px] w-full rounded-lg" />
          ))}
        </div>
      ) : isError ? (
        <ErrorState
          title="Failed to load time entries"
          message={error?.message || 'Could not load project time entries.'}
          onRetry={() => refetch()}
          className="py-8"
        />
      ) : !data || data.length === 0 ? (
        <EmptyState
          icon={Timer}
          title="No time tracked yet"
          description="Time logged against this project in the Time Tracker will appear here."
          className="py-8"
        />
      ) : (
        <div className="space-y-2">
          {data.map((entry) => {
            const hours = (Number(entry.duration_minutes) || 0) / 60;
            const billableAmount =
              entry.is_billable && entry.hourly_rate ? hours * (Number(entry.hourly_rate) || 0) : null;
            return (
              <div key={entry.id} className="flex items-start justify-between gap-3 rounded-lg border p-3">
                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    {entry.description ? (
                      <p className="truncate text-sm font-medium">{entry.description}</p>
                    ) : (
                      <p className="text-sm text-muted-foreground italic">Untitled entry</p>
                    )}
                    {entry.is_billable ? (
                      <Badge variant="secondary" className="shrink-0">Billable</Badge>
                    ) : (
                      <Badge variant="outline" className="shrink-0">Non-billable</Badge>
                    )}
                  </div>
                  <p className="mt-0.5 flex items-center gap-1 text-xs text-muted-foreground">
                    <Clock className="h-3 w-3" />
                    {format(new Date(entry.start_time), 'MMM d, h:mm a')}
                    {entry.end_time ? (
                      <> – {format(new Date(entry.end_time), 'h:mm a')}</>
                    ) : (
                      <> – running</>
                    )}
                    {entry.created_at && (
                      <> · logged {formatDistanceToNow(new Date(entry.created_at), { addSuffix: true })}</>
                    )}
                  </p>
                </div>
                <div className="flex shrink-0 flex-col items-end gap-0.5">
                  <p className="text-sm font-semibold">{formatHours(Number(entry.duration_minutes) || 0)}</p>
                  {billableAmount !== null && (
                    <p className="text-xs text-muted-foreground">
                      {formatCurrencyPrecise(billableAmount, currency)}
                    </p>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
