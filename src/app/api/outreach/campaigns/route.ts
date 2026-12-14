import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";

/**
 * GET /api/campaigns
 * List all campaigns for the current user with stats.
 */
export async function GET() {
  try {
    const supabase = await createClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();

    if (!user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    // Get campaigns
    const { data: campaigns, error: campaignsError } = await supabase
      .from("campaigns")
      .select("*")
      .eq("user_id", user.id)
      .order("created_at", { ascending: false });

    if (campaignsError) {
      // If the table doesn't exist, return empty list with a hint
      if (campaignsError.message?.includes("does not exist") || campaignsError.code === "42P01") {
        return NextResponse.json({
          data: [],
          hint: "Campaigns table not found. Run the database migration.",
        });
      }
      console.error("Error fetching campaigns:", campaignsError);
      return NextResponse.json({ error: "Failed to load campaigns" }, { status: 500 });
    }

    if (!campaigns || campaigns.length === 0) {
      return NextResponse.json({ data: [] });
    }

    // Get stats for each campaign
    const campaignIds = campaigns.map((c) => c.id);

    const [
      { data: leadsCounts },
      { data: sentCounts },
      { data: deliveredCounts },
      { data: openedCounts },
      { data: repliedCounts },
    ] = await Promise.all([
      // Total enrolled leads
      supabase
        .from("campaign_leads")
        .select("campaign_id", { count: "exact" })
        .in("campaign_id", campaignIds)
        .not("status", "eq", "stopped"),
      // Sent emails per campaign
      supabase
        .from("outreach_messages")
        .select("campaign_id", { count: "exact" })
        .in("campaign_id", campaignIds)
        .not("is_test", "eq", true)
        .in("status", ["sent", "delivered", "opened", "replied"]),
      // Delivered
      supabase
        .from("outreach_messages")
        .select("campaign_id", { count: "exact" })
        .in("campaign_id", campaignIds)
        .not("is_test", "eq", true)
        .in("status", ["delivered", "opened", "replied"]),
      // Opened
      supabase
        .from("outreach_messages")
        .select("campaign_id", { count: "exact" })
        .in("campaign_id", campaignIds)
        .not("is_test", "eq", true)
        .in("status", ["opened", "replied"]),
      // Replied
      supabase
        .from("outreach_messages")
        .select("campaign_id", { count: "exact" })
        .in("campaign_id", campaignIds)
        .not("is_test", "eq", true)
        .eq("status", "replied"),
    ]);

    // Build stats lookup
    const countByCampaign = (rows: { campaign_id: string }[] | null) => {
      const map: Record<string, number> = {};
      if (rows) {
        for (const row of rows) {
          map[row.campaign_id] = (map[row.campaign_id] || 0) + 1;
        }
      }
      return map;
    };

    const leadsMap = countByCampaign(leadsCounts);
    const sentMap = countByCampaign(sentCounts);
    const deliveredMap = countByCampaign(deliveredCounts);
    const openedMap = countByCampaign(openedCounts);
    const repliedMap = countByCampaign(repliedCounts);

    const enriched = campaigns.map((c) => ({
      ...c,
      stats: {
        leads: leadsMap[c.id] || 0,
        sent: sentMap[c.id] || 0,
        delivered: deliveredMap[c.id] || 0,
        opened: openedMap[c.id] || 0,
        replied: repliedMap[c.id] || 0,
      },
    }));

    return NextResponse.json({ data: enriched });
  } catch (error) {
    console.error("Error listing campaigns:", error);
    return NextResponse.json(
      { error: "Internal server error" },
      { status: 500 }
    );
  }
}

/**
 * POST /api/campaigns
 * Create a new campaign with sequence steps.
 */
export async function POST(request: NextRequest) {
  try {
    const supabase = await createClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();

    if (!user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const body = await request.json();
    const { name, description, daily_send_limit, sending_window_start, sending_window_end, timezone, steps } = body;

    if (!name || !name.trim()) {
      return NextResponse.json({ error: "Campaign name is required" }, { status: 400 });
    }

    // Create campaign
    const { data: campaign, error: campaignError } = await supabase
      .from("campaigns")
      .insert({
        user_id: user.id,
        name: name.trim(),
        description: description || null,
        status: "draft",
        daily_send_limit: daily_send_limit || 20,
        sending_window_start: sending_window_start || "09:00",
        sending_window_end: sending_window_end || "17:00",
        timezone: timezone || "UTC",
        total_steps: steps ? steps.length : 4,
      })
      .select()
      .single();

    if (campaignError) {
      // Handle missing table gracefully
      if (campaignError.message?.includes("does not exist") || campaignError.code === "42P01") {
        return NextResponse.json(
          { error: "Campaigns table not found. Please run the database migration." },
          { status: 503 }
        );
      }
      console.error("Error creating campaign:", campaignError);
      return NextResponse.json(
        { error: "Couldn't create campaign. Please try again." },
        { status: 500 }
      );
    }

    // Create steps if provided
    if (steps && Array.isArray(steps) && steps.length > 0) {
      const stepInserts = steps.map((step: { name: string; channel?: string; delay_days: number; subject?: string; body?: string }, index: number) => ({
        campaign_id: campaign.id,
        step_number: index + 1,
        name: step.name || `Step ${index + 1}`,
        channel: step.channel || "email",
        delay_days: step.delay_days,
        subject: step.subject || null,
        body: step.body || null,
        generated_by_ai: false,
      }));

      const { error: stepsError } = await supabase.from("campaign_steps").insert(stepInserts);
      if (stepsError) {
        console.error("Error creating steps:", stepsError);
        // Campaign was created, steps failed — still return success with a warning
        return NextResponse.json({
          campaign,
          warning: "Campaign created but some sequence steps could not be saved. You can edit them from the campaign detail page.",
        }, { status: 201 });
      }
    } else {
      // Create default 4-step sequence
      const defaultSteps = [
        { step_number: 1, name: "Initial Outreach", channel: "email", delay_days: 0 },
        { step_number: 2, name: "Follow-up #1", channel: "email", delay_days: 3 },
        { step_number: 3, name: "Follow-up #2", channel: "email", delay_days: 7 },
        { step_number: 4, name: "Follow-up #3", channel: "email", delay_days: 14 },
      ];

      const stepInserts = defaultSteps.map((step) => ({
        campaign_id: campaign.id,
        ...step,
        subject: null,
        body: null,
        generated_by_ai: false,
      }));

      const { error: defaultStepsError } = await supabase.from("campaign_steps").insert(stepInserts);
      if (defaultStepsError) {
        console.error("Error creating default steps:", defaultStepsError);
      }
    }

    return NextResponse.json({ campaign }, { status: 201 });
  } catch (error) {
    console.error("Error creating campaign:", error);
    return NextResponse.json(
      { error: "Couldn't create campaign. Please try again." },
      { status: 500 }
    );
  }
}
