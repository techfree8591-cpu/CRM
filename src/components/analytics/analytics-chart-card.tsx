'use client';

import { type LucideIcon } from 'lucide-react';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { EmptyState } from '@/components/ui/empty-state';

interface AnalyticsChartCardProps {
  title: string;
  description: string;
  icon: LucideIcon;
  hasData: boolean;
  emptyTitle: string;
  emptyDescription: string;
  emptyAction?: { label: string; onClick: () => void };
  children: React.ReactNode;
  className?: string;
}

/** Standard chart card: header + (empty state | chart children). */
export function AnalyticsChartCard({
  title,
  description,
  icon: Icon,
  hasData,
  emptyTitle,
  emptyDescription,
  emptyAction,
  children,
  className,
}: AnalyticsChartCardProps) {
  return (
    <Card className={className}>
      <CardHeader>
        <CardTitle className="flex items-center gap-2 text-base">
          <Icon className="h-4 w-4 text-muted-foreground" />
          {title}
        </CardTitle>
        <CardDescription>{description}</CardDescription>
      </CardHeader>
      <CardContent>
        {!hasData ? (
          <EmptyState
            icon={Icon}
            title={emptyTitle}
            description={emptyDescription}
            action={emptyAction}
            className="py-10"
          />
        ) : (
          children
        )}
      </CardContent>
    </Card>
  );
}
