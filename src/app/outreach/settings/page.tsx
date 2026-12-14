'use client';

import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Loader2 } from 'lucide-react';
import { DashboardLayout } from '@/components/layout/dashboard-layout';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Card } from '@/components/ui/card';
import { PageHeader } from '@/components/ui/page-header';
import { Skeleton } from '@/components/ui/skeleton';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { fetchOutreachSettings, saveOutreachSettings } from '@/queries/outreach';
import { OutreachTabs } from '@/components/outreach/outreach-tabs';
import type { UserSettings } from '@/types/outreach';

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
          description="Sender identity, sending limits, and AI tone for campaigns."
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

        {settingsQuery.isLoading ? (
          <Skeleton className="h-64 w-full" />
        ) : (
          <SettingsForm
            key={settingsQuery.data?.id ?? 'new'}
            initial={settingsQuery.data ?? null}
            onSaved={() => settingsQuery.refetch()}
          />
        )}
      </div>
    </DashboardLayout>
  );
}
