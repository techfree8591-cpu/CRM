-- ============================================================
-- 0008_outreach_module.sql - Outreach module (additive only)
-- Ported from PROJECT -4 complete_setup.sql with profiles excluded
-- (CRM profiles/auth reused). Existing CRM tables, RLS, auth logic and
-- protect_paid_invoices are NOT touched. Run in Supabase SQL Editor.
-- ============================================================
CREATE EXTENSION IF NOT EXISTS "uuid-ossp";

-- ============================================
-- LEADS
-- ============================================
CREATE TABLE IF NOT EXISTS leads (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  first_name TEXT NOT NULL DEFAULT '',
  last_name TEXT NOT NULL DEFAULT '',
  full_name TEXT GENERATED ALWAYS AS (
    TRIM(COALESCE(first_name, '') || ' ' || COALESCE(last_name, ''))
  ) STORED,
  job_title TEXT,
  company_name TEXT,
  company_size TEXT,
  industry TEXT,
  location TEXT,
  website TEXT,
  linkedin_url TEXT,
  email TEXT,
  phone TEXT,
  source TEXT,
  status TEXT NOT NULL DEFAULT 'new' CHECK (status IN (
    'new', 'researched', 'contacted', 'replied', 'positive_reply',
    'meeting_scheduled', 'proposal', 'client', 'lost', 'do_not_contact'
  )),
  temperature TEXT NOT NULL DEFAULT 'cold' CHECK (temperature IN ('hot', 'warm', 'cold')),
  score INTEGER NOT NULL DEFAULT 0 CHECK (score >= 0 AND score <= 100),
  deal_value NUMERIC(12,2),
  notes TEXT,
  last_interaction_at TIMESTAMPTZ,
  next_follow_up_at TIMESTAMPTZ,
  converted_client_id UUID REFERENCES public.clients(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- ============================================
-- LEAD TAGS
-- ============================================
CREATE TABLE IF NOT EXISTS lead_tags (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  color TEXT NOT NULL DEFAULT '#6366f1',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE(user_id, name)
);

-- ============================================
-- LEAD TAG ASSIGNMENTS
-- ============================================
CREATE TABLE IF NOT EXISTS lead_tag_assignments (
  lead_id UUID NOT NULL REFERENCES leads(id) ON DELETE CASCADE,
  tag_id UUID NOT NULL REFERENCES lead_tags(id) ON DELETE CASCADE,
  PRIMARY KEY (lead_id, tag_id)
);

-- ============================================
-- LEAD INTERACTIONS
-- ============================================
CREATE TABLE IF NOT EXISTS lead_interactions (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  lead_id UUID NOT NULL REFERENCES leads(id) ON DELETE CASCADE,
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  type TEXT NOT NULL CHECK (type IN (
    'email_sent', 'email_delivered', 'email_opened', 'email_replied', 'email_bounced',
    'linkedin_message', 'linkedin_reply', 'note', 'meeting', 'meeting_scheduled',
    'meeting_cancelled', 'meeting_completed', 'meeting_no_show',
    'booking_link_sent', 'call', 'status_change'
  )),
  channel TEXT CHECK (channel IN ('email', 'linkedin', 'phone', 'other')),
  subject TEXT,
  content TEXT,
  direction TEXT CHECK (direction IN ('outbound', 'inbound')),
  metadata JSONB,
  occurred_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- ============================================
-- COMPANIES
-- ============================================
CREATE TABLE IF NOT EXISTS companies (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  website TEXT,
  linkedin_url TEXT,
  industry TEXT,
  company_size TEXT,
  description TEXT,
  location TEXT,
  research_data JSONB,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- ============================================
-- AI RESEARCH
-- ============================================
CREATE TABLE IF NOT EXISTS ai_research (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  lead_id UUID NOT NULL REFERENCES leads(id) ON DELETE CASCADE,
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  company_summary TEXT,
  prospect_summary TEXT,
  business_problems TEXT,
  personalization_points TEXT,
  suggested_offer TEXT,
  confidence NUMERIC(3,2) CHECK (confidence >= 0 AND confidence <= 1),
  raw_response TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- ============================================
-- CAMPAIGNS
-- ============================================
CREATE TABLE IF NOT EXISTS campaigns (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  description TEXT,
  status TEXT NOT NULL DEFAULT 'draft' CHECK (status IN ('draft', 'active', 'paused', 'completed')),
  daily_send_limit INTEGER NOT NULL DEFAULT 20,
  sending_window_start TEXT NOT NULL DEFAULT '09:00',
  sending_window_end TEXT NOT NULL DEFAULT '17:00',
  timezone TEXT NOT NULL DEFAULT 'UTC',
  total_steps INTEGER NOT NULL DEFAULT 4,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- ============================================
-- CAMPAIGN STEPS
-- ============================================
CREATE TABLE IF NOT EXISTS campaign_steps (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  campaign_id UUID NOT NULL REFERENCES campaigns(id) ON DELETE CASCADE,
  step_number INTEGER NOT NULL,
  name TEXT NOT NULL DEFAULT 'Step',
  channel TEXT NOT NULL DEFAULT 'email' CHECK (channel IN ('email', 'linkedin', 'phone')),
  delay_days INTEGER NOT NULL DEFAULT 0,
  subject TEXT,
  body TEXT,
  generated_by_ai BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE(campaign_id, step_number)
);

-- ============================================
-- CAMPAIGN LEADS
-- ============================================
CREATE TABLE IF NOT EXISTS campaign_leads (
  campaign_id UUID NOT NULL REFERENCES campaigns(id) ON DELETE CASCADE,
  lead_id UUID NOT NULL REFERENCES leads(id) ON DELETE CASCADE,
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN (
    'queued', 'pending', 'active', 'completed', 'stopped', 'failed'
  )),
  current_step INTEGER NOT NULL DEFAULT 0,
  next_action_at TIMESTAMPTZ,
  started_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  completed_at TIMESTAMPTZ,
  stopped_reason TEXT,
  retry_count INTEGER NOT NULL DEFAULT 0,
  last_error TEXT,
  last_processed_at TIMESTAMPTZ,
  PRIMARY KEY (campaign_id, lead_id)
);

-- ============================================
-- OUTREACH MESSAGES
-- ============================================
CREATE TABLE IF NOT EXISTS outreach_messages (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  lead_id UUID NOT NULL REFERENCES leads(id) ON DELETE CASCADE,
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  campaign_id UUID REFERENCES campaigns(id) ON DELETE SET NULL,
  channel TEXT NOT NULL CHECK (channel IN ('email', 'linkedin', 'phone', 'other')),
  message_type TEXT NOT NULL CHECK (message_type IN (
    'initial_outreach', 'follow_up_1', 'follow_up_2', 'follow_up_3', 'linkedin_message'
  )),
  subject TEXT,
  body TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'draft' CHECK (status IN (
    'draft', 'ready', 'sending', 'scheduled', 'sent', 'delivered', 'opened',
    'replied', 'bounced', 'unsubscribed', 'failed'
  )),
  generated_by_ai BOOLEAN NOT NULL DEFAULT FALSE,
  edited_by_user BOOLEAN NOT NULL DEFAULT FALSE,
  sent_at TIMESTAMPTZ,
  delivered_at TIMESTAMPTZ,
  opened_at TIMESTAMPTZ,
  replied_at TIMESTAMPTZ,
  bounced_at TIMESTAMPTZ,
  failed_at TIMESTAMPTZ,
  error_message TEXT,
  provider_message_id TEXT,
  provider_event_id TEXT,
  is_test BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- ============================================
-- MEETINGS
-- ============================================
CREATE TABLE IF NOT EXISTS meetings (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  lead_id UUID NOT NULL REFERENCES leads(id) ON DELETE CASCADE,
  title TEXT NOT NULL,
  description TEXT,
  start_time TIMESTAMPTZ NOT NULL,
  end_time TIMESTAMPTZ NOT NULL,
  timezone TEXT NOT NULL DEFAULT 'UTC',
  location TEXT,
  provider TEXT NOT NULL DEFAULT 'manual' CHECK (provider IN ('google_calendar', 'calendly', 'manual')),
  provider_event_id TEXT,
  calendar_id TEXT,
  calendar_event_id TEXT,
  attendee_email TEXT,
  attendee_name TEXT,
  organizer_email TEXT,
  meeting_url TEXT,
  booking_source TEXT CHECK (booking_source IN ('booking_provider', 'google_calendar', 'manual', 'inbox_reply')),
  status TEXT NOT NULL DEFAULT 'scheduled' CHECK (status IN ('scheduled', 'completed', 'cancelled', 'no_show')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- ============================================
-- INCOMING MESSAGES
-- ============================================
CREATE TABLE IF NOT EXISTS incoming_messages (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  lead_id UUID REFERENCES leads(id) ON DELETE SET NULL,
  outreach_message_id UUID REFERENCES outreach_messages(id) ON DELETE SET NULL,
  provider_message_id TEXT,
  thread_id TEXT,
  from_email TEXT NOT NULL,
  to_email TEXT NOT NULL,
  subject TEXT,
  body TEXT NOT NULL,
  direction TEXT NOT NULL DEFAULT 'inbound' CHECK (direction IN ('inbound', 'outbound')),
  classification TEXT NOT NULL DEFAULT 'unknown' CHECK (classification IN (
    'positive', 'question', 'objection', 'neutral', 'negative',
    'unsubscribe', 'out_of_office', 'wrong_person', 'referral',
    'meeting_request', 'unknown'
  )),
  classification_confidence NUMERIC(3,2) CHECK (classification_confidence >= 0 AND classification_confidence <= 1),
  classification_source TEXT NOT NULL DEFAULT 'ai' CHECK (classification_source IN ('ai', 'human', 'auto')),
  classified_at TIMESTAMPTZ,
  sentiment TEXT CHECK (sentiment IN ('positive', 'neutral', 'negative')),
  buying_intent TEXT CHECK (buying_intent IN ('low', 'medium', 'high')),
  urgency TEXT CHECK (urgency IN ('low', 'medium', 'high')),
  objection_type TEXT CHECK (objection_type IN (
    'price', 'timing', 'trust', 'need', 'existing_provider', 'not_interested', 'other'
  )),
  ai_summary TEXT,
  requires_human_review BOOLEAN NOT NULL DEFAULT FALSE,
  reviewed_by UUID REFERENCES auth.users(id),
  reviewed_at TIMESTAMPTZ,
  auto_reply_sent BOOLEAN NOT NULL DEFAULT FALSE,
  auto_reply_message_id UUID,
  raw_headers JSONB,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- ============================================
-- LINKEDIN MESSAGES
-- ============================================
CREATE TABLE IF NOT EXISTS linkedin_messages (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  lead_id UUID NOT NULL REFERENCES leads(id) ON DELETE CASCADE,
  campaign_id UUID REFERENCES campaigns(id) ON DELETE SET NULL,
  provider TEXT NOT NULL DEFAULT 'none',
  provider_message_id TEXT,
  conversation_id TEXT,
  direction TEXT NOT NULL DEFAULT 'outbound' CHECK (direction IN ('inbound', 'outbound')),
  message_body TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'draft' CHECK (status IN (
    'draft', 'ready', 'sending', 'sent', 'delivered', 'read', 'failed'
  )),
  sent_at TIMESTAMPTZ,
  delivered_at TIMESTAMPTZ,
  read_at TIMESTAMPTZ,
  failed_at TIMESTAMPTZ,
  error_message TEXT,
  generated_by_ai BOOLEAN NOT NULL DEFAULT FALSE,
  edited_by_user BOOLEAN NOT NULL DEFAULT FALSE,
  metadata JSONB,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- ============================================
-- AUTO REPLY RULES
-- ============================================
CREATE TABLE IF NOT EXISTS auto_reply_rules (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  classification TEXT NOT NULL CHECK (classification IN (
    'positive', 'question', 'objection', 'neutral', 'negative',
    'unsubscribe', 'out_of_office', 'wrong_person', 'referral',
    'meeting_request', 'unknown'
  )),
  enabled BOOLEAN NOT NULL DEFAULT FALSE,
  confidence_threshold NUMERIC(3,2) NOT NULL DEFAULT 0.90 CHECK (confidence_threshold >= 0.5 AND confidence_threshold <= 1.0),
  template TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE(user_id, classification)
);

-- ============================================
-- USER SETTINGS
-- ============================================
CREATE TABLE IF NOT EXISTS user_settings (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  user_id UUID NOT NULL UNIQUE REFERENCES auth.users(id) ON DELETE CASCADE,
  sending_email TEXT,
  sender_name TEXT,
  booking_link TEXT,
  timezone TEXT NOT NULL DEFAULT 'UTC',
  follow_up_delay_days INTEGER[] NOT NULL DEFAULT '{3, 7, 14}',
  ai_provider TEXT NOT NULL DEFAULT 'gemini',
  ai_model TEXT NOT NULL DEFAULT 'gemini-2.5-flash',
  ai_tone TEXT NOT NULL DEFAULT 'professional',
  ai_default_instructions TEXT,
  daily_send_limit INTEGER NOT NULL DEFAULT 20,
  sending_window_start TEXT NOT NULL DEFAULT '09:00',
  sending_window_end TEXT NOT NULL DEFAULT '17:00',
  stop_on_reply BOOLEAN NOT NULL DEFAULT TRUE,
  stop_on_bounce BOOLEAN NOT NULL DEFAULT TRUE,
  email_provider TEXT NOT NULL DEFAULT 'resend',
  linkedin_provider TEXT NOT NULL DEFAULT 'none',
  linkedin_daily_limit INTEGER NOT NULL DEFAULT 25,
  linkedin_sending_window_start TEXT NOT NULL DEFAULT '09:00',
  linkedin_sending_window_end TEXT NOT NULL DEFAULT '17:00',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- ============================================
-- GOOGLE CALENDAR TOKENS
-- ============================================
CREATE TABLE IF NOT EXISTS google_calendar_tokens (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  user_id UUID NOT NULL UNIQUE REFERENCES auth.users(id) ON DELETE CASCADE,
  access_token TEXT NOT NULL,
  refresh_token TEXT NOT NULL,
  token_expiry TIMESTAMPTZ NOT NULL,
  calendar_id TEXT,
  calendar_name TEXT,
  connected_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  last_synced_at TIMESTAMPTZ,
  status TEXT NOT NULL DEFAULT 'connected' CHECK (status IN ('connected', 'reauth_required', 'disconnected')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- ============================================
-- SUPPRESSION LIST
-- ============================================
CREATE TABLE IF NOT EXISTS suppression_list (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  email TEXT NOT NULL,
  reason TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE(user_id, email)
);

-- ============================================
-- IMPORT HISTORY
-- ============================================
CREATE TABLE IF NOT EXISTS import_history (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  filename TEXT NOT NULL,
  total_rows INTEGER NOT NULL DEFAULT 0,
  imported_count INTEGER NOT NULL DEFAULT 0,
  duplicate_count INTEGER NOT NULL DEFAULT 0,
  invalid_count INTEGER NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- ============================================
-- INDEXES
-- ============================================
CREATE INDEX IF NOT EXISTS idx_leads_user_id ON leads(user_id);
CREATE INDEX IF NOT EXISTS idx_leads_email ON leads(user_id, email);
CREATE INDEX IF NOT EXISTS idx_leads_linkedin_url ON leads(user_id, linkedin_url);
CREATE INDEX IF NOT EXISTS idx_leads_company_name ON leads(user_id, company_name);
CREATE INDEX IF NOT EXISTS idx_leads_status ON leads(user_id, status);
CREATE INDEX IF NOT EXISTS idx_leads_temperature ON leads(user_id, temperature);
CREATE INDEX IF NOT EXISTS idx_leads_last_interaction ON leads(user_id, last_interaction_at);
CREATE INDEX IF NOT EXISTS idx_leads_next_follow_up ON leads(user_id, next_follow_up_at);
CREATE INDEX IF NOT EXISTS idx_leads_created_at ON leads(user_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_leads_user_status_created ON leads(user_id, status, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_leads_user_source ON leads(user_id, source) WHERE source IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_leads_user_deal_value ON leads(user_id, deal_value DESC) WHERE deal_value IS NOT NULL AND deal_value > 0;
CREATE INDEX IF NOT EXISTS idx_leads_email_lookup ON leads(user_id, email) WHERE email IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_leads_status_created ON leads(user_id, status, created_at);

CREATE INDEX IF NOT EXISTS idx_campaign_steps_campaign ON campaign_steps(campaign_id, step_number);
CREATE INDEX IF NOT EXISTS idx_campaign_leads_campaign ON campaign_leads(campaign_id);
CREATE INDEX IF NOT EXISTS idx_campaign_leads_next_action ON campaign_leads(next_action_at) WHERE status = 'active';
CREATE INDEX IF NOT EXISTS idx_campaign_leads_status ON campaign_leads(campaign_id, status);
CREATE INDEX IF NOT EXISTS idx_campaign_leads_lead ON campaign_leads(lead_id);
CREATE INDEX IF NOT EXISTS idx_campaign_leads_user_lead ON campaign_leads(lead_id, status);
CREATE INDEX IF NOT EXISTS idx_campaign_leads_active_processing ON campaign_leads(campaign_id, status, last_processed_at) WHERE status = 'active';

CREATE INDEX IF NOT EXISTS idx_lead_interactions_lead ON lead_interactions(lead_id);
CREATE INDEX IF NOT EXISTS idx_lead_interactions_occurred ON lead_interactions(occurred_at DESC);
CREATE INDEX IF NOT EXISTS idx_lead_interactions_user ON lead_interactions(user_id);
CREATE INDEX IF NOT EXISTS idx_lead_interactions_user_type_occurred ON lead_interactions(user_id, type, occurred_at DESC);
CREATE INDEX IF NOT EXISTS idx_lead_interactions_webhook ON lead_interactions((metadata->>'webhook_event_id')) WHERE (metadata->>'webhook_event_id') IS NOT NULL;

CREATE INDEX IF NOT EXISTS idx_outreach_messages_lead ON outreach_messages(lead_id);
CREATE INDEX IF NOT EXISTS idx_outreach_messages_campaign ON outreach_messages(campaign_id);
CREATE INDEX IF NOT EXISTS idx_outreach_messages_status ON outreach_messages(status);
CREATE INDEX IF NOT EXISTS idx_outreach_messages_campaign_lead ON outreach_messages(campaign_id, lead_id, message_type);
CREATE INDEX IF NOT EXISTS idx_outreach_messages_provider_message_id ON outreach_messages(provider_message_id) WHERE provider_message_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_outreach_messages_user_status ON outreach_messages(user_id, status);
CREATE INDEX IF NOT EXISTS idx_outreach_messages_lead_status ON outreach_messages(lead_id, status);
CREATE INDEX IF NOT EXISTS idx_outreach_messages_sent_at ON outreach_messages(user_id, sent_at) WHERE status IN ('sent', 'delivered', 'opened', 'replied');
CREATE INDEX IF NOT EXISTS idx_outreach_messages_user_sent_at ON outreach_messages(user_id, sent_at DESC) WHERE sent_at IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_outreach_messages_user_delivered_at ON outreach_messages(user_id, delivered_at DESC) WHERE delivered_at IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_outreach_messages_user_opened_at ON outreach_messages(user_id, opened_at DESC) WHERE opened_at IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_outreach_messages_user_replied_at ON outreach_messages(user_id, replied_at DESC) WHERE replied_at IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_outreach_messages_campaign_lead_type ON outreach_messages(campaign_id, lead_id, message_type) WHERE is_test = false;
CREATE INDEX IF NOT EXISTS idx_outreach_messages_provider_id ON outreach_messages(provider_message_id) WHERE provider_message_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_outreach_messages_daily_count ON outreach_messages(user_id, status, sent_at) WHERE is_test = false AND status IN ('sent', 'delivered', 'opened', 'replied');
CREATE INDEX IF NOT EXISTS idx_outreach_messages_status_sent ON outreach_messages(user_id, status, sent_at);

CREATE INDEX IF NOT EXISTS idx_meetings_user ON meetings(user_id);
CREATE INDEX IF NOT EXISTS idx_meetings_lead ON meetings(lead_id);
CREATE INDEX IF NOT EXISTS idx_meetings_start ON meetings(start_time);
CREATE INDEX IF NOT EXISTS idx_meetings_status ON meetings(user_id, status);
CREATE INDEX IF NOT EXISTS idx_meetings_provider_event ON meetings(provider_event_id) WHERE provider_event_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_meetings_upcoming ON meetings(user_id, start_time) WHERE status = 'scheduled';
CREATE INDEX IF NOT EXISTS idx_meetings_user_start_time ON meetings(user_id, start_time DESC);
CREATE INDEX IF NOT EXISTS idx_meetings_user_status_start ON meetings(user_id, status, start_time DESC);
CREATE INDEX IF NOT EXISTS idx_meetings_user_status ON meetings(user_id, status);

CREATE INDEX IF NOT EXISTS idx_campaigns_user ON campaigns(user_id);
CREATE INDEX IF NOT EXISTS idx_campaigns_status ON campaigns(user_id, status);

CREATE INDEX IF NOT EXISTS idx_suppression_email ON suppression_list(user_id, email);
CREATE INDEX IF NOT EXISTS idx_suppression_list_email ON suppression_list(user_id, email);
CREATE INDEX IF NOT EXISTS idx_suppression_list_email_lookup ON suppression_list(user_id, email);

CREATE INDEX IF NOT EXISTS idx_incoming_messages_user ON incoming_messages(user_id);
CREATE INDEX IF NOT EXISTS idx_incoming_messages_lead ON incoming_messages(lead_id);
CREATE INDEX IF NOT EXISTS idx_incoming_messages_thread ON incoming_messages(thread_id) WHERE thread_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_incoming_messages_from ON incoming_messages(user_id, from_email);
CREATE INDEX IF NOT EXISTS idx_incoming_messages_classification ON incoming_messages(classification);
CREATE INDEX IF NOT EXISTS idx_incoming_messages_created ON incoming_messages(created_at DESC);
CREATE INDEX IF NOT EXISTS idx_incoming_messages_provider ON incoming_messages(provider_message_id) WHERE provider_message_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_incoming_messages_provider_id ON incoming_messages(provider_message_id) WHERE provider_message_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_incoming_messages_user_classification_created ON incoming_messages(user_id, classification, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_auto_reply_rules_user ON auto_reply_rules(user_id);

CREATE INDEX IF NOT EXISTS idx_linkedin_messages_user ON linkedin_messages(user_id);
CREATE INDEX IF NOT EXISTS idx_linkedin_messages_lead ON linkedin_messages(lead_id);
CREATE INDEX IF NOT EXISTS idx_linkedin_messages_campaign ON linkedin_messages(campaign_id);
CREATE INDEX IF NOT EXISTS idx_linkedin_messages_status ON linkedin_messages(user_id, status);
CREATE INDEX IF NOT EXISTS idx_linkedin_messages_provider_id ON linkedin_messages(provider_message_id) WHERE provider_message_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_linkedin_messages_conversation ON linkedin_messages(conversation_id) WHERE conversation_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_linkedin_messages_sent_at ON linkedin_messages(user_id, sent_at DESC) WHERE sent_at IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_linkedin_messages_user_created ON linkedin_messages(user_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_linkedin_messages_daily_count ON linkedin_messages(user_id, status, sent_at) WHERE status IN ('sent', 'delivered', 'read');

CREATE INDEX IF NOT EXISTS idx_google_calendar_tokens_user ON google_calendar_tokens(user_id);

CREATE INDEX IF NOT EXISTS idx_ai_research_user_created ON ai_research(user_id, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_import_history_user_id ON import_history(user_id);
CREATE INDEX IF NOT EXISTS idx_import_history_created_at ON import_history(created_at DESC);

-- ============================================
-- ROW LEVEL SECURITY
-- ============================================
ALTER TABLE leads ENABLE ROW LEVEL SECURITY;
ALTER TABLE lead_tags ENABLE ROW LEVEL SECURITY;
ALTER TABLE lead_tag_assignments ENABLE ROW LEVEL SECURITY;
ALTER TABLE lead_interactions ENABLE ROW LEVEL SECURITY;
ALTER TABLE companies ENABLE ROW LEVEL SECURITY;
ALTER TABLE ai_research ENABLE ROW LEVEL SECURITY;
ALTER TABLE campaigns ENABLE ROW LEVEL SECURITY;
ALTER TABLE campaign_steps ENABLE ROW LEVEL SECURITY;
ALTER TABLE campaign_leads ENABLE ROW LEVEL SECURITY;
ALTER TABLE outreach_messages ENABLE ROW LEVEL SECURITY;
ALTER TABLE meetings ENABLE ROW LEVEL SECURITY;
ALTER TABLE user_settings ENABLE ROW LEVEL SECURITY;
ALTER TABLE suppression_list ENABLE ROW LEVEL SECURITY;
ALTER TABLE incoming_messages ENABLE ROW LEVEL SECURITY;
ALTER TABLE auto_reply_rules ENABLE ROW LEVEL SECURITY;
ALTER TABLE linkedin_messages ENABLE ROW LEVEL SECURITY;
ALTER TABLE google_calendar_tokens ENABLE ROW LEVEL SECURITY;
ALTER TABLE import_history ENABLE ROW LEVEL SECURITY;


-- Leads policies
CREATE POLICY "Users can view own leads" ON leads FOR SELECT USING (auth.uid() = user_id);
CREATE POLICY "Users can create own leads" ON leads FOR INSERT WITH CHECK (auth.uid() = user_id);
CREATE POLICY "Users can update own leads" ON leads FOR UPDATE USING (auth.uid() = user_id);
CREATE POLICY "Users can delete own leads" ON leads FOR DELETE USING (auth.uid() = user_id);

-- Lead tags policies
CREATE POLICY "Users can view own tags" ON lead_tags FOR SELECT USING (auth.uid() = user_id);
CREATE POLICY "Users can create own tags" ON lead_tags FOR INSERT WITH CHECK (auth.uid() = user_id);
CREATE POLICY "Users can update own tags" ON lead_tags FOR UPDATE USING (auth.uid() = user_id);
CREATE POLICY "Users can delete own tags" ON lead_tags FOR DELETE USING (auth.uid() = user_id);

-- Lead tag assignments
CREATE POLICY "Users can view own tag assignments" ON lead_tag_assignments
  FOR SELECT USING (EXISTS (SELECT 1 FROM leads WHERE leads.id = lead_id AND leads.user_id = auth.uid()));
CREATE POLICY "Users can create own tag assignments" ON lead_tag_assignments
  FOR INSERT WITH CHECK (
    EXISTS (SELECT 1 FROM leads WHERE leads.id = lead_id AND leads.user_id = auth.uid())
    AND EXISTS (SELECT 1 FROM lead_tags WHERE lead_tags.id = tag_id AND lead_tags.user_id = auth.uid())
  );
CREATE POLICY "Users can delete own tag assignments" ON lead_tag_assignments
  FOR DELETE USING (EXISTS (SELECT 1 FROM leads WHERE leads.id = lead_id AND leads.user_id = auth.uid()));

-- Lead interactions
CREATE POLICY "Users can view own interactions" ON lead_interactions FOR SELECT USING (auth.uid() = user_id);
CREATE POLICY "Users can create own interactions" ON lead_interactions FOR INSERT WITH CHECK (auth.uid() = user_id);

-- Companies
CREATE POLICY "Users can view own companies" ON companies FOR SELECT USING (auth.uid() = user_id);
CREATE POLICY "Users can create own companies" ON companies FOR INSERT WITH CHECK (auth.uid() = user_id);
CREATE POLICY "Users can update own companies" ON companies FOR UPDATE USING (auth.uid() = user_id);
CREATE POLICY "Users can delete own companies" ON companies FOR DELETE USING (auth.uid() = user_id);

-- AI research
CREATE POLICY "Users can view own research" ON ai_research FOR SELECT USING (auth.uid() = user_id);
CREATE POLICY "Users can create own research" ON ai_research FOR INSERT WITH CHECK (auth.uid() = user_id);

-- Campaigns
CREATE POLICY "Users can view own campaigns" ON campaigns FOR SELECT USING (auth.uid() = user_id);
CREATE POLICY "Users can create own campaigns" ON campaigns FOR INSERT WITH CHECK (auth.uid() = user_id);
CREATE POLICY "Users can update own campaigns" ON campaigns FOR UPDATE USING (auth.uid() = user_id);
CREATE POLICY "Users can delete own campaigns" ON campaigns FOR DELETE USING (auth.uid() = user_id);

-- Campaign steps
CREATE POLICY "Users can view own campaign steps" ON campaign_steps
  FOR SELECT USING (EXISTS (SELECT 1 FROM campaigns WHERE campaigns.id = campaign_id AND campaigns.user_id = auth.uid()));
CREATE POLICY "Users can manage own campaign steps" ON campaign_steps
  FOR ALL USING (EXISTS (SELECT 1 FROM campaigns WHERE campaigns.id = campaign_id AND campaigns.user_id = auth.uid()));

-- Campaign leads
CREATE POLICY "Users can view own campaign leads" ON campaign_leads
  FOR SELECT USING (EXISTS (SELECT 1 FROM campaigns WHERE campaigns.id = campaign_id AND campaigns.user_id = auth.uid()));
CREATE POLICY "Users can manage own campaign leads" ON campaign_leads
  FOR ALL USING (EXISTS (SELECT 1 FROM campaigns WHERE campaigns.id = campaign_id AND campaigns.user_id = auth.uid()));

-- Outreach messages
CREATE POLICY "Users can view own messages" ON outreach_messages FOR SELECT USING (auth.uid() = user_id);
CREATE POLICY "Users can create own messages" ON outreach_messages FOR INSERT WITH CHECK (auth.uid() = user_id);
CREATE POLICY "Users can update own messages" ON outreach_messages FOR UPDATE USING (auth.uid() = user_id);
CREATE POLICY "Users can delete own messages" ON outreach_messages FOR DELETE USING (auth.uid() = user_id);

-- Meetings
CREATE POLICY "Users can view own meetings" ON meetings FOR SELECT USING (auth.uid() = user_id);
CREATE POLICY "Users can create own meetings" ON meetings FOR INSERT WITH CHECK (auth.uid() = user_id);
CREATE POLICY "Users can update own meetings" ON meetings FOR UPDATE USING (auth.uid() = user_id);
CREATE POLICY "Users can delete own meetings" ON meetings FOR DELETE USING (auth.uid() = user_id);

-- User settings
CREATE POLICY "Users can view own settings" ON user_settings FOR SELECT USING (auth.uid() = user_id);
CREATE POLICY "Users can insert own settings" ON user_settings FOR INSERT WITH CHECK (auth.uid() = user_id);
CREATE POLICY "Users can update own settings" ON user_settings FOR UPDATE USING (auth.uid() = user_id);

-- Suppression list
CREATE POLICY "Users can view own suppression list" ON suppression_list FOR SELECT USING (auth.uid() = user_id);
CREATE POLICY "Users can manage own suppression list" ON suppression_list FOR ALL USING (auth.uid() = user_id);

-- Incoming messages
CREATE POLICY "Users can view own incoming messages" ON incoming_messages FOR SELECT USING (auth.uid() = user_id);
CREATE POLICY "Users can insert own incoming messages" ON incoming_messages FOR INSERT WITH CHECK (auth.uid() = user_id);
CREATE POLICY "Users can update own incoming messages" ON incoming_messages FOR UPDATE USING (auth.uid() = user_id);

-- Auto reply rules
CREATE POLICY "Users can manage own auto-reply rules" ON auto_reply_rules FOR ALL USING (auth.uid() = user_id);

-- LinkedIn messages
CREATE POLICY "Users can view own linkedin messages" ON linkedin_messages FOR SELECT USING (auth.uid() = user_id);
CREATE POLICY "Users can create own linkedin messages" ON linkedin_messages FOR INSERT WITH CHECK (auth.uid() = user_id);
CREATE POLICY "Users can update own linkedin messages" ON linkedin_messages FOR UPDATE USING (auth.uid() = user_id);
CREATE POLICY "Users can delete own linkedin messages" ON linkedin_messages FOR DELETE USING (auth.uid() = user_id);

-- Google Calendar tokens
CREATE POLICY "Users can view own google tokens" ON google_calendar_tokens FOR SELECT USING (auth.uid() = user_id);
CREATE POLICY "Users can insert own google tokens" ON google_calendar_tokens FOR INSERT WITH CHECK (auth.uid() = user_id);
CREATE POLICY "Users can update own google tokens" ON google_calendar_tokens FOR UPDATE USING (auth.uid() = user_id);
CREATE POLICY "Users can delete own google tokens" ON google_calendar_tokens FOR DELETE USING (auth.uid() = user_id);

-- Import history
CREATE POLICY "Users can view own imports" ON import_history FOR SELECT USING (auth.uid() = user_id);
CREATE POLICY "Users can create own imports" ON import_history FOR INSERT WITH CHECK (auth.uid() = user_id);

-- ============================================
-- TRIGGERS
-- ============================================
CREATE OR REPLACE FUNCTION update_updated_at()
RETURNS TRIGGER AS $$
BEGIN
  NEW.updated_at = NOW();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

-- Drop existing triggers first to avoid errors on re-run
DROP TRIGGER IF EXISTS trigger_leads_updated_at ON leads;
DROP TRIGGER IF EXISTS trigger_companies_updated_at ON companies;
DROP TRIGGER IF EXISTS trigger_campaigns_updated_at ON campaigns;
DROP TRIGGER IF EXISTS trigger_user_settings_updated_at ON user_settings;
DROP TRIGGER IF EXISTS trigger_campaign_steps_updated_at ON campaign_steps;
DROP TRIGGER IF EXISTS trigger_incoming_messages_updated_at ON incoming_messages;
DROP TRIGGER IF EXISTS trigger_auto_reply_rules_updated_at ON auto_reply_rules;
DROP TRIGGER IF EXISTS trigger_linkedin_messages_updated_at ON linkedin_messages;
DROP TRIGGER IF EXISTS trigger_google_calendar_tokens_updated_at ON google_calendar_tokens;
DROP TRIGGER IF EXISTS trigger_meetings_updated_at ON meetings;

CREATE TRIGGER trigger_leads_updated_at
  BEFORE UPDATE ON leads FOR EACH ROW EXECUTE FUNCTION update_updated_at();
CREATE TRIGGER trigger_companies_updated_at
  BEFORE UPDATE ON companies FOR EACH ROW EXECUTE FUNCTION update_updated_at();
CREATE TRIGGER trigger_campaigns_updated_at
  BEFORE UPDATE ON campaigns FOR EACH ROW EXECUTE FUNCTION update_updated_at();
CREATE TRIGGER trigger_user_settings_updated_at
  BEFORE UPDATE ON user_settings FOR EACH ROW EXECUTE FUNCTION update_updated_at();
CREATE TRIGGER trigger_campaign_steps_updated_at
  BEFORE UPDATE ON campaign_steps FOR EACH ROW EXECUTE FUNCTION update_updated_at();
CREATE TRIGGER trigger_incoming_messages_updated_at
  BEFORE UPDATE ON incoming_messages FOR EACH ROW EXECUTE FUNCTION update_updated_at();
CREATE TRIGGER trigger_auto_reply_rules_updated_at
  BEFORE UPDATE ON auto_reply_rules FOR EACH ROW EXECUTE FUNCTION update_updated_at();
CREATE TRIGGER trigger_linkedin_messages_updated_at
  BEFORE UPDATE ON linkedin_messages FOR EACH ROW EXECUTE FUNCTION update_updated_at();
CREATE TRIGGER trigger_google_calendar_tokens_updated_at
  BEFORE UPDATE ON google_calendar_tokens FOR EACH ROW EXECUTE FUNCTION update_updated_at();
CREATE TRIGGER trigger_meetings_updated_at
  BEFORE UPDATE ON meetings FOR EACH ROW EXECUTE FUNCTION update_updated_at();

-- Auto-create outreach settings on user signup (CRM profiles handled by CRM triggers)
CREATE OR REPLACE FUNCTION handle_new_user_outreach()
RETURNS TRIGGER AS $$
BEGIN
  INSERT INTO user_settings (user_id) VALUES (NEW.id)
  ON CONFLICT (user_id) DO NOTHING;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

DROP TRIGGER IF EXISTS on_auth_user_created_outreach ON auth.users;
CREATE TRIGGER on_auth_user_created_outreach
  AFTER INSERT ON auth.users FOR EACH ROW EXECUTE FUNCTION handle_new_user_outreach();


-- Default tags function
CREATE OR REPLACE FUNCTION create_default_tags(p_user_id UUID)
RETURNS VOID AS $$
BEGIN
  INSERT INTO lead_tags (user_id, name, color) VALUES
    (p_user_id, 'Hot Lead', '#ef4444'),
    (p_user_id, 'Warm Lead', '#f59e0b'),
    (p_user_id, 'Cold Lead', '#3b82f6'),
    (p_user_id, 'Follow Up Needed', '#8b5cf6'),
    (p_user_id, 'Client', '#22c55e');
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

NOTIFY pgrst, 'reload schema';
