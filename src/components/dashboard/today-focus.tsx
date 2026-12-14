'use client';

import Link from 'next/link';
import { differenceInCalendarDays, format, parseISO } from 'date-fns';
import { ArrowUpRight, CalendarCheck2, CheckCircle2, ListChecks } from 'lucide-react';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { EmptyState } from '@/components/ui/empty-state';
import { cn } from '@/lib/utils';
import type { TaskListItem } from '@/types/database';

const priorityDot: Record<TaskListItem['priority'], string> = {
  urgent: 'bg-destructive',
  high: 'bg-orange-500',
  medium: 'bg-amber-500',
  low: 'bg-muted-foreground/40',
};

interface TodayFocusProps {
  tasks: TaskListItem[];
}

export function TodayFocus({ tasks }: TodayFocusProps) {
  const sorted = [...tasks].sort((a, b) => {
    const aDate = a.due_date ? parseISO(a.due_date).getTime() : 0;
    const bDate = b.due_date ? parseISO(b.due_date).getTime() : 0;
    return aDate - bDate;
  });
  const overdue = sorted.filter(
    (task) => task.due_date && differenceInCalendarDays(new Date(), parseISO(task.due_date)) > 0
  ).length;

  return (
    <Card>
      <CardHeader className="flex flex-row items-start justify-between gap-3 space-y-0">
        <div className="space-y-1">
          <CardTitle className="flex items-center gap-2 text-sm">
            Today&apos;s focus
            <span className="text-xs font-normal text-muted-foreground num">
              {format(new Date(), 'EEE, MMM d')}
            </span>
          </CardTitle>
          <CardDescription className="text-xs">
            {sorted.length === 0
              ? 'Nothing scheduled — a good day to get ahead.'
              : `${sorted.length} task${sorted.length === 1 ? '' : 's'} due${overdue > 0 ? ` · ${overdue} overdue` : ''}`}
          </CardDescription>
        </div>
        <Link
          href="/tasks"
          className="inline-flex items-center gap-1 text-xs font-medium text-muted-foreground transition-colors hover:text-foreground"
        >
          Tasks
          <ArrowUpRight className="h-3 w-3" />
        </Link>
      </CardHeader>
      <CardContent className="pt-0">
        {sorted.length === 0 ? (
          <EmptyState
            compact
            icon={CalendarCheck2}
            title="Nothing due today"
            description="Tasks due today or overdue will show up here."
          />
        ) : (
          <div className="-mx-2 divide-y divide-border/60">
            {sorted.slice(0, 6).map((task) => {
              const days = task.due_date
                ? differenceInCalendarDays(new Date(), parseISO(task.due_date))
                : 0;
              const isOverdue = days > 0;
              return (
                <Link
                  key={task.id}
                  href="/tasks"
                  className="group flex items-center gap-3 px-2 py-2.5 transition-colors first:pt-1 last:pb-1 hover:bg-surface-2/50"
                >
                  <span className={cn('h-1.5 w-1.5 shrink-0 rounded-full', priorityDot[task.priority])} />
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-[13px] font-medium leading-5">
                      {task.title}
                    </span>
                    <span className="flex items-center gap-1 truncate text-xs text-muted-foreground">
                      <ListChecks className="h-3 w-3 shrink-0" />
                      {task.project?.name ?? 'No project'}
                    </span>
                  </span>
                  <span
                    className={cn(
                      'shrink-0 text-[11px] font-medium num',
                      isOverdue ? 'text-destructive' : 'text-muted-foreground'
                    )}
                  >
                    {isOverdue ? `${days}d late` : 'Today'}
                  </span>
                </Link>
              );
            })}
            {sorted.length > 6 && (
              <p className="flex items-center gap-1 px-2 pt-2 text-xs text-muted-foreground num">
                <CheckCircle2 className="h-3 w-3" />+{sorted.length - 6} more
              </p>
            )}
          </div>
        )}
      </CardContent>
    </Card>
  );
}
