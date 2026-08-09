'use client';

import {
  Mail,
  Phone,
  ExternalLink,
  Building2,
  MapPin,
  DollarSign,
  ReceiptText,
  CalendarDays,
} from 'lucide-react';
import { format } from 'date-fns';
import { Card, CardContent } from '@/components/ui/card';
import { Separator } from '@/components/ui/separator';
import { Skeleton } from '@/components/ui/skeleton';
import { ErrorState } from '@/components/ui/error-state';
import { useClientRevenue } from '@/hooks/use-client-detail';
import { formatCurrencyPrecise } from '@/lib/format';
import { useAuth } from '@/components/providers/auth-provider';
import type { Client } from '@/types/database';

export function ClientOverviewTab({ client }: { client: Client }) {
  const { profile } = useAuth();
  const currency = profile?.currency || 'USD';
  const { data, isLoading, isError, error, refetch } = useClientRevenue(client.id);

  return (
    <div className="space-y-5">
      {/* Revenue summary */}
      {isLoading ? (
        <div className="grid grid-cols-2 gap-4">
          <Skeleton className="h-[84px] rounded-xl" />
          <Skeleton className="h-[84px] rounded-xl" />
        </div>
      ) : isError ? (
        <ErrorState
          title="Failed to load revenue"
          message={error?.message || 'Could not load invoice totals.'}
          onRetry={() => refetch()}
          className="py-8"
        />
      ) : (
        <div className="grid grid-cols-2 gap-4">
          <Card>
            <CardContent className="p-4">
              <div className="flex items-center gap-2 text-sm text-muted-foreground">
                <DollarSign className="h-4 w-4" />
                Revenue (paid)
              </div>
              <p className="mt-1 text-xl font-bold">
                {formatCurrencyPrecise(data!.total, currency)}
              </p>
              <p className="text-xs text-muted-foreground mt-0.5">
                {data!.paidInvoices} paid invoice{data!.paidInvoices === 1 ? '' : 's'}
              </p>
            </CardContent>
          </Card>
          <Card>
            <CardContent className="p-4">
              <div className="flex items-center gap-2 text-sm text-muted-foreground">
                <ReceiptText className="h-4 w-4" />
                Outstanding
              </div>
              <p className="mt-1 text-xl font-bold">
                {formatCurrencyPrecise(data!.outstandingTotal, currency)}
              </p>
              <p className="text-xs text-muted-foreground mt-0.5">
                {data!.outstandingCount} unpaid invoice{data!.outstandingCount === 1 ? '' : 's'}
              </p>
            </CardContent>
          </Card>
        </div>
      )}

      <Separator />

      {/* Contact details */}
      <div className="space-y-3">
        {client.email && (
          <div className="flex items-center gap-3 text-sm">
            <Mail className="h-4 w-4 shrink-0 text-muted-foreground" />
            <a href={`mailto:${client.email}`} className="text-primary hover:underline truncate">
              {client.email}
            </a>
          </div>
        )}
        {client.phone && (
          <div className="flex items-center gap-3 text-sm">
            <Phone className="h-4 w-4 shrink-0 text-muted-foreground" />
            <span>{client.phone}</span>
          </div>
        )}
        {client.website && (
          <div className="flex items-center gap-3 text-sm">
            <ExternalLink className="h-4 w-4 shrink-0 text-muted-foreground" />
            <a
              href={client.website}
              target="_blank"
              rel="noopener noreferrer"
              className="text-primary hover:underline truncate"
            >
              {client.website.replace(/^https?:\/\//, '')}
            </a>
          </div>
        )}
        {client.company && (
          <div className="flex items-center gap-3 text-sm">
            <Building2 className="h-4 w-4 shrink-0 text-muted-foreground" />
            <span>{client.company}</span>
          </div>
        )}
        {client.address && (
          <div className="flex items-center gap-3 text-sm">
            <MapPin className="h-4 w-4 shrink-0 text-muted-foreground" />
            <span>{client.address}</span>
          </div>
        )}
        <div className="flex items-center gap-3 text-sm text-muted-foreground">
          <CalendarDays className="h-4 w-4 shrink-0" />
          <span>Client since {format(new Date(client.created_at), 'MMMM yyyy')}</span>
        </div>
      </div>

      {client.notes && (
        <>
          <Separator />
          <div>
            <h4 className="text-sm font-medium mb-1">Client Notes</h4>
            <p className="text-sm text-muted-foreground whitespace-pre-wrap">{client.notes}</p>
          </div>
        </>
      )}
    </div>
  );
}
