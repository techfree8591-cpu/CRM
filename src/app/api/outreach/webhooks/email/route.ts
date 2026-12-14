import { NextRequest, NextResponse } from "next/server";
import { createServiceClient } from "@/lib/supabase/server";
import { ResendProvider } from "@/lib/outreach/email/provider";
import { createAIProvider } from "@/lib/outreach/ai/provider";
import { checkRateLimit, RATE_LIMITS } from "@/lib/outreach/rate-limit";

/**
 * POST /api/webhooks/email
 *
 * Handles Resend webhook events:
 * - email.sent, email.delivered, email.opened, email.bounced (delivery tracking)
 * - email.received (incoming replies)
 */
export async function POST(request: NextRequest) {
  // --- Rate limit check ---
  const ip = request.headers.get("x-forwarded-for") || request.headers.get("x-real-ip") || "unknown";
  const rateLimit = checkRateLimit(`webhook:${ip}`, RATE_LIMITS.webhook);
  if (!rateLimit.allowed) {
    return NextResponse.json({ error: "Rate limit exceeded" }, { status: 429 });
  }

  try {
    const rawBody = await request.text();
    let body: unknown;

    try {
      body = JSON.parse(rawBody);
    } catch {
      return NextResponse.json({ error: "Invalid JSON" }, { status: 400 });
    }

    // --- Verify webhook signature ---
    const resendProvider = new ResendProvider(
      process.env.RESEND_API_KEY || "",
      process.env.RESEND_WEBHOOK_SECRET
    );

    const signatureHeader = request.headers.get("svix-signature") ||
      request.headers.get("x-resend-signature") || "";

    if (process.env.RESEND_WEBHOOK_SECRET) {
      const isValid = resendProvider.verifyWebhookSignature(rawBody, signatureHeader);
      if (!isValid) {
        console.warn("Webhook signature verification failed");
        return NextResponse.json({ error: "Invalid signature" }, { status: 401 });
      }
    }

    const event = body as {
      type: string;
      created_at: string;
      webhook_id?: string;
      data: Record<string, unknown>;
    };

    const eventType = event.type;
    const webhookEventId = event.webhook_id;

    // --- Handle incoming email replies ---
    if (eventType === "email.received") {
      return await handleIncomingEmail(event, webhookEventId);
    }

    // --- Handle delivery events ---
    const emailId = event.data?.email_id as string;
    const toEmail = (event.data?.to as string[])?.[0];

    if (!eventType || !emailId) {
      return NextResponse.json({ error: "Missing required fields" }, { status: 400 });
    }

    const eventMap: Record<string, string> = {
      "email.sent": "email_sent",
      "email.delivered": "email_delivered",
      "email.opened": "email_opened",
      "email.bounced": "email_bounced",
      "email.complained": "email_bounced",
      "email.failed": "email_bounced",
    };

    const ourEventType = eventMap[eventType];
    if (!ourEventType) {
      return NextResponse.json({ received: true, skipped: true });
    }

    const supabase = await createServiceClient();

    // --- Idempotency check ---
    if (webhookEventId) {
      const { data: existing } = await supabase
        .from("lead_interactions")
        .select("id")
        .eq("metadata->>webhook_event_id", webhookEventId)
        .limit(1);
      if (existing && existing.length > 0) {
        return NextResponse.json({ received: true, duplicate: true });
      }
    }

    const { data: existingMsg } = await supabase
      .from("lead_interactions")
      .select("id")
      .eq("metadata->>provider_message_id", emailId)
      .eq("type", ourEventType)
      .limit(1);
    if (existingMsg && existingMsg.length > 0) {
      return NextResponse.json({ received: true, duplicate: true });
    }

    // --- Find outreach message ---
    const { data: messages } = await supabase
      .from("outreach_messages")
      .select("id, lead_id, user_id, status, is_test")
      .eq("provider_message_id", emailId)
      .limit(1);

    if (!messages || messages.length === 0) {
      console.warn(`Webhook received for unknown email ID: ${emailId}`);
      return NextResponse.json({ received: true, noMatch: true });
    }

    const message = messages[0];
    if (message.is_test) {
      return NextResponse.json({ received: true, testMessage: true });
    }

    const now = new Date().toISOString();

    // --- Process delivery event ---
    switch (ourEventType) {
      case "email_delivered":
        await supabase
          .from("outreach_messages")
          .update({ status: "delivered", delivered_at: now })
          .eq("id", message.id)
          .in("status", ["sent", "delivered"]);

        await supabase.from("lead_interactions").insert({
          lead_id: message.lead_id,
          user_id: message.user_id,
          type: "email_delivered",
          channel: "email",
          content: `Email delivered to ${toEmail}`,
          direction: "outbound",
          metadata: { provider_message_id: emailId, webhook_event_id: webhookEventId, event_type: eventType },
        });
        break;

      case "email_opened":
        await supabase
          .from("outreach_messages")
          .update({ status: "opened", opened_at: now })
          .eq("id", message.id)
          .in("status", ["sent", "delivered", "opened"]);

        await supabase.from("lead_interactions").insert({
          lead_id: message.lead_id,
          user_id: message.user_id,
          type: "email_opened",
          channel: "email",
          content: `Email opened by ${toEmail}`,
          direction: "inbound",
          metadata: { provider_message_id: emailId, webhook_event_id: webhookEventId, event_type: eventType },
        });
        break;

      case "email_bounced":
        await supabase
          .from("outreach_messages")
          .update({ status: "bounced", bounced_at: now, error_message: `Bounce: ${eventType}` })
          .eq("id", message.id);

        await supabase.from("lead_interactions").insert({
          lead_id: message.lead_id,
          user_id: message.user_id,
          type: "email_bounced",
          channel: "email",
          content: `Email bounced for ${toEmail}`,
          direction: "inbound",
          metadata: { provider_message_id: emailId, webhook_event_id: webhookEventId, event_type: eventType },
        });

        if (toEmail) {
          await supabase
            .from("suppression_list")
            .upsert({ user_id: message.user_id, email: toEmail.toLowerCase(), reason: "bounce" }, { onConflict: "user_id,email" });
        }
        break;
    }

    return NextResponse.json({ received: true });
  } catch (error) {
    console.error("Webhook processing error:", error);
    return NextResponse.json({ error: "Internal server error" }, { status: 500 });
  }
}

/**
 * Handle incoming email reply from Resend
 */
async function handleIncomingEmail(
  event: { type: string; created_at: string; webhook_id?: string; data: Record<string, unknown> },
  webhookEventId: string | undefined
) {
  const supabase = await createServiceClient();

  const data = event.data;
  const fromEmail = (data.from as string) || "";
  const toEmail = (data.to as string[])?.[0] || "";
  const subject = (data.subject as string) || "";
  const body = (data.text as string) || (data.html as string) || "";
  const threadId = (data.headers as Record<string, string>)?.["thread-id"] ||
    (data.headers as Record<string, string>)?.["in-reply-to"] || null;
  const providerMessageId = (data.email_id as string) || (data.id as string) || null;

  if (!fromEmail) {
    return NextResponse.json({ received: true, error: "Missing from email" });
  }

  // --- Idempotency check ---
  if (providerMessageId) {
    const { data: existing } = await supabase
      .from("incoming_messages")
      .select("id")
      .eq("provider_message_id", providerMessageId)
      .limit(1);
    if (existing && existing.length > 0) {
      return NextResponse.json({ received: true, duplicate: true });
    }
  }

  // --- Find user by receiving email ---
  const { data: settings } = await supabase
    .from("user_settings")
    .select("user_id, sending_email")
    .ilike("sending_email", toEmail)
    .limit(1)
    .single();

  if (!settings) {
    console.warn(`No user found for incoming email to ${toEmail}`);
    return NextResponse.json({ received: true, noUser: true });
  }

  const userId = settings.user_id;

  // --- Find matching lead ---
  let leadId: string | null = null;
  let outreachMessageId: string | null = null;

  // 1. Try thread matching
  if (threadId) {
    const { data: threadMsg } = await supabase
      .from("outreach_messages")
      .select("lead_id, id")
      .eq("user_id", userId)
      .ilike("provider_message_id", `%${threadId}%`)
      .limit(1)
      .single();

    if (threadMsg) {
      leadId = threadMsg.lead_id;
      outreachMessageId = threadMsg.id;
    }
  }

  // 2. Try matching by sender email to known leads
  if (!leadId) {
    const { data: lead } = await supabase
      .from("leads")
      .select("id")
      .eq("user_id", userId)
      .ilike("email", fromEmail)
      .limit(1)
      .single();

    if (lead) {
      leadId = lead.id;
    }
  }

  // 3. Try matching by sender email in outreach messages
  if (!leadId) {
    const { data: outreachMatch } = await supabase
      .from("outreach_messages")
      .select("lead_id, id")
      .eq("user_id", userId)
      .in("status", ["sent", "delivered", "opened"])
      .order("sent_at", { ascending: false })
      .limit(10);

    if (outreachMatch) {
      // Find the most recent message to/from this email
      for (const msg of outreachMatch) {
        const { data: lead } = await supabase
          .from("leads")
          .select("id, email")
          .eq("id", msg.lead_id)
          .single();

        if (lead && lead.email?.toLowerCase() === fromEmail.toLowerCase()) {
          leadId = lead.id;
          outreachMessageId = msg.id;
          break;
        }
      }
    }
  }

  // --- Store incoming message ---
  const now = new Date().toISOString();

  const { data: incomingMsg, error: insertError } = await supabase
    .from("incoming_messages")
    .insert({
      user_id: userId,
      lead_id: leadId,
      outreach_message_id: outreachMessageId,
      provider_message_id: providerMessageId,
      thread_id: threadId,
      from_email: fromEmail.toLowerCase(),
      to_email: toEmail.toLowerCase(),
      subject,
      body: body.slice(0, 10000), // Limit body size
      direction: "inbound",
      classification: "unknown",
      classification_source: "ai",
      requires_human_review: true,
      raw_headers: data.headers || null,
    })
    .select("id")
    .single();

  if (insertError) {
    console.error("Error storing incoming message:", insertError);
    return NextResponse.json({ received: true, error: "Storage failed" });
  }

  // --- Create lead interaction ---
  if (leadId) {
    await supabase.from("lead_interactions").insert({
      lead_id: leadId,
      user_id: userId,
      type: "email_replied",
      channel: "email",
      subject,
      content: body.slice(0, 500),
      direction: "inbound",
      metadata: {
        incoming_message_id: incomingMsg.id,
        provider_message_id: providerMessageId,
        webhook_event_id: webhookEventId,
      },
    });

    // Update outreach message status
    if (outreachMessageId) {
      await supabase
        .from("outreach_messages")
        .update({ status: "replied", replied_at: now })
        .eq("id", outreachMessageId)
        .in("status", ["sent", "delivered", "opened"]);
    }
  }

  // --- Run AI classification ---
  try {
    const aiProvider = createAIProvider();
    if (aiProvider.isConfigured()) {
      // Get lead and original message for context
      let leadName = "Unknown";
      let leadCompany = null;
      let originalSubject = null;
      let originalBody = null;

      if (leadId) {
        const { data: lead } = await supabase
          .from("leads")
          .select("full_name, company_name")
          .eq("id", leadId)
          .single();
        if (lead) {
          leadName = lead.full_name;
          leadCompany = lead.company_name;
        }
      }

      if (outreachMessageId) {
        const { data: origMsg } = await supabase
          .from("outreach_messages")
          .select("subject, body")
          .eq("id", outreachMessageId)
          .single();
        if (origMsg) {
          originalSubject = origMsg.subject;
          originalBody = origMsg.body;
        }
      }

      const classification = await aiProvider.classifyIncomingReply({
        leadName,
        leadCompany,
        originalSubject,
        originalBody,
        replyBody: body.slice(0, 2000),
        replySubject: subject,
      });

      // Update incoming message with classification
      const classificationUpdate: Record<string, unknown> = {
        classification: classification.classification,
        classification_confidence: classification.confidence,
        classification_source: "ai",
        classified_at: now,
        sentiment: classification.sentiment,
        buying_intent: classification.buying_intent,
        urgency: classification.urgency,
        objection_type: classification.objection_type || null,
        ai_summary: classification.summary,
        requires_human_review: classification.confidence < 0.90,
      };

      await supabase
        .from("incoming_messages")
        .update(classificationUpdate)
        .eq("id", incomingMsg.id);

      // --- Handle classification side effects ---
      await handleClassificationEffects(supabase, userId, leadId, classification.classification, incomingMsg.id);
    }
  } catch (aiError) {
    console.error("AI classification failed:", aiError);
    // Classification stays as "unknown" — message is still stored
  }

  return NextResponse.json({ received: true, messageId: incomingMsg.id });
}

/**
 * Handle side effects of reply classification
 */
async function handleClassificationEffects(
  supabase: Awaited<ReturnType<typeof createServiceClient>>,
  userId: string,
  leadId: string | null,
  classification: string,
  incomingMessageId: string
) {
  if (!leadId) return;
  void incomingMessageId; // Reserved for audit logging

  const now = new Date().toISOString();

  switch (classification) {
    case "positive":
    case "meeting_request": {
      // Stop active campaigns
      await supabase
        .from("campaign_leads")
        .update({
          status: "stopped",
          stopped_reason: classification === "meeting_request" ? "meeting_scheduled" : "positive_reply",
          completed_at: now,
        })
        .eq("lead_id", leadId)
        .eq("status", "active");

      // Update lead status
      await supabase
        .from("leads")
        .update({ status: classification === "meeting_request" ? "meeting_scheduled" : "positive_reply" })
        .eq("id", leadId)
        .in("status", ["new", "researched", "contacted", "replied"]);

      break;
    }

    case "negative":
    case "unsubscribe": {
      // Stop campaigns
      await supabase
        .from("campaign_leads")
        .update({
          status: "stopped",
          stopped_reason: classification === "unsubscribe" ? "unsubscribed" : "manual_stop",
          completed_at: now,
        })
        .eq("lead_id", leadId)
        .in("status", ["active", "queued", "pending"]);

      // For unsubscribe: suppress and set DNC
      if (classification === "unsubscribe") {
        const { data: lead } = await supabase
          .from("leads")
          .select("email")
          .eq("id", leadId)
          .single();

        if (lead?.email) {
          await supabase
            .from("suppression_list")
            .upsert({ user_id: userId, email: lead.email.toLowerCase(), reason: "unsubscribe" }, { onConflict: "user_id,email" });
        }

        await supabase
          .from("leads")
          .update({ status: "do_not_contact" })
          .eq("id", leadId)
          .in("status", ["new", "researched", "contacted", "replied"]);
      }

      break;
    }

    case "question":
    case "objection": {
      // Pause campaigns
      await supabase
        .from("campaign_leads")
        .update({ status: "stopped", stopped_reason: "manual_stop" })
        .eq("lead_id", leadId)
        .eq("status", "active");

      break;
    }

    case "out_of_office": {
      // Don't stop campaigns, just note it
      break;
    }
  }
}

/**
 * GET /api/webhooks/email
 * Health check
 */
export async function GET() {
  return NextResponse.json({ status: "ok", message: "Email webhook endpoint" });
}
