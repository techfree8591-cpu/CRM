'use client';

import Link from 'next/link';
import { differenceInCalendarDays, format, parseISO } from 'date-fns';
import {
  AlertTriangle,
  ArrowUpRight,
  CheckCircle2,
  Clock3,
  FolderKanban,
  ReceiptText,
  type LucideIcon,
} from 'lucide-react';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { EmptyState } from '@/components/ui/empty-state';
import { cn } from '@/lib/utils';
import { formatCurrency } from '@/lib/format';
import type { DashboardProject, OutstandingInvoice } from '@/queries/dashboard';
import type { TaskListItem } from '@/types/database';

type Severity = 'critical' | 'warning' | 'info';

export interface AttentionItem {
  id: string;
  severity: Severity;
  icon: LucideIcon;
  title: string;
  detail: string;
  meta?: string;
  href: string;
}

const severityRank: Record<Severity, number> = {
  critical: 0,
  warning: 1,
  info: 2,
};

const severityIconClass: Record<Severity, string> = {
  critical: 'bg-destructive/10 text-destructive',
  warning: 'bg-amber-500/10 text-amber-500',
  info: 'bg-primary/10 text-primary',
};

export function buildAttentionItems({
  invoices,
  tasks,
  projects,
  currency,
}: {
  invoices: OutstandingInvoice[];
  tasks: TaskListItem[];
  projects: DashboardProject[];
  currency: string;
}): AttentionItem[] {
  const today = new Date();
  const items: AttentionItem[] = [];

  for (const invoice of invoices) {
    const daysLate = differenceInCalendarDays(today, parseISO(invoice.due_date));
    items.push({
      id: `invoice-${invoice.id}`,
      severity: daysLate >= 7 ? 'critical' : 'warning',
      icon: ReceiptText,
      title: `${invoice.invoice_number} is overdue`,
      detail: `${invoice.client_name ?? 'No client'} · due ${format(parseISO(invoice.due_date), 'MMM d')}`,
      meta: formatCurrency(invoice.total, currency),
      href: '/finance',
    });
  }

  for (const task of tasks) {
    if (!task.due_date) continue;
    const daysOverdue = differenceInCalendarDays(today, parseISO(task.due_date));
    let detail = task.project?.name ?? 'No project';
    if (daysOverdue > 0) detail += ` · ${daysOverdue}d overdue`;
    else detail += ' · due today';

    items.push({
      id: `task-${task.id}`,
      severity: daysOverdue >= 3 ? 'critical' : 'warning',
      icon: Clock3,
      title: task.title,
      detail,
      meta: daysOverdue > 0 ? `+${daysOverdue}d` : 'Today',
      href: '/tasks',
    });
  }

  for (const project of projects) {
    if (project.health === 'on_track') continue;
    items.push({
      id: `project-${project.id}`,
      severity: project.health === 'overdue' ? 'critical' : project.health === 'at_risk' ? 'warning' : 'info',
      icon: project.health === 'overdue' ? AlertTriangle : FolderKanban,
      title:
        project.health === 'overdue'
          ? `${project.name} is past its deadline`
          : project.health === 'at_risk'
            ? `${project.name} is falling behind`
            : `${project.name} needs a nudge`,
      detail: `${project.client_name ?? 'No client'} · ${Math.round(project.progress)}% complete`,
      meta: project.deadline ? format(parseISO(project.deadline), 'MMM d') : 'No date',
      href: '/projects',
    });
  }

  return items.sort(
    (a, b) => severityRank[a.severity] - severityRank[b.severity] || a.title.localeCompare(b.title)
  );
}

interface AttentionFeedProps {
  invoices: OutstandingInvoice[];
  tasks: TaskListItem[];
  projects: DashboardProject[];
  currency: string;
}

export function AttentionFeed({ invoices, tasks, projects, currency }: AttentionFeedProps) {
  const items = buildAttentionItems({ invoices, tasks, projects, currency });

  return (
    <Card>
      <CardHeader className="flex flex-row items-start justify-between gap-3 space-y-0">
        <div className="space-y-1">
          <CardTitle className="flex items-center gap-2 text-sm">
            Attention needed
            {items.length > 0 && (
              <span className="inline-flex h-5 min-w-5 items-center justify-center rounded-full bg-destructive/10 px-1.5 text-[11px] font-semibold text-destructive num">
                {items.length}
              </span>
            )}
          </CardTitle>
          <CardDescription className="text-xs">
            Ranked by impact — clear these before anything else.
          </CardDescription>
        </div>
        <Link
          href="/tasks"
          className="inline-flex items-center gap-1 text-xs font-medium text-muted-foreground transition-colors hover:text-foreground"
        >
          Everything
          <ArrowUpRight className="h-3 w-3" />
        </Link>
      </CardHeader>
      <CardContent className="pt-0">
        {items.length === 0 ? (
          <EmptyState
            compact
            icon={CheckCircle2}
            title="You're all caught up"
            description="No overdue invoices, blocked tasks, or at-risk projects."
          />
        ) : (
          <div className="-mx-2 divide-y divide-border/60">
            {items.slice(0, 7).map((item) => (
              <Link
                key={item.id}
                href={item.href}
                className="group flex items-start gap-3 px-2 py-2.5 transition-colors first:pt-1 last:pb-1 hover:bg-surface-2/50"
              >
                <span
                  className={cn(
                    'mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-md',
                    severityIconClass[item.severity]
                  )}
                >
                  <item.icon className="h-3.5 w-3.5" strokeWidth={1.9} />
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-[13px] font-medium leading-5 text-foreground">
                    {item.title}
                  </span>
                  <span className="block truncate text-xs text-muted-foreground">
                    {item.detail}
                  </span>
                </span>
                {item.meta && (
                  <span className="mt-0.5 shrink-0 text-xs font-medium text-muted-foreground num">
                    {item.meta}
                  </span>
                )}
              </Link>
            ))}
            {items.length > 7 && (
              <p className="px-2 pt-2 text-xs text-muted-foreground num">
                +{items.length - 7} more item{items.length - 7 === 1 ? '' : 's'}
              </p>
            )}
          </div>
        )}
      </CardContent>
    </Card>
  );
}
