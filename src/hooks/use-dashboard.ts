'use client';

import { useQueries } from '@tanstack/react-query';
import {
  eachDayOfInterval,
  format,
  isBefore,
  isSameMonth,
  parseISO,
  startOfDay,
  startOfMonth,
  startOfWeek,
  startOfYear,
  subMonths,
} from 'date-fns';
import {
  fetchCompletedTasksThisWeek,
  fetchDashboardClientCounts,
  fetchDashboardProjectCounts,
  fetchDashboardProjectHealth,
  fetchExpenses,
  fetchOutstandingInvoices,
  fetchPaidInvoices,
  fetchRecentActivity,
  fetchTimeEntriesThisWeek,
  fetchUpcomingDeadlines,
  type DashboardProject,
  type OutstandingInvoice,
  type RecentActivityItem,
  type UpcomingDeadline,
} from '@/queries/dashboard';

// Cache keys — invalidated by client/project mutations so the
// dashboard always reflects the latest state.
export const dashboardKeys = {
  all: ['dashboard'] as const,
};

export interface RevenueChartPoint {
  month: string; // e.g. "Mar"
  revenue: number;
  expenses: number;
  profit: number;
}

export interface ProductivityChartPoint {
  day: string; // e.g. "Mon"
  hours: number;
  tasks: number;
}

export interface DashboardData {
  revenueThisMonth: number;
  revenueThisMonthTrend: number | null; // % vs previous month; null when no baseline
  revenueThisYear: number;
  expensesThisMonth: number;
  profitThisMonth: number;
  activeClients: number;
  clientsCreatedThisMonth: number;
  activeProjects: number;
  projectsEndingSoon: number;
  hoursThisWeek: number;
  avgHoursPerDay: number;
  outstandingTotal: number;
  outstandingCount: number;
  overdueTotal: number;
  overdueCount: number;
  overdueInvoices: OutstandingInvoice[];
  projectHealth: DashboardProject[];
  upcomingDeadlines: UpcomingDeadline[];
  recentActivity: RecentActivityItem[];
  revenueChart: RevenueChartPoint[];
  productivityChart: ProductivityChartPoint[];
}

export interface UseDashboardResult {
  data: DashboardData | undefined;
  isLoading: boolean;
  isError: boolean;
  error: Error | null;
  refetchAll: () => void;
}

const STALE_SHORT = 30 * 1000; // KPI-ish data refreshes quickly
const STALE_MEDIUM = 60 * 1000; // chart/history data is slower to change

export function useDashboard(): UseDashboardResult {
  const result = useQueries({
    queries: [
      {
        queryKey: [...dashboardKeys.all, 'client-counts'],
        queryFn: fetchDashboardClientCounts,
        staleTime: STALE_SHORT,
      },
      {
        queryKey: [...dashboardKeys.all, 'project-counts'],
        queryFn: fetchDashboardProjectCounts,
        staleTime: STALE_SHORT,
      },
      {
        queryKey: [...dashboardKeys.all, 'upcoming-deadlines'],
        queryFn: () => fetchUpcomingDeadlines(5),
        staleTime: STALE_MEDIUM,
      },
      {
        queryKey: [...dashboardKeys.all, 'paid-invoices'],
        queryFn: fetchPaidInvoices,
        staleTime: STALE_MEDIUM,
      },
      {
        queryKey: [...dashboardKeys.all, 'outstanding-invoices'],
        queryFn: fetchOutstandingInvoices,
        staleTime: STALE_MEDIUM,
      },
      {
        queryKey: [...dashboardKeys.all, 'project-health'],
        queryFn: fetchDashboardProjectHealth,
        staleTime: STALE_SHORT,
      },
      {
        queryKey: [...dashboardKeys.all, 'expenses'],
        queryFn: fetchExpenses,
        staleTime: STALE_MEDIUM,
      },
      {
        queryKey: [...dashboardKeys.all, 'time-entries'],
        queryFn: fetchTimeEntriesThisWeek,
        staleTime: STALE_SHORT,
      },
      {
        queryKey: [...dashboardKeys.all, 'completed-tasks'],
        queryFn: fetchCompletedTasksThisWeek,
        staleTime: STALE_SHORT,
      },
      {
        queryKey: [...dashboardKeys.all, 'recent-activity'],
        queryFn: () => fetchRecentActivity(6),
        staleTime: STALE_SHORT,
      },
    ] as const,
    combine: (results) => {
      const [
        clientCounts,
        projectCounts,
        upcomingDeadlines,
        paidInvoices,
        outstandingInvoices,
        projectHealth,
        expenses,
        timeEntries,
        completedTasks,
        recentActivity,
      ] = results;

      const now = new Date();

      // ---- Revenue (paid invoices, bucketed by paid_at) ----
      const thisMonthStart = startOfMonth(now);
      const prevMonthStart = startOfMonth(subMonths(now, 1));
      const yearStart = startOfYear(now); // calendar year for "Revenue This Year"

      let revenueThisMonth = 0;
      let revenuePrevMonth = 0;
      let revenueThisYear = 0;

      for (const inv of paidInvoices.data ?? []) {
        if (!inv.paid_at) continue;
        const paidAt = parseISO(inv.paid_at);
        const amount = Number(inv.total) || 0;

        if (isSameMonth(paidAt, thisMonthStart)) revenueThisMonth += amount;
        if (isSameMonth(paidAt, prevMonthStart)) revenuePrevMonth += amount;
        if (paidAt >= yearStart) revenueThisYear += amount;
      }

      const revenueThisMonthTrend =
        revenuePrevMonth > 0
          ? Math.round(((revenueThisMonth - revenuePrevMonth) / revenuePrevMonth) * 100)
          : null;

      // ---- Outstanding invoices ----
      const outstandingList = outstandingInvoices.data ?? [];
      const outstandingTotal = outstandingList.reduce(
        (sum, inv) => sum + (Number(inv.total) || 0),
        0
      );

      // ---- Expenses + net profit (current month) ----
      let expensesThisMonth = 0;
      for (const exp of expenses.data ?? []) {
        if (isSameMonth(parseISO(exp.date), thisMonthStart)) {
          expensesThisMonth += Number(exp.amount) || 0;
        }
      }
      const profitThisMonth = revenueThisMonth - expensesThisMonth;

      // ---- Overdue invoices (past due date and still unpaid) ----
      const todayStart = startOfDay(now);
      const overdueInvoices = outstandingList.filter(
        (inv) => inv.status === 'overdue' || isBefore(parseISO(inv.due_date), todayStart)
      );
      const overdueTotal = overdueInvoices.reduce((sum, inv) => sum + (Number(inv.total) || 0), 0);

      // ---- Hours this week ----
      const entries = timeEntries.data ?? [];
      const hoursThisWeek = entries.reduce(
        (sum, e) => sum + (Number(e.duration_minutes) || 0),
        0
      );
      const weekStart = startOfWeek(now, { weekStartsOn: 1 });

      // ---- Revenue chart: last 6 months ----
      const revenueChart: RevenueChartPoint[] = Array.from({ length: 6 }, (_, i) => {
        const monthStart = startOfMonth(subMonths(now, 5 - i));
        return {
          month: format(monthStart, 'MMM'),
          revenue: 0,
          expenses: 0,
          profit: 0,
        };
      });

      for (const inv of paidInvoices.data ?? []) {
        if (!inv.paid_at) continue;
        const paidAt = parseISO(inv.paid_at);
        const idx = revenueChart.findIndex((p, i) =>
          isSameMonth(paidAt, startOfMonth(subMonths(now, 5 - i)))
        );
        if (idx >= 0) revenueChart[idx].revenue += Number(inv.total) || 0;
      }

      for (const exp of expenses.data ?? []) {
        const expDate = parseISO(exp.date);
        const idx = revenueChart.findIndex((p, i) =>
          isSameMonth(expDate, startOfMonth(subMonths(now, 5 - i)))
        );
        if (idx >= 0) revenueChart[idx].expenses += Number(exp.amount) || 0;
      }

      for (const point of revenueChart) {
        point.profit = point.revenue - point.expenses;
      }

      // ---- Productivity chart: current week Mon-Sun ----
      const days = eachDayOfInterval({ start: weekStart, end: now });
      const productivityChart: ProductivityChartPoint[] = days.map((day) => ({
        day: format(day, 'EEE'),
        hours: 0,
        tasks: 0,
      }));

      const dayKey = (iso: string) => format(parseISO(iso), 'yyyy-MM-dd');
      const byDay = new Map(productivityChart.map((p, i) => [dayKey(days[i].toISOString()), i]));

      for (const entry of entries) {
        const idx = byDay.get(dayKey(entry.start_time));
        if (idx !== undefined) productivityChart[idx].hours += (Number(entry.duration_minutes) || 0) / 60;
      }

      for (const task of completedTasks.data ?? []) {
        if (!task.completed_at) continue;
        const idx = byDay.get(dayKey(task.completed_at));
        if (idx !== undefined) productivityChart[idx].tasks += 1;
      }

      // Round fractional hours for display stability
      for (const point of productivityChart) {
        point.hours = Math.round(point.hours * 10) / 10;
      }

      // Days elapsed in the current week (DST-safe: derived from the chart buckets)
      const daysElapsed = Math.max(1, productivityChart.length);

      const data: DashboardData = {
        revenueThisMonth,
        revenueThisMonthTrend,
        revenueThisYear,
        expensesThisMonth,
        profitThisMonth,
        activeClients: clientCounts.data?.active ?? 0,
        clientsCreatedThisMonth: clientCounts.data?.createdThisMonth ?? 0,
        activeProjects: projectCounts.data?.active ?? 0,
        projectsEndingSoon: projectCounts.data?.endingSoon ?? 0,
        hoursThisWeek,
        avgHoursPerDay: Math.round((hoursThisWeek / daysElapsed) * 10) / 10,
        outstandingTotal,
        outstandingCount: outstandingList.length,
        overdueTotal,
        overdueCount: overdueInvoices.length,
        overdueInvoices,
        projectHealth: projectHealth.data ?? [],
        upcomingDeadlines: upcomingDeadlines.data ?? [],
        recentActivity: recentActivity.data ?? [],
        revenueChart,
        productivityChart,
      };

      return {
        data,
        isLoading: results.some((r) => r.isPending),
        isError: results.some((r) => r.isError),
        error: (results.find((r) => r.error)?.error as Error | undefined) ?? null,
        refetchAll: () => {
          results.forEach((r) => void r.refetch());
        },
      };
    },
  });

  return result;
}
