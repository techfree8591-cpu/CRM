'use client';

import Link from 'next/link';
import { differenceInCalendarDays, format, parseISO } from 'date-fns';
import { ArrowUpRight, FolderKanban } from 'lucide-react';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { EmptyState } from '@/components/ui/empty-state';
import { cn } from '@/lib/utils';
import type { DashboardProject, ProjectHealthLevel } from '@/queries/dashboard';

const healthConfig: Record<
  ProjectHealthLevel,
  { label: string; badge: string; bar: string; dot: string }
> = {
  on_track: {
    label: 'On track',
    badge: 'bg-emerald-500/10 text-emerald-500',
    bar: 'bg-emerald-500',
    dot: 'bg-emerald-500',
  },
  watch: {
    label: 'Watch',
    badge: 'bg-amber-500/10 text-amber-500',
    bar: 'bg-amber-500',
    dot: 'bg-amber-500',
  },
  at_risk: {
    label: 'At risk',
    badge: 'bg-orange-500/10 text-orange-500',
    bar: 'bg-orange-500',
    dot: 'bg-orange-500',
  },
  overdue: {
    label: 'Overdue',
    badge: 'bg-destructive/10 text-destructive',
    bar: 'bg-destructive',
    dot: 'bg-destructive',
  },
};

function deadlineLabel(deadline: string | null): string {
  if (!deadline) return 'No deadline';
  const days = differenceInCalendarDays(parseISO(deadline), new Date());
  if (days < 0) return `${Math.abs(days)}d overdue`;
  if (days === 0) return 'Due today';
  if (days === 1) return 'Due tomorrow';
  return `Due ${format(parseISO(deadline), 'MMM d')}`;
}

interface ProjectHealthProps {
  projects: DashboardProject[];
}

export function ProjectHealth({ projects }: ProjectHealthProps) {
  const visible = projects.slice(0, 5);

  return (
    <Card>
      <CardHeader className="flex flex-row items-start justify-between gap-3 space-y-0">
        <div className="space-y-1">
          <CardTitle className="text-sm">Project health</CardTitle>
          <CardDescription className="text-xs">
            Deadline progress vs. actual completion.
          </CardDescription>
        </div>
        <Link
          href="/projects"
          className="inline-flex items-center gap-1 text-xs font-medium text-muted-foreground transition-colors hover:text-foreground"
        >
          View all
          <ArrowUpRight className="h-3 w-3" />
        </Link>
      </CardHeader>
      <CardContent className="pt-0">
        {visible.length === 0 ? (
          <EmptyState
            compact
            icon={FolderKanban}
            title="No active projects"
            description="Create a project to start tracking health against its deadline."
          />
        ) : (
          <div className="space-y-3">
            {visible.map((project) => {
              const config = healthConfig[project.health];
              return (
                <Link key={project.id} href="/projects" className="group block space-y-1.5">
                  <div className="flex items-center justify-between gap-3">
                    <div className="flex min-w-0 items-center gap-2">
                      <span className={cn('h-1.5 w-1.5 shrink-0 rounded-full', config.dot)} />
                      <span className="truncate text-[13px] font-medium">{project.name}</span>
                    </div>
                    <span
                      className={cn(
                        'shrink-0 rounded-full px-1.5 py-0.5 text-[10px] font-semibold',
                        config.badge
                      )}
                    >
                      {config.label}
                    </span>
                  </div>
                  <div className="flex items-center gap-2">
                    <div className="relative h-1 flex-1 overflow-hidden rounded-full bg-surface-3">
                      <div
                        className={cn('h-full rounded-full transition-all', config.bar)}
                        style={{ width: `${Math.min(100, Math.max(2, project.progress))}%` }}
                      />
                    </div>
                    <span className="w-8 shrink-0 text-right text-[11px] tabular-nums text-muted-foreground num">
                      {Math.round(project.progress)}%
                    </span>
                  </div>
                  <div className="flex items-center justify-between text-[11px] text-muted-foreground">
                    <span className="truncate">{project.client_name ?? 'No client'}</span>
                    <span className="shrink-0 num">{deadlineLabel(project.deadline)}</span>
                  </div>
                </Link>
              );
            })}
          </div>
        )}
      </CardContent>
    </Card>
  );
}
