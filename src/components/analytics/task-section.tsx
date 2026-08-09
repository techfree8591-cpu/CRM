'use client';

import { Bar, BarChart, CartesianGrid, Legend, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { AlarmClockCheck, CheckCircle2, ListChecks, Sparkles } from 'lucide-react';
import { AnalyticsChartCard } from '@/components/analytics/analytics-chart-card';
import {
  ChartTooltip,
  DistributionCard,
  MiniStat,
  formatAxis,
  type DistributionItemInput,
} from '@/components/analytics/analytics-utils';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { EmptyState } from '@/components/ui/empty-state';
import type {
  AnalyticsKpis,
  CountItem,
  ProductivityPoint,
} from '@/lib/analytics-aggregate';

interface TaskSectionProps {
  productivity: ProductivityPoint[];
  tasksByStatus: CountItem[];
  tasksByPriority: CountItem[];
  overdueTaskTitles: string[];
  kpis: AnalyticsKpis;
  currency: string;
}

export function TaskSection({
  productivity,
  tasksByStatus,
  tasksByPriority,
  overdueTaskTitles,
  kpis,
  currency,
}: TaskSectionProps) {
  const hasProductivity = productivity.some((p) => p.completed > 0 || p.created > 0);

  const statusItems: DistributionItemInput[] = tasksByStatus.map((s) => ({
    key: s.key,
    label: s.label,
    value: s.count,
  }));
  const priorityItems: DistributionItemInput[] = tasksByPriority.map((p) => ({
    key: p.key,
    label: p.label,
    value: p.count,
  }));

  return (
    <div className="space-y-4">
      <h2 className="flex items-center gap-2 text-lg font-semibold">
        <ListChecks className="h-4 w-4 text-muted-foreground" />
        Task Analytics
      </h2>

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <MiniStat
          label="Tasks Completed"
          value={String(kpis.tasksCompleted)}
          hint="Completed within the range"
        />
        <MiniStat
          label="Tasks Created"
          value={String(kpis.tasksCreated)}
          hint="Created within the range"
        />
        <MiniStat
          label="Completion Rate"
          value={kpis.completionRate != null ? `${kpis.completionRate}%` : '—'}
          hint="Completed ÷ created in the period"
        />
        <MiniStat
          label="Overdue Tasks"
          value={String(kpis.overdueTasks)}
          hint="Past due date and still open"
        />
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        <AnalyticsChartCard
          title="Weekly Productivity"
          description="Tasks created vs completed per week"
          icon={CheckCircle2}
          hasData={hasProductivity}
          emptyTitle="No task activity yet"
          emptyDescription="Create and complete tasks and your weekly trend will appear here."
        >
          <div className="h-[280px]">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={productivity} margin={{ top: 4, right: 8, left: 0, bottom: 0 }} barGap={4}>
                <CartesianGrid strokeDasharray="3 3" className="stroke-muted" vertical={false} />
                <XAxis dataKey="label" className="text-xs" tickLine={false} axisLine={false} />
                <YAxis
                  className="text-xs"
                  tickLine={false}
                  axisLine={false}
                  tickFormatter={(v: number) => formatAxis(v, 'number')}
                  width={30}
                />
                <Tooltip
                  content={
                    <ChartTooltip
                      kind="number"
                      currency={currency}
                      labels={{ created: 'Created', completed: 'Completed' }}
                    />
                  }
                  cursor={{ fill: 'rgba(128,128,128,0.08)' }}
                />
                <Legend wrapperStyle={{ fontSize: 12 }} />
                <Bar dataKey="created" name="Created" fill="#8b5cf6" radius={[4, 4, 0, 0]} maxBarSize={24} />
                <Bar dataKey="completed" name="Completed" fill="#10b981" radius={[4, 4, 0, 0]} maxBarSize={24} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </AnalyticsChartCard>

        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-base">
              <AlarmClockCheck className="h-4 w-4 text-muted-foreground" />
              Overdue Tasks
            </CardTitle>
            <CardDescription>Open tasks past their due date (current state)</CardDescription>
          </CardHeader>
          <CardContent>
            {overdueTaskTitles.length === 0 ? (
              <EmptyState
                icon={Sparkles}
                title="No overdue tasks"
                description="Nothing is past due right now. Keep it that way!"
                className="py-10"
              />
            ) : (
              <ul className="space-y-2">
                {overdueTaskTitles.map((title, i) => (
                  <li
                    key={`${title}-${i}`}
                    className="flex items-center gap-2 rounded-lg border px-3 py-2 text-sm"
                  >
                    <span className="h-2 w-2 shrink-0 rounded-full bg-destructive" />
                    <span className="truncate font-medium">{title}</span>
                  </li>
                ))}
              </ul>
            )}
          </CardContent>
        </Card>
      </div>

      <div className="grid gap-4 md:grid-cols-2">
        <DistributionCard
          title="Tasks by Status"
          description="All tasks grouped by current status"
          icon={ListChecks}
          items={statusItems}
          kind="number"
          currency={currency}
          emptyTitle="No tasks yet"
          emptyDescription="Create tasks and they will be grouped by status here."
        />
        <DistributionCard
          title="Tasks by Priority"
          description="All tasks grouped by priority level"
          icon={Sparkles}
          items={priorityItems}
          kind="number"
          currency={currency}
          emptyTitle="No tasks yet"
          emptyDescription="Tasks will be grouped by priority here."
        />
      </div>
    </div>
  );
}
