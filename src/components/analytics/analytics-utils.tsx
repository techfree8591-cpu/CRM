'use client';

import { type LucideIcon } from 'lucide-react';
import { Cell, Pie, PieChart, ResponsiveContainer, Tooltip } from 'recharts';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { EmptyState } from '@/components/ui/empty-state';
import { formatCurrency, formatCurrencyPrecise, formatHours } from '@/lib/format';
import { cn } from '@/lib/utils';

// ============================================================
// SHARED ANALYTICS CHART HELPERS
// ============================================================

export const ANALYTICS_COLORS = [
  '#6366f1',
  '#10b981',
  '#f43f5e',
  '#f59e0b',
  '#06b6d4',
  '#8b5cf6',
  '#84cc16',
  '#f97316',
  '#64748b',
];

export type ValueKind = 'currency' | 'hours' | 'number';

export function formatValue(value: number, kind: ValueKind, currency: string): string {
  if (kind === 'currency') return formatCurrency(value, currency);
  if (kind === 'hours') return formatHours(value);
  return String(Math.round(value));
}

export function formatValuePrecise(value: number, kind: ValueKind, currency: string): string {
  if (kind === 'currency') return formatCurrencyPrecise(value, currency);
  if (kind === 'hours') return formatHours(value);
  return String(Math.round(value));
}

/** Compact tick formatter for chart axes ("12k", "3.5h", "12"). */
export function formatAxis(value: number, kind: ValueKind): string {
  if (kind === 'hours') return formatHours(value);
  if (kind === 'currency') {
    const abs = Math.abs(value);
    if (abs >= 1000) return `${Math.round(value / 1000)}k`;
    return String(Math.round(value));
  }
  return String(Math.round(value));
}

export interface TooltipEntry {
  dataKey: string;
  value: number;
  color: string;
}

interface ChartTooltipProps {
  active?: boolean;
  payload?: TooltipEntry[];
  label?: string | number;
  kind: ValueKind;
  currency: string;
  labels?: Record<string, string>;
}

export function ChartTooltip({ active, payload, label, kind, currency, labels }: ChartTooltipProps) {
  if (!active || !payload?.length) return null;

  return (
    <div className="rounded-lg border bg-background px-3 py-2 text-xs shadow-md">
      <p className="mb-1 font-medium">{label}</p>
      {payload.map((entry) => (
        <div key={entry.dataKey} className="flex items-center justify-between gap-4">
          <span className="flex items-center gap-1.5 capitalize text-muted-foreground">
            <span className="h-2 w-2 rounded-full" style={{ backgroundColor: entry.color }} />
            {labels?.[entry.dataKey] ?? entry.dataKey}
          </span>
          <span className="font-medium tabular-nums">
            {formatValue(entry.value, kind, currency)}
          </span>
        </div>
      ))}
    </div>
  );
}

// ============================================================
// BREAKDOWN CARD (progress-bar list)
// ============================================================

export interface BreakdownItemInput {
  id: string;
  name: string;
  value: number;
  count?: number;
}

interface BreakdownCardProps {
  title: string;
  description: string;
  icon: LucideIcon;
  items: BreakdownItemInput[];
  kind: ValueKind;
  currency: string;
  emptyTitle: string;
  emptyDescription: string;
  maxItems?: number;
  className?: string;
}

export function BreakdownCard({
  title,
  description,
  icon: Icon,
  items,
  kind,
  currency,
  emptyTitle,
  emptyDescription,
  maxItems = 8,
  className,
}: BreakdownCardProps) {
  const total = items.reduce((sum, i) => sum + i.value, 0);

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
        {items.length === 0 ? (
          <EmptyState
            icon={Icon}
            title={emptyTitle}
            description={emptyDescription}
            className="py-8"
          />
        ) : (
          <div className="space-y-3">
            {items.slice(0, maxItems).map((item) => {
              const pct = total > 0 ? Math.round((item.value / total) * 100) : 0;
              return (
                <div key={item.id} className="space-y-1">
                  <div className="flex items-center justify-between gap-2 text-sm">
                    <span className="truncate font-medium">{item.name}</span>
                    <span className="shrink-0 tabular-nums text-muted-foreground">
                      {formatValuePrecise(item.value, kind, currency)}
                      {item.count != null && item.count > 0 ? (
                        <span className="ml-1 text-xs">({item.count})</span>
                      ) : null}
                    </span>
                  </div>
                  <div className="h-1.5 w-full overflow-hidden rounded-full bg-muted">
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

// ============================================================
// DISTRIBUTION CARD (donut + legend)
// ============================================================

export interface DistributionItemInput {
  key: string;
  label: string;
  value: number;
}

interface DistributionCardProps {
  title: string;
  description: string;
  icon: LucideIcon;
  items: DistributionItemInput[];
  kind: ValueKind;
  currency: string;
  emptyTitle: string;
  emptyDescription: string;
  className?: string;
}

export function DistributionCard({
  title,
  description,
  icon: Icon,
  items,
  kind,
  currency,
  emptyTitle,
  emptyDescription,
  className,
}: DistributionCardProps) {
  const total = items.reduce((sum, i) => sum + i.value, 0);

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
        {items.length === 0 ? (
          <EmptyState
            icon={Icon}
            title={emptyTitle}
            description={emptyDescription}
            className="py-8"
          />
        ) : (
          <div className="flex flex-col items-center gap-6 sm:flex-row">
            <div className="h-[180px] w-[180px] shrink-0">
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie
                    data={items}
                    dataKey="value"
                    nameKey="label"
                    innerRadius={52}
                    outerRadius={80}
                    paddingAngle={2}
                    strokeWidth={0}
                  >
                    {items.map((item, i) => (
                      <Cell key={item.key} fill={ANALYTICS_COLORS[i % ANALYTICS_COLORS.length]} />
                    ))}
                  </Pie>
                  <Tooltip
                    content={
                      <ChartTooltip kind={kind} currency={currency} labels={{ value: 'Amount' }} />
                    }
                  />
                </PieChart>
              </ResponsiveContainer>
            </div>
            <div className="w-full min-w-0 flex-1 space-y-2">
              {items.map((item, i) => {
                const pct = total > 0 ? Math.round((item.value / total) * 100) : 0;
                return (
                  <div key={item.key} className="flex items-center justify-between gap-2 text-sm">
                    <span className="flex min-w-0 items-center gap-2">
                      <span
                        className="h-2.5 w-2.5 shrink-0 rounded-full"
                        style={{ backgroundColor: ANALYTICS_COLORS[i % ANALYTICS_COLORS.length] }}
                      />
                      <span className="truncate font-medium">{item.label}</span>
                    </span>
                    <span className="shrink-0 tabular-nums text-muted-foreground">
                      {formatValue(item.value, kind, currency)}
                      <span className="ml-1.5 inline-block w-9 text-right text-xs">{pct}%</span>
                    </span>
                  </div>
                );
              })}
            </div>
          </div>
        )}
      </CardContent>
    </Card>
  );
}

// ============================================================
// MINI STAT (section-level stat row)
// ============================================================

interface MiniStatProps {
  label: string;
  value: string;
  hint?: string;
  className?: string;
}

export function MiniStat({ label, value, hint, className }: MiniStatProps) {
  return (
    <div className={cn('rounded-lg border bg-card p-4', className)}>
      <p className="text-xs font-medium text-muted-foreground">{label}</p>
      <p className="mt-1 text-xl font-bold tabular-nums">{value}</p>
      {hint ? <p className="mt-0.5 text-xs text-muted-foreground">{hint}</p> : null}
    </div>
  );
}
