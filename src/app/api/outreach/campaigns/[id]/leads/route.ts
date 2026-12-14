import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";

/**
 * GET /api/campaigns/[id]/leads
 * List campaign leads with details.
 */
export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params;
    const supabase = await createClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();

    if (!user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const { searchParams } = new URL(request.url);
    const status = searchParams.get("status");

    let query = supabase
      .from("campaign_leads")
      .select("*, leads(id, first_name, last_name, full_name, email, company_name, status)")
      .eq("campaign_id", id);

    if (status) {
      query = query.eq("status", status);
    }

    const { data: leads } = await query.order("started_at", { ascending: false });

    return NextResponse.json({ data: leads || [] });
  } catch (error) {
    console.error("Error listing campaign leads:", error);
    return NextResponse.json(
      { error: "Internal server error" },
      { status: 500 }
    );
  }
}

/**
 * PATCH /api/campaigns/[id]/leads
 * Pause or stop individual campaign leads.
 *
 * Body:
 *   leadId: string
 *   action: "pause" | "stop" | "resume"
 */
export async function PATCH(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params;
    const supabase = await createClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();

    if (!user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const body = await request.json();
    const { leadId, action } = body;

    if (!leadId || !action) {
      return NextResponse.json({ error: "leadId and action are required" }, { status: 400 });
    }

    // Verify campaign ownership
    const { data: campaign } = await supabase
      .from("campaigns")
      .select("id")
      .eq("id", id)
      .eq("user_id", user.id)
      .single();

    if (!campaign) {
      return NextResponse.json({ error: "Campaign not found" }, { status: 404 });
    }

    // Get the campaign lead
    const { data: cl } = await supabase
      .from("campaign_leads")
      .select("*")
      .eq("campaign_id", id)
      .eq("lead_id", leadId)
      .single();

    if (!cl) {
      return NextResponse.json({ error: "Lead not enrolled in this campaign" }, { status: 404 });
    }

    let updates: Record<string, unknown> = {};
    let interactionContent = "";

    switch (action) {
      case "pause":
        if (cl.status !== "active") {
          return NextResponse.json({ error: "Can only pause active leads" }, { status: 400 });
        }
        updates = { status: "stopped", stopped_reason: "manual_stop" };
        interactionContent = "Campaign paused for this lead";
        break;
      case "stop":
        updates = { status: "stopped", stopped_reason: "manual_stop", completed_at: new Date().toISOString() };
        interactionContent = "Campaign stopped for this lead";
        break;
      case "resume":
        if (cl.status !== "stopped" || cl.stopped_reason !== "manual_stop") {
          return NextResponse.json({ error: "Can only resume manually stopped leads" }, { status: 400 });
        }
        updates = { status: "active", stopped_reason: null };
        interactionContent = "Campaign resumed for this lead";
        break;
      default:
        return NextResponse.json({ error: "Invalid action" }, { status: 400 });
    }

    await supabase
      .from("campaign_leads")
      .update(updates)
      .eq("campaign_id", id)
      .eq("lead_id", leadId);

    // Create interaction
    await supabase.from("lead_interactions").insert({
      lead_id: leadId,
      user_id: user.id,
      type: "status_change",
      content: interactionContent,
      direction: "outbound",
      metadata: { campaign_id: id, action },
    });

    return NextResponse.json({ success: true });
  } catch (error) {
    console.error("Error updating campaign lead:", error);
    return NextResponse.json(
      { error: "Internal server error" },
      { status: 500 }
    );
  }
}
