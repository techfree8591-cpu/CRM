'use client';

import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { ReceiptText, Tags } from 'lucide-react';
import { AnalyticsChartCard } from '@/components/analytics/analytics-chart-card';
import {
  ChartTooltip,
  DistributionCard,
  MiniStat,
  formatAxis,
  type DistributionItemInput,
} from '@/components/analytics/analytics-utils';
import { formatCurrency } from '@/lib/format';
import type { AnalyticsKpis, BreakdownItem, MonthlyFinancePoint } from '@/lib/analytics-aggregate';

interface ExpenseSectionProps {
  monthly: MonthlyFinancePoint[];
  byCategory: BreakdownItem[];
  kpis: AnalyticsKpis;
  currency: string;
}

export function ExpenseSection({ monthly, byCategory, kpis, currency }: ExpenseSectionProps) {
  const hasExpenses = monthly.some((p) => p.expenses > 0);

  const categoryItems: DistributionItemInput[] = byCategory.map((c) => ({
    key: c.id,
    label: c.name,
    value: c.value,
  }));

  return (
    <div className="space-y-4">
      <h2 className="flex items-center gap-2 text-lg font-semibold">
        <ReceiptText className="h-4 w-4 text-muted-foreground" />
        Expense Analytics
      </h2>

      <div className="grid gap-4 sm:grid-cols-3">
        <MiniStat
          label="Expenses (period)"
          value={formatCurrency(kpis.expenses, currency)}
          hint="All logged expenses in the range"
        />
        <MiniStat
          label="Expense / Revenue"
          value={kpis.expenseRatio != null ? `${Math.round(kpis.expenseRatio)}%` : '—'}
          hint="Share of revenue consumed by expenses"
        />
        <MiniStat
          label="Profit Margin"
          value={kpis.revenue > 0 ? `${Math.round(((kpis.revenue - kpis.expenses) / kpis.revenue) * 100)}%` : '—'}
          hint="(Revenue − Expenses) ÷ Revenue"
        />
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        <AnalyticsChartCard
          title="Monthly Expenses"
          description="Expenses per month in the selected range"
          icon={ReceiptText}
          hasData={hasExpenses}
          emptyTitle="No expenses yet"
          emptyDescription="Log expenses in Finance and your trends will appear here."
        >
          <div className="h-[280px]">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={monthly} margin={{ top: 4, right: 8, left: 0, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" className="stroke-muted" vertical={false} />
                <XAxis dataKey="label" className="text-xs" tickLine={false} axisLine={false} />
                <YAxis
                  className="text-xs"
                  tickLine={false}
                  axisLine={false}
                  tickFormatter={(v: number) => formatAxis(v, 'currency')}
                  width={44}
                />
                <Tooltip
                  content={<ChartTooltip kind="currency" currency={currency} labels={{ expenses: 'Expenses' }} />}
                  cursor={{ fill: 'rgba(128,128,128,0.08)' }}
                />
                <Bar dataKey="expenses" name="Expenses" fill="#f43f5e" radius={[4, 4, 0, 0]} maxBarSize={28} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </AnalyticsChartCard>

        <DistributionCard
          title="Expenses by Category"
          description="Where your money went in the period"
          icon={Tags}
          items={categoryItems}
          kind="currency"
          currency={currency}
          emptyTitle="No expenses yet"
          emptyDescription="Expenses will be grouped by category here."
        />
      </div>
    </div>
  );
}
