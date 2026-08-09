'use client';

import { Building2, FolderKanban } from 'lucide-react';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { EmptyState } from '@/components/ui/empty-state';
import { formatCurrencyPrecise } from '@/lib/format';
import type { RevenueBreakdownItem } from '@/queries/finance';

interface BreakdownCardProps {
  title: string;
  icon: typeof Building2;
  items: RevenueBreakdownItem[];
  currency: string;
}

function BreakdownCard({ title, icon: Icon, items, currency }: BreakdownCardProps) {
  const total = items.reduce((sum, i) => sum + i.revenue, 0);

  return (
    <Card>
      <CardHeader className="flex-row items-center justify-between gap-2 space-y-0 py-3.5">
        <CardTitle className="flex items-center gap-2 text-sm font-semibold">
          <Icon className="h-4 w-4 text-muted-foreground" />
          {title}
        </CardTitle>
        {total > 0 && (
          <span className="shrink-0 text-sm font-semibold tabular-nums">
            {formatCurrencyPrecise(total, currency)}
          </span>
        )}
      </CardHeader>
      <CardContent className="pt-0">
        {items.length === 0 ? (
          <EmptyState
            compact
            icon={Icon}
            title="No revenue yet"
            description="Paid invoices will be grouped here."
            className="py-6"
          />
        ) : (
          <div className="space-y-2.5">
            {items.slice(0, 8).map((item) => {
              const pct = total > 0 ? Math.round((item.revenue / total) * 100) : 0;
              return (
                <div key={item.id} className="space-y-1">
                  <div className="flex items-center justify-between gap-2 text-[13px]">
                    <span className="truncate font-medium">{item.name}</span>
                    <span className="shrink-0 tabular-nums text-muted-foreground">
                      {formatCurrencyPrecise(item.revenue, currency)}
                      <span className="ml-1 text-xs">({item.count})</span>
                    </span>
                  </div>
                  <div className="h-1 w-full overflow-hidden rounded-full bg-muted">
                    <div
                      className="h-full rounded-full bg-primary/70 transition-all"
                      style={{ width: `${pct}%` }}
                    />
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </CardContent>
    </Card>
  );
}

interface RevenueBreakdownProps {
  byClient: RevenueBreakdownItem[];
  byProject: RevenueBreakdownItem[];
  currency: string;
}

export function RevenueBreakdown({ byClient, byProject, currency }: RevenueBreakdownProps) {
  return (
    <div className="grid gap-4 md:grid-cols-2">
      <BreakdownCard
        title="Revenue by Client"
        icon={Building2}
        items={byClient}
        currency={currency}
      />
      <BreakdownCard
        title="Project Income"
        icon={FolderKanban}
        items={byProject}
        currency={currency}
      />
    </div>
  );
}
