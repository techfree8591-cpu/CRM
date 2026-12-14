'use client';

import { useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Loader2, Plus, Trash2 } from 'lucide-react';
import { DashboardLayout } from '@/components/layout/dashboard-layout';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { Card } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { PageHeader } from '@/components/ui/page-header';
import { Skeleton } from '@/components/ui/skeleton';
import { Tabs, TabsList, TabsTrigger, TabsContent } from '@/components/ui/tabs';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import {
  fetchOutreachSettings,
  saveOutreachSettings,
  fetchSuppressionList,
  addSuppressionEntry,
  removeSuppressionEntry,
  fetchImportHistory,
} from '@/queries/outreach';
import { OutreachTabs } from '@/components/outreach/outreach-tabs';
import type { AutoReplyRule, UserSettings } from '@/types/outreach';

function SettingsForm({
  initial,
  onSaved,
}: {
  initial: UserSettings | null;
  onSaved: () => void;
}) {
  const [senderName, setSenderName] = useState(initial?.sender_name || '');
  const [sendingEmail, setSendingEmail] = useState(initial?.sending_email || '');
  const [bookingLink, setBookingLink] = useState(initial?.booking_link || '');
  const [dailyLimit, setDailyLimit] = useState(String(initial?.daily_send_limit ?? 20));
  const [windowStart, setWindowStart] = useState(initial?.sending_window_start || '09:00');
  const [windowEnd, setWindowEnd] = useState(initial?.sending_window_end || '17:00');
  const [tone, setTone] = useState(initial?.ai_tone || 'professional');
  const [saving, setSaving] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const handleSave = async () => {
    setSaving(true);
    setError(null);
    setNotice(null);
    try {
      await saveOutreachSettings({
        sender_name: senderName || null,
        sending_email: sendingEmail || null,
        booking_link: bookingLink || null,
        daily_send_limit: Number(dailyLimit) || 20,
        sending_window_start: windowStart,
        sending_window_end: windowEnd,
        ai_tone: tone,
      });
      setNotice('Outreach settings saved.');
      onSaved();
    } catch (err) {
      setError(
        `${err instanceof Error ? err.message : 'Save failed'} — if this mentions a missing table, apply supabase/migrations/0008_outreach_module.sql.`
      );
    } finally {
      setSaving(false);
    }
  };

  return (
    <Card className="space-y-3 p-4">
      <div className="grid gap-3 sm:grid-cols-2">
        <div className="space-y-1.5">
          <Label htmlFor="os-name">Sender name</Label>
          <Input id="os-name" value={senderName} onChange={(e) => setSenderName(e.target.value)} />
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="os-email">Sending email</Label>
          <Input id="os-email" type="email" value={sendingEmail} onChange={(e) => setSendingEmail(e.target.value)} />
        </div>
        <div className="space-y-1.5 sm:col-span-2">
          <Label htmlFor="os-booking">Booking link</Label>
          <Input id="os-booking" value={bookingLink} onChange={(e) => setBookingLink(e.target.value)} placeholder="https://cal.com/you/intro" />
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="os-limit">Daily send limit</Label>
          <Input id="os-limit" type="number" min={1} value={dailyLimit} onChange={(e) => setDailyLimit(e.target.value)} />
        </div>
        <div className="space-y-1.5">
          <Label>AI tone</Label>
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
        <div className="space-y-1.5">
          <Label htmlFor="os-start">Sending window start</Label>
          <Input id="os-start" type="time" value={windowStart} onChange={(e) => setWindowStart(e.target.value)} />
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="os-end">Sending window end</Label>
          <Input id="os-end" type="time" value={windowEnd} onChange={(e) => setWindowEnd(e.target.value)} />
        </div>
      </div>
      {error && <p className="text-xs text-destructive">{error}</p>}
      {notice && <p className="text-xs text-muted-foreground">{notice}</p>}
      <div>
        <Button size="sm" className="h-8" onClick={handleSave} disabled={saving}>
          {saving && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
          Save settings
        </Button>
      </div>
    </Card>
  );
}

interface LinkedInSettingsData {
  currentProvider: string;
  status: string;
  error?: string;
  dailyLimit: number;
  availableProviders: Array<{ name: string; displayName: string; description: string; requiresApiKey: boolean }>;
}

function LinkedinSection() {
  const queryClient = useQueryClient();
  const [provider, setProvider] = useState<string | null>(null);
  const [dailyLimit, setDailyLimit] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const query = useQuery({
    queryKey: ['outreach', 'linkedin-settings'],
    queryFn: async () => {
      const res = await fetch('/api/outreach/linkedin/settings');
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || 'Failed to load LinkedIn settings');
      return data as LinkedInSettingsData;
    },
  });

  const currentProvider = provider ?? query.data?.currentProvider ?? 'none';
  const currentLimit = dailyLimit ?? String(query.data?.dailyLimit ?? 25);

  const handleSave = async () => {
    setBusy(true);
    setError(null);
    setNotice(null);
    try {
      const res = await fetch('/api/outreach/linkedin/settings', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ provider: currentProvider, dailyLimit: Number(currentLimit) }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || 'Failed to save LinkedIn settings');
      setNotice('LinkedIn settings saved.');
      queryClient.invalidateQueries({ queryKey: ['outreach', 'linkedin-settings'] });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to save LinkedIn settings');
    } finally {
      setBusy(false);
    }
  };

  if (query.isLoading) return <Skeleton className="h-40 w-full" />;
  if (query.error) {
    return (
      <p className="text-xs text-destructive">
        {query.error instanceof Error ? query.error.message : 'Failed to load LinkedIn settings'}
      </p>
    );
  }

  return (
    <Card className="space-y-3 p-4">
      <div className="flex flex-wrap items-center gap-2">
        <p className="text-sm font-semibold">LinkedIn provider</p>
        <Badge variant={query.data?.status === 'connected' ? 'default' : 'outline'} className="capitalize">
          {query.data?.status || 'unknown'}
        </Badge>
        {query.data?.error && <span className="text-xs text-muted-foreground">{query.data.error}</span>}
      </div>
      <div className="grid gap-3 sm:grid-cols-2">
        <div className="space-y-1.5">
          <Label>Provider</Label>
          <Select value={currentProvider} onValueChange={(v: string | null) => setProvider(v || 'none')}>
            <SelectTrigger>
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {(query.data?.availableProviders ?? []).map((p) => (
                <SelectItem key={p.name} value={p.name}>
                  {p.displayName}
                  {p.requiresApiKey ? ' (needs key)' : ''}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="li-limit">Daily LinkedIn limit</Label>
          <Input
            id="li-limit"
            type="number"
            min={1}
            max={100}
            value={currentLimit}
            onChange={(e) => setDailyLimit(e.target.value)}
          />
        </div>
      </div>
      <p className="text-xs text-muted-foreground">
        Drafts generate now; sending needs a real provider key configured server-side.
      </p>
      {error && <p className="text-xs text-destructive">{error}</p>}
      {notice && <p className="text-xs text-muted-foreground">{notice}</p>}
      <Button size="sm" className="h-8" onClick={handleSave} disabled={busy}>
        {busy && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
        Save LinkedIn settings
      </Button>
    </Card>
  );
}

const AUTO_REPLY_CLASSIFICATIONS = [
  'positive',
  'question',
  'objection',
  'neutral',
  'negative',
  'out_of_office',
  'meeting_request',
] as const;

function AutoReplySection() {
  const queryClient = useQueryClient();
  const [drafts, setDrafts] = useState<Record<string, { enabled: boolean; template: string }>>({});
  const [busyClass, setBusyClass] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const query = useQuery({
    queryKey: ['outreach', 'auto-reply-rules'],
    queryFn: async () => {
      const res = await fetch('/api/outreach/settings/auto-reply');
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || 'Failed to load auto-reply rules');
      return (data.rules ?? []) as AutoReplyRule[];
    },
  });

  const rulesByClass = new Map<string, AutoReplyRule>(
    (query.data ?? []).map((r) => [r.classification, r])
  );
  const valueFor = (c: string) =>
    drafts[c] ?? {
      enabled: rulesByClass.get(c)?.enabled ?? false,
      template: rulesByClass.get(c)?.template ?? '',
    };

  const handleSave = async (classification: string) => {
    setBusyClass(classification);
    setError(null);
    try {
      const v = valueFor(classification);
      const res = await fetch('/api/outreach/settings/auto-reply', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ classification, enabled: v.enabled, template: v.template || null }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || 'Failed to save rule');
      queryClient.invalidateQueries({ queryKey: ['outreach', 'auto-reply-rules'] });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to save rule');
    } finally {
      setBusyClass(null);
    }
  };

  if (query.isLoading) return <Skeleton className="h-40 w-full" />;

  return (
    <div className="space-y-3">
      {error && <p className="text-xs text-destructive">{error}</p>}
      {AUTO_REPLY_CLASSIFICATIONS.map((c) => {
        const v = valueFor(c);
        return (
          <Card key={c} className="space-y-2 p-4">
            <div className="flex items-center justify-between gap-2">
              <p className="text-[13px] font-medium capitalize">{c.replaceAll('_', ' ')}</p>
              <label className="flex cursor-pointer items-center gap-2 text-xs text-muted-foreground">
                <input
                  type="checkbox"
                  checked={v.enabled}
                  onChange={(e) =>
                    setDrafts((prev) => ({ ...prev, [c]: { ...v, enabled: e.target.checked } }))
                  }
                  className="h-4 w-4 rounded border-input accent-primary"
                />
                Enabled
              </label>
            </div>
            <Textarea
              rows={2}
              value={v.template}
              onChange={(e) => setDrafts((prev) => ({ ...prev, [c]: { ...v, template: e.target.value } }))}
              placeholder="Auto-reply template…"
              className="text-[13px]"
            />
            <Button
              variant="outline"
              size="sm"
              className="h-7 px-2 text-xs"
              onClick={() => handleSave(c)}
              disabled={busyClass === c}
            >
              {busyClass === c && <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" />}
              Save rule
            </Button>
          </Card>
        );
      })}
    </div>
  );
}

function SuppressionSection() {
  const queryClient = useQueryClient();
  const [email, setEmail] = useState('');
  const [reason, setReason] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const query = useQuery({
    queryKey: ['outreach', 'suppression-list'],
    queryFn: fetchSuppressionList,
  });

  const handleAdd = async () => {
    if (!email.trim()) return;
    setBusy(true);
    setError(null);
    try {
      await addSuppressionEntry(email, reason || undefined);
      setEmail('');
      setReason('');
      queryClient.invalidateQueries({ queryKey: ['outreach', 'suppression-list'] });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to add suppression');
    } finally {
      setBusy(false);
    }
  };

  const handleRemove = async (id: string) => {
    await removeSuppressionEntry(id);
    queryClient.invalidateQueries({ queryKey: ['outreach', 'suppression-list'] });
  };

  return (
    <Card className="space-y-3 p-4">
      <p className="text-sm font-semibold">Suppression list</p>
      <p className="text-xs text-muted-foreground">
        These emails are blocked from sending even if a campaign targets them.
      </p>
      <div className="grid gap-2 sm:grid-cols-[1fr_1fr_auto]">
        <Input placeholder="email@example.com" value={email} onChange={(e) => setEmail(e.target.value)} />
        <Input placeholder="Reason (optional)" value={reason} onChange={(e) => setReason(e.target.value)} />
        <Button size="sm" className="h-9" onClick={handleAdd} disabled={busy || !email.trim()}>
          {busy ? <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" /> : <Plus className="mr-1.5 h-3.5 w-3.5" />}
          Suppress
        </Button>
      </div>
      {error && <p className="text-xs text-destructive">{error}</p>}
      {query.isLoading ? (
        <Skeleton className="h-20 w-full" />
      ) : (query.data ?? []).length === 0 ? (
        <p className="text-xs text-muted-foreground">No suppressed emails.</p>
      ) : (
        <div className="space-y-1.5">
          {(query.data ?? []).map((entry) => (
            <div key={entry.id} className="flex items-center gap-2 rounded-md border border-border px-3 py-2">
              <span className="num min-w-0 flex-1 truncate text-[13px]">{entry.email}</span>
              {entry.reason && <span className="truncate text-xs text-muted-foreground">{entry.reason}</span>}
              <Button
                variant="ghost"
                size="icon-xs"
                title="Remove suppression"
                className="text-destructive hover:text-destructive"
                onClick={() => handleRemove(entry.id)}
              >
                <Trash2 className="h-3.5 w-3.5" />
              </Button>
            </div>
          ))}
        </div>
      )}
    </Card>
  );
}

function ImportHistorySection() {
  const query = useQuery({
    queryKey: ['outreach', 'import-history'],
    queryFn: fetchImportHistory,
  });

  if (query.isLoading) return <Skeleton className="h-32 w-full" />;
  if (query.error) {
    return (
      <p className="text-xs text-destructive">
        {query.error instanceof Error ? query.error.message : 'Failed to load import history'}
      </p>
    );
  }
  if ((query.data ?? []).length === 0) {
    return <p className="text-xs text-muted-foreground">No imports yet — CSV imports are logged here.</p>;
  }
  return (
    <Card className="divide-y divide-border p-0">
      {(query.data ?? []).map((h) => (
        <div key={h.id} className="flex flex-wrap items-center gap-x-4 gap-y-1 px-4 py-3">
          <span className="min-w-0 flex-1 truncate text-[13px] font-medium">{h.filename}</span>
          <span className="num text-[11px] text-muted-foreground">
            {h.imported_count} imported · {h.duplicate_count} duplicates · {h.invalid_count} invalid of{' '}
            {h.total_rows}
          </span>
          <span className="num text-[11px] text-muted-foreground">
            {new Date(h.created_at).toLocaleDateString()}
          </span>
        </div>
      ))}
    </Card>
  );
}

export default function OutreachSettingsPage() {
  const settingsQuery = useQuery({
    queryKey: ['outreach', 'settings'],
    queryFn: fetchOutreachSettings,
  });

  return (
    <DashboardLayout>
      <div className="space-y-4">
        <PageHeader
          title="Outreach settings"
          description="Sender identity, sending limits, LinkedIn, auto-replies, and suppression."
        />
        <OutreachTabs />

        <Card className="space-y-3 p-4 text-[13px] leading-relaxed text-muted-foreground">
          <p className="font-medium text-foreground">Server keys (set in Vercel, never in the browser)</p>
          <p>
            <span className="num">GEMINI_API_KEY</span> enables AI research/personalization.{' '}
            <span className="num">RESEND_API_KEY</span> + <span className="num">RESEND_FROM_EMAIL</span>{' '}
            enable real email sending — without them, emails save as drafts. Google Calendar sync
            needs <span className="num">GOOGLE_CLIENT_ID/SECRET</span>. The app runs without any of
            these; features degrade gracefully.
          </p>
        </Card>

        <Tabs defaultValue="general" className="min-h-0 gap-0">
          <TabsList variant="line" className="h-10 w-full justify-start gap-4 overflow-x-auto rounded-none bg-transparent p-0">
            <TabsTrigger value="general">General &amp; Email</TabsTrigger>
            <TabsTrigger value="linkedin">LinkedIn</TabsTrigger>
            <TabsTrigger value="autoreply">Auto-Reply Rules</TabsTrigger>
            <TabsTrigger value="suppression">Suppression List</TabsTrigger>
            <TabsTrigger value="history">Import History</TabsTrigger>
          </TabsList>

          <TabsContent value="general" className="pt-4">
            {settingsQuery.isLoading ? (
              <Skeleton className="h-64 w-full" />
            ) : (
              <SettingsForm
                key={settingsQuery.data?.id ?? 'new'}
                initial={settingsQuery.data ?? null}
                onSaved={() => settingsQuery.refetch()}
              />
            )}
          </TabsContent>
          <TabsContent value="linkedin" className="pt-4">
            <LinkedinSection />
          </TabsContent>
          <TabsContent value="autoreply" className="pt-4">
            <AutoReplySection />
          </TabsContent>
          <TabsContent value="suppression" className="pt-4">
            <SuppressionSection />
          </TabsContent>
          <TabsContent value="history" className="pt-4">
            <ImportHistorySection />
          </TabsContent>
        </Tabs>
      </div>
    </DashboardLayout>
  );
}
