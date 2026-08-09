'use client';

import { Bar, BarChart, CartesianGrid, Legend, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { BarChart3, Clock, FolderKanban, Users } from 'lucide-react';
import { AnalyticsChartCard } from '@/components/analytics/analytics-chart-card';
import {
  BreakdownCard,
  ChartTooltip,
  DistributionCard,
  MiniStat,
  formatAxis,
  formatValue,
  type DistributionItemInput,
} from '@/components/analytics/analytics-utils';
import { formatHours } from '@/lib/format';
import type { AnalyticsKpis, BreakdownItem, TimeSeriesPoint } from '@/lib/analytics-aggregate';
import type { BucketGranularity } from '@/lib/analytics-date-range';

interface TimeSectionProps {
  timeSeries: TimeSeriesPoint[];
  timeGranularity: BucketGranularity;
  timeByProject: BreakdownItem[];
  timeByClient: BreakdownItem[];
  kpis: AnalyticsKpis;
  currency: string;
}

const GRANULARITY_LABEL: Record<BucketGranularity, string> = {
  day: 'per day',
  week: 'per week',
  month: 'per month',
};

export function TimeSection({
  timeSeries,
  timeGranularity,
  timeByProject,
  timeByClient,
  kpis,
  currency,
}: TimeSectionProps) {
  const hasTime = kpis.hoursMinutes > 0;

  // Values stay in MINUTES — the 'hours' formatters (formatHours) convert
  // minutes -> "3.5h" for tooltips and axes. Pre-dividing by 60 here would
  // double-convert and render 0.03h for a 2-hour bar.
  const chartData = timeSeries.map((p) => ({
    label: p.label,
    billable: p.billableMinutes,
    nonBillable: p.minutes - p.billableMinutes,
  }));

  const billableSplit: DistributionItemInput[] = [
    { key: 'billable', label: 'Billable', value: kpis.billableMinutes },
    { key: 'non_billable', label: 'Non-billable', value: kpis.nonBillableMinutes },
  ];

  return (
    <div className="space-y-4">
      <h2 className="flex items-center gap-2 text-lg font-semibold">
        <Clock className="h-4 w-4 text-muted-foreground" />
        Time Analytics
      </h2>

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <MiniStat
          label="Hours Tracked"
          value={formatHours(kpis.hoursMinutes)}
          hint="Actual time entries in the range"
        />
        <MiniStat
          label="Billable Hours"
          value={formatHours(kpis.billableMinutes)}
          hint={`${kpis.hoursMinutes > 0 ? Math.round((kpis.billableMinutes / kpis.hoursMinutes) * 100) : 0}% of tracked time`}
        />
        <MiniStat
          label="Non-billable Hours"
          value={formatHours(kpis.nonBillableMinutes)}
          hint="Admin, research, non-client work"
        />
        <MiniStat
          label="Billable Value"
          value={formatValue(kpis.billableValue, 'currency', currency)}
          hint="Billable hours × stored hourly rate"
        />
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        <AnalyticsChartCard
          title="Hours per Bucket"
          description={`Hours logged ${GRANULARITY_LABEL[timeGranularity]} (billable vs non-billable)`}
          icon={BarChart3}
          hasData={hasTime}
          emptyTitle="No time logged yet"
          emptyDescription="Track time against your projects and your hours will show up here."
        >
          <div className="h-[280px]">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={chartData} margin={{ top: 4, right: 8, left: 0, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" className="stroke-muted" vertical={false} />
                <XAxis dataKey="label" className="text-xs" tickLine={false} axisLine={false} />
                <YAxis
                  className="text-xs"
                  tickLine={false}
                  axisLine={false}
                  tickFormatter={(v: number) => formatAxis(v, 'hours')}
                  width={44}
                />
                <Tooltip
                  content={
                    <ChartTooltip
                      kind="hours"
                      currency={currency}
                      labels={{ billable: 'Billable', nonBillable: 'Non-billable' }}
                    />
                  }
                  cursor={{ fill: 'rgba(128,128,128,0.08)' }}
                />
                <Legend wrapperStyle={{ fontSize: 12 }} />
                <Bar dataKey="billable" name="Billable" stackId="h" fill="#6366f1" radius={[0, 0, 0, 0]} maxBarSize={28} />
                <Bar dataKey="nonBillable" name="Non-billable" stackId="h" fill="#cbd5e1" radius={[4, 4, 0, 0]} maxBarSize={28} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </AnalyticsChartCard>

        <DistributionCard
          title="Billable vs Non-billable"
          description="Utilization split of tracked hours"
          icon={Clock}
          items={billableSplit}
          kind="hours"
          currency={currency}
          emptyTitle="No time logged yet"
          emptyDescription="Track time to see your billable utilization here."
        />
      </div>

      <div className="grid gap-4 md:grid-cols-2">
        <BreakdownCard
          title="Hours by Project"
          description="Tracked minutes grouped by project"
          icon={FolderKanban}
          items={timeByProject}
          kind="hours"
          currency={currency}
          emptyTitle="No hours yet"
          emptyDescription="Time entries will be grouped by project here."
        />
        <BreakdownCard
          title="Hours by Client"
          description="Tracked minutes grouped by client"
          icon={Users}
          items={timeByClient}
          kind="hours"
          currency={currency}
          emptyTitle="No hours yet"
          emptyDescription="Time entries will be grouped by client here."
        />
      </div>
    </div>
  );
}
