'use client';

import type { LucideIcon } from 'lucide-react';
import { Card, CardContent } from '@/components/ui/card';
import { cn } from '@/lib/utils';

interface StatCardProps {
  title: string;
  value: string;
  description: string;
  icon: LucideIcon;
  trend?: 'up' | 'down';
  trendValue?: string;
  /** Denser treatment for KPI rows that show many metrics at once. */
  compact?: boolean;
}

function Trend({ trend, trendValue }: { trend?: 'up' | 'down'; trendValue?: string }) {
  if (!trend || !trendValue) return null;
  return (
    <span
      className={cn(
        'ml-1.5 inline-flex items-center font-medium',
        trend === 'up' ? 'text-emerald-500' : 'text-destructive'
      )}
    >
      {trendValue}
    </span>
  );
}

export function StatCard({
  title,
  value,
  description,
  icon: Icon,
  trend,
  trendValue,
  compact = false,
}: StatCardProps) {
  if (compact) {
    return (
      <Card className="transition-shadow duration-200 hover:shadow-card">
        <CardContent className="px-4 py-3">
          <div className="flex items-center justify-between gap-2">
            <p className="truncate text-xs font-medium text-muted-foreground">{title}</p>
            <Icon className="h-3.5 w-3.5 shrink-0 text-muted-foreground/70" />
          </div>
          <p className="mt-1.5 text-[22px] font-semibold leading-none tracking-tight tabular-nums">
            {value}
          </p>
          <p className="mt-1.5 truncate text-xs text-muted-foreground">
            {description}
            <Trend trend={trend} trendValue={trendValue} />
          </p>
        </CardContent>
      </Card>
    );
  }

  return (
    <Card className="transition-shadow duration-200 hover:shadow-card">
      <CardContent className="space-y-3 px-5 py-4">
        <div className="flex items-center justify-between gap-2">
          <p className="truncate text-[13px] font-medium text-muted-foreground">{title}</p>
          <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-muted text-muted-foreground">
            <Icon className="h-4 w-4" />
          </div>
        </div>
        <div className="text-[26px] font-semibold leading-none tracking-tight tabular-nums">
          {value}
        </div>
        <p className="text-xs text-muted-foreground">
          {description}
          <Trend trend={trend} trendValue={trendValue} />
        </p>
      </CardContent>
    </Card>
  );
}
