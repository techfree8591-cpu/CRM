'use client';

import { useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Loader2, Save, Send, Sparkles } from 'lucide-react';
import { DashboardLayout } from '@/components/layout/dashboard-layout';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { Badge } from '@/components/ui/badge';
import { PageHeader } from '@/components/ui/page-header';
import { EmptyState } from '@/components/ui/empty-state';
import { Tabs, TabsList, TabsTrigger, TabsContent } from '@/components/ui/tabs';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { useOutreachLeads } from '@/hooks/use-outreach';
import { fetchLeadResearch, saveLinkedinDraft } from '@/queries/outreach';
import { createClient } from '@/lib/supabase/client';
import { OutreachTabs } from '@/components/outreach/outreach-tabs';
import { EmailComposerDialog } from '@/components/outreach/email-composer-dialog';

interface Draft {
  subject: string;
  body: string;
}

const REWRITE_ACTIONS = [
  { value: 'shorten', label: 'Shorten' },
  { value: 'more_conversational', label: 'Friendlier' },
  { value: 'more_professional', label: 'Formal' },
  { value: 'stronger_cta', label: 'Stronger CTA' },
  { value: 'less_salesy', label: 'Less salesy' },
  { value: 'new_version', label: 'New version' },
] as const;

export default function OutreachPersonalizationPage() {
  const queryClient = useQueryClient();
  const { data: leads = [] } = useOutreachLeads();
  const [leadId, setLeadId] = useState('');
  const [tone, setTone] = useState('professional');
  const [customInstructions, setCustomInstructions] = useState('');
  const [draft, setDraft] = useState<Draft | null>(null);
  const [linkedinDraft, setLinkedinDraft] = useState('');
  const [emailComposerOpen, setEmailComposerOpen] = useState(false);
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const lead = leads.find((l) => l.id === leadId) ?? null;
  const researchQuery = useQuery({
    queryKey: ['outreach', 'lead-research', leadId],
    queryFn: () => fetchLeadResearch(leadId),
    enabled: !!leadId,
  });
  const research = researchQuery.data?.[0] ?? null;

  const post = async (path: string, payload: Record<string, unknown>) => {
    const res = await fetch(path, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.error || 'Request failed');
    return data;
  };

  const run = async (key: string, fn: () => Promise<void>) => {
    setBusy(key);
    setError(null);
    setNotice(null);
    try {
      await fn();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Request failed');
    } finally {
      setBusy(null);
    }
  };

  const handleResearch = () =>
    run('research', async () => {
      await post('/api/outreach/ai/research', { leadId });
      researchQuery.refetch();
    });

  const handlePersonalize = () =>
    run('personalize', async () => {
      const data = await post('/api/outreach/ai/personalize', { leadId, tone });
      setDraft({
        subject: data.emailDraft?.subject || '',
        body: data.emailDraft?.fullBody || data.emailDraft?.body || '',
      });
    });

  const handleLinkedin = () =>
    run('linkedin', async () => {
      const data = await post('/api/outreach/linkedin/generate', {
        leadId,
        tone,
        customInstructions: customInstructions.trim() || undefined,
      });
      setLinkedinDraft(data.body || '');
    });

  const handleRewrite = (action: string) =>
    run(`rewrite:${action}`, async () => {
      if (!draft) return;
      const data = await post('/api/outreach/ai/rewrite', {
        subject: draft.subject,
        body: draft.body,
        action,
      });
      setDraft({
        subject: data.subject || draft.subject,
        body: data.body || data.rewrittenBody || data.text || draft.body,
      });
    });

  const handleSaveEmailDraft = () =>
    run('save-email', async () => {
      if (!draft) return;
      const supabase = createClient();
      const {
        data: { user },
      } = await supabase.auth.getUser();
      if (!user) throw new Error('Not signed in');
      const { error: insertError } = await supabase.from('outreach_messages').insert({
        user_id: user.id,
        lead_id: leadId,
        channel: 'email',
        message_type: 'initial_outreach',
        subject: draft.subject || null,
        body: draft.body,
        status: 'draft',
        generated_by_ai: true,
        edited_by_user: true,
      });
      if (insertError) throw new Error(insertError.message);
      setNotice('Email draft saved — open the lead’s Messages tab to send it.');
      queryClient.invalidateQueries({ queryKey: ['outreach', 'lead-messages', leadId] });
    });

  const handleSaveLinkedinDraft = () =>
    run('save-linkedin', async () => {
      if (!linkedinDraft.trim()) return;
      await saveLinkedinDraft(leadId, linkedinDraft.trim());
      setNotice('LinkedIn draft saved.');
    });

  return (
    <DashboardLayout>
      <div className="space-y-4">
        <PageHeader
          title="AI Personalizer"
          description="Research a lead, then generate email and LinkedIn drafts. Requires GEMINI_API_KEY in Vercel."
        />
        <OutreachTabs />

        <Card className="space-y-3 p-4">
          <div className="grid gap-3 sm:grid-cols-[1fr_170px_auto] sm:items-end">
            <div className="space-y-1.5">
              <Label>Lead</Label>
              <Select
                value={leadId}
                onValueChange={(v: string | null) => {
                  setLeadId(v || '');
                  setDraft(null);
                  setLinkedinDraft('');
                }}
              >
                <SelectTrigger>
                  <SelectValue placeholder="Pick a lead…" />
                </SelectTrigger>
                <SelectContent>
                  {leads.map((l) => (
                    <SelectItem key={l.id} value={l.id}>
                      {l.full_name || l.company_name || l.email || l.id}
                      {researchQuery.data && l.id === leadId ? '' : ''}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-1.5">
              <Label>Tone</Label>
              <Select value={tone} onValueChange={(v: string | null) => setTone(v || 'professional')}>
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {['professional', 'friendly', 'direct', 'creative'].map((t) => (
                    <SelectItem key={t} value={t} className="capitalize">
                      {t}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <Button variant="outline" size="sm" className="h-8" onClick={handleResearch} disabled={!leadId || busy !== null}>
              {busy === 'research' ? <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" /> : <Sparkles className="mr-1.5 h-3.5 w-3.5" />}
              Research
            </Button>
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="custom-instructions">Custom instructions (optional)</Label>
            <Input
              id="custom-instructions"
              value={customInstructions}
              onChange={(e) => setCustomInstructions(e.target.value)}
              placeholder="e.g. Mention their recent product launch; keep under 80 words"
            />
          </div>

          {lead && (
            <div className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
              <span>
                Score <span className="num font-medium text-foreground">{lead.score}</span>
              </span>
              <span className="capitalize">{lead.temperature}</span>
              {research ? <Badge variant="secondary">Researched</Badge> : <Badge variant="outline">Not researched</Badge>}
              {lead.deal_value != null && <span className="num">Deal ${lead.deal_value}</span>}
            </div>
          )}

          {error && <p className="text-xs text-destructive">{error}</p>}
          {notice && <p className="text-xs text-muted-foreground">{notice}</p>}

          {!leadId ? (
            <EmptyState
              compact
              icon={Sparkles}
              title="Select a lead to personalize"
              description="Pick a lead above — research it, then generate drafts in the tabs below."
            />
          ) : (
            <Tabs defaultValue="email" className="min-h-0 gap-0">
              <TabsList variant="line" className="h-10 w-full justify-start gap-4 rounded-none bg-transparent p-0">
                <TabsTrigger value="email">Cold Email</TabsTrigger>
                <TabsTrigger value="linkedin">LinkedIn Message</TabsTrigger>
              </TabsList>

              <TabsContent value="email" className="space-y-3 pt-4">
                <div className="flex flex-wrap gap-2">
                  <Button size="sm" className="h-8" onClick={handlePersonalize} disabled={busy !== null}>
                    {busy === 'personalize' ? <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" /> : <Sparkles className="mr-1.5 h-3.5 w-3.5" />}
                    Generate email
                  </Button>
                  {draft &&
                    REWRITE_ACTIONS.map((a) => (
                      <Button
                        key={a.value}
                        variant="outline"
                        size="sm"
                        className="h-8 px-2 text-xs"
                        onClick={() => handleRewrite(a.value)}
                        disabled={busy !== null}
                      >
                        {busy === `rewrite:${a.value}` ? (
                          <Loader2 className="mr-1 h-3.5 w-3.5 animate-spin" />
                        ) : null}
                        {a.label}
                      </Button>
                    ))}
                </div>
                {draft ? (
                  <>
                    <div className="space-y-1.5">
                      <Label htmlFor="draft-subject">Subject</Label>
                      <Input id="draft-subject" value={draft.subject} onChange={(e) => setDraft({ ...draft, subject: e.target.value })} />
                    </div>
                    <div className="space-y-1.5">
                      <Label htmlFor="draft-body">Email draft</Label>
                      <Textarea id="draft-body" rows={8} value={draft.body} onChange={(e) => setDraft({ ...draft, body: e.target.value })} />
                    </div>
                    <div className="flex gap-2">
                      <Button variant="outline" size="sm" className="h-8" onClick={handleSaveEmailDraft} disabled={busy !== null}>
                        {busy === 'save-email' ? <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" /> : <Save className="mr-1.5 h-3.5 w-3.5" />}
                        Save draft
                      </Button>
                      <Button size="sm" className="h-8" onClick={() => setEmailComposerOpen(true)} disabled={busy !== null || !lead?.email}>
                        <Send className="mr-1.5 h-3.5 w-3.5" />
                        Send email
                      </Button>
                    </div>
                  </>
                ) : (
                  <p className="text-xs text-muted-foreground">
                    No email draft yet — click Generate email. Research first for sharper personalization.
                  </p>
                )}
              </TabsContent>

              <TabsContent value="linkedin" className="space-y-3 pt-4">
                <div className="flex flex-wrap gap-2">
                  <Button size="sm" className="h-8" onClick={handleLinkedin} disabled={busy !== null}>
                    {busy === 'linkedin' ? <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" /> : <Sparkles className="mr-1.5 h-3.5 w-3.5" />}
                    Generate LinkedIn message
                  </Button>
                </div>
                {linkedinDraft ? (
                  <>
                    <Textarea rows={6} value={linkedinDraft} onChange={(e) => setLinkedinDraft(e.target.value)} className="text-[13px]" />
                    <Button variant="outline" size="sm" className="h-8" onClick={handleSaveLinkedinDraft} disabled={busy !== null}>
                      {busy === 'save-linkedin' ? <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" /> : <Save className="mr-1.5 h-3.5 w-3.5" />}
                      Save draft
                    </Button>
                  </>
                ) : (
                  <p className="text-xs text-muted-foreground">
                    No LinkedIn draft yet — generate one with the tone and custom instructions above.
                  </p>
                )}
              </TabsContent>
            </Tabs>
          )}

          {research && (
            <div className="space-y-1 rounded-md border border-border bg-surface-2/40 px-3 py-2 text-[13px]">
              <p className="text-xs font-medium text-muted-foreground">Latest research</p>
              {research.company_summary && <p>{research.company_summary}</p>}
              {research.suggested_offer && (
                <p>
                  <span className="text-muted-foreground">Suggested offer:</span> {research.suggested_offer}
                </p>
              )}
            </div>
          )}
        </Card>
      </div>

      <EmailComposerDialog
        lead={lead}
        open={emailComposerOpen}
        onOpenChange={setEmailComposerOpen}
        initialSubject={draft?.subject}
        initialBody={draft?.body}
      />
    </DashboardLayout>
  );
}
