import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";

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
    const type = searchParams.get("type") || "campaigns";

    let data: Record<string, unknown>[] = [];
    let filename = "analytics-export";

    switch (type) {
      case "campaigns": {
        const { data: campaigns } = await supabase
          .from("campaigns")
          .select("id, name, status, created_at")
          .eq("user_id", user.id);

        const { data: campaignLeads } = await supabase
          .from("campaign_leads")
          .select("campaign_id, lead_id, status");

        const { data: messages } = await supabase
          .from("outreach_messages")
          .select("campaign_id, lead_id, status, sent_at")
          .eq("user_id", user.id);

        const { data: allLeads } = await supabase
          .from("leads")
          .select("id, status")
          .eq("user_id", user.id);

        const leadsMap = new Map((allLeads || []).map((l) => [l.id, l.status]));

        data = (campaigns || []).map((c) => {
          const clIds = new Set(
            (campaignLeads || [])
              .filter((cl) => cl.campaign_id === c.id)
              .map((cl) => cl.lead_id)
          );
          const msgs = (messages || []).filter((m) => m.campaign_id === c.id);
          const sent = msgs.filter((m) => m.sent_at).length;
          const delivered = msgs.filter(
            (m) => m.status === "delivered" || m.status === "opened" || m.status === "replied"
          ).length;
          const opened = msgs.filter(
            (m) => m.status === "opened" || m.status === "replied"
          ).length;
          const replied = msgs.filter((m) => m.status === "replied").length;
          const leadStatuses = Array.from(clIds).map((id) => leadsMap.get(id));
          const positive = leadStatuses.filter((s) =>
            ["positive_reply", "meeting_scheduled", "client"].includes(s || "")
          ).length;
          const meetings = leadStatuses.filter((s) => s === "meeting_scheduled").length;
          const clients = leadStatuses.filter((s) => s === "client").length;

          return {
            Campaign: c.name,
            Status: c.status,
            Leads: clIds.size,
            Sent: sent,
            Delivered: delivered,
            Opened: opened,
            Replies: replied,
            "Positive Replies": positive,
            Meetings: meetings,
            Clients: clients,
            "Reply Rate": clIds.size > 0 ? `${Math.round((replied / clIds.size) * 100)}%` : "0%",
            "Created": c.created_at,
          };
        });
        filename = "campaign-analytics";
        break;
      }

      case "leads": {
        const { data: leads } = await supabase
          .from("leads")
          .select("id, first_name, last_name, email, company_name, job_title, source, status, temperature, score, deal_value, created_at")
          .eq("user_id", user.id)
          .order("created_at", { ascending: false });

        data = (leads || []).map((l) => ({
          "First Name": l.first_name,
          "Last Name": l.last_name,
          "Email": l.email || "",
          "Company": l.company_name || "",
          "Title": l.job_title || "",
          "Source": l.source || "",
          "Status": l.status,
          "Temperature": l.temperature,
          "Score": l.score,
          "Deal Value": l.deal_value || "",
          "Created": l.created_at,
        }));
        filename = "leads-export";
        break;
      }

      case "meetings": {
        const { data: meetings } = await supabase
          .from("meetings")
          .select("title, start_time, end_time, status, provider, meeting_url, created_at")
          .eq("user_id", user.id)
          .order("start_time", { ascending: false });

        data = (meetings || []).map((m) => ({
          "Title": m.title,
          "Start": m.start_time,
          "End": m.end_time,
          "Status": m.status,
          "Provider": m.provider,
          "URL": m.meeting_url || "",
          "Created": m.created_at,
        }));
        filename = "meetings-export";
        break;
      }

      default:
        return NextResponse.json({ error: "Invalid export type" }, { status: 400 });
    }

    // Generate CSV
    if (data.length === 0) {
      return new NextResponse("No data to export", { status: 200 });
    }

    const headers = Object.keys(data[0]);
    const csvContent = [
      headers.join(","),
      ...data.map((row) =>
        headers
          .map((h) => {
            const val = row[h];
            const str = val === null || val === undefined ? "" : String(val);
            return str.includes(",") || str.includes('"') || str.includes("\n")
              ? `"${str.replace(/"/g, '""')}"`
              : str;
          })
          .join(",")
      ),
    ].join("\n");

    return new NextResponse(csvContent, {
      status: 200,
      headers: {
        "Content-Type": "text/csv",
        "Content-Disposition": `attachment; filename="${filename}-${new Date().toISOString().split("T")[0]}.csv"`,
      },
    });
  } catch (error) {
    console.error("Export API error:", error);
    return NextResponse.json(
      { error: "Failed to export data" },
      { status: 500 }
    );
  }
}
