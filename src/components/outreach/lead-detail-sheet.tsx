'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { useQuery } from '@tanstack/react-query';
import { Loader2, Mail, MessageSquare, Save, Sparkles, UserCheck } from 'lucide-react';
import { format } from 'date-fns';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Textarea } from '@/components/ui/textarea';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { Tabs, TabsList, TabsTrigger, TabsContent } from '@/components/ui/tabs';
import {
  RecordSheet,
  RecordSheetBody,
  RecordSheetField,
  RecordSheetFooter,
  RecordSheetHeader,
  RecordSheetTabBar,
} from '@/components/ui/record-sheet';
import { useOutreachStore } from '@/stores/outreach-store';
import { useClientStore } from '@/stores/client-store';
import { useConvertLeadToClient, useUpdateLeadStatus } from '@/hooks/use-outreach';
import {
  fetchLeadResearch,
  fetchLeadMessages,
  fetchLeadInteractions,
  fetchLeadLinkedinMessages,
  saveLeadNotes,
  saveLinkedinDraft,
} from '@/queries/outreach';
import { formatCurrency } from '@/lib/format';
import { LeadStatusBadge, LeadTemperatureDot, leadStatusOptions } from './lead-badges';
import { EmailComposerDialog } from './email-composer-dialog';
import type { Lead } from '@/types/outreach';
import type { Client } from '@/types/database';

export function LeadDetailSheet() {
  const router = useRouter();
  const selectedLead = useOutreachStore((s) => s.selectedLead);
  const setSelectedLead = useOutreachStore((s) => s.setSelectedLead);
  const setSelectedClient = useClientStore((s) => s.setSelectedClient);

  const [emailOpen, setEmailOpen] = useState(false);
  const [createProject, setCreateProject] = useState(false);
  const [createProposal, setCreateProposal] = useState(false);
  const [proposalId, setProposalId] = useState<string | null>(null);
  const [convertedClient, setConvertedClient] = useState<Client | null>(null);
  const [linkedinDraft, setLinkedinDraft] = useState('');
  const [linkedinBusy, setLinkedinBusy] = useState(false);
  const [researchBusy, setResearchBusy] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);
  const [notesDraft, setNotesDraft] = useState<string | null>(null);
  const [savingNotes, setSavingNotes] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);

  const leadId = selectedLead?.id ?? '';
  const researchQuery = useQuery({
    queryKey: ['outreach', 'lead-research', leadId],
    queryFn: () => fetchLeadResearch(leadId),
    enabled: !!leadId,
  });
  const messagesQuery = useQuery({
    queryKey: ['outreach', 'lead-messages', leadId],
    queryFn: () => fetchLeadMessages(leadId),
    enabled: !!leadId,
  });
  const interactionsQuery = useQuery({
    queryKey: ['outreach', 'lead-interactions', leadId],
    queryFn: () => fetchLeadInteractions(leadId),
    enabled: !!leadId,
  });
  const linkedinQuery = useQuery({
    queryKey: ['outreach', 'lead-linkedin', leadId],
    queryFn: () => fetchLeadLinkedinMessages(leadId),
    enabled: !!leadId,
  });

  const convertMutation = useConvertLeadToClient();
  const statusMutation = useUpdateLeadStatus();

  const open = !!selectedLead;
  const lead: Lead | null = selectedLead;
  const isConverted = Boolean(lead?.converted_client_id || convertedClient);

  const handleCreateProposal = async () => {
    if (!lead) return;
    setActionError(null);
    setNotice(null);
    try {
      const { createClient } = await import('@/lib/supabase/client');
      const supabase = createClient();
      const {
        data: { user },
      } = await supabase.auth.getUser();
      if (!user) throw new Error('Not authenticated');

      const latest = researchQuery.data?.[0] ?? null;
      const companyLabel = lead.company_name || lead.full_name || 'Lead';
      const lines = [
        `# Proposal — ${companyLabel}`,
        '',
        `Prepared for ${lead.full_name || companyLabel}${lead.job_title ? `, ${lead.job_title}` : ''}${lead.company_name ? ` at ${lead.company_name}` : ''}.`,
        '',
        latest?.suggested_offer ? `## Suggested offer\n\n${latest.suggested_offer}` : null,
        lead.deal_value != null ? `## Indicative value\n\n$${lead.deal_value.toLocaleString()}` : null,
        latest?.business_problems ? `## Pain points we heard\n\n${latest.business_problems}` : null,
        latest?.personalization_points ? `## Talking points\n\n${latest.personalization_points}` : null,
        latest?.company_summary ? `## About the company\n\n${latest.company_summary}` : null,
        latest?.prospect_summary ? `## About the prospect\n\n${latest.prospect_summary}` : null,
        '## Next steps\n\n1. Discovery call to confirm scope\n2. Tailored proposal with timelines\n3. Kickoff',
      ].filter(Boolean);

      const { data: created, error: insertError } = await supabase
        .from('knowledge_base')
        .insert({
          user_id: user.id,
          title: `Proposal — ${companyLabel}`,
          content: lines.join('\n'),
          category: 'proposal',
          tags: ['outreach', 'proposal'],
        })
        .select('id')
        .single();
      if (insertError) throw new Error(insertError.message);
      setProposalId(created?.id ?? null);
      setNotice('Draft proposal created in Knowledge Hub.');
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Failed to create proposal');
    }
  };

  const handleConvert = async () => {
    if (!lead) return;
    setActionError(null);
    try {
      const result = await convertMutation.mutateAsync({
        leadId: lead.id,
        createProject,
      });
      setConvertedClient(result.client);
      setSelectedLead({ ...lead, status: 'client', converted_client_id: result.client.id });
      if (createProposal && !result.alreadyConverted) {
        await handleCreateProposal();
      }
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Conversion failed');
    }
  };

  const handleResearch = async () => {
    if (!lead) return;
    setResearchBusy(true);
    setActionError(null);
    try {
      const res = await fetch('/api/outreach/ai/research', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ leadId: lead.id }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || 'AI research failed');
      researchQuery.refetch();
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'AI research failed');
    } finally {
      setResearchBusy(false);
    }
  };

  const handleLinkedin = async () => {
    if (!lead) return;
    setLinkedinBusy(true);
    setActionError(null);
    try {
      const res = await fetch('/api/outreach/linkedin/generate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ leadId: lead.id }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || 'LinkedIn generation failed');
      setLinkedinDraft(data.body || '');
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'LinkedIn generation failed');
    } finally {
      setLinkedinBusy(false);
    }
  };

  const handleSaveLinkedinDraft = async () => {
    if (!lead || !linkedinDraft.trim()) return;
    setActionError(null);
    setNotice(null);
    try {
      await saveLinkedinDraft(lead.id, linkedinDraft.trim());
      setNotice('LinkedIn draft saved.');
      linkedinQuery.refetch();
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Failed to save LinkedIn draft');
    }
  };

  const handleSaveNotes = async () => {
    if (!lead || notesDraft === null) return;
    setSavingNotes(true);
    setActionError(null);
    setNotice(null);
    try {
      await saveLeadNotes(lead.id, notesDraft);
      setSelectedLead({ ...lead, notes: notesDraft });
      setNotice('Notes saved.');
      interactionsQuery.refetch();
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Failed to save notes');
    } finally {
      setSavingNotes(false);
    }
  };

  const research = researchQuery.data?.[0] ?? null;

  return (
    <>
      <RecordSheet open={open} onOpenChange={(o) => !o && setSelectedLead(null)}>
        {lead && (
          <>
            <RecordSheetHeader
              title={lead.full_name || `${lead.first_name} ${lead.last_name}`.trim() || 'Lead'}
              description={lead.company_name || undefined}
              media={
                <div className="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-border bg-surface-2">
                  <LeadTemperatureDot temperature={lead.temperature} />
                </div>
              }
              meta={
                <>
                  <LeadStatusBadge status={lead.status} />
                  {lead.deal_value != null && (
                    <span className="num text-[11px] text-muted-foreground">
                      {formatCurrency(lead.deal_value)}
                    </span>
                  )}
                  {lead.job_title && (
                    <span className="text-[11px] text-muted-foreground">{lead.job_title}</span>
                  )}
                </>
              }
              actions={
                <Button
                  variant="outline"
                  size="sm"
                  className="h-7 gap-1.5 px-2 text-xs"
                  onClick={() => setEmailOpen(true)}
                  disabled={!lead.email}
                >
                  <Mail className="h-3.5 w-3.5" />
                  Email
                </Button>
              }
            />

            <Tabs defaultValue="overview" className="min-h-0 flex-1 flex-col gap-0">
              <RecordSheetTabBar>
                <TabsList
                  variant="line"
                  className="h-10 w-full justify-start gap-4 rounded-none bg-transparent p-0"
                >
                  <TabsTrigger value="overview">Overview</TabsTrigger>
                  <TabsTrigger value="research">AI Research</TabsTrigger>
                  <TabsTrigger value="messages">Messages &amp; LinkedIn</TabsTrigger>
                  <TabsTrigger value="timeline">Timeline</TabsTrigger>
                  <TabsTrigger value="notes">Notes</TabsTrigger>
                </TabsList>
              </RecordSheetTabBar>

              <RecordSheetBody className="min-h-0">
                {actionError && (
                  <p className="mb-3 rounded-md border border-destructive/30 bg-destructive/10 px-3 py-2 text-xs text-destructive">
                    {actionError}
                  </p>
                )}

                <TabsContent value="overview" className="space-y-1">
                  <RecordSheetField label="Email">
                    {lead.email ? <span className="num">{lead.email}</span> : '—'}
                  </RecordSheetField>
                  <RecordSheetField label="Phone">
                    {lead.phone ? <span className="num">{lead.phone}</span> : '—'}
                  </RecordSheetField>
                  <RecordSheetField label="Company">{lead.company_name || '—'}</RecordSheetField>
                  <RecordSheetField label="Title">{lead.job_title || '—'}</RecordSheetField>
                  <RecordSheetField label="Website">
                    {lead.website ? <span className="num">{lead.website}</span> : '—'}
                  </RecordSheetField>
                  <RecordSheetField label="LinkedIn">
                    {lead.linkedin_url ? <span className="num">{lead.linkedin_url}</span> : '—'}
                  </RecordSheetField>
                  <RecordSheetField label="Source">{lead.source || '—'}</RecordSheetField>
                  <RecordSheetField label="Score">
                    <span className="num">{lead.score}</span>
                  </RecordSheetField>
                  <RecordSheetField label="Deal value">
                    {lead.deal_value != null ? (
                      <span className="num">{formatCurrency(lead.deal_value)}</span>
                    ) : (
                      '—'
                    )}
                  </RecordSheetField>
                  <RecordSheetField label="Added">
                    <span className="num">
                      {format(new Date(lead.created_at), 'MMM d, yyyy')}
                    </span>
                  </RecordSheetField>

                  <div className="flex items-center justify-between gap-4 py-2">
                    <span className="shrink-0 text-xs text-muted-foreground">Status</span>
                    <Select
                      value={lead.status}
                      onValueChange={(v: string | null) => {
                        if (v) statusMutation.mutate({ id: lead.id, status: v as Lead['status'] });
                      }}
                    >
                      <SelectTrigger className="w-[180px]">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        {leadStatusOptions.map((opt) => (
                          <SelectItem key={opt.value} value={opt.value}>
                            {opt.label}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>

                  {lead.notes && (
                    <div className="pt-2">
                      <p className="text-xs text-muted-foreground">Notes</p>
                      <p className="mt-1 whitespace-pre-wrap text-[13px]">{lead.notes}</p>
                    </div>
                  )}

                  <div className="mt-4 space-y-3 rounded-lg border border-border bg-surface-2/40 p-3">
                    {isConverted ? (
                      <>
                        <Badge variant="default" className="gap-1">
                          <UserCheck className="h-3 w-3" />
                          Converted to client
                        </Badge>
                        <div className="flex flex-wrap gap-2">
                          <Button
                            variant="outline"
                            size="sm"
                            onClick={() => {
                              if (convertedClient) setSelectedClient(convertedClient);
                              router.push('/clients');
                            }}
                          >
                            Open client record
                          </Button>
                          {proposalId ? (
                            <Button variant="outline" size="sm" onClick={() => router.push('/knowledge')}>
                              Open proposal draft
                            </Button>
                          ) : (
                            <Button variant="outline" size="sm" onClick={handleCreateProposal}>
                              <Sparkles className="mr-1.5 h-3.5 w-3.5" />
                              Generate AI proposal
                            </Button>
                          )}
                        </div>
                      </>
                    ) : (
                      <>
                        <p className="text-[13px] font-medium">Convert to client</p>
                        <label className="flex cursor-pointer items-center gap-2 text-xs text-muted-foreground">
                          <input
                            type="checkbox"
                            checked={createProject}
                            onChange={(e) => setCreateProject(e.target.checked)}
                            className="h-4 w-4 rounded border-input accent-primary"
                          />
                          Also create an initial project (from AI suggested offer / deal value)
                        </label>
                        <label className="flex cursor-pointer items-center gap-2 text-xs text-muted-foreground">
                          <input
                            type="checkbox"
                            checked={createProposal}
                            onChange={(e) => setCreateProposal(e.target.checked)}
                            className="h-4 w-4 rounded border-input accent-primary"
                          />
                          Create draft proposal in Knowledge Hub (from AI research)
                        </label>
                        <Button
                          size="sm"
                          onClick={handleConvert}
                          disabled={convertMutation.isPending}
                        >
                          {convertMutation.isPending ? (
                            <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                          ) : (
                            <UserCheck className="mr-2 h-4 w-4" />
                          )}
                          Convert to client
                        </Button>
                      </>
                    )}
                  </div>
                </TabsContent>

                <TabsContent value="research" className="space-y-3">
                  <div className="flex items-center justify-between">
                    <p className="text-[13px] font-medium">AI research</p>
                    <Button
                      variant="outline"
                      size="sm"
                      className="h-7 gap-1.5 px-2 text-xs"
                      onClick={handleResearch}
                      disabled={researchBusy}
                    >
                      {researchBusy ? (
                        <Loader2 className="h-3.5 w-3.5 animate-spin" />
                      ) : (
                        <Sparkles className="h-3.5 w-3.5" />
                      )}
                      Run research
                    </Button>
                  </div>
                  {researchBusy || researchQuery.isLoading ? (
                    <p className="text-xs text-muted-foreground">Loading research…</p>
                  ) : research ? (
                    <div className="space-y-3 text-[13px] leading-relaxed">
                      {research.company_summary && (
                        <div>
                          <p className="text-xs text-muted-foreground">Company</p>
                          <p>{research.company_summary}</p>
                        </div>
                      )}
                      {research.prospect_summary && (
                        <div>
                          <p className="text-xs text-muted-foreground">Prospect</p>
                          <p>{research.prospect_summary}</p>
                        </div>
                      )}
                      {research.business_problems && (
                        <div>
                          <p className="text-xs text-muted-foreground">Business problems</p>
                          <p className="whitespace-pre-wrap">{research.business_problems}</p>
                        </div>
                      )}
                      {research.suggested_offer && (
                        <div>
                          <p className="text-xs text-muted-foreground">Suggested offer</p>
                          <p>{research.suggested_offer}</p>
                        </div>
                      )}
                    </div>
                  ) : (
                    <p className="text-xs text-muted-foreground">
                      No research yet — run AI research to personalize outreach. Requires
                      GEMINI_API_KEY in Vercel.
                    </p>
                  )}
                </TabsContent>

                <TabsContent value="messages" className="space-y-4">
                  <div className="space-y-2">
                    <div className="flex items-center justify-between">
                      <p className="text-[13px] font-medium">LinkedIn draft</p>
                      <div className="flex gap-1.5">
                        <Button
                          variant="outline"
                          size="sm"
                          className="h-7 gap-1.5 px-2 text-xs"
                          onClick={handleLinkedin}
                          disabled={linkedinBusy}
                        >
                          {linkedinBusy ? (
                            <Loader2 className="h-3.5 w-3.5 animate-spin" />
                          ) : (
                            <MessageSquare className="h-3.5 w-3.5" />
                          )}
                          Generate
                        </Button>
                        <Button
                          variant="outline"
                          size="sm"
                          className="h-7 px-2 text-xs"
                          onClick={() => setEmailOpen(true)}
                          disabled={!lead.email}
                        >
                          <Mail className="mr-1.5 h-3.5 w-3.5" />
                          Email
                        </Button>
                      </div>
                    </div>
                    {linkedinDraft && (
                      <>
                        <Textarea
                          value={linkedinDraft}
                          onChange={(e) => setLinkedinDraft(e.target.value)}
                          rows={5}
                          className="text-[13px]"
                        />
                        <Button
                          variant="outline"
                          size="sm"
                          className="h-7 gap-1.5 px-2 text-xs"
                          onClick={handleSaveLinkedinDraft}
                        >
                          <Save className="h-3.5 w-3.5" />
                          Save draft
                        </Button>
                      </>
                    )}
                    {(linkedinQuery.data ?? []).length > 0 && (
                      <div className="space-y-1.5">
                        <p className="text-xs text-muted-foreground">Saved LinkedIn drafts</p>
                        {(linkedinQuery.data ?? []).slice(0, 3).map((m) => (
                          <div key={m.id} className="rounded-md border border-border px-3 py-2">
                            <p className="line-clamp-2 text-[13px]">{m.message_body}</p>
                            <p className="num mt-0.5 text-[11px] text-muted-foreground">
                              {m.status} · {format(new Date(m.created_at), 'MMM d, yyyy')}
                            </p>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>

                  <div className="space-y-2">
                    <p className="text-[13px] font-medium">Email messages</p>
                    {messagesQuery.isLoading ? (
                      <p className="text-xs text-muted-foreground">Loading…</p>
                    ) : (messagesQuery.data ?? []).length === 0 ? (
                      <p className="text-xs text-muted-foreground">No emails sent yet.</p>
                    ) : (
                      (messagesQuery.data ?? []).map((m) => (
                        <div key={m.id} className="rounded-md border border-border px-3 py-2">
                          <div className="flex items-center justify-between gap-2">
                            <p className="truncate text-[13px] font-medium">
                              {m.subject || '(no subject)'}
                            </p>
                            <Badge variant="outline">{m.status}</Badge>
                          </div>
                          <p className="num mt-0.5 text-[11px] text-muted-foreground">
                            {format(new Date(m.created_at), 'MMM d, yyyy')}
                          </p>
                        </div>
                      ))
                    )}
                  </div>

                  <div className="space-y-2">
                    <p className="text-[13px] font-medium">Activity</p>
                    {(interactionsQuery.data ?? []).length === 0 ? (
                      <p className="text-xs text-muted-foreground">No interactions logged.</p>
                    ) : (
                      (interactionsQuery.data ?? []).slice(0, 5).map((i) => (
                        <div key={i.id} className="flex items-baseline justify-between gap-3">
                          <p className="text-[13px]">
                            {i.type.replaceAll('_', ' ')}
                            {i.subject ? <span className="text-muted-foreground"> — {i.subject}</span> : null}
                          </p>
                          <span className="num shrink-0 text-[11px] text-muted-foreground">
                            {format(new Date(i.occurred_at), 'MMM d')}
                          </span>
                        </div>
                      ))
                    )}
                  </div>
                </TabsContent>

                <TabsContent value="timeline" className="space-y-2">
                  <p className="text-[13px] font-medium">Interaction timeline</p>
                  {interactionsQuery.isLoading ? (
                    <p className="text-xs text-muted-foreground">Loading…</p>
                  ) : (interactionsQuery.data ?? []).length === 0 ? (
                    <p className="text-xs text-muted-foreground">No interactions logged yet.</p>
                  ) : (
                    (interactionsQuery.data ?? []).map((i) => (
                      <div key={i.id} className="rounded-md border border-border px-3 py-2">
                        <div className="flex items-center justify-between gap-2">
                          <p className="text-[13px] font-medium capitalize">
                            {i.type.replaceAll('_', ' ')}
                          </p>
                          <span className="num shrink-0 text-[11px] text-muted-foreground">
                            {format(new Date(i.occurred_at), 'MMM d, yyyy')}
                          </span>
                        </div>
                        {i.subject && <p className="mt-0.5 text-[13px]">{i.subject}</p>}
                        {i.content && (
                          <p className="mt-0.5 line-clamp-3 text-xs text-muted-foreground">{i.content}</p>
                        )}
                      </div>
                    ))
                  )}
                </TabsContent>

                <TabsContent value="notes" className="space-y-3">
                  <p className="text-[13px] font-medium">Notes</p>
                  <Textarea
                    value={notesDraft ?? lead.notes ?? ''}
                    onChange={(e) => setNotesDraft(e.target.value)}
                    rows={10}
                    placeholder="Context, call notes, objections, next steps…"
                    className="text-[13px]"
                  />
                  <div className="flex items-center gap-2">
                    <Button size="sm" className="h-8" onClick={handleSaveNotes} disabled={savingNotes}>
                      {savingNotes ? (
                        <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                      ) : (
                        <Save className="mr-2 h-4 w-4" />
                      )}
                      Save notes
                    </Button>
                    {notice && <p className="text-xs text-muted-foreground">{notice}</p>}
                  </div>
                </TabsContent>
              </RecordSheetBody>
            </Tabs>

            <RecordSheetFooter>
              <p className="text-[11px] text-muted-foreground">
                <kbd className="rounded border border-border px-1 font-mono text-[10px]">Esc</kbd>{' '}
                closes
              </p>
              <Button variant="outline" size="sm" onClick={() => setSelectedLead(null)}>
                Close
              </Button>
            </RecordSheetFooter>
          </>
        )}
      </RecordSheet>

      <EmailComposerDialog lead={lead} open={emailOpen} onOpenChange={setEmailOpen} />
    </>
  );
}
