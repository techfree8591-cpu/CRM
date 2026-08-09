'use client';

import { useRouter } from 'next/navigation';
import { Bar, BarChart, CartesianGrid, Legend, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { Building2, FolderKanban, TrendingUp } from 'lucide-react';
import { AnalyticsChartCard } from '@/components/analytics/analytics-chart-card';
import { BreakdownCard, ChartTooltip, formatAxis } from '@/components/analytics/analytics-utils';
import type { BreakdownItem, MonthlyFinancePoint } from '@/lib/analytics-aggregate';

interface RevenueSectionProps {
  monthly: MonthlyFinancePoint[];
  byClient: BreakdownItem[];
  byProject: BreakdownItem[];
  currency: string;
}

export function RevenueSection({ monthly, byClient, byProject, currency }: RevenueSectionProps) {
  const router = useRouter();
  const hasFinance = monthly.some((p) => p.revenue > 0 || p.expenses > 0);

  return (
    <div className="space-y-4">
      <h2 className="flex items-center gap-2 text-lg font-semibold">
        <TrendingUp className="h-4 w-4 text-muted-foreground" />
        Revenue Analytics
      </h2>

      <AnalyticsChartCard
        title="Monthly Revenue, Expenses & Profit"
        description="Paid invoices (revenue) vs logged expenses per month"
        icon={TrendingUp}
        hasData={hasFinance}
        emptyTitle="No revenue data yet"
        emptyDescription="Create your first paid invoice to start tracking revenue."
        emptyAction={{ label: 'Create Invoice', onClick: () => router.push('/finance') }}
      >
        <div className="h-[300px]">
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
                content={<ChartTooltip kind="currency" currency={currency} />}
                cursor={{ fill: 'rgba(128,128,128,0.08)' }}
              />
              <Legend wrapperStyle={{ fontSize: 12 }} />
              <Bar dataKey="revenue" name="Revenue" fill="#6366f1" radius={[4, 4, 0, 0]} maxBarSize={28} />
              <Bar dataKey="expenses" name="Expenses" fill="#f43f5e" radius={[4, 4, 0, 0]} maxBarSize={28} />
              <Bar dataKey="profit" name="Profit" fill="#10b981" radius={[4, 4, 0, 0]} maxBarSize={28} />
            </BarChart>
          </ResponsiveContainer>
        </div>
      </AnalyticsChartCard>

      <div className="grid gap-4 md:grid-cols-2">
        <BreakdownCard
          title="Revenue by Client"
          description="Paid invoices grouped by client"
          icon={Building2}
          items={byClient}
          kind="currency"
          currency={currency}
          emptyTitle="No revenue yet"
          emptyDescription="Paid invoices will be grouped here."
        />
        <BreakdownCard
          title="Revenue by Project"
          description="Paid invoices grouped by project"
          icon={FolderKanban}
          items={byProject}
          kind="currency"
          currency={currency}
          emptyTitle="No revenue yet"
          emptyDescription="Paid invoices will be grouped here."
        />
      </div>
    </div>
  );
}
