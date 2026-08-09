'use client';

import { formatDistanceToNow } from 'date-fns';
import {
  AlignLeft,
  Clock,
  FolderKanban,
  History,
  ListChecks,
  Pencil,
  Play,
  Square,
  Trash2,
  DollarSign,
} from 'lucide-react';
import {
  Sheet,
  SheetContent,
  SheetHeader,
  SheetTitle,
  SheetDescription,
  SheetFooter,
  SheetClose,
} from '@/components/ui/sheet';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Tabs, TabsList, TabsTrigger, TabsContent } from '@/components/ui/tabs';
import { EmptyState } from '@/components/ui/empty-state';
import { Skeleton } from '@/components/ui/skeleton';
import { ErrorState } from '@/components/ui/error-state';
import { Separator } from '@/components/ui/separator';
import { useAuth } from '@/components/providers/auth-provider';
import { useTimeEntryActivities } from '@/hooks/use-time-tracker';
import { formatCurrencyPrecise, formatHours } from '@/lib/format';
import { formatInTimeZone } from '@/lib/timezone';
import type { TimeEntryWithRelations } from '@/types/database';

interface TimeEntryDetailSheetProps {
  entry: TimeEntryWithRelations | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onEdit: (entry: TimeEntryWithRelations) => void;
  onDelete: (entry: TimeEntryWithRelations) => void;
}

function actionIcon(action: string) {
  switch (action) {
    case 'started':
      return Play;
    case 'stopped':
      return Square;
    case 'created':
      return Clock;
    case 'updated':
      return Pencil;
    case 'deleted':
      return Trash2;
    default:
      return History;
  }
}

function formatEntryRange(startIso: string, endIso: string | null, timeZone: string): string {
  const start = new Date(startIso);
  if (!endIso) return formatInTimeZone(start, timeZone, 'EEE, MMM d, h:mm a');
  return `${formatInTimeZone(start, timeZone, 'EEE, MMM d, h:mm a')} – ${formatInTimeZone(
    new Date(endIso),
    timeZone,
    'h:mm a'
  )}`;
}

function ActivityList({ entryId }: { entryId: string }) {
  const { data, isLoading, isError, error, refetch } = useTimeEntryActivities(entryId);

  if (isLoading) {
    return (
      <div className="space-y-4">
        {Array.from({ length: 3 }).map((_, i) => (
          <div key={i} className="flex gap-3">
            <Skeleton className="h-8 w-8 rounded-full shrink-0" />
            <div className="flex-1 space-y-2">
              <Skeleton className="h-4 w-[60%]" />
              <Skeleton className="h-3 w-[30%]" />
            </div>
          </div>
        ))}
      </div>
    );
  }

  if (isError) {
    return (
      <ErrorState
        title="Failed to load activity"
        message={error?.message || 'Could not load entry activity.'}
        onRetry={() => refetch()}
        className="py-8"
      />
    );
  }

  if (!data || data.length === 0) {
    return (
      <EmptyState
        icon={History}
        title="No activity yet"
        description="Changes to this entry will show up here."
        className="py-10"
      />
    );
  }

  return (
    <div className="relative space-y-5 before:absolute before:top-1 before:bottom-1 before:left-4 before:w-px before:bg-border">
      {data.map((activity) => {
        const Icon = actionIcon(activity.action);
        return (
          <div key={activity.id} className="relative flex gap-3">
            <div className="relative z-10 flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-muted">
              <Icon className="h-4 w-4 text-muted-foreground" />
            </div>
            <div className="min-w-0 pt-0.5">
              <p className="text-sm">{activity.description || activity.action}</p>
              <p className="text-xs text-muted-foreground">
                {formatDistanceToNow(new Date(activity.created_at), { addSuffix: true })}
              </p>
            </div>
          </div>
        );
      })}
    </div>
  );
}

export function TimeEntryDetailSheet({
  entry,
  open,
  onOpenChange,
  onEdit,
  onDelete,
}: TimeEntryDetailSheetProps) {
  const { profile } = useAuth();
  const timeZone = profile?.timezone || 'UTC';

  if (!entry) return null;

  const hours = (Number(entry.duration_minutes) || 0) / 60;
  const billableAmount =
    entry.is_billable && entry.hourly_rate ? hours * Number(entry.hourly_rate) : null;

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent side="right" className="sm:max-w-2xl">
        <SheetHeader>
          <div className="min-w-0">
            <SheetTitle className="truncate">
              {entry.description || 'Untitled entry'}
            </SheetTitle>
            <SheetDescription className="truncate">
              {formatEntryRange(entry.start_time, entry.end_time, timeZone)}
            </SheetDescription>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {entry.is_billable ? (
              <Badge variant="secondary">Billable</Badge>
            ) : (
              <Badge variant="outline">Non-billable</Badge>
            )}
            <Badge variant="outline">{formatHours(Number(entry.duration_minutes) || 0)}</Badge>
            {billableAmount !== null && (
              <Badge variant="outline" className="tabular-nums">
                {formatCurrencyPrecise(billableAmount, profile?.currency || 'USD')}
              </Badge>
            )}
          </div>
        </SheetHeader>

        <div className="min-h-0 flex-1 overflow-y-auto px-4 pb-4">
          <Tabs defaultValue="details">
            <TabsList className="w-full max-w-full overflow-x-auto">
              <TabsTrigger value="details">Details</TabsTrigger>
              <TabsTrigger value="activity">Activity</TabsTrigger>
            </TabsList>

            <TabsContent value="details" className="space-y-4 pt-4">
              {/* When */}
              <div className="flex items-start gap-3">
                <Clock className="mt-0.5 h-4 w-4 shrink-0 text-muted-foreground" />
                <div>
                  <p className="text-sm font-medium">Time</p>
                  <p className="text-sm text-muted-foreground">
                    {formatEntryRange(entry.start_time, entry.end_time, timeZone)}
                  </p>
                </div>
              </div>

              {/* Linked project / task */}
              {(entry.project || entry.task) && (
                <div className="space-y-2.5">
                  <p className="flex items-center gap-2 text-sm font-medium">
                    <FolderKanban className="h-4 w-4 text-muted-foreground" />
                    Linked work
                  </p>
                  <div className="flex flex-wrap gap-2">
                    {entry.project && <Badge variant="secondary">{entry.project.name}</Badge>}
                    {entry.task && (
                      <Badge variant="secondary">
                        <ListChecks className="mr-1 h-3 w-3" />
                        {entry.task.title}
                      </Badge>
                    )}
                  </div>
                </div>
              )}

              {/* Billable value */}
              <div className="flex items-start gap-3">
                <DollarSign className="mt-0.5 h-4 w-4 shrink-0 text-muted-foreground" />
                <div>
                  <p className="text-sm font-medium">Billable value</p>
                  <p className="text-sm text-muted-foreground">
                    {billableAmount !== null
                      ? `${formatCurrencyPrecise(billableAmount, profile?.currency || 'USD')} at $${Number(
                          entry.hourly_rate
                        ).toFixed(2)}/hr`
                      : 'No hourly rate set'}
                  </p>
                </div>
              </div>

              {/* Description */}
              {entry.description && (
                <div className="flex items-start gap-3">
                  <AlignLeft className="mt-0.5 h-4 w-4 shrink-0 text-muted-foreground" />
                  <div>
                    <p className="text-sm font-medium">Description</p>
                    <p className="text-sm whitespace-pre-wrap text-muted-foreground">
                      {entry.description}
                    </p>
                  </div>
                </div>
              )}

              <Separator />

              <div className="flex items-center gap-2 text-xs text-muted-foreground">
                <Clock className="h-3.5 w-3.5" />
                Logged {formatDistanceToNow(new Date(entry.created_at), { addSuffix: true })}
              </div>
            </TabsContent>

            <TabsContent value="activity" className="pt-4">
              <ActivityList entryId={entry.id} />
            </TabsContent>
          </Tabs>
        </div>

        <SheetFooter>
          <Button variant="outline" onClick={() => onDelete(entry)}>
            <Trash2 className="mr-2 h-4 w-4" />
            Delete
          </Button>
          <Button variant="outline" onClick={() => onEdit(entry)}>
            <Pencil className="mr-2 h-4 w-4" />
            Edit
          </Button>
          <SheetClose render={<Button />}>Close</SheetClose>
        </SheetFooter>
      </SheetContent>
    </Sheet>
  );
}
