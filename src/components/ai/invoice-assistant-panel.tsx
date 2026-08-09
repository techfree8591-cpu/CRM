'use client';

import { useMemo, useState } from 'react';
import { Check, Copy, Sparkles, Wand2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { invoiceAssistance } from '@/lib/ai/invoice-assistant';
import { dateKeyInTimeZone } from '@/lib/timezone';
import type { InvoiceDetail } from '@/types/database';

interface InvoiceAssistantPanelProps {
  invoice: InvoiceDetail;
  currency: string;
  timezone?: string;
}

export function InvoiceAssistantPanel({
  invoice,
  currency,
  timezone = 'UTC',
}: InvoiceAssistantPanelProps) {
  const [copied, setCopied] = useState(false);

  const assistance = useMemo(() => {
    const todayKey = dateKeyInTimeZone(new Date(), timezone);
    return invoiceAssistance({
      invoice_number: invoice.invoice_number,
      status: invoice.status,
      total: invoice.total,
      issue_date: invoice.issue_date,
      due_date: invoice.due_date,
      client_name: invoice.client?.name ?? invoice.client?.company ?? null,
      currency,
      today_key: todayKey,
    });
  }, [invoice, currency, timezone]);

  const copyDraft = async () => {
    try {
      await navigator.clipboard.writeText(assistance.reminder_draft);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      // Clipboard unavailable — ignore.
    }
  };

  return (
    <div className="rounded-lg border bg-card">
      <div className="flex items-center justify-between gap-2 border-b px-3 py-2">
        <div className="flex items-center gap-2 text-xs font-medium uppercase tracking-wide text-muted-foreground">
          <Sparkles className="h-3.5 w-3.5 text-primary" />
          Invoice Assistant
        </div>
        {assistance.is_overdue && (
          <Badge variant="destructive">
            {assistance.days_overdue} day{assistance.days_overdue === 1 ? '' : 's'} overdue
          </Badge>
        )}
      </div>

      <div className="space-y-3 p-3 text-sm">
        <p>{assistance.summary}</p>

        <div className="flex items-start gap-2 rounded-lg bg-muted px-3 py-2">
          <Wand2 className="mt-0.5 h-4 w-4 shrink-0 text-primary" />
          <p className="text-xs text-muted-foreground">{assistance.follow_up_suggestion}</p>
        </div>

        {assistance.reminder_draft && (
          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">
                Payment reminder draft
              </p>
              <Button variant="outline" size="sm" className="gap-1.5" onClick={copyDraft}>
                {copied ? (
                  <Check className="h-3.5 w-3.5 text-emerald-500" />
                ) : (
                  <Copy className="h-3.5 w-3.5" />
                )}
                {copied ? 'Copied' : 'Copy draft'}
              </Button>
            </div>
            <pre className="max-h-56 overflow-y-auto whitespace-pre-wrap rounded-lg border bg-background/60 p-3 text-xs leading-relaxed text-muted-foreground">
              {assistance.reminder_draft}
            </pre>
            <p className="text-[11px] text-muted-foreground">
              Nothing is sent automatically — review and send it yourself.
            </p>
          </div>
        )}
      </div>
    </div>
  );
}
