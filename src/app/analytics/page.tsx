'use client';

import { BarChart3, Megaphone } from 'lucide-react';
import { DashboardLayout } from '@/components/layout/dashboard-layout';
import { Card } from '@/components/ui/card';
import { Skeleton } from '@/components/ui/skeleton';
import { ErrorState } from '@/components/ui/error-state';
import { PageHeader } from '@/components/ui/page-header';
import { DateRangeSelector } from '@/components/analytics/date-range-selector';
import { KpiCards } from '@/components/analytics/kpi-cards';
import { RevenueSection } from '@/components/analytics/revenue-section';
import { ExpenseSection } from '@/components/analytics/expense-section';
import { TimeSection } from '@/components/analytics/time-section';
import { TaskSection } from '@/components/analytics/task-section';
import { ProjectSection } from '@/components/analytics/project-section';
import { ClientSection } from '@/components/analytics/client-section';
import { useAnalytics } from '@/hooks/use-analytics';
import { useWeightedOutreachPipeline } from '@/hooks/use-outreach';
import { formatCurrency } from '@/lib/format';

export default function AnalyticsPage() {
  const { data, rangeLabel, currency, isLoading, isError, error, refetchAll } = useAnalytics();
  const { data: weightedPipeline } = useWeightedOutreachPipeline();

  return (
    <DashboardLayout>
      <div className="space-y-4">
        {/* Page Header */}
        <PageHeader
          title="Analytics"
          description="Your business at a glance — revenue, time, tasks, projects, and clients. Paid invoices count as revenue; profit is paid revenue minus expenses."
          icon={<BarChart3 className="h-6 w-6" />}
          actions={<DateRangeSelector rangeLabel={rangeLabel} />}
        />

        {isLoading ? (
          /* ---------------- Loading skeleton ---------------- */
          <div className="space-y-4">
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
              {Array.from({ length: 7 }).map((_, i) => (
                <Skeleton key={i} className="h-[110px] w-full" />
              ))}
            </div>
            {Array.from({ length: 3 }).map((_, i) => (
              <Skeleton key={i} className="h-[320px] w-full" />
            ))}
          </div>
        ) : isError ? (
          /* ---------------- Error state ---------------- */
          <ErrorState
            title="Failed to load analytics"
            message={error?.message || 'Something went wrong while loading your analytics.'}
            onRetry={refetchAll}
          />
        ) : (
          /* ---------------- Live data ---------------- */
          <>
            <KpiCards kpis={data!.kpis} currency={currency} />

            <Card className="flex flex-wrap items-center gap-4 p-4">
              <Megaphone className="h-5 w-5 shrink-0 text-muted-foreground" />
              <div className="min-w-0 flex-1">
                <p className="text-sm font-semibold">Weighted outreach pipeline</p>
                <p className="text-xs text-muted-foreground">
                  Score-weighted deal value across {weightedPipeline?.activeLeadCount ?? 0} active
                  leads — incoming pipeline next to earned revenue. Gross:{' '}
                  <span className="num">
                    {formatCurrency(Math.round(weightedPipeline?.grossValue ?? 0), currency)}
                  </span>
                </p>
              </div>
              <p className="num text-xl font-semibold leading-none">
                {formatCurrency(Math.round(weightedPipeline?.weightedValue ?? 0), currency)}
              </p>
            </Card>

            <RevenueSection
              monthly={data!.monthly}
              byClient={data!.revenueByClient}
              byProject={data!.revenueByProject}
              currency={currency}
            />

            <ExpenseSection
              monthly={data!.monthly}
              byCategory={data!.expensesByCategory}
              kpis={data!.kpis}
              currency={currency}
            />

            <TimeSection
              timeSeries={data!.timeSeries}
              timeGranularity={data!.timeGranularity}
              timeByProject={data!.timeByProject}
              timeByClient={data!.timeByClient}
              kpis={data!.kpis}
              currency={currency}
            />

            <TaskSection
              productivity={data!.productivity}
              tasksByStatus={data!.tasksByStatus}
              tasksByPriority={data!.tasksByPriority}
              overdueTaskTitles={data!.overdueTaskTitles}
              kpis={data!.kpis}
              currency={currency}
            />

            <ProjectSection
              projectsByStatus={data!.projectsByStatus}
              projects={data!.projects}
              kpis={data!.kpis}
              currency={currency}
            />

            <ClientSection clients={data!.clients} currency={currency} />

            <p className="border-t pt-4 text-xs text-muted-foreground">
              Revenue is counted from <span className="font-medium">paid invoices</span> only,
              matching Finance. Date ranges follow your profile timezone — set it in Settings.
            </p>
          </>
        )}
      </div>
    </DashboardLayout>
  );
}
