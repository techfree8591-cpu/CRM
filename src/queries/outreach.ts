import { createClient } from '@/lib/supabase/client';
import { logActivity } from '@/lib/activity';
import type {
  Lead,
  Campaign,
  CampaignStep,
  CampaignLead,
  LeadStatus,
  LeadTemperature,
  LeadTag,
  LeadTagAssignment,
  AIResearch,
  OutreachMessage,
  LeadInteraction,
  IncomingMessage,
  Meeting,
  UserSettings,
  SuppressionEntry,
  ImportHistory,
  LinkedInMessageRecord,
} from '@/types/outreach';
import type { Client, Project } from '@/types/database';

const supabase = createClient();

// ============================================================
// OUTREACH QUERIES (v1.1, migration 0008)
// Real Supabase data only. RLS scopes every row to auth.uid() = user_id,
// so these queries intentionally do not filter by user_id in most reads.
// ============================================================

export async function fetchLeads(): Promise<Lead[]> {
  const { data, error } = await supabase
    .from('leads')
    .select('*')
    .order('created_at', { ascending: false });

  if (error) {
    console.error('Error fetching outreach leads:', error);
    throw new Error(error.message);
  }
  return (data ?? []) as Lead[];
}

export async function fetchLead(id: string): Promise<Lead | null> {
  const { data, error } = await supabase.from('leads').select('*').eq('id', id).single();
  if (error) {
    console.error('Error fetching outreach lead:', error);
    throw new Error(error.message);
  }
  return data as Lead | null;
}

export async function fetchCampaigns(): Promise<Campaign[]> {
  const { data, error } = await supabase
    .from('campaigns')
    .select('*')
    .order('created_at', { ascending: false });

  if (error) {
    console.error('Error fetching outreach campaigns:', error);
    throw new Error(error.message);
  }
  return (data ?? []) as Campaign[];
}

export async function updateLeadStatus(id: string, status: LeadStatus): Promise<void> {
  const { error } = await supabase.from('leads').update({ status }).eq('id', id);
  if (error) {
    console.error('Error updating lead status:', error);
    throw new Error(error.message);
  }
}

export interface ConvertLeadResult {
  client: Client;
  project: Project | null;
  alreadyConverted: boolean;
}

/**
 * 1-click conversion: outreach lead -> CRM client (+ optional first project).
 * Idempotent: a lead with converted_client_id already set returns the
 * existing client instead of creating a duplicate.
 */
export async function convertLeadToClient(
  leadId: string,
  opts: { createProject?: boolean } = {}
): Promise<ConvertLeadResult> {
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) throw new Error('Not authenticated');

  const lead = await fetchLead(leadId);
  if (!lead) throw new Error('Lead not found');

  if (lead.converted_client_id) {
    const { data: existing } = await supabase
      .from('clients')
      .select('*')
      .eq('id', lead.converted_client_id)
      .single();
    if (existing) {
      return { client: existing as Client, project: null, alreadyConverted: true };
    }
  }

  const displayName =
    lead.full_name?.trim() ||
    [lead.first_name, lead.last_name].filter(Boolean).join(' ').trim() ||
    lead.company_name?.trim() ||
    'Unnamed lead';

  const notesParts = [lead.notes, lead.source ? `Source: ${lead.source}` : null].filter(Boolean);

  const { data: client, error: clientError } = await supabase
    .from('clients')
    .insert({
      user_id: user.id,
      name: displayName,
      company: lead.company_name || null,
      email: lead.email || null,
      phone: lead.phone || null,
      website: lead.website || null,
      address: null,
      notes: notesParts.length ? notesParts.join('\n') : null,
      status: 'active',
      color: '#3b82f6',
    })
    .select()
    .single();

  if (clientError || !client) {
    console.error('Error converting lead to client:', clientError);
    throw new Error(clientError?.message ?? 'Failed to create client');
  }

  let project: Project | null = null;
  if (opts.createProject) {
    const { data: research } = await supabase
      .from('ai_research')
      .select('suggested_offer')
      .eq('lead_id', lead.id)
      .order('created_at', { ascending: false })
      .limit(1)
      .maybeSingle();

    const projectName =
      research?.suggested_offer?.trim() ||
      `${lead.company_name?.trim() || displayName} project`;

    const { data: created, error: projectError } = await supabase
      .from('projects')
      .insert({
        user_id: user.id,
        client_id: client.id,
        name: projectName,
        description: `Converted from outreach lead ${displayName}`,
        status: 'planning',
        priority: 'medium',
        budget: lead.deal_value ?? null,
        progress: 0,
      })
      .select()
      .single();

    if (projectError) {
      console.error('Error creating project from lead conversion:', projectError);
      throw new Error(projectError.message);
    }
    project = created as Project;
  }

  const { error: leadError } = await supabase
    .from('leads')
    .update({ status: 'client', converted_client_id: client.id })
    .eq('id', lead.id)
    .eq('user_id', user.id);

  if (leadError) {
    console.error('Error marking lead as converted:', leadError);
    throw new Error(leadError.message);
  }

  void logActivity({
    entityType: 'client',
    entityId: client.id,
    action: 'converted_from_outreach_lead',
    description: `Converted outreach lead ${displayName} into a client`,
    metadata: { lead_id: lead.id, project_id: project?.id ?? null },
  });

  return { client: client as Client, project, alreadyConverted: false };
}

// ============================================================
// CAMPAIGNS / INBOX / MEETINGS / SETTINGS
// ============================================================

export async function fetchCampaign(id: string): Promise<Campaign | null> {
  const { data, error } = await supabase.from('campaigns').select('*').eq('id', id).single();
  if (error) throw new Error(error.message);
  return data as Campaign | null;
}

export async function fetchCampaignSteps(campaignId: string): Promise<CampaignStep[]> {
  const { data, error } = await supabase
    .from('campaign_steps')
    .select('*')
    .eq('campaign_id', campaignId)
    .order('step_number', { ascending: true });
  if (error) throw new Error(error.message);
  return (data ?? []) as CampaignStep[];
}

export async function fetchCampaignLeads(campaignId: string): Promise<CampaignLead[]> {
  const { data, error } = await supabase
    .from('campaign_leads')
    .select('*')
    .eq('campaign_id', campaignId)
    .order('started_at', { ascending: false });
  if (error) throw new Error(error.message);
  return (data ?? []) as CampaignLead[];
}

export async function fetchIncomingMessages(): Promise<IncomingMessage[]> {
  const { data, error } = await supabase
    .from('incoming_messages')
    .select('*')
    .order('created_at', { ascending: false })
    .limit(100);
  if (error) throw new Error(error.message);
  return (data ?? []) as IncomingMessage[];
}

export async function fetchMeetings(): Promise<Meeting[]> {
  const { data, error } = await supabase
    .from('meetings')
    .select('*')
    .order('start_time', { ascending: true });
  if (error) throw new Error(error.message);
  return (data ?? []) as Meeting[];
}

export async function fetchLeadResearch(leadId: string): Promise<AIResearch[]> {
  const { data, error } = await supabase
    .from('ai_research')
    .select('*')
    .eq('lead_id', leadId)
    .order('created_at', { ascending: false });
  if (error) throw new Error(error.message);
  return (data ?? []) as AIResearch[];
}

export async function fetchLeadMessages(leadId: string): Promise<OutreachMessage[]> {
  const { data, error } = await supabase
    .from('outreach_messages')
    .select('*')
    .eq('lead_id', leadId)
    .order('created_at', { ascending: false });
  if (error) throw new Error(error.message);
  return (data ?? []) as OutreachMessage[];
}

export async function fetchLeadInteractions(leadId: string): Promise<LeadInteraction[]> {
  const { data, error } = await supabase
    .from('lead_interactions')
    .select('*')
    .eq('lead_id', leadId)
    .order('occurred_at', { ascending: false });
  if (error) throw new Error(error.message);
  return (data ?? []) as LeadInteraction[];
}

export async function fetchOutreachSettings(): Promise<UserSettings | null> {
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return null;
  const { data, error } = await supabase
    .from('user_settings')
    .select('*')
    .eq('user_id', user.id)
    .maybeSingle();
  if (error) throw new Error(error.message);
  return data as UserSettings | null;
}

export async function saveOutreachSettings(
  settings: Partial<UserSettings>
): Promise<UserSettings> {
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) throw new Error('Not authenticated');

  const { data, error } = await supabase
    .from('user_settings')
    .upsert({ user_id: user.id, ...settings }, { onConflict: 'user_id' })
    .select()
    .single();
  if (error) throw new Error(error.message);
  return data as UserSettings;
}

// ============================================================
// TAGS / BULK / NOTES (Phase A)
// ============================================================

export async function fetchLeadTags(): Promise<LeadTag[]> {
  const { data, error } = await supabase
    .from('lead_tags')
    .select('*')
    .order('name', { ascending: true });
  if (error) throw new Error(error.message);
  return (data ?? []) as LeadTag[];
}

export async function fetchLeadTagAssignments(): Promise<LeadTagAssignment[]> {
  const { data, error } = await supabase.from('lead_tag_assignments').select('*');
  if (error) throw new Error(error.message);
  return (data ?? []) as LeadTagAssignment[];
}

export async function createLeadTag(name: string, color: string): Promise<LeadTag> {
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) throw new Error('Not authenticated');
  const { data, error } = await supabase
    .from('lead_tags')
    .insert({ user_id: user.id, name, color })
    .select()
    .single();
  if (error) throw new Error(error.message);
  return data as LeadTag;
}

export async function assignLeadTag(leadId: string, tagId: string): Promise<void> {
  const { error } = await supabase
    .from('lead_tag_assignments')
    .upsert({ lead_id: leadId, tag_id: tagId }, { onConflict: 'lead_id,tag_id' });
  if (error) throw new Error(error.message);
}

export async function unassignLeadTag(leadId: string, tagId: string): Promise<void> {
  const { error } = await supabase
    .from('lead_tag_assignments')
    .delete()
    .eq('lead_id', leadId)
    .eq('tag_id', tagId);
  if (error) throw new Error(error.message);
}

export async function bulkUpdateLeads(
  ids: string[],
  patch: { status?: LeadStatus; temperature?: LeadTemperature }
): Promise<void> {
  if (ids.length === 0) return;
  const { error } = await supabase.from('leads').update(patch).in('id', ids);
  if (error) throw new Error(error.message);
}

export async function bulkDeleteLeads(ids: string[]): Promise<void> {
  if (ids.length === 0) return;
  const { error } = await supabase.from('leads').delete().in('id', ids);
  if (error) throw new Error(error.message);
}

export async function deleteLead(id: string): Promise<void> {
  const { error } = await supabase.from('leads').delete().eq('id', id);
  if (error) throw new Error(error.message);
}

export async function updateLead(
  id: string,
  patch: Partial<Pick<Lead, 'first_name' | 'last_name' | 'email' | 'phone' | 'company_name' | 'job_title' | 'linkedin_url' | 'website' | 'deal_value' | 'status' | 'temperature' | 'notes'>>
): Promise<void> {
  const { error } = await supabase.from('leads').update(patch).eq('id', id);
  if (error) throw new Error(error.message);
}

export async function saveLeadNotes(leadId: string, notes: string): Promise<void> {
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) throw new Error('Not authenticated');
  const { error } = await supabase.from('leads').update({ notes }).eq('id', leadId);
  if (error) throw new Error(error.message);
  await supabase.from('lead_interactions').insert({
    user_id: user.id,
    lead_id: leadId,
    type: 'note',
    channel: null,
    subject: 'Notes updated',
    content: notes,
  });
}

export interface WeightedPipeline {
  /** Σ deal_value × score/100 across active (not lost / not converted) leads. */
  weightedValue: number;
  activeLeadCount: number;
  /** Unweighted Σ deal_value for the same leads. */
  grossValue: number;
}

export async function fetchWeightedPipeline(): Promise<WeightedPipeline> {
  const { data, error } = await supabase
    .from('leads')
    .select('deal_value, score, status')
    .not('status', 'in', '("lost","do_not_contact","client")');
  if (error) throw new Error(error.message);
  const rows = (data ?? []) as Array<Pick<Lead, 'deal_value' | 'score' | 'status'>>;
  return {
    weightedValue: rows.reduce((s, l) => s + ((l.deal_value ?? 0) * (l.score ?? 0)) / 100, 0),
    grossValue: rows.reduce((s, l) => s + (l.deal_value ?? 0), 0),
    activeLeadCount: rows.length,
  };
}

export async function fetchRecentInteractions(limit = 8): Promise<LeadInteraction[]> {
  const { data, error } = await supabase
    .from('lead_interactions')
    .select('*')
    .order('occurred_at', { ascending: false })
    .limit(limit);
  if (error) throw new Error(error.message);
  return (data ?? []) as LeadInteraction[];
}

// ============================================================
// LINKEDIN / SUPPRESSION / IMPORT HISTORY (Phase A)
// ============================================================

export async function fetchLeadLinkedinMessages(
  leadId: string
): Promise<LinkedInMessageRecord[]> {
  const { data, error } = await supabase
    .from('linkedin_messages')
    .select('*')
    .eq('lead_id', leadId)
    .order('created_at', { ascending: false });
  if (error) throw new Error(error.message);
  return (data ?? []) as LinkedInMessageRecord[];
}

export async function saveLinkedinDraft(
  leadId: string,
  body: string,
  opts: { subject?: string | null; edited?: boolean } = {}
): Promise<void> {
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) throw new Error('Not authenticated');
  const { error } = await supabase.from('linkedin_messages').insert({
    user_id: user.id,
    lead_id: leadId,
    provider: 'none',
    direction: 'outbound',
    message_body: body,
    status: 'draft',
    generated_by_ai: true,
    edited_by_user: opts.edited ?? false,
    metadata: opts.subject ? { subject: opts.subject } : {},
  });
  if (error) throw new Error(error.message);
}

export async function fetchSuppressionList(): Promise<SuppressionEntry[]> {
  const { data, error } = await supabase
    .from('suppression_list')
    .select('*')
    .order('created_at', { ascending: false });
  if (error) throw new Error(error.message);
  return (data ?? []) as SuppressionEntry[];
}

export async function addSuppressionEntry(email: string, reason?: string): Promise<void> {
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) throw new Error('Not authenticated');
  const { error } = await supabase
    .from('suppression_list')
    .upsert(
      { user_id: user.id, email: email.toLowerCase().trim(), reason: reason || null },
      { onConflict: 'user_id,email' }
    );
  if (error) throw new Error(error.message);
}

export async function removeSuppressionEntry(id: string): Promise<void> {
  const { error } = await supabase.from('suppression_list').delete().eq('id', id);
  if (error) throw new Error(error.message);
}

export async function fetchImportHistory(): Promise<ImportHistory[]> {
  const { data, error } = await supabase
    .from('import_history')
    .select('*')
    .order('created_at', { ascending: false })
    .limit(50);
  if (error) throw new Error(error.message);
  return (data ?? []) as ImportHistory[];
}

export async function recordImportHistory(entry: {
  filename: string;
  total_rows: number;
  imported_count: number;
  duplicate_count: number;
  invalid_count: number;
}): Promise<void> {
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return;
  await supabase.from('import_history').insert({ user_id: user.id, ...entry });
}
