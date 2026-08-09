'use client';

import { TrendingUp, TrendingDown, PiggyBank, Clock3, AlertTriangle, Wallet } from 'lucide-react';
import { StatCard } from '@/components/dashboard/stat-card';
import { formatCurrency, formatTrend } from '@/lib/format';
import type { FinanceSummary } from '@/queries/finance';

interface FinanceSummaryCardsProps {
  data: FinanceSummary;
  currency: string;
}

export function FinanceSummaryCards({ data, currency }: FinanceSummaryCardsProps) {
  const profitTrend =
    data.profitThisMonth >= 0
      ? { trend: 'up' as const, value: 'profitable' }
      : { trend: 'down' as const, value: 'negative' };

  return (
    <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6">
      <StatCard
        compact
        title="Revenue (month)"
        value={formatCurrency(data.revenueThisMonth, currency)}
        description="Paid invoices this month"
        icon={TrendingUp}
        trend={profitTrend.trend}
        trendValue={profitTrend.value}
      />
      <StatCard
        compact
        title="Expenses (month)"
        value={formatCurrency(data.expensesThisMonth, currency)}
        description="Costs logged this month"
        icon={TrendingDown}
      />
      <StatCard
        compact
        title="Profit (month)"
        value={formatCurrency(data.profitThisMonth, currency)}
        description={formatTrend(
          data.revenueThisMonth > 0
            ? Math.round((data.profitThisMonth / data.revenueThisMonth) * 100)
            : 0
        )}
        icon={PiggyBank}
        trend={data.profitThisMonth >= 0 ? 'up' : 'down'}
        trendValue={data.profitThisMonth >= 0 ? 'margin' : 'loss'}
      />
      <StatCard
        compact
        title="Outstanding"
        value={formatCurrency(data.outstandingTotal, currency)}
        description={`${data.outstandingCount} unpaid invoice${data.outstandingCount === 1 ? '' : 's'}`}
        icon={Clock3}
      />
      <StatCard
        compact
        title="Overdue"
        value={formatCurrency(data.overdueTotal, currency)}
        description={`${data.overdueCount} past due date`}
        icon={AlertTriangle}
        trend={data.overdueCount > 0 ? 'down' : 'up'}
        trendValue={data.overdueCount > 0 ? 'action needed' : 'all clear'}
      />
      <StatCard
        compact
        title="Collected (all time)"
        value={formatCurrency(data.collected, currency)}
        description={`of ${formatCurrency(data.totalBilled, currency)} billed`}
        icon={Wallet}
      />
    </div>
  );
}
