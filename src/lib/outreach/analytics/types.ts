// ============================================
// Analytics Data Types
// ============================================

export interface KPIData {
  label: string;
  value: number | string;
  icon: string;
  color: string;
  bgColor: string;
  change: number | null; // percentage change vs previous period
  changeLabel: string;
}

export interface FunnelData {
  stage: string;
  label: string;
  count: number;
  conversionRate: number;
  dropOffRate: number;
}

export interface ConversionMetrics {
  deliveryRate: number;
  openRate: number;
  replyRate: number;
  positiveReplyRate: number;
  meetingConversionRate: number;
  clientConversionRate: number;
  unsubscribeRate: number;
}

export interface CampaignAnalyticsRow {
  campaignId: string;
  campaignName: string;
  status: string;
  totalLeads: number;
  sent: number;
  delivered: number;
  opened: number;
  replies: number;
  positiveReplies: number;
  meetings: number;
  clients: number;
  replyRate: number;
  meetingRate: number;
  clientRate: number;
}

export interface LeadSourceRow {
  source: string;
  label: string;
  leads: number;
  replies: number;
  positiveReplies: number;
  meetings: number;
  clients: number;
  replyRate: number;
  clientRate: number;
  [key: string]: unknown;
}

export interface MonthlyDataPoint {
  month: string;
  label: string;
  leads: number;
  emailsSent: number;
  replies: number;
  meetings: number;
  clients: number;
}

export interface ReplyAnalytics {
  totalReplies: number;
  positive: number;
  questions: number;
  objections: number;
  negative: number;
  unsubscribe: number;
  outOfOffice: number;
  meetingRequests: number;
  wrongPerson: number;
  referral: number;
  neutral: number;
  unknown: number;
  positiveReplyRate: number;
  meetingRequestRate: number;
  unsubscribeRate: number;
}

export interface AIPerformance {
  aiResearchedLeads: number;
  aiPersonalizedMessages: number;
  aiGeneratedReplies: number;
  aiAutoReplies: number;
  humanReviewedReplies: number;
  totalAiOperations: number;
}

export interface MeetingAnalytics {
  totalScheduled: number;
  completed: number;
  cancelled: number;
  noShow: number;
  completionRate: number;
  noShowRate: number;
  meetingConversionRate: number;
}

export interface ClientAnalytics {
  newClients: number;
  totalClients: number;
  clientConversionRate: number;
}

export interface RevenueAnalytics {
  hasRevenueData: boolean;
  pipelineValue: number;
  closedRevenue: number;
  averageDealValue: number;
  revenuePerLead: number;
  revenuePerClient: number;
}

export interface PipelineStageData {
  status: string;
  label: string;
  color: string;
  count: number;
  potentialValue: number;
}

export interface ClientFunnelStage {
  stage: string;
  label: string;
  count: number;
  conversionFromPrevious: number;
}

export interface ActivityHeatmapData {
  day: number; // 0-6 (Sun-Sat)
  hour: number; // 0-23
  count: number;
}

export interface RecentActivity {
  id: string;
  type: string;
  label: string;
  leadId: string | null;
  leadName: string;
  timestamp: string;
  icon: string;
  color: string;
}

export interface TopLead {
  id: string;
  firstName: string;
  lastName: string;
  fullName: string;
  companyName: string | null;
  jobTitle: string | null;
  score: number;
  status: string;
  temperature: string;
  replyCount: number;
  meetingCount: number;
  emailOpens: number;
}

export interface LinkedInAnalytics {
  messagesSent: number;
  messagesDelivered: number;
  messagesRead: number;
  messagesFailed: number;
  replies: number;
  deliveryRate: number;
  readRate: number;
}

export interface ChannelBreakdown {
  email: { messagesSent: number; delivered: number; replies: number; positiveReplies: number };
  linkedin: { messagesSent: number; delivered: number; replies: number; positiveReplies: number };
  total: { messagesSent: number; delivered: number; replies: number; positiveReplies: number };
}

export interface AnalyticsResponse {
  kpis: KPIData[];
  funnel: FunnelData[];
  conversions: ConversionMetrics;
  campaigns: CampaignAnalyticsRow[];
  leadSources: LeadSourceRow[];
  monthly: MonthlyDataPoint[];
  replies: ReplyAnalytics;
  ai: AIPerformance;
  meetings: MeetingAnalytics;
  clients: ClientAnalytics;
  revenue: RevenueAnalytics;
  pipeline: PipelineStageData[];
  clientFunnel: ClientFunnelStage[];
  activityHeatmap: ActivityHeatmapData[];
  recentActivity: RecentActivity[];
  topLeads: TopLead[];
  periodLabel: string;
  linkedin?: LinkedInAnalytics;
  channelBreakdown?: ChannelBreakdown;
}
