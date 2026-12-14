'use client';

import { Badge } from '@/components/ui/badge';
import type { LeadStatus, LeadTemperature } from '@/types/outreach';

const statusConfig: Record<LeadStatus, { label: string; variant: 'default' | 'secondary' | 'outline' | 'destructive' }> = {
  new: { label: 'New', variant: 'outline' },
  researched: { label: 'Researched', variant: 'secondary' },
  contacted: { label: 'Contacted', variant: 'secondary' },
  replied: { label: 'Replied', variant: 'secondary' },
  positive_reply: { label: 'Positive reply', variant: 'default' },
  meeting_scheduled: { label: 'Meeting', variant: 'default' },
  proposal: { label: 'Proposal', variant: 'default' },
  client: { label: 'Client', variant: 'default' },
  lost: { label: 'Lost', variant: 'outline' },
  do_not_contact: { label: 'Do not contact', variant: 'destructive' },
};

export const leadStatusOptions = (Object.keys(statusConfig) as LeadStatus[]).map((value) => ({
  value,
  label: statusConfig[value].label,
}));

export function LeadStatusBadge({ status }: { status: LeadStatus }) {
  const config = statusConfig[status] ?? statusConfig.new;
  return <Badge variant={config.variant}>{config.label}</Badge>;
}

const temperatureDot: Record<LeadTemperature, string> = {
  hot: 'bg-red-500',
  warm: 'bg-amber-500',
  cold: 'bg-sky-500',
};

export function LeadTemperatureDot({ temperature }: { temperature: LeadTemperature }) {
  return (
    <span
      className={`inline-block h-2 w-2 shrink-0 rounded-full ${temperatureDot[temperature] ?? temperatureDot.cold}`}
      title={`${temperature} lead`}
      aria-label={`${temperature} lead`}
    />
  );
}
