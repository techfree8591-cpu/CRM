'use client';

import { useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { format } from 'date-fns';
import { CalendarClock, Loader2, Plus } from 'lucide-react';
import { DashboardLayout } from '@/components/layout/dashboard-layout';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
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
import { useOutreachLeads } from '@/hooks/use-outreach';
import { fetchMeetings } from '@/queries/outreach';
import { OutreachTabs } from '@/components/outreach/outreach-tabs';

const MEETING_STATUSES = ['scheduled', 'completed', 'cancelled', 'no_show'] as const;

export default function OutreachMeetingsPage() {
  const queryClient = useQueryClient();
  const { data: leads = [] } = useOutreachLeads();
  const { data: meetings = [], isLoading, error, refetch } = useQuery({
    queryKey: ['outreach', 'meetings'],
    queryFn: fetchMeetings,
  });

  const [open, setOpen] = useState(false);
  const [leadId, setLeadId] = useState('');
  const [title, setTitle] = useState('');
  const [startTime, setStartTime] = useState('');
  const [endTime, setEndTime] = useState('');
  const [meetingUrl, setMeetingUrl] = useState('');
  const [notes, setNotes] = useState('');
  const [busy, setBusy] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  const invalidate = () =>
    queryClient.invalidateQueries({ queryKey: ['outreach', 'meetings'] });

  const handleCreate = async () => {
    setBusy(true);
    setFormError(null);
    try {
      const res = await fetch('/api/outreach/meetings', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          lead_id: leadId,
          title: title.trim(),
          description: notes.trim() || null,
          start_time: new Date(startTime).toISOString(),
          end_time: new Date(endTime).toISOString(),
          meeting_url: meetingUrl.trim() || null,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || 'Failed to schedule meeting');
      setOpen(false);
      setLeadId('');
      setTitle('');
      setStartTime('');
      setEndTime('');
      setMeetingUrl('');
      setNotes('');
      invalidate();
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Failed to schedule meeting');
    } finally {
      setBusy(false);
    }
  };

  const handleStatus = async (meetingId: string, status: string) => {
    const res = await fetch(`/api/outreach/meetings/${meetingId}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ status }),
    });
    if (res.ok) invalidate();
  };

  return (
    <DashboardLayout>
      <div className="space-y-4">
        <PageHeader
          title="Meetings"
          description="Calls booked from outreach replies and your booking link."
          actions={
            <Button size="sm" className="h-8 gap-1.5 px-2.5 text-xs" onClick={() => setOpen(true)}>
              <Plus className="h-3.5 w-3.5" />
              Schedule meeting
            </Button>
          }
        />
        <OutreachTabs />

        {isLoading ? (
          <div className="space-y-2">
            {Array.from({ length: 3 }).map((_, i) => (
              <Skeleton key={i} className="h-14 w-full" />
            ))}
          </div>
        ) : error ? (
          <ErrorState
            title="Failed to load meetings"
            message={`${error.message} — if this mentions a missing table, apply supabase/migrations/0008_outreach_module.sql.`}
            onRetry={() => refetch()}
          />
        ) : meetings.length === 0 ? (
          <EmptyState
            compact
            icon={CalendarClock}
            title="No meetings yet"
            description="Schedule a discovery call with a lead — it will appear here."
            action={{ label: 'Schedule meeting', onClick: () => setOpen(true) }}
          />
        ) : (
          <div className="space-y-2">
            {meetings.map((m) => (
              <Card key={m.id} className="flex flex-wrap items-center gap-3 p-4">
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-medium">{m.title}</p>
                  <p className="num text-[11px] text-muted-foreground">
                    {format(new Date(m.start_time), 'MMM d, yyyy · h:mm a')} —{' '}
                    {format(new Date(m.end_time), 'h:mm a')} {m.timezone}
                    {m.meeting_url ? ` · ${m.meeting_url}` : ''}
                  </p>
                </div>
                <Select
                  value={m.status}
                  onValueChange={(v: string | null) => v && handleStatus(m.id, v)}
                >
                  <SelectTrigger className="h-8 w-[150px] text-xs">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {MEETING_STATUSES.map((s) => (
                      <SelectItem key={s} value={s} className="capitalize">
                        {s.replaceAll('_', ' ')}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </Card>
            ))}
          </div>
        )}
      </div>

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-[520px]">
          <DialogHeader>
            <DialogTitle>Schedule meeting</DialogTitle>
            <DialogDescription>Linked to a lead. Google Calendar sync is optional.</DialogDescription>
          </DialogHeader>
          <div className="space-y-3">
            <div className="space-y-1.5">
              <Label>Lead</Label>
              <Select value={leadId} onValueChange={(v: string | null) => setLeadId(v || '')}>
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
              <Label htmlFor="mt-title">Title</Label>
              <Input id="mt-title" value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Discovery call" />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label htmlFor="mt-start">Start</Label>
                <Input id="mt-start" type="datetime-local" value={startTime} onChange={(e) => setStartTime(e.target.value)} />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="mt-end">End</Label>
                <Input id="mt-end" type="datetime-local" value={endTime} onChange={(e) => setEndTime(e.target.value)} />
              </div>
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="mt-url">Meeting link</Label>
              <Input id="mt-url" value={meetingUrl} onChange={(e) => setMeetingUrl(e.target.value)} placeholder="https://meet.google.com/…" />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="mt-notes">Notes</Label>
              <Textarea id="mt-notes" rows={3} value={notes} onChange={(e) => setNotes(e.target.value)} />
            </div>
            {formError && <p className="text-xs text-destructive">{formError}</p>}
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setOpen(false)}>
              Cancel
            </Button>
            <Button
              onClick={handleCreate}
              disabled={busy || !leadId || !title.trim() || !startTime || !endTime}
            >
              {busy && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
              Schedule
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </DashboardLayout>
  );
}
