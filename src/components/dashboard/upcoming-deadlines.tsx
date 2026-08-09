'use client';

import { CalendarClock, FolderKanban } from 'lucide-react';
import { differenceInCalendarDays, format } from 'date-fns';
import Link from 'next/link';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { EmptyState } from '@/components/ui/empty-state';
import { buttonVariants } from '@/components/ui/button';
import { cn } from '@/lib/utils';
import type { UpcomingDeadline } from '@/queries/dashboard';

interface UpcomingDeadlinesProps {
  deadlines: UpcomingDeadline[];
}

function deadlineLabel(deadline: string): string {
  const days = differenceInCalendarDays(new Date(deadline), new Date());
  if (days === 0) return 'Today';
  if (days === 1) return 'Tomorrow';
  return format(new Date(deadline), 'MMM d');
}

function urgencyVariant(days: number): 'destructive' | 'default' | 'secondary' {
  if (days <= 3) return 'destructive';
  if (days <= 7) return 'default';
  return 'secondary';
}

export function UpcomingDeadlines({ deadlines }: UpcomingDeadlinesProps) {
  return (
    <Card>
      <CardHeader className="flex flex-row items-center justify-between">
        <div>
          <CardTitle>Upcoming Deadlines</CardTitle>
          <CardDescription>Project deadlines that need your attention</CardDescription>
        </div>
        <Link
          href="/projects"
          className={cn(buttonVariants({ variant: 'ghost', size: 'sm' }))}
        >
          View All
        </Link>
      </CardHeader>
      <CardContent>
        {deadlines.length === 0 ? (
          <EmptyState
            icon={CalendarClock}
            title="No upcoming deadlines"
            description="Projects with deadlines in the future will appear here."
          />
        ) : (
          <div className="space-y-4">
            {deadlines.map((project) => {
              const days = differenceInCalendarDays(new Date(project.deadline), new Date());

              return (
                <Link
                  key={project.id}
                  href="/projects"
                  className="flex items-center justify-between border-b pb-4 transition-colors last:border-0 last:pb-0 hover:opacity-80"
                >
                  <div className="flex min-w-0 items-center gap-3">
                    <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-muted">
                      <FolderKanban className="h-4 w-4 text-muted-foreground" />
                    </div>
                    <div className="min-w-0">
                      <p className="truncate text-sm font-medium">{project.name}</p>
                      <p className="truncate text-xs text-muted-foreground">
                        {project.client_name ?? 'No client'}
                      </p>
                    </div>
                  </div>
                  <Badge variant={urgencyVariant(days)} className="ml-2 shrink-0">
                    {deadlineLabel(project.deadline)}
                  </Badge>
                </Link>
              );
            })}
          </div>
        )}
      </CardContent>
    </Card>
  );
}
