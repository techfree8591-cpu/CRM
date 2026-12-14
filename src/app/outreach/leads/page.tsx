'use client';

import { useDeferredValue, useMemo, useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { Download, Megaphone, Pencil, Plus, Search, Trash2, Upload } from 'lucide-react';
import { DashboardLayout } from '@/components/layout/dashboard-layout';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Card } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { PageHeader } from '@/components/ui/page-header';
import { EmptyState } from '@/components/ui/empty-state';
import { ErrorState } from '@/components/ui/error-state';
import { Skeleton } from '@/components/ui/skeleton';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { useOutreachLeads, useLeadTags, outreachKeys } from '@/hooks/use-outreach';
import { useOutreachStore } from '@/stores/outreach-store';
import {
  assignLeadTag,
  bulkDeleteLeads,
  bulkUpdateLeads,
  createLeadTag,
  deleteLead,
} from '@/queries/outreach';
import { OutreachTabs } from '@/components/outreach/outreach-tabs';
import { LeadStatusBadge, LeadTemperatureDot, leadStatusOptions } from '@/components/outreach/lead-badges';
import { LeadDetailSheet } from '@/components/outreach/lead-detail-sheet';
import { AddLeadDialog } from '@/components/outreach/add-lead-dialog';
import { CsvImportWizard } from '@/components/outreach/csv-import-wizard';
import { formatCurrency } from '@/lib/format';
import { cn } from '@/lib/utils';
import type { Lead, LeadStatus, LeadTemperature } from '@/types/outreach';

const TEMPERATURES: LeadTemperature[] = ['hot', 'warm', 'cold'];

export default function OutreachLeadsPage() {
  const queryClient = useQueryClient();
  const { data: leads = [], isLoading, error, refetch } = useOutreachLeads();
  const { data: tagData } = useLeadTags();
  const tags = useMemo(() => tagData?.tags ?? [], [tagData]);
  const assignments = useMemo(() => tagData?.assignments ?? [], [tagData]);
  const setSelectedLead = useOutreachStore((s) => s.setSelectedLead);
  const importOpen = useOutreachStore((s) => s.importOpen);
  const setImportOpen = useOutreachStore((s) => s.setImportOpen);

  const [query, setQuery] = useState('');
  const deferredQuery = useDeferredValue(query);
  const [statuses, setStatuses] = useState<Set<LeadStatus>>(new Set());
  const [temperature, setTemperature] = useState<string>('all');
  const [tagFilter, setTagFilter] = useState<string>('all');
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [addOpen, setAddOpen] = useState(false);
  const [editLead, setEditLead] = useState<Lead | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<Lead | 'bulk' | null>(null);
  const [bulkStatus, setBulkStatus] = useState('');
  const [bulkTagId, setBulkTagId] = useState('');
  const [tagDialogOpen, setTagDialogOpen] = useState(false);
  const [newTagName, setNewTagName] = useState('');
  const [newTagColor, setNewTagColor] = useState('#3b82f6');
  const [busy, setBusy] = useState(false);

  const tagsByLead = useMemo(() => {
    const map = new Map<string, string[]>();
    for (const a of assignments) {
      const arr = map.get(a.lead_id) ?? [];
      arr.push(a.tag_id);
      map.set(a.lead_id, arr);
    }
    return map;
  }, [assignments]);
  const tagById = useMemo(() => new Map(tags.map((t) => [t.id, t])), [tags]);

  const filtered = useMemo(() => {
    let list = leads;
    if (statuses.size > 0) list = list.filter((l) => statuses.has(l.status));
    if (temperature !== 'all') list = list.filter((l) => l.temperature === temperature);
    if (tagFilter !== 'all') list = list.filter((l) => tagsByLead.get(l.id)?.includes(tagFilter));
    const q = deferredQuery.trim().toLowerCase();
    if (q) {
      list = list.filter(
        (l) =>
          l.full_name?.toLowerCase().includes(q) ||
          l.company_name?.toLowerCase().includes(q) ||
          l.email?.toLowerCase().includes(q)
      );
    }
    return list;
  }, [leads, statuses, temperature, tagFilter, deferredQuery, tagsByLead]);

  const toggleStatus = (s: LeadStatus) =>
    setStatuses((prev) => {
      const next = new Set(prev);
      if (next.has(s)) next.delete(s);
      else next.add(s);
      return next;
    });

  const toggleSelected = (id: string) =>
    setSelected((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });

  const invalidate = () => {
    queryClient.invalidateQueries({ queryKey: outreachKeys.leads() });
    queryClient.invalidateQueries({ queryKey: [...outreachKeys.all, 'tags'] });
  };

  const handleBulkStatus = async () => {
    if (!bulkStatus || selected.size === 0) return;
    setBusy(true);
    try {
      await bulkUpdateLeads([...selected], { status: bulkStatus as LeadStatus });
      invalidate();
    } finally {
      setBusy(false);
    }
  };

  const handleBulkTag = async () => {
    if (!bulkTagId || selected.size === 0) return;
    setBusy(true);
    try {
      await Promise.all([...selected].map((id) => assignLeadTag(id, bulkTagId)));
      invalidate();
    } finally {
      setBusy(false);
    }
  };

  const handleDelete = async () => {
    setBusy(true);
    try {
      if (deleteTarget === 'bulk') {
        await bulkDeleteLeads([...selected]);
        setSelected(new Set());
      } else if (deleteTarget) {
        await deleteLead(deleteTarget.id);
      }
      setDeleteTarget(null);
      invalidate();
    } finally {
      setBusy(false);
    }
  };

  const handleCreateTag = async () => {
    if (!newTagName.trim()) return;
    setBusy(true);
    try {
      await createLeadTag(newTagName.trim(), newTagColor);
      setNewTagName('');
      setTagDialogOpen(false);
      invalidate();
    } finally {
      setBusy(false);
    }
  };

  const handleExport = () => {
    const header = ['first_name', 'last_name', 'email', 'company', 'title', 'status', 'temperature', 'score', 'deal_value', 'source'];
    const esc = (v: unknown) => `"${String(v ?? '').replaceAll('"', '""')}"`;
    const lines = filtered.map((l) =>
      [l.first_name, l.last_name, l.email, l.company_name, l.job_title, l.status, l.temperature, l.score, l.deal_value, l.source].map(esc).join(',')
    );
    const blob = new Blob([[header.join(','), ...lines].join('\n')], { type: 'text/csv' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'outreach-leads.csv';
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <DashboardLayout>
      <div className="space-y-4">
        <PageHeader
          title="Leads"
          description="Search, filter, tag, and convert prospects — bulk actions included."
          actions={
            <div className="flex flex-wrap items-center gap-2">
              <Button variant="outline" size="sm" className="h-8 gap-1.5 px-2.5 text-xs" onClick={handleExport} disabled={filtered.length === 0}>
                <Download className="h-3.5 w-3.5" />
                Export CSV
              </Button>
              <Button variant="outline" size="sm" className="h-8 gap-1.5 px-2.5 text-xs" onClick={() => setImportOpen(true)}>
                <Upload className="h-3.5 w-3.5" />
                Import CSV
              </Button>
              <Button
                size="sm"
                className="h-8 gap-1.5 px-2.5 text-xs"
                onClick={() => {
                  setEditLead(null);
                  setAddOpen(true);
                }}
              >
                <Plus className="h-3.5 w-3.5" />
                Add lead
              </Button>
            </div>
          }
        />
        <OutreachTabs />

        <div className="flex flex-col gap-2 lg:flex-row lg:items-center">
          <div className="relative flex-1">
            <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
            <Input
              placeholder="Search leads by name, company, or email…"
              className="pl-9"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
            />
          </div>
          <Select value={temperature} onValueChange={(v: string | null) => setTemperature(v || 'all')}>
            <SelectTrigger className="w-full sm:w-[150px]">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All temperatures</SelectItem>
              {TEMPERATURES.map((t) => (
                <SelectItem key={t} value={t} className="capitalize">
                  {t}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          <Select value={tagFilter} onValueChange={(v: string | null) => setTagFilter(v || 'all')}>
            <SelectTrigger className="w-full sm:w-[170px]">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All tags</SelectItem>
              {tags.map((t) => (
                <SelectItem key={t.id} value={t.id}>
                  {t.name}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          <Button variant="ghost" size="sm" className="h-8 shrink-0 px-2.5 text-xs" onClick={() => setTagDialogOpen(true)}>
            <Plus className="h-3.5 w-3.5" />
            New tag
          </Button>
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          {leadStatusOptions.map((opt) => {
            const active = statuses.has(opt.value as LeadStatus);
            return (
              <button
                key={opt.value}
                type="button"
                onClick={() => toggleStatus(opt.value as LeadStatus)}
                className={cn(
                  'rounded-full border px-2.5 py-1 text-[11px] font-medium transition-colors duration-150 ease-out active:scale-[0.98]',
                  active
                    ? 'border-primary bg-primary text-primary-foreground'
                    : 'border-border text-muted-foreground hover:text-foreground'
                )}
              >
                {opt.label}
              </button>
            );
          })}
        </div>

        {selected.size > 0 && (
          <div className="flex flex-wrap items-center gap-2 rounded-lg border border-border bg-surface-2/60 px-3 py-2">
            <span className="num text-xs font-medium">{selected.size} selected</span>
            <Select value={bulkStatus} onValueChange={(v: string | null) => setBulkStatus(v || '')}>
              <SelectTrigger className="h-7 w-[150px] text-xs">
                <SelectValue placeholder="Set status…" />
              </SelectTrigger>
              <SelectContent>
                {leadStatusOptions.map((opt) => (
                  <SelectItem key={opt.value} value={opt.value}>
                    {opt.label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            <Button variant="outline" size="sm" className="h-7 px-2 text-xs" onClick={handleBulkStatus} disabled={busy || !bulkStatus}>
              Apply status
            </Button>
            <Select value={bulkTagId} onValueChange={(v: string | null) => setBulkTagId(v || '')}>
              <SelectTrigger className="h-7 w-[140px] text-xs">
                <SelectValue placeholder="Assign tag…" />
              </SelectTrigger>
              <SelectContent>
                {tags.map((t) => (
                  <SelectItem key={t.id} value={t.id}>
                    {t.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            <Button variant="outline" size="sm" className="h-7 px-2 text-xs" onClick={handleBulkTag} disabled={busy || !bulkTagId}>
              Assign tag
            </Button>
            <Button
              variant="outline"
              size="sm"
              className="h-7 gap-1 px-2 text-xs text-destructive hover:text-destructive"
              onClick={() => setDeleteTarget('bulk')}
            >
              <Trash2 className="h-3.5 w-3.5" />
              Delete
            </Button>
            <Button variant="ghost" size="sm" className="h-7 px-2 text-xs" onClick={() => setSelected(new Set())}>
              Clear
            </Button>
          </div>
        )}

        {isLoading ? (
          <div className="space-y-2">
            {Array.from({ length: 6 }).map((_, i) => (
              <Skeleton key={i} className="h-12 w-full" />
            ))}
          </div>
        ) : error ? (
          <ErrorState
            title="Failed to load leads"
            message={`${error.message} — if this mentions a missing table, apply supabase/migrations/0008_outreach_module.sql.`}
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
                : 'Try adjusting your search or filters.'
            }
            action={
              leads.length === 0 ? { label: 'Import CSV', onClick: () => setImportOpen(true) } : undefined
            }
          />
        ) : (
          <Card className="overflow-hidden p-0">
            <div className="divide-y divide-border">
              {filtered.map((lead) => (
                <div
                  key={lead.id}
                  className="flex w-full items-center gap-2 px-3 py-2.5 transition-colors duration-150 ease-out hover:bg-surface-2"
                >
                  <input
                    type="checkbox"
                    aria-label={`Select ${lead.full_name || lead.first_name}`}
                    checked={selected.has(lead.id)}
                    onChange={() => toggleSelected(lead.id)}
                    className="h-4 w-4 shrink-0 rounded border-input accent-primary"
                  />
                  <button
                    type="button"
                    onClick={() => setSelectedLead(lead)}
                    className="flex min-w-0 flex-1 items-center gap-3 text-left active:scale-[0.995]"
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
                      {(tagsByLead.get(lead.id) ?? []).length > 0 && (
                        <p className="mt-0.5 flex flex-wrap gap-1">
                          {(tagsByLead.get(lead.id) ?? []).map((tagId) => {
                            const tag = tagById.get(tagId);
                            if (!tag) return null;
                            return (
                              <Badge key={tagId} variant="outline" className="h-4 px-1 text-[10px]">
                                <span
                                  className="mr-1 h-1.5 w-1.5 rounded-full"
                                  style={{ backgroundColor: tag.color }}
                                />
                                {tag.name}
                              </Badge>
                            );
                          })}
                        </p>
                      )}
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
                  <Button
                    variant="ghost"
                    size="icon-xs"
                    title="Edit lead"
                    onClick={() => {
                      setEditLead(lead);
                      setAddOpen(true);
                    }}
                  >
                    <Pencil className="h-3 w-3" />
                  </Button>
                  <Button
                    variant="ghost"
                    size="icon-xs"
                    title="Delete lead"
                    className="text-destructive hover:text-destructive"
                    onClick={() => setDeleteTarget(lead)}
                  >
                    <Trash2 className="h-3 w-3" />
                  </Button>
                </div>
              ))}
            </div>
          </Card>
        )}
      </div>

      <LeadDetailSheet />
      <AddLeadDialog
        key={editLead?.id ?? 'new-lead'}
        open={addOpen}
        onOpenChange={(o) => {
          setAddOpen(o);
          if (!o) setEditLead(null);
        }}
        lead={editLead}
      />
      <CsvImportWizard open={importOpen} onOpenChange={setImportOpen} />

      <Dialog open={!!deleteTarget} onOpenChange={(o) => !o && setDeleteTarget(null)}>
        <DialogContent className="sm:max-w-[420px]">
          <DialogHeader>
            <DialogTitle>Delete {deleteTarget === 'bulk' ? `${selected.size} leads` : 'lead'}?</DialogTitle>
            <DialogDescription>
              This permanently removes the lead record(s) and their outreach history. This cannot be undone.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button variant="outline" onClick={() => setDeleteTarget(null)} disabled={busy}>
              Cancel
            </Button>
            <Button variant="destructive" onClick={handleDelete} disabled={busy}>
              Delete
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={tagDialogOpen} onOpenChange={setTagDialogOpen}>
        <DialogContent className="sm:max-w-[400px]">
          <DialogHeader>
            <DialogTitle>New tag</DialogTitle>
            <DialogDescription>Colored label you can filter and bulk-assign.</DialogDescription>
          </DialogHeader>
          <div className="space-y-3">
            <div className="space-y-1.5">
              <Label htmlFor="tag-name">Name</Label>
              <Input id="tag-name" value={newTagName} onChange={(e) => setNewTagName(e.target.value)} placeholder="Hot lead" />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="tag-color">Color</Label>
              <Input id="tag-color" type="color" value={newTagColor} onChange={(e) => setNewTagColor(e.target.value)} className="h-9 w-full p-1" />
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setTagDialogOpen(false)}>
              Cancel
            </Button>
            <Button onClick={handleCreateTag} disabled={busy || !newTagName.trim()}>
              Create tag
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </DashboardLayout>
  );
}
