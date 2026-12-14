// ============================================
// Analytics Definitions — Single Source of Truth
// ============================================
// Every analytics page uses these formulas.
// Do NOT duplicate formulas elsewhere.

export type DateRangeOption = "7" | "30" | "90" | "12" | "all" | "custom";

export interface AnalyticsDateRange {
  option: DateRangeOption;
  start: Date;
  end: Date;
  label: string;
}

export interface AnalyticsFilters {
  dateRange: AnalyticsDateRange;
  campaignId?: string;
  leadSource?: string;
  industry?: string;
  companySize?: string;
  leadStatus?: string;
  temperature?: string;
}

// --- Formula Definitions ---

/**
 * Delivery Rate = delivered emails / sent emails
 * A "delivered" email is one that was not bounced.
 */
export function deliveryRate(delivered: number, sent: number): number {
  if (sent === 0) return 0;
  return Math.round((delivered / sent) * 10000) / 100; // 2 decimal places
}

/**
 * Open Rate = unique leads who opened / delivered emails
 */
export function openRate(opened: number, delivered: number): number {
  if (delivered === 0) return 0;
  return Math.round((opened / delivered) * 10000) / 100;
}

/**
 * Reply Rate = unique leads who replied / unique leads contacted
 * Do NOT count the same lead multiple times.
 */
export function replyRate(replied: number, contacted: number): number {
  if (contacted === 0) return 0;
  return Math.round((replied / contacted) * 10000) / 100;
}

/**
 * Positive Reply Rate = unique leads with positive reply / unique leads who replied
 */
export function positiveReplyRate(positiveReplies: number, totalReplies: number): number {
  if (totalReplies === 0) return 0;
  return Math.round((positiveReplies / totalReplies) * 10000) / 100;
}

/**
 * Meeting Conversion Rate = unique meetings booked / unique leads with positive reply
 */
export function meetingConversionRate(meetings: number, positiveReplies: number): number {
  if (positiveReplies === 0) return 0;
  return Math.round((meetings / positiveReplies) * 10000) / 100;
}

/**
 * Client Conversion Rate = clients / contacted leads
 */
export function clientConversionRate(clients: number, contacted: number): number {
  if (contacted === 0) return 0;
  return Math.round((clients / contacted) * 10000) / 100;
}

/**
 * Unsubscribe Rate = unsubscribes / sent emails
 */
export function unsubscribeRate(unsubscribes: number, sent: number): number {
  if (sent === 0) return 0;
  return Math.round((unsubscribes / sent) * 10000) / 100;
}

// --- Date Range Helpers ---

export function getDateRange(option: DateRangeOption, customStart?: string, customEnd?: string): AnalyticsDateRange {
  const end = new Date();
  end.setHours(23, 59, 59, 999);
  const start = new Date();

  switch (option) {
    case "7":
      start.setDate(start.getDate() - 7);
      break;
    case "30":
      start.setDate(start.getDate() - 30);
      break;
    case "90":
      start.setDate(start.getDate() - 90);
      break;
    case "12":
      start.setFullYear(start.getFullYear() - 1);
      break;
    case "custom":
      if (customStart) start.setTime(new Date(customStart).getTime());
      else start.setTime(new Date(0).getTime());
      if (customEnd) end.setTime(new Date(customEnd).getTime());
      break;
    case "all":
      start.setTime(new Date(0).getTime());
      break;
  }

  start.setHours(0, 0, 0, 0);

  const label = option === "custom"
    ? `${start.toLocaleDateString()} - ${end.toLocaleDateString()}`
    : option === "all"
    ? "All Time"
    : option === "12"
    ? "12 Months"
    : option === "7"
    ? "Last 7 Days"
    : option === "90"
    ? "Last 90 Days"
    : "Last 30 Days";

  return { option, start, end, label };
}

/**
 * Get the previous equivalent period for comparison.
 * E.g., if current range is last 30 days, previous is the 30 days before that.
 */
export function getPreviousDateRange(current: AnalyticsDateRange): AnalyticsDateRange {
  const duration = current.end.getTime() - current.start.getTime();
  const start = new Date(current.start.getTime() - duration);
  const end = new Date(current.end.getTime() - duration);
  return {
    option: current.option,
    start,
    end,
    label: `Previous ${current.label}`,
  };
}

// --- Percentage Change Helper ---

export function percentageChange(current: number, previous: number): number | null {
  if (previous === 0 && current === 0) return null;
  if (previous === 0) return current > 0 ? 100 : null;
  return Math.round(((current - previous) / previous) * 10000) / 100;
}

// --- Funnel Stage Definitions ---

export interface FunnelStage {
  key: string;
  label: string;
  count: number;
  conversionRate: number;
  dropOffRate: number;
}

export const FUNNEL_STAGES = [
  { key: "leads", label: "Total Leads" },
  { key: "contacted", label: "Contacted" },
  { key: "delivered", label: "Delivered" },
  { key: "opened", label: "Opened" },
  { key: "replied", label: "Replied" },
  { key: "positive", label: "Positive Reply" },
  { key: "meeting", label: "Meeting" },
  { key: "client", label: "Client" },
] as const;

// --- Pipeline Stages ---

export const PIPELINE_STAGES = [
  { status: "new", label: "New", color: "#6366f1" },
  { status: "researched", label: "Researched", color: "#8b5cf6" },
  { status: "contacted", label: "Contacted", color: "#06b6d4" },
  { status: "replied", label: "Replied", color: "#f59e0b" },
  { status: "positive_reply", label: "Positive Reply", color: "#22c55e" },
  { status: "meeting_scheduled", label: "Meeting Scheduled", color: "#a855f7" },
  { status: "proposal", label: "Proposal", color: "#ec4899" },
  { status: "client", label: "Client", color: "#10b981" },
  { status: "lost", label: "Lost", color: "#ef4444" },
] as const;

// --- Lead Source Options ---

export const LEAD_SOURCES = [
  { key: "manual", label: "Manual" },
  { key: "csv", label: "CSV Import" },
  { key: "finder", label: "Client Finder" },
  { key: "provider", label: "Provider" },
  { key: "other", label: "Other" },
] as const;

// --- Reply Classification Colors ---

export const CLASSIFICATION_COLORS: Record<string, string> = {
  positive: "#22c55e",
  question: "#3b82f6",
  objection: "#f59e0b",
  neutral: "#6b7280",
  negative: "#ef4444",
  unsubscribe: "#9ca3af",
  out_of_office: "#a78bfa",
  wrong_person: "#f97316",
  referral: "#06b6d4",
  meeting_request: "#8b5cf6",
  unknown: "#71717a",
};

// --- CSV Export Helper ---

export function exportToCSV(data: Record<string, unknown>[], filename: string) {
  if (data.length === 0) return;
  
  const headers = Object.keys(data[0]);
  const csvContent = [
    headers.join(","),
    ...data.map(row =>
      headers.map(h => {
        const val = row[h];
        const str = val === null || val === undefined ? "" : String(val);
        return str.includes(",") || str.includes('"') || str.includes("\n")
          ? `"${str.replace(/"/g, '""')}"`
          : str;
      }).join(",")
    ),
  ].join("\n");

  const blob = new Blob([csvContent], { type: "text/csv;charset=utf-8;" });
  const link = document.createElement("a");
  link.href = URL.createObjectURL(blob);
  link.download = `${filename}.csv`;
  link.click();
  URL.revokeObjectURL(link.href);
}
