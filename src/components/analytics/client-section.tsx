'use client';

import { Users } from 'lucide-react';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { EmptyState } from '@/components/ui/empty-state';
import { formatCurrencyPrecise, formatHours } from '@/lib/format';
import { cn } from '@/lib/utils';
import type { ClientAnalyticsRow } from '@/lib/analytics-aggregate';

interface ClientSectionProps {
  clients: ClientAnalyticsRow[];
  currency: string;
}

export function ClientSection({ clients, currency }: ClientSectionProps) {
  const hasData = clients.some(
    (c) => c.revenue > 0 || c.hoursMinutes > 0 || c.outstandingCount > 0 || c.projectCount > 0
  );

  return (
    <div className="space-y-4">
      <h2 className="flex items-center gap-2 text-lg font-semibold">
        <Users className="h-4 w-4 text-muted-foreground" />
        Client Analytics
      </h2>

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-base">
            <Users className="h-4 w-4 text-muted-foreground" />
            Client Performance
          </CardTitle>
          <CardDescription>
            Revenue, hours, outstanding invoices, and profitability per client (period)
          </CardDescription>
        </CardHeader>
        <CardContent>
          {!hasData ? (
            <EmptyState
              icon={Users}
              title="No client activity yet"
              description="Create clients, projects, invoices, and time entries to see client performance here."
              className="py-10"
            />
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b text-left text-xs uppercase tracking-wide text-muted-foreground">
                    <th className="py-2 pr-4 font-medium">Client</th>
                    <th className="py-2 pr-4 text-right font-medium">Revenue</th>
                    <th className="py-2 pr-4 text-right font-medium">Projects</th>
                    <th className="py-2 pr-4 text-right font-medium">Hours</th>
                    <th className="py-2 pr-4 text-right font-medium">Outstanding</th>
                    <th className="py-2 pr-4 text-right font-medium">Expenses</th>
                    <th className="py-2 text-right font-medium">Profit</th>
                  </tr>
                </thead>
                <tbody>
                  {clients.map((c) => (
                    <tr key={c.id} className="border-b last:border-0">
                      <td className="max-w-[200px] truncate py-2.5 pr-4 font-medium">{c.name}</td>
                      <td className="py-2.5 pr-4 text-right tabular-nums">
                        {formatCurrencyPrecise(c.revenue, currency)}
                      </td>
                      <td className="py-2.5 pr-4 text-right tabular-nums text-muted-foreground">
                        {c.projectCount}
                      </td>
                      <td className="py-2.5 pr-4 text-right tabular-nums text-muted-foreground">
                        {formatHours(c.hoursMinutes)}
                      </td>
                      <td className="py-2.5 pr-4 text-right tabular-nums text-muted-foreground">
                        {c.outstandingCount > 0
                          ? formatCurrencyPrecise(c.outstandingTotal, currency)
                          : '—'}
                      </td>
                      <td className="py-2.5 pr-4 text-right tabular-nums">
                        {formatCurrencyPrecise(c.expenses, currency)}
                      </td>
                      <td
                        className={cn(
                          'py-2.5 text-right font-medium tabular-nums',
                          c.profit > 0
                            ? 'text-emerald-600'
                            : c.profit < 0
                              ? 'text-red-600'
                              : 'text-muted-foreground'
                        )}
                      >
                        {formatCurrencyPrecise(c.profit, currency)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
