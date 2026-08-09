'use client';

import { useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { Clock, History, Loader2, Plus } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { EmptyState } from '@/components/ui/empty-state';
import { PageHeader } from '@/components/ui/page-header';
import { Skeleton } from '@/components/ui/skeleton';
import { useAuth } from '@/components/providers/auth-provider';
import { DashboardLayout } from '@/components/layout/dashboard-layout';
import { formatDistanceToNow } from 'date-fns';
import { ActiveTimerCard } from '@/components/time-tracker/active-timer-card';
import { TimeTotalsCards } from '@/components/time-tracker/time-totals-cards';
import { TimeBreakdown } from '@/components/time-tracker/time-breakdown';
import { TimeEntriesList } from '@/components/time-tracker/time-entries-list';
import { TimeEntryFormDialog } from '@/components/time-tracker/time-entry-form-dialog';
import { DeleteTimeEntryDialog } from '@/components/time-tracker/delete-time-entry-dialog';
import { TimeEntryDetailSheet } from '@/components/time-tracker/time-entry-detail-sheet';
import { useTimeTrackerStore } from '@/stores/time-tracker-store';
import { useRecentTimeActivity } from '@/hooks/use-time-tracker';

export default function TimeTrackerPage() {
  const router = useRouter();
  const { isProfileComplete, isLoading: authLoading } = useAuth();
  const {
    selectedEntry,
    setSelectedEntry,
    openForm,
    openDelete,
  } = useTimeTrackerStore();
  const { data: recentActivity, isLoading: activityLoading } = useRecentTimeActivity();

  // Redirect to onboarding if profile is incomplete
  useEffect(() => {
    if (!authLoading && !isProfileComplete) {
      router.push('/onboarding');
    }
  }, [isProfileComplete, authLoading, router]);

  if (authLoading) {
    return (
      <DashboardLayout>
        <div className="flex items-center justify-center py-12">
          <Loader2 className="h-8 w-8 animate-spin text-primary" />
        </div>
      </DashboardLayout>
    );
  }

  if (!isProfileComplete) return null;

  return (
    <DashboardLayout>
      <div className="space-y-6">
        {/* Page Header */}
        <PageHeader
          title="Time Tracker"
          description="Track billable hours across projects and tasks."
          actions={
            <Button onClick={() => openForm()}>
              <Plus className="mr-2 h-4 w-4" />
              Log Time
            </Button>
          }
        />

        {/* Live timer */}
        <ActiveTimerCard />

        {/* Totals */}
        <TimeTotalsCards />

        {/* Breakdown + recent activity */}
        <div className="grid gap-6 lg:grid-cols-2">
          <TimeBreakdown />
          <Card>
            <CardHeader className="pb-3">
              <CardTitle className="flex items-center gap-2 text-sm font-semibold">
                <History className="h-4 w-4 text-muted-foreground" />
                Recent Time Activity
              </CardTitle>
            </CardHeader>
            <CardContent>
              {activityLoading ? (
                <div className="space-y-3">
                  {Array.from({ length: 4 }).map((_, i) => (
                    <Skeleton key={i} className="h-10 w-full" />
                  ))}
                </div>
              ) : !recentActivity || recentActivity.length === 0 ? (
                <EmptyState
                  icon={Clock}
                  title="No time activity yet"
                  description="Start a timer or log time manually to see history here."
                  className="py-6"
                />
              ) : (
                <div className="space-y-3">
                  {recentActivity.map((item) => (
                    <div key={item.id} className="flex items-center gap-3">
                      <span className="h-2 w-2 shrink-0 rounded-full bg-primary/70" />
                      <p className="min-w-0 flex-1 truncate text-sm">
                        {item.description || item.action}
                      </p>
                      <span className="shrink-0 text-xs text-muted-foreground">
                        {formatDistanceToNow(new Date(item.created_at), { addSuffix: true })}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </CardContent>
          </Card>
        </div>

        {/* Entries list */}
        <TimeEntriesList />

        {/* Dialogs + detail sheet */}
        <TimeEntryFormDialog />
        <DeleteTimeEntryDialog />
        <TimeEntryDetailSheet
          entry={selectedEntry}
          open={!!selectedEntry}
          onOpenChange={(open) => !open && setSelectedEntry(null)}
          onEdit={(entry) => {
            setSelectedEntry(null);
            openForm(entry);
          }}
          onDelete={(entry) => {
            setSelectedEntry(null);
            openDelete(entry);
          }}
        />
      </div>
    </DashboardLayout>
  );
}
