'use client';

import { format, formatDistanceToNow } from 'date-fns';
import {
  CalendarPlus,
  CalendarX,
  Pencil,
  Repeat,
  History,
  Clock,
  CalendarDays,
  MapPin,
  AlignLeft,
  FolderKanban,
  ListChecks,
  Flag,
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
import { useCalendarEvent, useCalendarEventActivities } from '@/hooks/use-calendar';
import { calendarEventTypeConfig } from './calendar-type-config';
import type { CalendarEvent, CalendarEventWithRelations } from '@/types/database';

interface CalendarDetailSheetProps {
  event: CalendarEvent | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onEdit: (event: CalendarEvent) => void;
  onDelete: (event: CalendarEvent) => void;
}

function actionIcon(action: string) {
  switch (action) {
    case 'created':
      return CalendarPlus;
    case 'deleted':
      return CalendarX;
    case 'updated':
      return Pencil;
    case 'recurring_created':
      return Repeat;
    default:
      return History;
  }
}

function formatEventRange(startIso: string, endIso: string | null, allDay: boolean): string {
  const start = new Date(startIso);
  if (allDay) {
    return format(start, 'EEE, MMM d, yyyy');
  }
  if (!endIso) return format(start, 'EEE, MMM d, yyyy · h:mm a');
  return `${format(start, 'EEE, MMM d · h:mm a')} – ${format(new Date(endIso), 'h:mm a')}`;
}

function ActivityList({ eventId }: { eventId: string }) {
  const { data, isLoading, isError, error, refetch } = useCalendarEventActivities(eventId);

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
        message={error?.message || 'Could not load event activity.'}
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
        description="Changes to this event will show up here."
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

export function CalendarDetailSheet({
  event,
  open,
  onOpenChange,
  onEdit,
  onDelete,
}: CalendarDetailSheetProps) {
  const { data: detail } = useCalendarEvent(open ? event?.id ?? null : null);

  if (!event) return null;

  // Prefer freshly-fetched detail so linked names / badges reflect latest state.
  const fresh: CalendarEventWithRelations = detail ?? (event as CalendarEventWithRelations);
  const typeConfig = calendarEventTypeConfig[fresh.event_type];
  const TypeIcon = typeConfig.icon;

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent side="right" className="sm:max-w-2xl">
        <SheetHeader>
          <div className="min-w-0">
            <SheetTitle className="truncate">{fresh.title}</SheetTitle>
            <SheetDescription className="truncate">
              {formatEventRange(fresh.start_time, fresh.end_time, fresh.all_day)}
            </SheetDescription>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <Badge variant="outline" className={typeConfig.chip}>
              <TypeIcon className={`mr-1 h-3 w-3 ${typeConfig.text}`} />
              {typeConfig.label}
            </Badge>
            {fresh.all_day && <Badge variant="secondary">All day</Badge>}
            {fresh.is_recurring && fresh.recurring_interval && (
              <Badge variant="outline">
                <Repeat className="mr-1 h-3 w-3" />
                Recurring {fresh.recurring_interval}
              </Badge>
            )}
            {fresh.google_event_id && <Badge variant="outline">Google sync</Badge>}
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
                  <p className="text-sm font-medium">When</p>
                  <p className="text-sm text-muted-foreground">
                    {formatEventRange(fresh.start_time, fresh.end_time, fresh.all_day)}
                  </p>
                </div>
              </div>

              {/* Location */}
              {fresh.location && (
                <div className="flex items-start gap-3">
                  <MapPin className="mt-0.5 h-4 w-4 shrink-0 text-muted-foreground" />
                  <div>
                    <p className="text-sm font-medium">Location / Link</p>
                    <p className="break-all text-sm text-muted-foreground">
                      {fresh.location}
                    </p>
                  </div>
                </div>
              )}

              {/* Linked project / task / milestone */}
              {(fresh.project || fresh.task || fresh.milestone) && (
                <div className="space-y-2.5">
                  <p className="flex items-center gap-2 text-sm font-medium">
                    <FolderKanban className="h-4 w-4 text-muted-foreground" />
                    Linked work
                  </p>
                  <div className="flex flex-wrap gap-2">
                    {fresh.project && (
                      <Badge variant="secondary">{fresh.project.name}</Badge>
                    )}
                    {fresh.task && (
                      <Badge variant="secondary">
                        <ListChecks className="mr-1 h-3 w-3" />
                        {fresh.task.title}
                      </Badge>
                    )}
                    {fresh.milestone && (
                      <Badge variant="secondary">
                        <Flag className="mr-1 h-3 w-3" />
                        {fresh.milestone.name}
                      </Badge>
                    )}
                  </div>
                </div>
              )}

              {/* Recurrence detail */}
              {fresh.is_recurring && fresh.recurring_interval && (
                <div className="flex items-start gap-3">
                  <Repeat className="mt-0.5 h-4 w-4 shrink-0 text-muted-foreground" />
                  <div>
                    <p className="text-sm font-medium">Recurrence</p>
                    <p className="text-sm text-muted-foreground capitalize">
                      Every {fresh.recurring_interval}
                      {fresh.recurring_end_date
                        ? ` until ${format(new Date(`${fresh.recurring_end_date}T00:00:00`), 'MMM d, yyyy')}`
                        : ' (no end date)'}
                    </p>
                  </div>
                </div>
              )}

              {/* Description */}
              {fresh.description && (
                <div className="flex items-start gap-3">
                  <AlignLeft className="mt-0.5 h-4 w-4 shrink-0 text-muted-foreground" />
                  <div>
                    <p className="text-sm font-medium">Description</p>
                    <p className="text-sm whitespace-pre-wrap text-muted-foreground">
                      {fresh.description}
                    </p>
                  </div>
                </div>
              )}

              <Separator />

              <div className="flex items-center gap-2 text-xs text-muted-foreground">
                <CalendarDays className="h-3.5 w-3.5" />
                Created {formatDistanceToNow(new Date(fresh.created_at), { addSuffix: true })}
              </div>
            </TabsContent>

            <TabsContent value="activity" className="pt-4">
              <ActivityList eventId={event.id} />
            </TabsContent>
          </Tabs>
        </div>

        <SheetFooter>
          <Button variant="outline" onClick={() => onDelete(event)}>
            <CalendarX className="mr-2 h-4 w-4" />
            Delete
          </Button>
          <Button variant="outline" onClick={() => onEdit(event)}>
            <Pencil className="mr-2 h-4 w-4" />
            Edit
          </Button>
          <SheetClose render={<Button />}>Close</SheetClose>
        </SheetFooter>
      </SheetContent>
    </Sheet>
  );
}
