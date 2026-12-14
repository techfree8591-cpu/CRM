import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import {
  getDateRange,
  getPreviousDateRange,
  percentageChange,
  deliveryRate as calcDeliveryRate,
  openRate as calcOpenRate,
  replyRate as calcReplyRate,
  positiveReplyRate as calcPositiveReplyRate,
  meetingConversionRate as calcMeetingConversionRate,
  clientConversionRate as calcClientConversionRate,
  unsubscribeRate as calcUnsubscribeRate,
} from "@/lib/outreach/analytics/definitions";
import type { DateRangeOption } from "@/lib/outreach/analytics/definitions";
import type { AnalyticsResponse } from "@/lib/outreach/analytics/types";

export async function GET(request: NextRequest) {
  try {
    const supabase = await createClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();
    if (!user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const { searchParams } = new URL(request.url);
    const dateOption = (searchParams.get("dateRange") || "30") as DateRangeOption;
    const customStart = searchParams.get("customStart") || undefined;
    const customEnd = searchParams.get("customEnd") || undefined;
    const campaignFilter = searchParams.get("campaignId") || undefined;
    const sourceFilter = searchParams.get("leadSource") || undefined;
    const industryFilter = searchParams.get("industry") || undefined;
    const companySizeFilter = searchParams.get("companySize") || undefined;
    const statusFilter = searchParams.get("leadStatus") || undefined;
    const temperatureFilter = searchParams.get("temperature") || undefined;
    const channelFilter = searchParams.get("channel") || undefined; // "email" | "linkedin"

    const currentRange = getDateRange(dateOption, customStart, customEnd);
    const previousRange = getPreviousDateRange(currentRange);

    // ============================================
    // Fetch all data in parallel
    // ============================================
    const [
      leadsResult,
      previousLeadsResult,
      messagesResult,
      previousMessagesResult,
      meetingsResult,
      incomingResult,
      aiResearchResult,
      interactionsResult,
      currentInteractionsResult,
      previousInteractionsResult,
      campaignsResult,
      campaignLeadsResult,
      linkedinMessagesResult,
    ] = await Promise.all([
      // ALL leads (for overall stats)
      supabase
        .from("leads")
        .select("id, status, source, industry, company_size, temperature, score, deal_value, first_name, last_name, company_name, job_title, created_at")
        .eq("user_id", user.id),

      // Previous period leads (for comparison)
      supabase
        .from("leads")
        .select("id, status, created_at")
        .eq("user_id", user.id)
        .gte("created_at", previousRange.start.toISOString())
        .lte("created_at", previousRange.end.toISOString()),

      // ALL messages
      supabase
        .from("outreach_messages")
        .select("id, lead_id, status, campaign_id, generated_by_ai, sent_at, delivered_at, opened_at, replied_at, created_at")
        .eq("user_id", user.id),

      // Previous period messages (for comparison)
      supabase
        .from("outreach_messages")
        .select("id, lead_id, status, sent_at, delivered_at, opened_at, replied_at, created_at")
        .eq("user_id", user.id)
        .gte("created_at", previousRange.start.toISOString())
        .lte("created_at", previousRange.end.toISOString()),

      // ALL meetings
      supabase
        .from("meetings")
        .select("id, lead_id, status, start_time, created_at")
        .eq("user_id", user.id),

      // ALL incoming messages
      supabase
        .from("incoming_messages")
        .select("id, lead_id, classification, classification_source, auto_reply_sent, requires_human_review, created_at")
        .eq("user_id", user.id),

      // ALL ai research
      supabase
        .from("ai_research")
        .select("id, lead_id, created_at")
        .eq("user_id", user.id),

      // ALL interactions
      supabase
        .from("lead_interactions")
        .select("id, lead_id, type, occurred_at, created_at")
        .eq("user_id", user.id),

      // Current period interactions
      supabase
        .from("lead_interactions")
        .select("id, lead_id, type, occurred_at, created_at")
        .eq("user_id", user.id)
        .gte("occurred_at", currentRange.start.toISOString())
        .lte("occurred_at", currentRange.end.toISOString()),

      // Previous period interactions
      supabase
        .from("lead_interactions")
        .select("id, lead_id, type, occurred_at, created_at")
        .eq("user_id", user.id)
        .gte("occurred_at", previousRange.start.toISOString())
        .lte("occurred_at", previousRange.end.toISOString()),

      // Campaigns
      supabase
        .from("campaigns")
        .select("id, name, status, created_at")
        .eq("user_id", user.id),

      // Campaign leads (for campaign analytics)
      supabase
        .from("campaign_leads")
        .select("campaign_id, lead_id, status, stopped_reason"),

      // ALL LinkedIn messages
      supabase
        .from("linkedin_messages")
        .select("id, lead_id, status, channel, direction, sent_at, created_at")
        .eq("user_id", user.id),
    ]);

    // Extract data
    const allLeads = leadsResult.data || [];
    const currentLeads = allLeads.filter(
      (l) => new Date(l.created_at) >= currentRange.start && new Date(l.created_at) <= currentRange.end
    );
    const previousLeads = previousLeadsResult.data || [];

    const allMessages = messagesResult.data || [];
    const previousMessages = previousMessagesResult.data || [];

    const allMeetings = meetingsResult.data || [];

    const allIncoming = incomingResult.data || [];

    const allAiResearch = aiResearchResult.data || [];

    const allInteractions = interactionsResult.data || [];
    const currentInteractions = currentInteractionsResult.data || [];
    const previousInteractions = previousInteractionsResult.data || [];

    const campaigns = campaignsResult.data || [];
    const campaignLeads = campaignLeadsResult.data || [];
    const allLinkedinMessages = linkedinMessagesResult.data || [];

    // ============================================
    // Apply filters to leads
    // ============================================
    let filteredLeads = allLeads;
    if (sourceFilter) filteredLeads = filteredLeads.filter((l) => l.source === sourceFilter);
    if (industryFilter) filteredLeads = filteredLeads.filter((l) => l.industry === industryFilter);
    if (companySizeFilter) filteredLeads = filteredLeads.filter((l) => l.company_size === companySizeFilter);
    if (statusFilter) filteredLeads = filteredLeads.filter((l) => l.status === statusFilter);
    if (temperatureFilter) filteredLeads = filteredLeads.filter((l) => l.temperature === temperatureFilter);

    // Filter messages by campaign if needed
    let filteredMessages = allMessages;
    if (campaignFilter) filteredMessages = filteredMessages.filter((m) => m.campaign_id === campaignFilter);

    // Filter by channel if needed
    if (channelFilter === "email") {
      // Only count email interactions
    } else if (channelFilter === "linkedin") {
      filteredMessages = []; // Don't count email messages for LinkedIn filter
    }

    // ============================================
    // KPI Calculations
    // ============================================
    const totalLeads = filteredLeads.length;
    const totalLeadsPrev = previousLeads.length;

    // Emails sent (from interactions - more accurate than messages for "sent")
    const emailsSent = allInteractions.filter((i) => i.type === "email_sent").length;
    const emailsSentCurrent = currentInteractions.filter((i) => i.type === "email_sent").length;
    const emailsSentPrevious = previousInteractions.filter((i) => i.type === "email_sent").length;

    // Emails delivered
    const emailsDelivered = filteredMessages.filter(
      (m) => m.status === "delivered" || m.status === "opened" || m.status === "replied"
    ).length;
    const emailsDeliveredPrev = previousMessages.filter(
      (m) => m.status === "delivered" || m.status === "opened" || m.status === "replied"
    ).length;

    // Emails opened
    const emailsOpened = filteredMessages.filter(
      (m) => m.status === "opened" || m.status === "replied"
    ).length;

    // Unique leads contacted (has at least one message sent)
    const contactedLeadIds = new Set(filteredMessages.filter((m) => m.sent_at).map((m) => m.lead_id));
    const contactedCount = contactedLeadIds.size;

    // Unique leads who replied
    const repliedLeadIds = new Set(
      filteredMessages.filter((m) => m.status === "replied").map((m) => m.lead_id)
    );
    const repliedCount = repliedLeadIds.size;

    // Unique leads with positive reply (lead status includes positive_reply, meeting_scheduled, client)
    const positiveReplyLeads = filteredLeads.filter((l) =>
      ["positive_reply", "meeting_scheduled", "client"].includes(l.status)
    );
    const positiveReplyCount = positiveReplyLeads.length;

    // Meetings booked
    const meetingsBooked = filteredLeads.filter((l) => l.status === "meeting_scheduled").length;
    const meetingsBookedCurrent = currentLeads.filter((l) => l.status === "meeting_scheduled").length;
    const meetingsBookedPrevious = previousLeads.filter((l) => l.status === "meeting_scheduled").length;

    // Clients
    const clientsClosed = filteredLeads.filter((l) => l.status === "client").length;
    const clientsClosedCurrent = currentLeads.filter((l) => l.status === "client").length;
    const clientsClosedPrevious = previousLeads.filter((l) => l.status === "client").length;

    // Previous period metrics for comparison
    const previousRepliedCount = new Set(
      previousMessages.filter((m) => m.status === "replied").map((m) => m.lead_id)
    ).size;
    const previousPositiveCount = previousLeads.filter((l) =>
      ["positive_reply", "meeting_scheduled", "client"].includes(l.status)
    ).length;

    // KPI card data with comparisons
    const kpis = [
      {
        label: "Total Leads",
        value: totalLeads,
        change: percentageChange(totalLeads, totalLeadsPrev),
        changeLabel: `vs previous period`,
        icon: "users",
        color: "text-blue-500",
        bgColor: "bg-blue-500/10",
      },
      {
        label: "Emails Sent",
        value: emailsSentCurrent,
        change: percentageChange(emailsSentCurrent, emailsSentPrevious),
        changeLabel: `vs previous period`,
        icon: "mail",
        color: "text-indigo-500",
        bgColor: "bg-indigo-500/10",
      },
      {
        label: "Emails Delivered",
        value: emailsDelivered,
        change: percentageChange(emailsDelivered, emailsDeliveredPrev),
        changeLabel: `vs previous period`,
        icon: "check-circle",
        color: "text-cyan-500",
        bgColor: "bg-cyan-500/10",
      },
      {
        label: "Emails Opened",
        value: emailsOpened,
        change: null,
        changeLabel: "",
        icon: "eye",
        color: "text-emerald-500",
        bgColor: "bg-emerald-500/10",
      },
      {
        label: "Replies",
        value: repliedCount,
        change: percentageChange(repliedCount, previousRepliedCount),
        changeLabel: `vs previous period`,
        icon: "message-square",
        color: "text-amber-500",
        bgColor: "bg-amber-500/10",
      },
      {
        label: "Positive Replies",
        value: positiveReplyCount,
        change: percentageChange(positiveReplyCount, previousPositiveCount),
        changeLabel: `vs previous period`,
        icon: "thumbs-up",
        color: "text-emerald-500",
        bgColor: "bg-emerald-500/10",
      },
      {
        label: "Meetings Booked",
        value: meetingsBooked,
        change: percentageChange(meetingsBookedCurrent, meetingsBookedPrevious),
        changeLabel: `vs previous period`,
        icon: "calendar",
        color: "text-purple-500",
        bgColor: "bg-purple-500/10",
      },
      {
        label: "Clients Closed",
        value: clientsClosed,
        change: percentageChange(clientsClosedCurrent, clientsClosedPrevious),
        changeLabel: `vs previous period`,
        icon: "target",
        color: "text-pink-500",
        bgColor: "bg-pink-500/10",
      },
    ];

    // ============================================
    // Funnel
    // ============================================
    const funnelTotalLeads = filteredLeads.length;
    const funnelContacted = contactedCount;
    const funnelDelivered = emailsDelivered;
    const funnelOpened = emailsOpened;
    const funnelReplied = repliedCount;
    const funnelPositive = positiveReplyCount;
    const funnelMeetings = meetingsBooked;
    const funnelClients = clientsClosed;

    const funnelValues = [
      funnelTotalLeads,
      funnelContacted,
      funnelDelivered,
      funnelOpened,
      funnelReplied,
      funnelPositive,
      funnelMeetings,
      funnelClients,
    ];
    const funnelLabels = [
      "Total Leads",
      "Contacted",
      "Delivered",
      "Opened",
      "Replied",
      "Positive Reply",
      "Meeting",
      "Client",
    ];

    const funnel = funnelValues.map((count, i) => ({
      stage: `stage_${i}`,
      label: funnelLabels[i],
      count,
      conversionRate:
        i === 0 ? 100 : funnelValues[i - 1] > 0 ? Math.round((count / funnelValues[i - 1]) * 10000) / 100 : 0,
      dropOffRate:
        i === 0 ? 0 : funnelValues[i - 1] > 0 ? Math.round(((funnelValues[i - 1] - count) / funnelValues[i - 1]) * 10000) / 100 : 0,
    }));

    // ============================================
    // Conversion Metrics
    // ============================================
    const conversions = {
      deliveryRate: calcDeliveryRate(emailsDelivered, filteredMessages.filter((m) => m.sent_at).length),
      openRate: calcOpenRate(emailsOpened, emailsDelivered),
      replyRate: calcReplyRate(repliedCount, contactedCount),
      positiveReplyRate: calcPositiveReplyRate(positiveReplyCount, repliedCount),
      meetingConversionRate: calcMeetingConversionRate(meetingsBooked, positiveReplyCount),
      clientConversionRate: calcClientConversionRate(clientsClosed, contactedCount),
      unsubscribeRate: calcUnsubscribeRate(
        allMessages.filter((m) => m.status === "unsubscribed").length,
        filteredMessages.filter((m) => m.sent_at).length
      ),
    };

    // ============================================
    // Campaign Analytics
    // ============================================
    const campaignAnalytics = campaigns.map((campaign) => {
      const campaignMsgs = filteredMessages.filter((m) => m.campaign_id === campaign.id);
      const campaignLeadIds = new Set(
        campaignLeads.filter((cl) => cl.campaign_id === campaign.id).map((cl) => cl.lead_id)
      );

      // For campaign-specific lead statuses, use the lead data
      const campaignLeadData = filteredLeads.filter((l) => campaignLeadIds.has(l.id));

      const sent = campaignMsgs.filter((m) => m.sent_at).length;
      const delivered = campaignMsgs.filter(
        (m) => m.status === "delivered" || m.status === "opened" || m.status === "replied"
      ).length;
      const opened = campaignMsgs.filter(
        (m) => m.status === "opened" || m.status === "replied"
      ).length;
      const repliedLeads = new Set(
        campaignMsgs.filter((m) => m.status === "replied").map((m) => m.lead_id)
      ).size;
      const positiveReplies = campaignLeadData.filter((l) =>
        ["positive_reply", "meeting_scheduled", "client"].includes(l.status)
      ).length;
      const meetings = campaignLeadData.filter((l) => l.status === "meeting_scheduled").length;
      const clients = campaignLeadData.filter((l) => l.status === "client").length;
      const totalLeads = campaignLeadIds.size;

      return {
        campaignId: campaign.id,
        campaignName: campaign.name,
        status: campaign.status,
        totalLeads,
        sent,
        delivered,
        opened,
        replies: repliedLeads,
        positiveReplies,
        meetings,
        clients,
        replyRate: calcReplyRate(repliedLeads, totalLeads),
        meetingRate: calcMeetingConversionRate(meetings, positiveReplies),
        clientRate: calcClientConversionRate(clients, totalLeads),
      };
    });

    // ============================================
    // Lead Source Analytics
    // ============================================
    const sourceMap = new Map<string, { leads: number; replies: number; positiveReplies: number; meetings: number; clients: number }>();
    for (const lead of filteredLeads) {
      const src = lead.source || "other";
      if (!sourceMap.has(src)) {
        sourceMap.set(src, { leads: 0, replies: 0, positiveReplies: 0, meetings: 0, clients: 0 });
      }
      const s = sourceMap.get(src)!;
      s.leads++;
      if (["replied", "positive_reply", "meeting_scheduled", "client"].includes(lead.status)) s.replies++;
      if (["positive_reply", "meeting_scheduled", "client"].includes(lead.status)) s.positiveReplies++;
      if (lead.status === "meeting_scheduled") s.meetings++;
      if (lead.status === "client") s.clients++;
    }

    const sourceLabels: Record<string, string> = {
      manual: "Manual",
      csv: "CSV Import",
      finder: "Client Finder",
      provider: "Provider",
    };

    const leadSources = Array.from(sourceMap.entries()).map(([source, data]) => ({
      source,
      label: sourceLabels[source] || source,
      ...data,
      replyRate: calcReplyRate(data.replies, data.leads),
      clientRate: calcClientConversionRate(data.clients, data.leads),
    }));

    // ============================================
    // Monthly Performance
    // ============================================
    const monthlyMap = new Map<string, { leads: number; emailsSent: number; replies: number; meetings: number; clients: number }>();

    // Initialize last 12 months
    const now = new Date();
    for (let i = 11; i >= 0; i--) {
      const d = new Date(now.getFullYear(), now.getMonth() - i, 1);
      const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
      monthlyMap.set(key, { leads: 0, emailsSent: 0, replies: 0, meetings: 0, clients: 0 });
    }

    for (const lead of filteredLeads) {
      const d = new Date(lead.created_at);
      const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
      if (!monthlyMap.has(key)) continue;
      const m = monthlyMap.get(key)!;
      m.leads++;
      if (["replied", "positive_reply", "meeting_scheduled", "client"].includes(lead.status)) m.replies++;
      if (lead.status === "meeting_scheduled") m.meetings++;
      if (lead.status === "client") m.clients++;
    }

    for (const msg of allMessages) {
      if (!msg.sent_at) continue;
      const d = new Date(msg.sent_at);
      const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
      if (!monthlyMap.has(key)) continue;
      monthlyMap.get(key)!.emailsSent++;
    }

    const monthly = Array.from(monthlyMap.entries()).map(([key, data]) => ({
      month: key,
      label: new Date(key + "-01").toLocaleDateString("en-US", { month: "short", year: "2-digit" }),
      ...data,
    }));

    // ============================================
    // Reply Analytics
    // ============================================
    const replyCounts: Record<string, number> = {};
    for (const msg of allIncoming) {
      const c = msg.classification || "unknown";
      replyCounts[c] = (replyCounts[c] || 0) + 1;
    }

    const totalReplies = allIncoming.length;
    const replies = {
      totalReplies,
      positive: replyCounts["positive"] || 0,
      questions: replyCounts["question"] || 0,
      objections: replyCounts["objection"] || 0,
      negative: replyCounts["negative"] || 0,
      unsubscribe: replyCounts["unsubscribe"] || 0,
      outOfOffice: replyCounts["out_of_office"] || 0,
      meetingRequests: replyCounts["meeting_request"] || 0,
      wrongPerson: replyCounts["wrong_person"] || 0,
      referral: replyCounts["referral"] || 0,
      neutral: replyCounts["neutral"] || 0,
      unknown: replyCounts["unknown"] || 0,
      positiveReplyRate: calcPositiveReplyRate(replyCounts["positive"] || 0, totalReplies),
      meetingRequestRate: calcPositiveReplyRate(replyCounts["meeting_request"] || 0, totalReplies),
      unsubscribeRate: calcUnsubscribeRate(replyCounts["unsubscribe"] || 0, emailsSent),
    };

    // ============================================
    // AI Performance
    // ============================================
    const ai = {
      aiResearchedLeads: allAiResearch.length,
      aiPersonalizedMessages: filteredMessages.filter((m) => m.generated_by_ai).length,
      aiGeneratedReplies: allIncoming.filter((m) => m.classification_source === "ai").length,
      aiAutoReplies: allIncoming.filter((m) => m.auto_reply_sent).length,
      humanReviewedReplies: allIncoming.filter((m) => m.requires_human_review).length,
      totalAiOperations:
        allAiResearch.length +
        filteredMessages.filter((m) => m.generated_by_ai).length +
        allIncoming.filter((m) => m.classification_source === "ai").length,
    };

    // ============================================
    // Meeting Analytics
    // ============================================
    const meetingStatuses: Record<string, number> = {};
    for (const m of allMeetings) {
      meetingStatuses[m.status] = (meetingStatuses[m.status] || 0) + 1;
    }
    const totalScheduled = allMeetings.length;
    const meetingCompleted = meetingStatuses["completed"] || 0;
    const meetingCancelled = meetingStatuses["cancelled"] || 0;
    const meetingNoShow = meetingStatuses["no_show"] || 0;

    const meetingAnalytics = {
      totalScheduled,
      completed: meetingCompleted,
      cancelled: meetingCancelled,
      noShow: meetingNoShow,
      completionRate: totalScheduled > 0 ? Math.round((meetingCompleted / totalScheduled) * 10000) / 100 : 0,
      noShowRate: totalScheduled > 0 ? Math.round((meetingNoShow / totalScheduled) * 10000) / 100 : 0,
      meetingConversionRate: calcMeetingConversionRate(totalScheduled, positiveReplyCount),
    };

    // ============================================
    // Client Analytics
    // ============================================
    const totalClients = filteredLeads.filter((l) => l.status === "client").length;
    const clientAnalytics = {
      newClients: clientsClosedCurrent,
      totalClients,
      clientConversionRate: calcClientConversionRate(totalClients, contactedCount),
    };

    // ============================================
    // Revenue Analytics
    // ============================================
    const leadsWithRevenue = filteredLeads.filter((l) => l.deal_value && l.deal_value > 0);
    const hasRevenueData = leadsWithRevenue.length > 0;
    const closedRevenue = leadsWithRevenue
      .filter((l) => l.status === "client")
      .reduce((sum, l) => sum + (Number(l.deal_value) || 0), 0);
    const pipelineValue = leadsWithRevenue
      .filter((l) => l.status !== "client" && l.status !== "lost")
      .reduce((sum, l) => sum + (Number(l.deal_value) || 0), 0);

    const revenue = {
      hasRevenueData,
      pipelineValue,
      closedRevenue,
      averageDealValue: totalClients > 0 ? Math.round(closedRevenue / totalClients) : 0,
      revenuePerLead: totalLeads > 0 ? Math.round(closedRevenue / totalLeads) : 0,
      revenuePerClient: totalClients > 0 ? Math.round(closedRevenue / totalClients) : 0,
    };

    // ============================================
    // Pipeline Stages
    // ============================================
    const pipelineStatuses = [
      "new", "researched", "contacted", "replied", "positive_reply",
      "meeting_scheduled", "proposal", "client", "lost",
    ];
    const pipelineLabels: Record<string, string> = {
      new: "New",
      researched: "Researched",
      contacted: "Contacted",
      replied: "Replied",
      positive_reply: "Positive Reply",
      meeting_scheduled: "Meeting Scheduled",
      proposal: "Proposal",
      client: "Client",
      lost: "Lost",
    };
    const pipelineColors: Record<string, string> = {
      new: "#6366f1",
      researched: "#8b5cf6",
      contacted: "#06b6d4",
      replied: "#f59e0b",
      positive_reply: "#22c55e",
      meeting_scheduled: "#a855f7",
      proposal: "#ec4899",
      client: "#10b981",
      lost: "#ef4444",
    };

    const pipelineStatusCounts: Record<string, number> = {};
    for (const lead of filteredLeads) {
      pipelineStatusCounts[lead.status] = (pipelineStatusCounts[lead.status] || 0) + 1;
    }

    const pipeline = pipelineStatuses.map((status) => {
      const count = pipelineStatusCounts[status] || 0;
      const leadsWithDeal = filteredLeads.filter(
        (l) => l.status === status && l.deal_value && l.deal_value > 0
      );
      const potentialValue = leadsWithDeal.reduce(
        (sum, l) => sum + (Number(l.deal_value) || 0), 0
      );
      return {
        status,
        label: pipelineLabels[status] || status,
        color: pipelineColors[status] || "#6b7280",
        count,
        potentialValue,
      };
    });

    // ============================================
    // Client Conversion Funnel
    // ============================================
    const clientFunnel = [
      { stage: "leads", label: "Leads", count: funnelTotalLeads, conversionFromPrevious: 100 },
      { stage: "contacted", label: "Contacted", count: funnelContacted, conversionFromPrevious: calcReplyRate(funnelContacted, funnelTotalLeads) },
      { stage: "replied", label: "Replied", count: funnelReplied, conversionFromPrevious: calcReplyRate(funnelReplied, funnelContacted) },
      { stage: "positive", label: "Positive", count: funnelPositive, conversionFromPrevious: calcPositiveReplyRate(funnelPositive, funnelReplied) },
      { stage: "meetings", label: "Meetings", count: funnelMeetings, conversionFromPrevious: calcMeetingConversionRate(funnelMeetings, funnelPositive) },
      { stage: "clients", label: "Clients", count: funnelClients, conversionFromPrevious: calcClientConversionRate(funnelClients, funnelContacted) },
    ];

    // ============================================
    // Activity Heatmap
    // ============================================
    const heatmapMap = new Map<string, number>();
    for (const msg of allMessages) {
      if (!msg.sent_at) continue;
      const d = new Date(msg.sent_at);
      const day = d.getDay();
      const hour = d.getHours();
      const key = `${day}-${hour}`;
      heatmapMap.set(key, (heatmapMap.get(key) || 0) + 1);
    }

    const activityHeatmap: { day: number; hour: number; count: number }[] = [];
    for (let day = 0; day < 7; day++) {
      for (let hour = 0; hour < 24; hour++) {
        const count = heatmapMap.get(`${day}-${hour}`) || 0;
        activityHeatmap.push({ day, hour, count });
      }
    }

    // ============================================
    // Recent Activity
    // ============================================
    const recentActivity: {
      id: string;
      type: string;
      label: string;
      leadId: string | null;
      leadName: string;
      timestamp: string;
      icon: string;
      color: string;
    }[] = [];

    // Recent leads
    const recentLeads = [...filteredLeads]
      .sort((a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime())
      .slice(0, 5);
    for (const lead of recentLeads) {
      recentActivity.push({
        id: `lead-${lead.id}`,
        type: "lead_added",
        label: "Lead added",
        leadId: lead.id,
        leadName: lead.first_name + " " + lead.last_name,
        timestamp: lead.created_at,
        icon: "user-plus",
        color: "text-blue-500",
      });
    }

    // Recent messages
    const recentMessages = [...allMessages]
      .filter((m) => m.sent_at)
      .sort((a, b) => new Date(b.sent_at!).getTime() - new Date(a.sent_at!).getTime())
      .slice(0, 10);
    for (const msg of recentMessages) {
      recentActivity.push({
        id: `msg-${msg.id}`,
        type: "email_sent",
        label: `Email sent (${msg.status})`,
        leadId: msg.lead_id,
        leadName: "",
        timestamp: msg.sent_at!,
        icon: "mail",
        color: "text-indigo-500",
      });
    }

    // Recent meetings
    const recentMeetingsData = [...allMeetings]
      .sort((a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime())
      .slice(0, 5);
    for (const meeting of recentMeetingsData) {
      recentActivity.push({
        id: `meeting-${meeting.id}`,
        type: "meeting_scheduled",
        label: `Meeting ${meeting.status}`,
        leadId: meeting.lead_id,
        leadName: "",
        timestamp: meeting.created_at,
        icon: "calendar",
        color: "text-purple-500",
      });
    }

    // Sort all recent activity by timestamp
    recentActivity.sort(
      (a, b) => new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime()
    );

    // ============================================
    // Top Leads (by score + engagement)
    // ============================================
    const topLeadsMap = new Map<
      string,
      {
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
    >();

    for (const lead of filteredLeads) {
      if (lead.score > 0 || ["positive_reply", "meeting_scheduled", "client"].includes(lead.status)) {
        topLeadsMap.set(lead.id, {
          id: lead.id,
          firstName: lead.first_name,
          lastName: lead.last_name,
          fullName: lead.first_name + " " + lead.last_name,
          companyName: lead.company_name,
          jobTitle: lead.job_title,
          score: lead.score,
          status: lead.status,
          temperature: lead.temperature,
          replyCount: 0,
          meetingCount: 0,
          emailOpens: 0,
        });
      }
    }

    // Enrich with engagement data
    for (const msg of allMessages) {
      const top = topLeadsMap.get(msg.lead_id);
      if (!top) continue;
      if (msg.status === "replied") top.replyCount++;
      if (msg.status === "opened" || msg.status === "replied") top.emailOpens++;
    }
    for (const meeting of allMeetings) {
      const top = topLeadsMap.get(meeting.lead_id);
      if (top) top.meetingCount++;
    }

    const topLeads = Array.from(topLeadsMap.values())
      .sort((a, b) => {
        // Score is primary, engagement is secondary
        const scoreA = a.score + a.replyCount * 10 + a.meetingCount * 20;
        const scoreB = b.score + b.replyCount * 10 + b.meetingCount * 20;
        return scoreB - scoreA;
      })
      .slice(0, 20);

    // ============================================
    // LinkedIn-specific metrics
    // ============================================
    const linkedinMessagesSent = allLinkedinMessages.filter((m) => m.direction === "outbound" && m.sent_at).length;
    const linkedinMessagesDelivered = allLinkedinMessages.filter((m) => m.status === "delivered" || m.status === "read").length;
    const linkedinMessagesRead = allLinkedinMessages.filter((m) => m.status === "read").length;
    const linkedinMessagesFailed = allLinkedinMessages.filter((m) => m.status === "failed").length;

    const linkedin = {
      messagesSent: linkedinMessagesSent,
      messagesDelivered: linkedinMessagesDelivered,
      messagesRead: linkedinMessagesRead,
      messagesFailed: linkedinMessagesFailed,
      replies: allLinkedinMessages.filter((m) => m.direction === "inbound").length,
      deliveryRate: linkedinMessagesSent > 0 ? Math.round((linkedinMessagesDelivered / linkedinMessagesSent) * 10000) / 100 : 0,
      readRate: linkedinMessagesDelivered > 0 ? Math.round((linkedinMessagesRead / linkedinMessagesDelivered) * 10000) / 100 : 0,
    };

    // Channel breakdown for multi-channel analytics
    const channelBreakdown = {
      email: {
        messagesSent: filteredMessages.filter((m) => m.sent_at).length,
        delivered: filteredMessages.filter((m) => m.status === "delivered" || m.status === "opened" || m.status === "replied").length,
        replies: repliedCount,
        positiveReplies: positiveReplyCount,
      },
      linkedin: {
        messagesSent: linkedinMessagesSent,
        delivered: linkedinMessagesDelivered,
        replies: linkedin.replies,
        positiveReplies: 0,
      },
      total: {
        messagesSent: filteredMessages.filter((m) => m.sent_at).length + linkedinMessagesSent,
        delivered: filteredMessages.filter((m) => m.status === "delivered" || m.status === "opened" || m.status === "replied").length + linkedinMessagesDelivered,
        replies: repliedCount + linkedin.replies,
        positiveReplies: positiveReplyCount,
      },
    };

    // ============================================
    // Response
    // ============================================
    const response: AnalyticsResponse = {
      kpis,
      funnel,
      conversions,
      campaigns: campaignAnalytics,
      leadSources,
      monthly,
      replies,
      ai,
      meetings: meetingAnalytics,
      clients: clientAnalytics,
      revenue,
      pipeline,
      clientFunnel,
      activityHeatmap,
      recentActivity: recentActivity.slice(0, 20),
      topLeads,
      periodLabel: currentRange.label,
      linkedin,
      channelBreakdown,
    };

    return NextResponse.json(response);
  } catch (error) {
    console.error("Analytics API error:", error);
    return NextResponse.json(
      { error: "Failed to load analytics" },
      { status: 500 }
    );
  }
}
