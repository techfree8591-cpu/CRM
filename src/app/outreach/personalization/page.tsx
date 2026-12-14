'use client';

import { useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Loader2, Save, Sparkles } from 'lucide-react';
import { DashboardLayout } from '@/components/layout/dashboard-layout';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { PageHeader } from '@/components/ui/page-header';
import { EmptyState } from '@/components/ui/empty-state';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { useOutreachLeads } from '@/hooks/use-outreach';
import { fetchLeadResearch } from '@/queries/outreach';
import { createClient } from '@/lib/supabase/client';
import { OutreachTabs } from '@/components/outreach/outreach-tabs';

interface Draft {
  subject: string;
  body: string;
}

export default function OutreachPersonalizationPage() {
  const queryClient = useQueryClient();
  const { data: leads = [] } = useOutreachLeads();
  const [leadId, setLeadId] = useState('');
  const [tone, setTone] = useState('professional');
  const [draft, setDraft] = useState<Draft | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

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

  const handleResearch = async () => {
    if (!leadId) return;
    setBusy('research');
    setError(null);
    try {
      await post('/api/outreach/ai/research', { leadId });
      researchQuery.refetch();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'AI research failed');
    } finally {
      setBusy(null);
    }
  };

  const handlePersonalize = async () => {
    if (!leadId) return;
    setBusy('personalize');
    setError(null);
    try {
      const data = await post('/api/outreach/ai/personalize', { leadId, tone });
      setDraft({
        subject: data.emailDraft?.subject || '',
        body: data.emailDraft?.fullBody || data.emailDraft?.body || '',
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Personalization failed');
    } finally {
      setBusy(null);
    }
  };

  const handleSaveDraft = async () => {
    if (!leadId || !draft) return;
    setBusy('save');
    setError(null);
    setNotice(null);
    try {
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
      setNotice('Draft saved — open the lead’s Messages tab to send it.');
      queryClient.invalidateQueries({ queryKey: ['outreach', 'lead-messages', leadId] });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Save failed');
    } finally {
      setBusy(null);
    }
  };

  return (
    <DashboardLayout>
      <div className="space-y-4">
        <PageHeader
          title="AI Personalizer"
          description="Research a lead, then generate a personalized email draft. Requires GEMINI_API_KEY in Vercel."
        />
        <OutreachTabs />

        <Card className="space-y-3 p-4">
          <div className="grid gap-3 sm:grid-cols-[1fr_180px_auto_auto]">
            <div className="space-y-1.5">
              <Label>Lead</Label>
              <Select value={leadId} onValueChange={(v: string | null) => { setLeadId(v || ''); setDraft(null); }}>
                <SelectTrigger>
                  <SelectValue placeholder="Pick a lead…" />
                </SelectTrigger>
                <SelectContent>
                  {leads.map((l) => (
                    <SelectItem key={l.id} value={l.id}>
                      {l.full_name || l.company_name || l.email || l.id}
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
            <div className="flex items-end gap-2">
              <Button variant="outline" size="sm" className="h-8" onClick={handleResearch} disabled={!leadId || busy !== null}>
                {busy === 'research' ? <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" /> : <Sparkles className="mr-1.5 h-3.5 w-3.5" />}
                Research
              </Button>
              <Button size="sm" className="h-8" onClick={handlePersonalize} disabled={!leadId || busy !== null}>
                {busy === 'personalize' ? <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" /> : <Sparkles className="mr-1.5 h-3.5 w-3.5" />}
                Personalize
              </Button>
            </div>
          </div>

          {error && <p className="text-xs text-destructive">{error}</p>}
          {notice && <p className="text-xs text-muted-foreground">{notice}</p>}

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

          {draft ? (
            <div className="space-y-2">
              <div className="space-y-1.5">
                <Label htmlFor="draft-subject">Subject</Label>
                <Input id="draft-subject" value={draft.subject} onChange={(e) => setDraft({ ...draft, subject: e.target.value })} />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="draft-body">Email draft</Label>
                <Textarea id="draft-body" rows={8} value={draft.body} onChange={(e) => setDraft({ ...draft, body: e.target.value })} />
              </div>
              <Button variant="outline" size="sm" className="h-8" onClick={handleSaveDraft} disabled={busy !== null}>
                {busy === 'save' ? <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" /> : <Save className="mr-1.5 h-3.5 w-3.5" />}
                Save as draft
              </Button>
            </div>
          ) : (
            leadId && !research && (
              <EmptyState
                compact
                icon={Sparkles}
                title="No draft yet"
                description="Run research first, then personalize — drafts are saved to the lead, never auto-sent."
              />
            )
          )}
        </Card>
      </div>
    </DashboardLayout>
  );
}
