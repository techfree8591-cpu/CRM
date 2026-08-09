'use client';

import { useEffect } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import { format, isBefore, isToday, parseISO } from 'date-fns';
import {
  Clock,
  DollarSign,
  FolderKanban,
  ListChecks,
  Loader2,
  Plus,
  ReceiptText,
  Timer,
  Users,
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
import { formatCurrency, formatHours, formatTrend } from '@/lib/format';
import { StatCard } from '@/components/dashboard/stat-card';
import { RevenueChart } from '@/components/dashboard/revenue-chart';
import { ProductivityChart } from '@/components/dashboard/productivity-chart';
import { RecentActivity } from '@/components/dashboard/recent-activity';
import { UpcomingDeadlines } from '@/components/dashboard/upcoming-deadlines';
import { AiInsightsWidget } from '@/components/ai/ai-insights-widget';
import { cn } from '@/lib/utils';

export default function DashboardPage() {
  const router = useRouter();
  const { isProfileComplete, isLoading: authLoading, profile } = useAuth();
  const { data, isLoading, isError, error, refetchAll } = useDashboard();
  const { data: tasks = [] } = useTasks();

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
      <div className="space-y-6">
        {/* Greeting / context */}
        <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <p className="text-sm font-medium text-primary">
              {format(new Date(), 'EEEE, MMMM d')}
            </p>
            <h1 className="mt-1 text-2xl font-bold tracking-tight sm:text-3xl">
              {firstName ? `Good to see you, ${firstName}` : 'Welcome back'}
            </h1>
            <p className="mt-1 text-muted-foreground">
              Here&apos;s what&apos;s happening across your business today.
            </p>
          </div>
          {/* Quick actions */}
          <div className="flex flex-wrap items-center gap-2">
            <Link
              href="/time-tracker"
              className={cn(buttonVariants({ variant: 'outline', size: 'default' }))}
            >
              <Timer className="mr-2 h-4 w-4" />
              Start Timer
            </Link>
            <Link
              href="/finance"
              className={cn(buttonVariants({ variant: 'outline', size: 'default' }))}
            >
              <ReceiptText className="mr-2 h-4 w-4" />
              New Invoice
            </Link>
            <Link href="/projects" className={buttonVariants({ variant: 'default', size: 'default' })}>
              <Plus className="mr-2 h-4 w-4" />
              New Project
            </Link>
          </div>
        </div>

        {isLoading ? (
          /* ---------------- Loading skeleton ---------------- */
          <div className="space-y-6">
            <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
              {Array.from({ length: 6 }).map((_, i) => (
                <StatsCardSkeleton key={i} />
              ))}
            </div>
            <div className="grid gap-6 lg:grid-cols-2">
              {Array.from({ length: 2 }).map((_, i) => (
                <Card key={i} className="p-6">
                  <Skeleton className="mb-3 h-4 w-[160px]" />
                  <Skeleton className="mb-4 h-3 w-[220px]" />
                  <Skeleton className="h-[260px] w-full" />
                </Card>
              ))}
            </div>
            <div className="grid gap-6 lg:grid-cols-2">
              {Array.from({ length: 2 }).map((_, i) => (
                <Card key={i} className="p-6">
                  <Skeleton className="mb-3 h-4 w-[140px]" />
                  <Skeleton className="mb-4 h-3 w-[200px]" />
                  <div className="space-y-3">
                    {Array.from({ length: 4 }).map((_, j) => (
                      <Skeleton key={j} className="h-9 w-full" />
                    ))}
                  </div>
                </Card>
              ))}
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
            {/* KPI Grid */}
            <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
              <StatCard
                title="Revenue This Month"
                value={formatCurrency(data!.revenueThisMonth, currency)}
                description={
                  data!.revenueThisMonthTrend !== null
                    ? 'vs last month'
                    : 'No revenue last month'
                }
                icon={DollarSign}
                trend={data!.revenueThisMonthTrend !== null && data!.revenueThisMonthTrend < 0 ? 'down' : 'up'}
                trendValue={
                  data!.revenueThisMonthTrend !== null
                    ? formatTrend(data!.revenueThisMonthTrend)
                    : undefined
                }
              />
              <StatCard
                title="Active Projects"
                value={String(data!.activeProjects)}
                description={`${data!.projectsEndingSoon} ending soon`}
                icon={FolderKanban}
              />
              <StatCard
                title="Active Clients"
                value={String(data!.activeClients)}
                description={
                  data!.clientsCreatedThisMonth > 0
                    ? 'new clients this month'
                    : 'No new clients this month'
                }
                icon={Users}
                trend={data!.clientsCreatedThisMonth > 0 ? 'up' : undefined}
                trendValue={
                  data!.clientsCreatedThisMonth > 0
                    ? `+${data!.clientsCreatedThisMonth}`
                    : undefined
                }
              />
              <StatCard
                title="Hours This Week"
                value={formatHours(data!.hoursThisWeek)}
                description={`${data!.avgHoursPerDay}h avg/day`}
                icon={Clock}
              />
              <StatCard
                title="Outstanding Invoices"
                value={formatCurrency(data!.outstandingTotal, currency)}
                description={`${data!.outstandingCount} invoice${data!.outstandingCount === 1 ? '' : 's'} unpaid`}
                icon={ReceiptText}
              />
              <StatCard
                title="Tasks Due Today"
                value={String(tasksDue.length)}
                description="Due today or overdue"
                icon={ListChecks}
                trend={tasksDue.length > 0 ? 'down' : 'up'}
                trendValue={tasksDue.length > 0 ? 'needs attention' : 'all clear'}
              />
            </div>

            {/* AI Insights Widget */}
            <AiInsightsWidget />

            {/* Charts Row */}
            <div className="grid gap-6 lg:grid-cols-2">
              <RevenueChart data={data!.revenueChart} currency={currency} />
              <ProductivityChart data={data!.productivityChart} />
            </div>

            {/* Bottom Row */}
            <div className="grid gap-6 lg:grid-cols-2">
              <RecentActivity activities={data!.recentActivity} />
              <UpcomingDeadlines deadlines={data!.upcomingDeadlines} />
            </div>
          </>
        )}
      </div>
    </DashboardLayout>
  );
}
