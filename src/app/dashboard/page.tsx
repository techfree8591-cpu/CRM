'use client';

import { useEffect } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import { format, isBefore, isToday, parseISO } from 'date-fns';
import {
  Clock,
  FolderKanban,
  Loader2,
  Plus,
  ReceiptText,
  Timer,
  TrendingDown,
  TrendingUp,
  Wallet,
  Megaphone,
} from 'lucide-react';
import { buttonVariants } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { useAuth } from '@/components/providers/auth-provider';
import { DashboardLayout } from '@/components/layout/dashboard-layout';
import { StatsCardSkeleton } from '@/components/ui/loading-skeleton';
import { Skeleton } from '@/components/ui/skeleton';
import { ErrorState } from '@/components/ui/error-state';
import { useDashboard } from '@/hooks/use-dashboard';
import { useTasks } from '@/hooks/use-tasks';
import { useWeightedOutreachPipeline } from '@/hooks/use-outreach';
import { formatCurrency, formatHours, formatTrend } from '@/lib/format';
import { StatCard } from '@/components/dashboard/stat-card';
import { RevenueChart } from '@/components/dashboard/revenue-chart';
import { ProductivityChart } from '@/components/dashboard/productivity-chart';
import { AttentionFeed } from '@/components/dashboard/attention-feed';
import { TodayFocus } from '@/components/dashboard/today-focus';
import { ProjectHealth } from '@/components/dashboard/project-health';
import { AiInsightsWidget } from '@/components/ai/ai-insights-widget';
import { cn } from '@/lib/utils';

export default function DashboardPage() {
  const router = useRouter();
  const { isProfileComplete, isLoading: authLoading, profile } = useAuth();
  const { data, isLoading, isError, error, refetchAll } = useDashboard();
  const { data: tasks = [] } = useTasks();
  const { data: weightedPipeline } = useWeightedOutreachPipeline();

  const currency = profile?.currency || 'USD';
  const firstName = profile?.full_name?.trim().split(' ')[0];

  // Redirect to onboarding if profile is incomplete
  useEffect(() => {
    if (!authLoading && !isProfileComplete) {
      router.push('/onboarding');
    }
  }, [isProfileComplete, authLoading, router]);

  // Tasks due today or overdue (real data, shared cache with the Tasks page)
  const tasksDue = tasks.filter((t) => {
    if (t.status === 'done' || t.status === 'cancelled') return false;
    if (!t.due_date) return false;
    const due = parseISO(t.due_date);
    return isBefore(due, new Date()) || isToday(due);
  });

  // Show loading state while checking profile
  if (authLoading) {
    return (
      <DashboardLayout>
        <div className="flex items-center justify-center py-12">
          <Loader2 className="h-8 w-8 animate-spin text-primary" />
        </div>
      </DashboardLayout>
    );
  }

  // Don't render if profile is incomplete (will redirect)
  if (!isProfileComplete) {
    return null;
  }

  return (
    <DashboardLayout>
      <div className="space-y-4">
        {/* Greeting / context */}
        <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <p className="text-xs font-medium uppercase tracking-wider text-primary num">
              {format(new Date(), 'EEEE, MMMM d')}
            </p>
            <h1 className="mt-1 text-2xl font-bold tracking-tight sm:text-[28px]">
              {firstName ? `Good to see you, ${firstName}` : 'Welcome back'}
            </h1>
            <p className="mt-1 text-sm text-muted-foreground">
              Today at a glance — cash, capacity, and what needs you first.
            </p>
          </div>
          {/* Quick actions */}
          <div className="flex flex-wrap items-center gap-2">
            <Link
              href="/time-tracker"
              className={cn(buttonVariants({ variant: 'outline', size: 'sm' }))}
            >
              <Timer className="mr-2 h-4 w-4" />
              Start Timer
            </Link>
            <Link
              href="/finance"
              className={cn(buttonVariants({ variant: 'outline', size: 'sm' }))}
            >
              <ReceiptText className="mr-2 h-4 w-4" />
              New Invoice
            </Link>
            <Link href="/projects" className={buttonVariants({ variant: 'default', size: 'sm' })}>
              <Plus className="mr-2 h-4 w-4" />
              New Project
            </Link>
          </div>
        </div>

        {isLoading ? (
          /* ---------------- Loading skeleton ---------------- */
          <div className="space-y-4">
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6">
              {Array.from({ length: 6 }).map((_, i) => (
                <StatsCardSkeleton key={i} />
              ))}
            </div>
            <div className="grid gap-4 lg:grid-cols-3">
              <div className="space-y-4 lg:col-span-2">
                <Card className="p-4">
                  <Skeleton className="mb-3 h-4 w-[140px]" />
                  <div className="space-y-3">
                    {Array.from({ length: 5 }).map((_, i) => (
                      <Skeleton key={i} className="h-10 w-full" />
                    ))}
                  </div>
                </Card>
                <div className="grid gap-4 md:grid-cols-2">
                  {Array.from({ length: 2 }).map((_, i) => (
                    <Card key={i} className="p-4">
                      <Skeleton className="mb-3 h-4 w-[120px]" />
                      <Skeleton className="h-[260px] w-full" />
                    </Card>
                  ))}
                </div>
              </div>
              <div className="space-y-4">
                {Array.from({ length: 2 }).map((_, i) => (
                  <Card key={i} className="p-4">
                    <Skeleton className="mb-3 h-4 w-[110px]" />
                    <div className="space-y-3">
                      {Array.from({ length: 4 }).map((_, j) => (
                        <Skeleton key={j} className="h-10 w-full" />
                      ))}
                    </div>
                  </Card>
                ))}
              </div>
            </div>
          </div>
        ) : isError ? (
          /* ---------------- Error state ---------------- */
          <ErrorState
            title="Failed to load dashboard"
            message={
              error?.message || 'Something went wrong while loading your dashboard data.'
            }
            onRetry={refetchAll}
          />
        ) : (
          /* ---------------- Live data ---------------- */
          <>
            {/* KPI strip */}
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6">
              <StatCard
                compact
                title="Revenue (month)"
                value={formatCurrency(data!.revenueThisMonth, currency)}
                description="vs last month"
                icon={TrendingUp}
                trend={
                  data!.revenueThisMonthTrend !== null && data!.revenueThisMonthTrend < 0
                    ? 'down'
                    : 'up'
                }
                trendValue={
                  data!.revenueThisMonthTrend !== null
                    ? formatTrend(data!.revenueThisMonthTrend)
                    : undefined
                }
              />
              <StatCard
                compact
                title="Net profit"
                value={formatCurrency(data!.profitThisMonth, currency)}
                description={
                  data!.revenueThisMonth > 0
                    ? `${Math.round((data!.profitThisMonth / data!.revenueThisMonth) * 100)}% margin`
                    : 'No revenue yet'
                }
                icon={data!.profitThisMonth >= 0 ? Wallet : TrendingDown}
                trend={data!.profitThisMonth >= 0 ? 'up' : 'down'}
                trendValue={data!.profitThisMonth >= 0 ? 'profit' : 'loss'}
              />
              <StatCard
                compact
                title="Active projects"
                value={String(data!.activeProjects)}
                description={`${data!.projectsEndingSoon} ending in 14 days`}
                icon={FolderKanban}
              />
              <StatCard
                compact
                title="Hours this week"
                value={formatHours(data!.hoursThisWeek)}
                description={`${data!.avgHoursPerDay}h avg/day`}
                icon={Clock}
              />
              <StatCard
                compact
                title="Outstanding"
                value={formatCurrency(data!.outstandingTotal, currency)}
                description={`${data!.outstandingCount} unpaid · ${data!.overdueCount} overdue`}
                icon={ReceiptText}
                trend={data!.overdueCount > 0 ? 'down' : 'up'}
                trendValue={data!.overdueCount > 0 ? 'action needed' : 'all clear'}
              />
              <StatCard
                compact
                title="Weighted pipeline"
                value={formatCurrency(Math.round(weightedPipeline?.weightedValue ?? 0), currency)}
                description={`${weightedPipeline?.activeLeadCount ?? 0} active leads · score-weighted`}
                icon={Megaphone}
              />
            </div>

            {/* Command center grid */}
            <div className="grid gap-4 lg:grid-cols-3">
              <div className="space-y-4 lg:col-span-2">
                <AttentionFeed
                  invoices={data!.overdueInvoices}
                  tasks={tasksDue}
                  projects={data!.projectHealth}
                  currency={currency}
                />
                <div className="grid gap-4 md:grid-cols-2">
                  <RevenueChart data={data!.revenueChart} currency={currency} />
                  <ProductivityChart data={data!.productivityChart} />
                </div>
              </div>
              <div className="space-y-4">
                <TodayFocus tasks={tasksDue} />
                <ProjectHealth projects={data!.projectHealth} />
              </div>
            </div>

            <AiInsightsWidget />
          </>
        )}
      </div>
    </DashboardLayout>
  );
}
