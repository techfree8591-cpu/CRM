import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";

/**
 * POST /api/campaigns/[id]/enroll
 * Enroll leads into a campaign with eligibility checks.
 *
 * Body:
 *   leadIds: string[] - Lead IDs to enroll
 *
 * Returns:
 *   enrolled: number
 *   blocked: { reason: string; count: number; leads: string[] }[]
 */
export async function POST(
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

    // Verify campaign exists and belongs to user
    const { data: campaign } = await supabase
      .from("campaigns")
      .select("id, user_id, status")
      .eq("id", id)
      .eq("user_id", user.id)
      .single();

    if (!campaign) {
      return NextResponse.json({ error: "Campaign not found" }, { status: 404 });
    }

    const body = await request.json();
    const { leadIds } = body;

    if (!leadIds || !Array.isArray(leadIds) || leadIds.length === 0) {
      return NextResponse.json({ error: "leadIds array is required" }, { status: 400 });
    }

    // Get the leads
    const { data: leads } = await supabase
      .from("leads")
      .select("id, email, status, first_name, last_name, full_name")
      .eq("user_id", user.id)
      .in("id", leadIds);

    if (!leads || leads.length === 0) {
      return NextResponse.json({ error: "No valid leads found" }, { status: 404 });
    }

    // Get existing campaign leads
    const { data: existingEnrollments } = await supabase
      .from("campaign_leads")
      .select("lead_id, status")
      .eq("campaign_id", id);

    const enrolledIds = new Set(
      (existingEnrollments || []).map((e) => e.lead_id)
    );

    // Get suppression list
    const { data: suppressed } = await supabase
      .from("suppression_list")
      .select("email")
      .eq("user_id", user.id);

    const suppressedEmails = new Set(
      (suppressed || []).map((s) => s.email.toLowerCase())
    );

    // Check eligibility
    let enrolled = 0;
    const blocked: { reason: string; count: number; leads: string[] }[] = [];
    const blockMap: Record<string, string[]> = {};

    const addBlock = (reason: string, leadName: string) => {
      if (!blockMap[reason]) blockMap[reason] = [];
      blockMap[reason].push(leadName);
    };

    const enrollments: {
      campaign_id: string;
      lead_id: string;
      status: string;
      current_step: number;
      next_action_at: string;
    }[] = [];

    for (const lead of leads) {
      // Check: already enrolled
      if (enrolledIds.has(lead.id)) {
        addBlock("Already enrolled", lead.full_name);
        continue;
      }

      // Check: Do Not Contact
      if (lead.status === "do_not_contact") {
        addBlock("Do Not Contact", lead.full_name);
        continue;
      }

      // Check: client
      if (lead.status === "client") {
        addBlock("Already a client", lead.full_name);
        continue;
      }

      // Check: meeting scheduled
      if (lead.status === "meeting_scheduled") {
        addBlock("Meeting scheduled", lead.full_name);
        continue;
      }

      // Check: missing email
      if (!lead.email || !lead.email.trim()) {
        addBlock("Missing email", lead.full_name);
        continue;
      }

      // Check: suppressed
      if (suppressedEmails.has(lead.email.toLowerCase())) {
        addBlock("Suppressed (unsubscribed/bounced)", lead.full_name);
        continue;
      }

      // Check: previously bounced
      const { data: bouncedMsg } = await supabase
        .from("outreach_messages")
        .select("id")
        .eq("user_id", user.id)
        .eq("lead_id", lead.id)
        .eq("status", "bounced")
        .limit(1);

      if (bouncedMsg && bouncedMsg.length > 0) {
        addBlock("Previously bounced", lead.full_name);
        continue;
      }

      // Eligible - prepare enrollment
      const now = new Date();
      enrollments.push({
        campaign_id: id,
        lead_id: lead.id,
        status: "active",
        current_step: 0,
        next_action_at: now.toISOString(),
      });
      enrolled++;
    }

    // Insert enrollments
    if (enrollments.length > 0) {
      const { error: insertError } = await supabase
        .from("campaign_leads")
        .insert(enrollments);

      if (insertError) {
        console.error("Error enrolling leads:", insertError);
        return NextResponse.json({ error: insertError.message }, { status: 500 });
      }

      // Create interaction records for each enrollment
      const interactions = enrollments.map((e) => ({
        lead_id: e.lead_id,
        user_id: user.id,
        type: "status_change" as const,
        channel: null as string | null,
        subject: null as string | null,
        content: `Enrolled in campaign`,
        direction: "outbound" as const,
        metadata: { campaign_id: id, action: "enrolled" },
      }));

      await supabase.from("lead_interactions").insert(interactions);
    }

    // Build response
    for (const [reason, leadNames] of Object.entries(blockMap)) {
      blocked.push({ reason, count: leadNames.length, leads: leadNames });
    }

    return NextResponse.json({
      enrolled,
      blocked,
      total_selected: leads.length,
    });
  } catch (error) {
    console.error("Error enrolling leads:", error);
    return NextResponse.json(
      { error: "Internal server error" },
      { status: 500 }
    );
  }
}
