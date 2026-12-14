import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { createLinkedInProvider, normalizeLinkedInUrl } from "@/lib/outreach/linkedin/provider";
import { checkRateLimit, RATE_LIMITS } from "@/lib/outreach/rate-limit";

/**
 * GET /api/linkedin/messages
 * List LinkedIn messages for the authenticated user.
 * Supports filtering by lead_id, campaign_id, status.
 */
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
    const leadId = searchParams.get("leadId");
    const campaignId = searchParams.get("campaignId");
    const status = searchParams.get("status");
    const limit = Math.min(parseInt(searchParams.get("limit") || "50"), 100);

    let query = supabase
      .from("linkedin_messages")
      .select("*, leads!inner(id, first_name, last_name, full_name, company_name, linkedin_url)")
      .eq("user_id", user.id)
      .order("created_at", { ascending: false })
      .limit(limit);

    if (leadId) query = query.eq("lead_id", leadId);
    if (campaignId) query = query.eq("campaign_id", campaignId);
    if (status) query = query.eq("status", status);

    const { data, error } = await query;
    if (error) throw error;

    return NextResponse.json({ messages: data || [] });
  } catch (error) {
    console.error("LinkedIn messages GET error:", error);
    return NextResponse.json(
      { error: "Failed to load LinkedIn messages" },
      { status: 500 }
    );
  }
}

/**
 * POST /api/linkedin/messages
 * Create and optionally send a LinkedIn message.
 *
 * Body:
 * - leadId: string (required)
 * - messageBody: string (required)
 * - campaignId?: string
 * - action: "draft" | "send"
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
    const { leadId, messageBody, campaignId, action = "draft" } = body;

    if (!leadId || !messageBody?.trim()) {
      return NextResponse.json(
        { error: "leadId and messageBody are required" },
        { status: 400 }
      );
    }

    // Validate message length
    if (messageBody.trim().length > 3000) {
      return NextResponse.json(
        { error: "Message body must be under 3000 characters" },
        { status: 400 }
      );
    }

    // Rate limit LinkedIn sends
    if (action === "send") {
      const rateLimit = checkRateLimit(`linkedin-send:${user.id}`, RATE_LIMITS.write);
      if (!rateLimit.allowed) {
        return NextResponse.json(
          { error: "Rate limit exceeded. Please try again shortly." },
          { status: 429, headers: { "Retry-After": String(Math.ceil((rateLimit.resetAt - Date.now()) / 1000)) } }
        );
      }
    }

    // Verify lead ownership
    const { data: lead, error: leadError } = await supabase
      .from("leads")
      .select("id, user_id, linkedin_url, first_name, last_name, full_name, status")
      .eq("id", leadId)
      .eq("user_id", user.id)
      .single();

    if (leadError || !lead) {
      return NextResponse.json({ error: "Lead not found" }, { status: 404 });
    }

    if (!lead.linkedin_url) {
      return NextResponse.json(
        { error: "Lead does not have a LinkedIn profile URL" },
        { status: 400 }
      );
    }

    // Verify campaign ownership if provided
    if (campaignId) {
      const { data: campaign } = await supabase
        .from("campaigns")
        .select("id")
        .eq("id", campaignId)
        .eq("user_id", user.id)
        .single();

      if (!campaign) {
        return NextResponse.json({ error: "Campaign not found" }, { status: 404 });
      }
    }

    // Get user settings for LinkedIn provider
    const { data: settings } = await supabase
      .from("user_settings")
      .select("linkedin_provider")
      .eq("user_id", user.id)
      .single();

    const providerName = settings?.linkedin_provider || "none";
    const linkedinProvider = createLinkedInProvider(providerName);

    // Create the message record
    const messageData = {
      user_id: user.id,
      lead_id: leadId,
      campaign_id: campaignId || null,
      provider: providerName,
      message_body: messageBody.trim(),
      direction: "outbound" as const,
      status: "draft" as const,
      generated_by_ai: body.generatedByAi || false,
      edited_by_user: body.editedByUser || false,
    };

    const { data: message, error: msgError } = await supabase
      .from("linkedin_messages")
      .insert(messageData)
      .select("id")
      .single();

    if (msgError) throw msgError;

    if (action === "send") {
      // Check provider status
      const providerStatus = await linkedinProvider.getStatus(user.id);
      if (providerStatus.status !== "connected") {
        return NextResponse.json(
          {
            messageId: message.id,
            sent: false,
            error: providerStatus.error || "LinkedIn provider not connected",
          },
          { status: 200 }
        );
      }

      // Send via provider
      const result = await linkedinProvider.sendMessage({
        userId: user.id,
        recipientLinkedInUrl: normalizeLinkedInUrl(lead.linkedin_url),
        messageBody: messageBody.trim(),
      });

      if (result.success) {
        // Update message status
        await supabase
          .from("linkedin_messages")
          .update({
            status: "sent",
            sent_at: new Date().toISOString(),
            provider_message_id: result.providerMessageId || null,
            conversation_id: result.conversationId || null,
          })
          .eq("id", message.id);

        // Create lead interaction
        await supabase.from("lead_interactions").insert({
          lead_id: leadId,
          user_id: user.id,
          type: "linkedin_message",
          channel: "linkedin",
          subject: null,
          content: `LinkedIn message sent to ${lead.full_name}`,
          direction: "outbound",
          metadata: {
            linkedin_message_id: message.id,
            provider_message_id: result.providerMessageId,
            conversation_id: result.conversationId,
            provider: providerName,
          },
        });

        // Update lead status if appropriate
        if (lead.status === "new" || lead.status === "researched") {
          await supabase
            .from("leads")
            .update({
              status: "contacted",
              last_interaction_at: new Date().toISOString(),
            })
            .eq("id", leadId);
        } else {
          await supabase
            .from("leads")
            .update({ last_interaction_at: new Date().toISOString() })
            .eq("id", leadId);
        }

        return NextResponse.json({
          messageId: message.id,
          sent: true,
          providerMessageId: result.providerMessageId,
        });
      } else {
        // Update message as failed
        await supabase
          .from("linkedin_messages")
          .update({
            status: "failed",
            failed_at: new Date().toISOString(),
            error_message: result.error || "Send failed",
          })
          .eq("id", message.id);

        // Create failure interaction
        await supabase.from("lead_interactions").insert({
          lead_id: leadId,
          user_id: user.id,
          type: "linkedin_message",
          channel: "linkedin",
          subject: null,
          content: `LinkedIn message failed: ${result.error}`,
          direction: "outbound",
          metadata: {
            linkedin_message_id: message.id,
            error: result.error,
            error_code: result.errorCode,
            provider: providerName,
          },
        });

        return NextResponse.json({
          messageId: message.id,
          sent: false,
          error: result.error,
          errorCode: result.errorCode,
        });
      }
    }

    return NextResponse.json({
      messageId: message.id,
      sent: false,
      status: "draft",
    });
  } catch (error) {
    console.error("LinkedIn messages POST error:", error);
    return NextResponse.json(
      { error: "Failed to create LinkedIn message" },
      { status: 500 }
    );
  }
}
