'use client';

import {
  Briefcase,
  CheckCircle2,
  Clock,
  DollarSign,
  PiggyBank,
  ReceiptText,
  TrendingDown,
} from 'lucide-react';
import { StatCard } from '@/components/dashboard/stat-card';
import { formatCurrency, formatHours, formatTrend } from '@/lib/format';
import type { AnalyticsKpis } from '@/lib/analytics-aggregate';

interface KpiCardsProps {
  kpis: AnalyticsKpis;
  currency: string;
}

function trendPct(current: number, prev: number): { pct: number | null; up: boolean } {
  if (prev === 0) return { pct: null, up: current >= 0 };
  const pct = Math.round(((current - prev) / prev) * 100);
  return { pct, up: pct >= 0 };
}

export function KpiCards({ kpis, currency }: KpiCardsProps) {
  const revenueTrend = trendPct(kpis.revenue, kpis.revenuePrev);
  const expensesTrend = trendPct(kpis.expenses, kpis.expensesPrev);
  const hoursTrend = trendPct(kpis.hoursMinutes, kpis.hoursPrevMinutes);
  const tasksTrend = trendPct(kpis.tasksCompleted, kpis.tasksCompletedPrev);
  const projectsTrend = trendPct(kpis.projectsCreated, kpis.projectsCreatedPrev);

  return (
    <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
      <StatCard
        title="Revenue"
        value={formatCurrency(kpis.revenue, currency)}
        description={
          revenueTrend.pct !== null ? 'vs previous period' : 'No prior-period revenue'
        }
        icon={DollarSign}
        trend={revenueTrend.pct !== null ? (revenueTrend.up ? 'up' : 'down') : undefined}
        trendValue={revenueTrend.pct !== null ? formatTrend(revenueTrend.pct) : undefined}
      />
      <StatCard
        title="Expenses"
        value={formatCurrency(kpis.expenses, currency)}
        description={
          expensesTrend.pct !== null ? 'vs previous period' : 'No prior-period expenses'
        }
        icon={TrendingDown}
        trend={expensesTrend.pct !== null ? (expensesTrend.up ? 'down' : 'up') : undefined}
        trendValue={expensesTrend.pct !== null ? formatTrend(expensesTrend.pct) : undefined}
      />
      <StatCard
        title="Profit"
        value={formatCurrency(kpis.profit, currency)}
        description={`${kpis.expenseRatio != null ? `${Math.round(kpis.expenseRatio)}%` : '—'} of revenue spent on expenses`}
        icon={PiggyBank}
        trend={kpis.profit >= 0 ? 'up' : 'down'}
        trendValue={kpis.profit >= 0 ? 'positive' : 'loss'}
      />
      <StatCard
        title="Hours Tracked"
        value={formatHours(kpis.hoursMinutes)}
        description={
          hoursTrend.pct !== null
            ? `${formatHours(kpis.billableMinutes)} billable`
            : `${formatHours(kpis.billableMinutes)} billable · no prior data`
        }
        icon={Clock}
        trend={hoursTrend.pct !== null ? (hoursTrend.up ? 'up' : 'down') : undefined}
        trendValue={hoursTrend.pct !== null ? formatTrend(hoursTrend.pct) : undefined}
      />
      <StatCard
        title="Tasks Completed"
        value={String(kpis.tasksCompleted)}
        description={
          tasksTrend.pct !== null
            ? `vs previous period · ${kpis.completionRate != null ? `${kpis.completionRate}%` : '—'} completion`
            : `${kpis.completionRate != null ? `${kpis.completionRate}%` : '—'} completion rate`
        }
        icon={CheckCircle2}
        trend={tasksTrend.pct !== null ? (tasksTrend.up ? 'up' : 'down') : undefined}
        trendValue={tasksTrend.pct !== null ? formatTrend(tasksTrend.pct) : undefined}
      />
      <StatCard
        title="Active Projects"
        value={String(kpis.activeProjects)}
        description={`${kpis.projectsCreated} created in period`}
        icon={Briefcase}
        trend={projectsTrend.pct !== null ? (projectsTrend.up ? 'up' : 'down') : undefined}
        trendValue={projectsTrend.pct !== null ? formatTrend(projectsTrend.pct) : undefined}
      />
      <StatCard
        title="Outstanding Invoices"
        value={formatCurrency(kpis.outstandingTotal, currency)}
        description={`${kpis.outstandingCount} unpaid invoice${kpis.outstandingCount === 1 ? '' : 's'} as of today`}
        icon={ReceiptText}
      />
    </div>
  );
}
