'use client';

import { useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { Loader2, Send } from 'lucide-react';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { outreachKeys } from '@/hooks/use-outreach';
import type { Lead } from '@/types/outreach';

interface EmailComposerDialogProps {
  lead: Lead | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** Prefill from an AI draft (subject/body). */
  initialSubject?: string;
  initialBody?: string;
}

export function EmailComposerDialog({
  lead,
  open,
  onOpenChange,
  initialSubject,
  initialBody,
}: EmailComposerDialogProps) {
  const queryClient = useQueryClient();
  const [subject, setSubject] = useState('');
  const [body, setBody] = useState('');
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  // Seed from AI draft props whenever the dialog is opened with new content.
  const seedKey = `${open}:${lead?.id ?? ''}:${initialSubject ?? ''}:${initialBody ?? ''}`;
  const [lastSeedKey, setLastSeedKey] = useState(seedKey);
  if (seedKey !== lastSeedKey) {
    setLastSeedKey(seedKey);
    setSubject(initialSubject ?? '');
    setBody(initialBody ?? '');
    setError(null);
    setNotice(null);
  }

  const handleSend = async () => {
    if (!lead) return;
    setSending(true);
    setError(null);
    setNotice(null);
    try {
      const res = await fetch('/api/outreach/email/send', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ leadId: lead.id, subject: subject.trim(), body: body.trim() }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(data.error || 'Failed to send email');
      }
      if (data.draftSaved) {
        setNotice('Saved as draft — connect RESEND_API_KEY in Vercel to send for real.');
      } else {
        setNotice('Email sent.');
      }
      queryClient.invalidateQueries({ queryKey: outreachKeys.lead(lead.id) });
      queryClient.invalidateQueries({ queryKey: outreachKeys.leads() });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to send email');
    } finally {
      setSending(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-[560px]">
        <DialogHeader>
          <DialogTitle>Email {lead?.full_name || lead?.company_name || 'lead'}</DialogTitle>
          <DialogDescription>
            Sends via Resend when configured; otherwise the message is saved as a draft.
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-3">
          <div className="space-y-1.5">
            <Label htmlFor="email-to">To</Label>
            <Input id="email-to" value={lead?.email ?? 'No email on lead'} disabled readOnly />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="email-subject">Subject</Label>
            <Input
              id="email-subject"
              value={subject}
              onChange={(e) => setSubject(e.target.value)}
              placeholder="Intro — quick idea for your team"
            />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="email-body">Body</Label>
            <Textarea
              id="email-body"
              value={body}
              onChange={(e) => setBody(e.target.value)}
              rows={8}
              placeholder="Write the outreach email…"
            />
          </div>
          {error && <p className="text-xs text-destructive">{error}</p>}
          {notice && <p className="text-xs text-muted-foreground">{notice}</p>}
        </div>

        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)} disabled={sending}>
            Cancel
          </Button>
          <Button onClick={handleSend} disabled={sending || !subject.trim() || !body.trim() || !lead?.email}>
            {sending ? (
              <Loader2 className="mr-2 h-4 w-4 animate-spin" />
            ) : (
              <Send className="mr-2 h-4 w-4" />
            )}
            Send email
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
