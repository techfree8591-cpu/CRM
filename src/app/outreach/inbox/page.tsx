'use client';

import { useMemo, useState } from 'react';
import Link from 'next/link';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { format } from 'date-fns';
import { Inbox, Loader2, Send, Sparkles } from 'lucide-react';
import { DashboardLayout } from '@/components/layout/dashboard-layout';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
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
import { fetchIncomingMessages } from '@/queries/outreach';
import { createClient } from '@/lib/supabase/client';
import { OutreachTabs } from '@/components/outreach/outreach-tabs';
import { cn } from '@/lib/utils';
import type { IncomingMessage } from '@/types/outreach';

const CLASSIFICATIONS = [
  'positive',
  'question',
  'objection',
  'neutral',
  'negative',
  'unsubscribe',
  'out_of_office',
  'wrong_person',
  'referral',
  'meeting_request',
  'unknown',
] as const;

export default function OutreachInboxPage() {
  const queryClient = useQueryClient();
  const [classification, setClassification] = useState('all');
  const [sentiment, setSentiment] = useState('all');
  const [search, setSearch] = useState('');
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [replyBody, setReplyBody] = useState('');
  const [replySubject, setReplySubject] = useState('');
  const [busy, setBusy] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const { data: messages = [], isLoading, error: loadError, refetch } = useQuery({
    queryKey: ['outreach', 'inbox'],
    queryFn: fetchIncomingMessages,
  });

  const filtered = useMemo(() => {
    let list = messages;
    if (classification !== 'all') list = list.filter((m) => m.classification === classification);
    if (sentiment !== 'all') list = list.filter((m) => m.sentiment === sentiment);
    const q = search.trim().toLowerCase();
    if (q) {
      list = list.filter(
        (m) =>
          m.from_email?.toLowerCase().includes(q) ||
          m.subject?.toLowerCase().includes(q) ||
          m.body?.toLowerCase().includes(q)
      );
    }
    return list;
  }, [messages, classification, sentiment, search]);

  const selected: IncomingMessage | null =
    messages.find((m) => m.id === selectedId) ?? filtered[0] ?? null;

  const postReply = async (payload: Record<string, unknown>) => {
    const res = await fetch('/api/outreach/inbox/reply', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.error || 'Reply action failed');
    return data;
  };

  const handleGenerate = async () => {
    if (!selected) return;
    setBusy('generate');
    setError(null);
    setNotice(null);
    try {
      const data = await postReply({ action: 'generate', incomingMessageId: selected.id });
      const reply = data.reply || data;
      setReplyBody(reply.body || '');
      setReplySubject(reply.subject || `Re: ${selected.subject || 'your message'}`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'AI reply generation failed');
    } finally {
      setBusy(null);
    }
  };

  const handleSend = async () => {
    if (!selected || !replyBody.trim()) return;
    setBusy('send');
    setError(null);
    setNotice(null);
    try {
      await postReply({
        action: 'send',
        incomingMessageId: selected.id,
        body: replyBody.trim(),
        subject: replySubject.trim() || undefined,
      });
      setNotice('Reply sent.');
      setReplyBody('');
      queryClient.invalidateQueries({ queryKey: ['outreach', 'inbox'] });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Send failed');
    } finally {
      setBusy(null);
    }
  };

  const handleMarkReviewed = async () => {
    if (!selected) return;
    setBusy('review');
    setError(null);
    try {
      const supabase = createClient();
      const { error: updateError } = await supabase
        .from('incoming_messages')
        .update({ requires_human_review: false })
        .eq('id', selected.id);
      if (updateError) throw new Error(updateError.message);
      setNotice('Marked reviewed.');
      queryClient.invalidateQueries({ queryKey: ['outreach', 'inbox'] });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Update failed');
    } finally {
      setBusy(null);
    }
  };

  return (
    <DashboardLayout>
      <div className="space-y-4">
        <PageHeader
          title="Inbox"
          description="Replies classified by AI — positive signals surface here first."
        />
        <OutreachTabs />

        <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
          <Input
            placeholder="Search sender, subject, or body…"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="sm:max-w-xs"
          />
          <Select value={classification} onValueChange={(v: string | null) => setClassification(v || 'all')}>
            <SelectTrigger className="w-full sm:w-[180px]">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All classifications</SelectItem>
              {CLASSIFICATIONS.map((c) => (
                <SelectItem key={c} value={c} className="capitalize">
                  {c.replaceAll('_', ' ')}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          <Select value={sentiment} onValueChange={(v: string | null) => setSentiment(v || 'all')}>
            <SelectTrigger className="w-full sm:w-[150px]">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All sentiments</SelectItem>
              {['positive', 'neutral', 'negative'].map((s) => (
                <SelectItem key={s} value={s} className="capitalize">
                  {s}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>

        {isLoading ? (
          <div className="space-y-2">
            {Array.from({ length: 4 }).map((_, i) => (
              <Skeleton key={i} className="h-16 w-full" />
            ))}
          </div>
        ) : loadError ? (
          <ErrorState
            title="Failed to load inbox"
            message={`${loadError.message} — if this mentions a missing table, apply supabase/migrations/0008_outreach_module.sql.`}
            onRetry={() => refetch()}
          />
        ) : filtered.length === 0 ? (
          <EmptyState
            compact
            icon={Inbox}
            title="No replies yet"
            description="Inbound email replies (via Resend webhooks) will appear here classified positive, question, objection, and more."
          />
        ) : (
          <div className="grid gap-3 lg:grid-cols-[minmax(280px,380px)_1fr]">
            <div className="space-y-2">
              {filtered.map((m) => (
                <button
                  key={m.id}
                  type="button"
                  onClick={() => {
                    setSelectedId(m.id);
                    setReplyBody('');
                    setReplySubject('');
                    setNotice(null);
                    setError(null);
                  }}
                  className={cn(
                    'w-full rounded-lg border px-3 py-2.5 text-left transition-colors duration-150 ease-out active:scale-[0.99]',
                    selected?.id === m.id
                      ? 'border-primary bg-surface-2'
                      : 'border-border hover:bg-surface-2/60'
                  )}
                >
                  <p className="truncate text-[13px] font-medium">{m.subject || '(no subject)'}</p>
                  <p className="num truncate text-[11px] text-muted-foreground">{m.from_email}</p>
                  <p className="mt-1 flex flex-wrap gap-1">
                    <Badge variant="secondary" className="capitalize">{m.classification}</Badge>
                    {m.sentiment === 'positive' && <Badge>Positive</Badge>}
                    {m.requires_human_review && <Badge variant="outline">Needs review</Badge>}
                  </p>
                </button>
              ))}
            </div>

            {selected && (
              <Card className="space-y-3 p-4">
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div className="min-w-0">
                    <p className="truncate text-sm font-semibold">{selected.subject || '(no subject)'}</p>
                    <p className="num text-[11px] text-muted-foreground">
                      {selected.from_email} · {format(new Date(selected.created_at), 'MMM d, yyyy')}
                    </p>
                  </div>
                  <div className="flex gap-1.5">
                    <Badge variant="secondary" className="capitalize">{selected.classification}</Badge>
                    <Button
                      variant="outline"
                      size="sm"
                      className="h-7 px-2 text-xs"
                      onClick={handleMarkReviewed}
                      disabled={busy !== null || !selected.requires_human_review}
                    >
                      Mark reviewed
                    </Button>
                  </div>
                </div>

                {selected.ai_summary && (
                  <div className="rounded-md border border-border bg-surface-2/40 px-3 py-2">
                    <p className="text-xs font-medium text-muted-foreground">AI summary</p>
                    <p className="mt-0.5 text-[13px]">{selected.ai_summary}</p>
                  </div>
                )}
                <p className="whitespace-pre-wrap text-[13px] leading-relaxed">{selected.body}</p>

                {selected.lead_id && (
                  <p className="text-xs text-muted-foreground">
                    Linked lead —{' '}
                    <Link href="/outreach/leads" className="underline underline-offset-2">
                      open in Leads workspace
                    </Link>
                  </p>
                )}

                <div className="space-y-2 border-t border-border pt-3">
                  <div className="flex items-center justify-between">
                    <p className="text-[13px] font-medium">Reply</p>
                    <Button
                      variant="outline"
                      size="sm"
                      className="h-7 gap-1.5 px-2 text-xs"
                      onClick={handleGenerate}
                      disabled={busy !== null}
                    >
                      {busy === 'generate' ? (
                        <Loader2 className="h-3.5 w-3.5 animate-spin" />
                      ) : (
                        <Sparkles className="h-3.5 w-3.5" />
                      )}
                      AI suggested reply
                    </Button>
                  </div>
                  <div className="space-y-1.5">
                    <Label htmlFor="reply-subject">Subject</Label>
                    <Input
                      id="reply-subject"
                      value={replySubject}
                      onChange={(e) => setReplySubject(e.target.value)}
                      placeholder={`Re: ${selected.subject || ''}`}
                    />
                  </div>
                  <div className="space-y-1.5">
                    <Label htmlFor="reply-body">Body</Label>
                    <Textarea
                      id="reply-body"
                      rows={5}
                      value={replyBody}
                      onChange={(e) => setReplyBody(e.target.value)}
                      placeholder="Write a reply, or generate a suggestion first…"
                    />
                  </div>
                  {error && <p className="text-xs text-destructive">{error}</p>}
                  {notice && <p className="text-xs text-muted-foreground">{notice}</p>}
                  <Button size="sm" className="h-8" onClick={handleSend} disabled={busy !== null || !replyBody.trim()}>
                    {busy === 'send' ? (
                      <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                    ) : (
                      <Send className="mr-2 h-4 w-4" />
                    )}
                    Send reply
                  </Button>
                </div>
              </Card>
            )}
          </div>
        )}
      </div>
    </DashboardLayout>
  );
}
