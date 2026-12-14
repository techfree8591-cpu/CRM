export type LeadStatus =
  | "new"
  | "researched"
  | "contacted"
  | "replied"
  | "positive_reply"
  | "meeting_scheduled"
  | "proposal"
  | "client"
  | "lost"
  | "do_not_contact";

export type LeadTemperature = "hot" | "warm" | "cold";

export type InteractionType =
  | "email_sent"
  | "email_delivered"
  | "email_opened"
  | "email_replied"
  | "email_bounced"
  | "linkedin_message"
  | "linkedin_reply"
  | "note"
  | "meeting"
  | "meeting_scheduled"
  | "meeting_cancelled"
  | "meeting_completed"
  | "meeting_no_show"
  | "booking_link_sent"
  | "call"
  | "status_change";

export type MeetingProvider = "google_calendar" | "calendly" | "manual";

export type BookingSource = "booking_provider" | "google_calendar" | "manual" | "inbox_reply";

export type GoogleCalendarStatus = "connected" | "reauth_required" | "disconnected";

export type MessageChannel = "email" | "linkedin" | "phone" | "other";

export type MessageDirection = "outbound" | "inbound";

export type OutreachMessageType =
  | "initial_outreach"
  | "follow_up_1"
  | "follow_up_2"
  | "follow_up_3"
  | "linkedin_message";

export type OutreachMessageStatus =
  | "draft"
  | "ready"
  | "sending"
  | "scheduled"
  | "sent"
  | "delivered"
  | "opened"
  | "replied"
  | "bounced"
  | "unsubscribed"
  | "failed";

export type CampaignStatus = "draft" | "active" | "paused" | "completed";

export type CampaignLeadStatus =
  | "queued"
  | "pending"
  | "active"
  | "completed"
  | "stopped"
  | "failed";

export type CampaignStepChannel = "email" | "linkedin" | "phone";

export type CampaignStoppedReason =
  | "replied"
  | "positive_reply"
  | "bounced"
  | "unsubscribed"
  | "do_not_contact"
  | "meeting_scheduled"
  | "client"
  | "manual_stop"
  | "completed"
  | "missing_email";

export type MeetingStatus =
  | "scheduled"
  | "completed"
  | "cancelled"
  | "no_show";

export type ReplyClassification =
  | "positive"
  | "question"
  | "objection"
  | "neutral"
  | "negative"
  | "unsubscribe"
  | "out_of_office"
  | "wrong_person"
  | "referral"
  | "meeting_request"
  | "unknown";

export type ReplySentiment = "positive" | "neutral" | "negative";

export type BuyingIntent = "low" | "medium" | "high";

export type UrgencyLevel = "low" | "medium" | "high";

export type ObjectionType =
  | "price"
  | "timing"
  | "trust"
  | "need"
  | "existing_provider"
  | "not_interested"
  | "other";

export type ClassificationSource = "ai" | "human" | "auto";

export type EmailProvider = "resend" | "sendgrid" | "postmark";

export type AIProvider = "gemini";

// Database entity types
export interface Profile {
  id: string;
  user_id: string;
  full_name: string;
  avatar_url: string | null;
  timezone: string;
  created_at: string;
  updated_at: string;
}

export interface Lead {
  id: string;
  user_id: string;
  first_name: string;
  last_name: string;
  full_name: string;
  job_title: string | null;
  company_name: string | null;
  company_size: string | null;
  industry: string | null;
  location: string | null;
  website: string | null;
  linkedin_url: string | null;
  email: string | null;
  phone: string | null;
  source: string | null;
  status: LeadStatus;
  temperature: LeadTemperature;
  score: number;
  deal_value: number | null;
  /** CRM client created by the 1-click conversion (migration 0008). */
  converted_client_id: string | null;
  notes: string | null;
  last_interaction_at: string | null;
  next_follow_up_at: string | null;
  created_at: string;
  updated_at: string;
}

export interface LeadTag {
  id: string;
  user_id: string;
  name: string;
  color: string;
  created_at: string;
}

export interface LeadTagAssignment {
  lead_id: string;
  tag_id: string;
}

export interface LeadInteraction {
  id: string;
  lead_id: string;
  user_id: string;
  type: InteractionType;
  channel: MessageChannel | null;
  subject: string | null;
  content: string | null;
  direction: MessageDirection | null;
  metadata: Record<string, unknown> | null;
  occurred_at: string;
}

export interface Company {
  id: string;
  user_id: string;
  name: string;
  website: string | null;
  linkedin_url: string | null;
  industry: string | null;
  company_size: string | null;
  description: string | null;
  location: string | null;
  research_data: Record<string, unknown> | null;
  created_at: string;
  updated_at: string;
}

export interface AIResearch {
  id: string;
  lead_id: string;
  user_id: string;
  company_summary: string | null;
  prospect_summary: string | null;
  business_problems: string | null;
  personalization_points: string | null;
  suggested_offer: string | null;
  confidence: number | null;
  raw_response: string | null;
  created_at: string;
}

export interface OutreachMessage {
  id: string;
  lead_id: string;
  user_id: string;
  campaign_id: string | null;
  channel: MessageChannel;
  message_type: OutreachMessageType;
  subject: string | null;
  body: string;
  status: OutreachMessageStatus;
  generated_by_ai: boolean;
  edited_by_user: boolean;
  sent_at: string | null;
  delivered_at: string | null;
  opened_at: string | null;
  replied_at: string | null;
  bounced_at: string | null;
  failed_at: string | null;
  error_message: string | null;
  provider_message_id: string | null;
  provider_event_id: string | null;
  is_test: boolean;
  created_at: string;
}

export interface Campaign {
  id: string;
  user_id: string;
  name: string;
  description: string | null;
  status: CampaignStatus;
  daily_send_limit: number;
  sending_window_start: string;
  sending_window_end: string;
  timezone: string;
  total_steps: number;
  created_at: string;
  updated_at: string;
}

export interface CampaignStep {
  id: string;
  campaign_id: string;
  step_number: number;
  name: string;
  channel: CampaignStepChannel;
  delay_days: number;
  subject: string | null;
  body: string | null;
  generated_by_ai: boolean;
  created_at: string;
  updated_at: string;
}

export interface CampaignLead {
  campaign_id: string;
  lead_id: string;
  status: CampaignLeadStatus;
  current_step: number;
  next_action_at: string | null;
  started_at: string;
  completed_at: string | null;
  stopped_reason: CampaignStoppedReason | null;
  retry_count: number;
  last_error: string | null;
  last_processed_at: string | null;
}

export interface Meeting {
  id: string;
  user_id: string;
  lead_id: string;
  title: string;
  description: string | null;
  start_time: string;
  end_time: string;
  timezone: string;
  location: string | null;
  provider: MeetingProvider;
  provider_event_id: string | null;
  calendar_id: string | null;
  calendar_event_id: string | null;
  attendee_email: string | null;
  attendee_name: string | null;
  organizer_email: string | null;
  meeting_url: string | null;
  booking_source: BookingSource | null;
  status: MeetingStatus;
  created_at: string;
  updated_at: string;
}

export interface GoogleCalendarToken {
  id: string;
  user_id: string;
  calendar_id: string | null;
  calendar_name: string | null;
  connected_at: string;
  last_synced_at: string | null;
  status: GoogleCalendarStatus;
  created_at: string;
  updated_at: string;
}

export interface AutoReplyRule {
  id: string;
  user_id: string;
  classification: ReplyClassification;
  enabled: boolean;
  confidence_threshold: number;
  template: string | null;
  created_at: string;
  updated_at: string;
}

export interface UserSettings {
  id: string;
  user_id: string;
  sending_email: string | null;
  sender_name: string | null;
  booking_link: string | null;
  timezone: string;
  follow_up_delay_days: number[];
  ai_provider: AIProvider;
  ai_model: string;
  ai_tone: string;
  ai_default_instructions: string | null;
  daily_send_limit: number;
  sending_window_start: string;
  sending_window_end: string;
  stop_on_reply: boolean;
  stop_on_bounce: boolean;
  email_provider: EmailProvider;
  created_at: string;
  updated_at: string;
}

export interface ImportHistory {
  id: string;
  user_id: string;
  filename: string;
  total_rows: number;
  imported_count: number;
  duplicate_count: number;
  invalid_count: number;
  created_at: string;
}

export interface SuppressionEntry {
  id: string;
  user_id: string;
  email: string;
  reason: string | null;
  created_at: string;
}

export interface LinkedInMessageRecord {
  id: string;
  user_id: string;
  lead_id: string;
  campaign_id: string | null;
  provider: string;
  provider_message_id: string | null;
  conversation_id: string | null;
  direction: string;
  message_body: string;
  status: string;
  sent_at: string | null;
  generated_by_ai: boolean;
  edited_by_user: boolean;
  created_at: string;
  updated_at: string;
}

// Extended types with relations
export interface LeadWithTags extends Lead {
  tags: LeadTag[];
}

export interface LeadDetail extends Lead {
  tags: LeadTag[];
  interactions: LeadInteraction[];
  research: AIResearch | null;
  outreach_messages: OutreachMessage[];
  campaigns: CampaignLead[];
}

// API types
export interface SearchFilters {
  query?: string;
  status?: LeadStatus[];
  temperature?: LeadTemperature[];
  tags?: string[];
  source?: string[];
  industry?: string[];
  hasEmail?: boolean;
  createdAfter?: string;
  createdBefore?: string;
}

export interface PaginatedResponse<T> {
  data: T[];
  total: number;
  page: number;
  pageSize: number;
  totalPages: number;
}

export interface AnalyticsMetrics {
  totalLeads: number;
  emailsSent: number;
  replyRate: number;
  positiveReplies: number;
  meetingsBooked: number;
  clientsClosed: number;
  conversionRate: number;
}

export interface ChartDataPoint {
  date: string;
  emailsSent: number;
  replies: number;
  positiveReplies: number;
  meetings: number;
}

export interface PipelineStage {
  stage: LeadStatus;
  label: string;
  count: number;
  percentage: number;
}

// Client Finder
export interface LeadProvider {
  search(query: LeadSearchQuery): Promise<LeadProviderResult[]>;
  getProfile(id: string): Promise<LeadProviderResult | null>;
  enrichLead(lead: Partial<Lead>): Promise<Partial<Lead>>;
  getCompany(name: string): Promise<Company | null>;
}

export interface LeadSearchQuery {
  jobTitle?: string;
  company?: string;
  companySize?: string;
  industry?: string;
  location?: string;
  keywords?: string;
  website?: string;
  linkedinUrl?: string;
  emailAvailable?: boolean;
}

export interface LeadProviderResult {
  firstName: string;
  lastName: string;
  email?: string;
  jobTitle?: string;
  companyName?: string;
  linkedinUrl?: string;
  website?: string;
  industry?: string;
  location?: string;
  companySize?: string;
  source: string;
}

// AI types
export interface PersonalizationSignal {
  text: string;
  source: "verified" | "inferred" | "unknown";
  confidence: "high" | "medium" | "low";
}

export interface AIResearchResult {
  companySummary: string;
  prospectSummary: string;
  businessModel: string;
  businessProblems: string[];
  potentialOpportunities: string[];
  personalizationPoints: PersonalizationSignal[];
  suggestedOffer: string;
  reasonTheyMayCare: string;
  suggestedOpening: string;
  confidence: number;
}

export interface AIEmailDraft {
  subject: string;
  opening: string;
  personalization: string;
  valueProposition: string;
  cta: string;
  signature: string;
  fullBody: string;
}

export interface AILinkedinDraft {
  message: string;
}

// Score breakdown
export interface ScoreBreakdown {
  factor: string;
  points: number;
  reason: string;
}

// Incoming message types
export interface IncomingMessage {
  id: string;
  user_id: string;
  lead_id: string | null;
  outreach_message_id: string | null;
  provider_message_id: string | null;
  thread_id: string | null;
  from_email: string;
  to_email: string;
  subject: string | null;
  body: string;
  direction: "inbound" | "outbound";
  classification: ReplyClassification;
  classification_confidence: number | null;
  classification_source: ClassificationSource;
  classified_at: string | null;
  sentiment: ReplySentiment | null;
  buying_intent: BuyingIntent | null;
  urgency: UrgencyLevel | null;
  objection_type: ObjectionType | null;
  ai_summary: string | null;
  requires_human_review: boolean;
  reviewed_by: string | null;
  reviewed_at: string | null;
  auto_reply_sent: boolean;
  auto_reply_message_id: string | null;
  raw_headers: Record<string, unknown> | null;
  created_at: string;
  updated_at: string;
}

export interface ReplyClassificationResult {
  classification: ReplyClassification;
  confidence: number;
  sentiment: ReplySentiment;
  buying_intent: BuyingIntent;
  urgency: UrgencyLevel;
  objection_type?: ObjectionType;
  summary: string;
  reason: string;
}

export interface ReplyDraft {
  subject: string;
  body: string;
  tone: string;
  reasoning: string;
  confidence: number;
}

// Conversation thread type for inbox
export interface Conversation {
  lead: Lead;
  lead_id: string;
  latest_message: IncomingMessage;
  unread_count: number;
  messages: IncomingMessage[];
  classification: ReplyClassification;
  has_suggested_reply: boolean;
}
