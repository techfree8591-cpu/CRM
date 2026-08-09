'use client';

import { FolderKanban, Gauge, TrendingUp } from 'lucide-react';
import { DistributionCard, MiniStat, type DistributionItemInput } from '@/components/analytics/analytics-utils';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { EmptyState } from '@/components/ui/empty-state';
import { Badge } from '@/components/ui/badge';
import { projectStatusConfig } from '@/components/projects/project-status-config';
import { formatCurrencyPrecise, formatHours } from '@/lib/format';
import { cn } from '@/lib/utils';
import type { AnalyticsKpis, CountItem, ProjectAnalyticsRow } from '@/lib/analytics-aggregate';

interface ProjectSectionProps {
  projectsByStatus: CountItem[];
  projects: ProjectAnalyticsRow[];
  kpis: AnalyticsKpis;
  currency: string;
}

function statusVariant(status: string) {
  const config = projectStatusConfig[status as keyof typeof projectStatusConfig];
  return config ?? { label: status, variant: 'secondary' as const, icon: FolderKanban, color: '' };
}

export function ProjectSection({ projectsByStatus, projects, kpis, currency }: ProjectSectionProps) {
  const hasProjects = projects.length > 0;
  const hasProfitData = projects.some((p) => p.revenue > 0 || p.expenses > 0);

  const statusItems: DistributionItemInput[] = projectsByStatus.map((s) => ({
    key: s.key,
    label: s.label,
    value: s.count,
  }));

  const profitableCount = projects.filter((p) => p.revenue > 0 && p.profit > 0).length;
  const revenueProjects = projects.filter((p) => p.revenue > 0).length;

  return (
    <div className="space-y-4">
      <h2 className="flex items-center gap-2 text-lg font-semibold">
        <FolderKanban className="h-4 w-4 text-muted-foreground" />
        Project Analytics
      </h2>

      <div className="grid gap-4 sm:grid-cols-3">
        <MiniStat
          label="Active Projects"
          value={String(kpis.activeProjects)}
          hint={`${kpis.projectsCreated} created in the period`}
        />
        <MiniStat
          label="Profitable Projects"
          value={revenueProjects > 0 ? String(profitableCount) : '—'}
          hint={revenueProjects > 0 ? `of ${revenueProjects} with revenue` : 'No project revenue yet'}
        />
        <MiniStat
          label="Project Revenue"
          value={formatCurrencyPrecise(
            projects.reduce((s, p) => s + p.revenue, 0),
            currency
          )}
          hint="Paid invoices linked to projects"
        />
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        <DistributionCard
          title="Projects by Status"
          description="All projects grouped by current status"
          icon={FolderKanban}
          items={statusItems}
          kind="number"
          currency={currency}
          emptyTitle="No projects yet"
          emptyDescription="Create projects and they will be grouped by status here."
        />

        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-base">
              <Gauge className="h-4 w-4 text-muted-foreground" />
              Project Progress
            </CardTitle>
            <CardDescription>Current progress of every project</CardDescription>
          </CardHeader>
          <CardContent>
            {!hasProjects ? (
              <EmptyState
                icon={Gauge}
                title="No projects yet"
                description="Project progress will appear here once you create projects."
                className="py-10"
              />
            ) : (
              <div className="space-y-3">
                {projects.slice(0, 8).map((p) => {
                  const config = statusVariant(p.status);
                  return (
                    <div key={p.id} className="space-y-1.5">
                      <div className="flex items-center justify-between gap-2">
                        <span className="min-w-0 truncate text-sm font-medium">{p.name}</span>
                        <Badge variant={config.variant} className="shrink-0">
                          {config.label}
                        </Badge>
                      </div>
                      <div className="flex items-center gap-3">
                        <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-muted">
                          <div
                            className="h-full rounded-full bg-primary/70 transition-all"
                            style={{ width: `${Math.min(100, Math.max(0, p.progress))}%` }}
                          />
                        </div>
                        <span className="w-9 shrink-0 text-right text-xs tabular-nums text-muted-foreground">
                          {p.progress}%
                        </span>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </CardContent>
        </Card>
      </div>

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-base">
            <TrendingUp className="h-4 w-4 text-muted-foreground" />
            Project Profitability
          </CardTitle>
          <CardDescription>
            Hours, paid-invoice revenue, expenses, and profit per project (period)
          </CardDescription>
        </CardHeader>
        <CardContent>
          {!hasProfitData ? (
            <EmptyState
              icon={TrendingUp}
              title="No project finances yet"
              description="Revenue and expenses will be attributed to projects here once they exist."
              className="py-10"
            />
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b text-left text-xs uppercase tracking-wide text-muted-foreground">
                    <th className="py-2 pr-4 font-medium">Project</th>
                    <th className="py-2 pr-4 text-right font-medium">Hours</th>
                    <th className="py-2 pr-4 text-right font-medium">Revenue</th>
                    <th className="py-2 pr-4 text-right font-medium">Expenses</th>
                    <th className="py-2 text-right font-medium">Profit</th>
                  </tr>
                </thead>
                <tbody>
                  {projects
                    .filter((p) => p.revenue > 0 || p.expenses > 0 || p.hoursMinutes > 0)
                    .map((p) => (
                      <tr key={p.id} className="border-b last:border-0">
                        <td className="max-w-[220px] truncate py-2.5 pr-4 font-medium">{p.name}</td>
                        <td className="py-2.5 pr-4 text-right tabular-nums text-muted-foreground">
                          {formatHours(p.hoursMinutes)}
                        </td>
                        <td className="py-2.5 pr-4 text-right tabular-nums">
                          {formatCurrencyPrecise(p.revenue, currency)}
                        </td>
                        <td className="py-2.5 pr-4 text-right tabular-nums">
                          {formatCurrencyPrecise(p.expenses, currency)}
                        </td>
                        <td
                          className={cn(
                            'py-2.5 text-right font-medium tabular-nums',
                            p.profit > 0 ? 'text-emerald-600' : p.profit < 0 ? 'text-red-600' : 'text-muted-foreground'
                          )}
                        >
                          {formatCurrencyPrecise(p.profit, currency)}
                        </td>
                      </tr>
                    ))}
                </tbody>
              </table>
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
