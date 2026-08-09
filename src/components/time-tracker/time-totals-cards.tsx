'use client';

import { CalendarDays, CalendarRange, Sun } from 'lucide-react';
import { useAuth } from '@/components/providers/auth-provider';
import { useTimeTotals } from '@/hooks/use-time-tracker';
import { formatHours } from '@/lib/format';
import { StatCard } from '@/components/dashboard/stat-card';
import { Skeleton } from '@/components/ui/skeleton';

export function TimeTotalsCards() {
  const { profile } = useAuth();
  const timeZone = profile?.timezone || 'UTC';
  const { data, isLoading } = useTimeTotals(timeZone);

  if (isLoading) {
    return (
      <div className="grid gap-4 md:grid-cols-3">
        {Array.from({ length: 3 }).map((_, i) => (
          <Skeleton key={i} className="h-[104px] rounded-xl" />
        ))}
      </div>
    );
  }

  return (
    <div className="grid gap-4 md:grid-cols-3">
      <StatCard
        title="Today"
        value={formatHours(data?.today ?? 0)}
        description="Hours logged today"
        icon={Sun}
      />
      <StatCard
        title="This Week"
        value={formatHours(data?.week ?? 0)}
        description="Since Monday"
        icon={CalendarRange}
      />
      <StatCard
        title="This Month"
        value={formatHours(data?.month ?? 0)}
        description="Since the 1st"
        icon={CalendarDays}
      />
    </div>
  );
}
