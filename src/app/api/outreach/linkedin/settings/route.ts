import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import {
  createLinkedInProvider,
  getAllLinkedInProviders,
} from "@/lib/outreach/linkedin/provider";

/**
 * GET /api/linkedin/settings
 * Get LinkedIn provider status and available providers.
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

    // Get user settings
    const { data: settings } = await supabase
      .from("user_settings")
      .select("linkedin_provider, linkedin_daily_limit, linkedin_sending_window_start, linkedin_sending_window_end")
      .eq("user_id", user.id)
      .single();

    const providerName = settings?.linkedin_provider || "none";
    const linkedinProvider = createLinkedInProvider(providerName);

    // Check provider status
    const status = await linkedinProvider.getStatus(user.id);

    // Get available providers
    const availableProviders = getAllLinkedInProviders().map((p) => ({
      name: p.config.name,
      displayName: p.config.displayName,
      description: p.config.description,
      requiresApiKey: p.config.requiresApiKey,
      supportsInbound: p.config.supportsInbound,
    }));

    // Count LinkedIn messages sent today
    const todayStart = new Date();
    todayStart.setHours(0, 0, 0, 0);

    const { count: sentToday } = await supabase
      .from("linkedin_messages")
      .select("id", { count: "exact", head: true })
      .eq("user_id", user.id)
      .in("status", ["sent", "delivered", "read"])
      .gte("sent_at", todayStart.toISOString());

    return NextResponse.json({
      currentProvider: providerName,
      status: status.status,
      error: status.error,
      connectedAt: status.connectedAt,
      dailyLimit: settings?.linkedin_daily_limit || 25,
      sendingWindowStart: settings?.linkedin_sending_window_start || "09:00",
      sendingWindowEnd: settings?.linkedin_sending_window_end || "17:00",
      sentToday: sentToday || 0,
      availableProviders,
    });
  } catch (error) {
    console.error("LinkedIn settings GET error:", error);
    return NextResponse.json(
      { error: "Failed to load LinkedIn settings" },
      { status: 500 }
    );
  }
}

/**
 * PUT /api/linkedin/settings
 * Update LinkedIn settings.
 *
 * Body:
 * - provider?: string
 * - dailyLimit?: number
 * - sendingWindowStart?: string
 * - sendingWindowEnd?: string
 */
export async function PUT(request: NextRequest) {
  try {
    const supabase = await createClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();
    if (!user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const body = await request.json();
    const updates: Record<string, unknown> = {};

    if (body.provider !== undefined) {
      // Validate provider exists
      const providers = getAllLinkedInProviders();
      const validProvider = providers.find((p) => p.config.name === body.provider);
      if (!validProvider) {
        return NextResponse.json(
          { error: `Unknown provider: ${body.provider}` },
          { status: 400 }
        );
      }
      updates.linkedin_provider = body.provider;
    }

    if (body.dailyLimit !== undefined) {
      const limit = parseInt(body.dailyLimit);
      if (isNaN(limit) || limit < 1 || limit > 100) {
        return NextResponse.json(
          { error: "Daily limit must be between 1 and 100" },
          { status: 400 }
        );
      }
      updates.linkedin_daily_limit = limit;
    }

    if (body.sendingWindowStart !== undefined) {
      updates.linkedin_sending_window_start = body.sendingWindowStart;
    }

    if (body.sendingWindowEnd !== undefined) {
      updates.linkedin_sending_window_end = body.sendingWindowEnd;
    }

    if (Object.keys(updates).length === 0) {
      return NextResponse.json(
        { error: "No valid fields to update" },
        { status: 400 }
      );
    }

    const { error } = await supabase
      .from("user_settings")
      .update(updates)
      .eq("user_id", user.id);

    if (error) throw error;

    return NextResponse.json({ success: true, updates });
  } catch (error) {
    console.error("LinkedIn settings PUT error:", error);
    return NextResponse.json(
      { error: "Failed to update LinkedIn settings" },
      { status: 500 }
    );
  }
}
