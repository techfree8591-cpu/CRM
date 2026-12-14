import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";

/**
 * GET /api/campaigns/[id]
 * Get campaign with steps, leads, and stats.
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

    // Get campaign
    const { data: campaign } = await supabase
      .from("campaigns")
      .select("*")
      .eq("id", id)
      .eq("user_id", user.id)
      .single();

    if (!campaign) {
      return NextResponse.json({ error: "Campaign not found" }, { status: 404 });
    }

    // Get steps
    const { data: steps } = await supabase
      .from("campaign_steps")
      .select("*")
      .eq("campaign_id", id)
      .order("step_number");

    // Get campaign leads with lead info
    const { data: campaignLeads } = await supabase
      .from("campaign_leads")
      .select("*, leads(id, first_name, last_name, full_name, email, company_name, status)")
      .eq("campaign_id", id)
      .order("started_at", { ascending: false });

    // Get stats
    const leadStatuses = campaignLeads || [];
    const stats = {
      total_leads: leadStatuses.length,
      active: leadStatuses.filter((l) => l.status === "active").length,
      completed: leadStatuses.filter((l) => l.status === "completed").length,
      stopped: leadStatuses.filter((l) => l.status === "stopped").length,
      queued: leadStatuses.filter((l) => l.status === "queued" || l.status === "pending").length,
    };

    // Get message stats per step
    const stepStats: Record<number, { sent: number; delivered: number; opened: number; replied: number }> = {};
    for (const step of steps || []) {
      const { data: messages } = await supabase
        .from("outreach_messages")
        .select("status")
        .eq("campaign_id", id)
        .not("is_test", "eq", true)
        .eq("message_type", step.step_number === 1 ? "initial_outreach" : `follow_up_${step.step_number - 1}`);

      stepStats[step.step_number] = {
        sent: (messages || []).filter((m) => ["sent", "delivered", "opened", "replied"].includes(m.status)).length,
        delivered: (messages || []).filter((m) => ["delivered", "opened", "replied"].includes(m.status)).length,
        opened: (messages || []).filter((m) => ["opened", "replied"].includes(m.status)).length,
        replied: (messages || []).filter((m) => m.status === "replied").length,
      };
    }

    return NextResponse.json({
      campaign,
      steps: steps || [],
      leads: campaignLeads || [],
      stats,
      stepStats,
    });
  } catch (error) {
    console.error("Error fetching campaign:", error);
    return NextResponse.json(
      { error: "Internal server error" },
      { status: 500 }
    );
  }
}

/**
 * PUT /api/campaigns/[id]
 * Update campaign settings and steps.
 */
export async function PUT(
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
    const { name, description, daily_send_limit, sending_window_start, sending_window_end, timezone, status, steps } = body;

    // Verify ownership
    const { data: existing } = await supabase
      .from("campaigns")
      .select("id, user_id")
      .eq("id", id)
      .eq("user_id", user.id)
      .single();

    if (!existing) {
      return NextResponse.json({ error: "Campaign not found" }, { status: 404 });
    }

    // Update campaign fields
    const updates: Record<string, unknown> = {};
    if (name !== undefined) updates.name = name.trim();
    if (description !== undefined) updates.description = description;
    if (daily_send_limit !== undefined) updates.daily_send_limit = daily_send_limit;
    if (sending_window_start !== undefined) updates.sending_window_start = sending_window_start;
    if (sending_window_end !== undefined) updates.sending_window_end = sending_window_end;
    if (timezone !== undefined) updates.timezone = timezone;
    if (status !== undefined) updates.status = status;
    if (steps && Array.isArray(steps)) updates.total_steps = steps.length;

    if (Object.keys(updates).length > 0) {
      await supabase.from("campaigns").update(updates).eq("id", id);
    }

    // Update steps if provided
    if (steps && Array.isArray(steps)) {
      // Delete existing steps
      await supabase.from("campaign_steps").delete().eq("campaign_id", id);

      // Insert new steps
      if (steps.length > 0) {
        const stepInserts = steps.map((step: { name: string; channel?: string; delay_days: number; subject?: string; body?: string; generated_by_ai?: boolean }, index: number) => ({
          campaign_id: id,
          step_number: index + 1,
          name: step.name || `Step ${index + 1}`,
          channel: step.channel || "email",
          delay_days: step.delay_days,
          subject: step.subject || null,
          body: step.body || null,
          generated_by_ai: step.generated_by_ai || false,
        }));

        await supabase.from("campaign_steps").insert(stepInserts);
      }
    }

    return NextResponse.json({ success: true });
  } catch (error) {
    console.error("Error updating campaign:", error);
    return NextResponse.json(
      { error: "Internal server error" },
      { status: 500 }
    );
  }
}

/**
 * DELETE /api/campaigns/[id]
 * Delete a campaign and all related data.
 */
export async function DELETE(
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

    // Verify ownership
    const { data: existing } = await supabase
      .from("campaigns")
      .select("id")
      .eq("id", id)
      .eq("user_id", user.id)
      .single();

    if (!existing) {
      return NextResponse.json({ error: "Campaign not found" }, { status: 404 });
    }

    // Delete campaign (cascades to campaign_leads and campaign_steps via FK)
    await supabase.from("campaigns").delete().eq("id", id);

    return NextResponse.json({ success: true });
  } catch (error) {
    console.error("Error deleting campaign:", error);
    return NextResponse.json(
      { error: "Internal server error" },
      { status: 500 }
    );
  }
}
