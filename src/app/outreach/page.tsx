'use client';

import { useMemo, useState } from 'react';
import { Megaphone, Plus, Search, Upload } from 'lucide-react';
import { DashboardLayout } from '@/components/layout/dashboard-layout';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Card } from '@/components/ui/card';
import { PageHeader } from '@/components/ui/page-header';
import { EmptyState } from '@/components/ui/empty-state';
import { ErrorState } from '@/components/ui/error-state';
import { Skeleton } from '@/components/ui/skeleton';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { useOutreachLeads } from '@/hooks/use-outreach';
import { useOutreachStore } from '@/stores/outreach-store';
import { OutreachTabs } from '@/components/outreach/outreach-tabs';
import { LeadStatusBadge, LeadTemperatureDot, leadStatusOptions } from '@/components/outreach/lead-badges';
import { LeadDetailSheet } from '@/components/outreach/lead-detail-sheet';
import { AddLeadDialog } from '@/components/outreach/add-lead-dialog';
import { CsvImportWizard } from '@/components/outreach/csv-import-wizard';
import { formatCurrency } from '@/lib/format';
import type { LeadStatus } from '@/types/outreach';

export default function OutreachLeadsPage() {
  const { data: leads = [], isLoading, error, refetch } = useOutreachLeads();
  const setSelectedLead = useOutreachStore((s) => s.setSelectedLead);
  const importOpen = useOutreachStore((s) => s.importOpen);
  const setImportOpen = useOutreachStore((s) => s.setImportOpen);

  const [query, setQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<string>('all');
  const [addOpen, setAddOpen] = useState(false);

  const filtered = useMemo(() => {
    let list = leads;
    if (statusFilter !== 'all') {
      list = list.filter((l) => l.status === (statusFilter as LeadStatus));
    }
    const q = query.trim().toLowerCase();
    if (q) {
      list = list.filter(
        (l) =>
          l.full_name?.toLowerCase().includes(q) ||
          l.company_name?.toLowerCase().includes(q) ||
          l.email?.toLowerCase().includes(q)
      );
    }
    return list;
  }, [leads, query, statusFilter]);

  return (
    <DashboardLayout>
      <div className="space-y-4">
        <PageHeader
          title="Outreach"
          description="Leads, campaigns, and AI-personalized sequences — converted clients land in Clients automatically."
          actions={
            <div className="flex flex-wrap items-center gap-2">
              <Button variant="outline" size="sm" className="h-8 gap-1.5 px-2.5 text-xs" onClick={() => setImportOpen(true)}>
                <Upload className="h-3.5 w-3.5" />
                Import CSV
              </Button>
              <Button size="sm" className="h-8 gap-1.5 px-2.5 text-xs" onClick={() => setAddOpen(true)}>
                <Plus className="h-3.5 w-3.5" />
                Add lead
              </Button>
            </div>
          }
        />

        <OutreachTabs />

        <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
          <div className="relative flex-1">
            <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
            <Input
              placeholder="Search leads by name, company, or email…"
              className="pl-9"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
            />
          </div>
          <Select value={statusFilter} onValueChange={(v: string | null) => setStatusFilter(v || 'all')}>
            <SelectTrigger className="w-full sm:w-[180px]">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All statuses</SelectItem>
              {leadStatusOptions.map((opt) => (
                <SelectItem key={opt.value} value={opt.value}>
                  {opt.label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>

        {isLoading ? (
          <div className="space-y-2">
            {Array.from({ length: 6 }).map((_, i) => (
              <Skeleton key={i} className="h-12 w-full" />
            ))}
          </div>
        ) : error ? (
          <ErrorState
            title="Failed to load leads"
            message={`${error.message} — if this mentions a missing table, apply supabase/migrations/0008_outreach_module.sql in the Supabase SQL Editor.`}
            onRetry={() => refetch()}
          />
        ) : filtered.length === 0 ? (
          <EmptyState
            compact
            icon={Megaphone}
            title={leads.length === 0 ? 'No leads yet' : 'No leads match'}
            description={
              leads.length === 0
                ? 'Add a lead manually or import a CSV to start outreach.'
                : 'Try adjusting your search or status filter.'
            }
            action={
              leads.length === 0
                ? { label: 'Import CSV', onClick: () => setImportOpen(true) }
                : undefined
            }
          />
        ) : (
          <Card className="overflow-hidden p-0">
            <div className="divide-y divide-border">
              {filtered.map((lead) => (
                <button
                  key={lead.id}
                  type="button"
                  onClick={() => setSelectedLead(lead)}
                  className="flex w-full items-center gap-3 px-4 py-3 text-left transition-colors duration-150 ease-out hover:bg-surface-2 active:scale-[0.995]"
                >
                  <LeadTemperatureDot temperature={lead.temperature} />
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-[13px] font-medium">
                      {lead.full_name || `${lead.first_name} ${lead.last_name}`.trim() || 'Unnamed lead'}
                      {lead.company_name && (
                        <span className="text-muted-foreground"> · {lead.company_name}</span>
                      )}
                    </p>
                    <p className="num truncate text-[11px] text-muted-foreground">
                      {lead.email || 'No email'}
                      {lead.job_title ? ` · ${lead.job_title}` : ''}
                    </p>
                  </div>
                  <span className="num hidden shrink-0 text-[13px] text-muted-foreground sm:block">
                    {lead.deal_value != null ? formatCurrency(lead.deal_value) : ''}
                  </span>
                  <span className="num hidden shrink-0 text-[13px] text-muted-foreground md:block">
                    {lead.score}
                  </span>
                  <span className="shrink-0">
                    <LeadStatusBadge status={lead.status} />
                  </span>
                </button>
              ))}
            </div>
          </Card>
        )}
      </div>

      <LeadDetailSheet />
      <AddLeadDialog open={addOpen} onOpenChange={setAddOpen} />
      <CsvImportWizard open={importOpen} onOpenChange={setImportOpen} />
    </DashboardLayout>
  );
}
