import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { createAIProvider } from "@/lib/outreach/ai/provider";
import { createEmailProvider } from "@/lib/outreach/email/provider";

/**
 * POST /api/inbox/reply
 *
 * Generate a reply suggestion or send a reply from the inbox.
 *
 * Body:
 *   action: "generate" | "send" | "reclassify"
 *   incomingMessageId: string
 *   tone?: string (for generate)
 *   body?: string (for send)
 *   subject?: string (for send)
 *   classification?: string (for reclassify)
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
    const { action, incomingMessageId, tone, body: replyBody, subject: replySubject, classification } = body;

    if (!incomingMessageId) {
      return NextResponse.json({ error: "incomingMessageId is required" }, { status: 400 });
    }

    // Get the incoming message
    const { data: incomingMsg } = await supabase
      .from("incoming_messages")
      .select("*, leads(full_name, company_name, job_title, email, id)")
      .eq("id", incomingMessageId)
      .eq("user_id", user.id)
      .single();

    if (!incomingMsg) {
      return NextResponse.json({ error: "Message not found" }, { status: 404 });
    }

    const lead = incomingMsg.leads as { full_name: string; company_name: string | null; job_title: string | null; email: string; id: string } | null;

    // Get original outreach message
    let originalSubject = null;
    let originalBody = null;
    if (incomingMsg.outreach_message_id) {
      const { data: origMsg } = await supabase
        .from("outreach_messages")
        .select("subject, body")
        .eq("id", incomingMsg.outreach_message_id)
        .single();
      if (origMsg) {
        originalSubject = origMsg.subject;
        originalBody = origMsg.body;
      }
    }

    // Get user settings for booking link
    const { data: settings } = await supabase
      .from("user_settings")
      .select("booking_link, sender_name, sending_email")
      .eq("user_id", user.id)
      .single();

    switch (action) {
      case "generate": {
        const aiProvider = createAIProvider();
        if (!aiProvider.isConfigured()) {
          return NextResponse.json({ error: "Gemini AI not configured" }, { status: 400 });
        }

        const reply = await aiProvider.generateReply({
          leadName: lead?.full_name || "Unknown",
          leadCompany: lead?.company_name || null,
          leadJobTitle: lead?.job_title || null,
          originalSubject,
          originalBody,
          incomingSubject: incomingMsg.subject,
          incomingBody: incomingMsg.body,
          classification: incomingMsg.classification,
          objectionType: incomingMsg.objection_type || null,
          bookingLink: settings?.booking_link || null,
          tone: tone || "professional",
        });

        return NextResponse.json({ reply });
      }

      case "send": {
        if (!replyBody || !replyBody.trim()) {
          return NextResponse.json({ error: "Reply body is required" }, { status: 400 });
        }

        if (!lead?.email) {
          return NextResponse.json({ error: "Lead email not found" }, { status: 400 });
        }

        // Check suppression
        const { data: suppressed } = await supabase
          .from("suppression_list")
          .select("id")
          .eq("user_id", user.id)
          .ilike("email", lead.email)
          .limit(1);

        if (suppressed && suppressed.length > 0) {
          return NextResponse.json({ error: "Email is suppressed" }, { status: 403 });
        }

        // Send email
        const emailProvider = createEmailProvider("resend");
        if (!emailProvider.isConfigured()) {
          return NextResponse.json({ error: "Email provider not configured" }, { status: 400 });
        }

        const senderName = settings?.sender_name || "Outreach";
        const senderEmail = settings?.sending_email || process.env.RESEND_FROM_EMAIL || "noreply@example.com";

        const result = await emailProvider.send({
          from: `${senderName} <${senderEmail}>`,
          to: lead.email,
          subject: replySubject || `Re: ${incomingMsg.subject || "Your message"}`,
          html: `<div style="font-family: sans-serif; white-space: pre-wrap;">${replyBody.replace(/\n/g, "<br>")}</div>`,
          text: replyBody,
          tags: [{ name: "outreach", value: "reply" }],
        });

        if (!result.success) {
          return NextResponse.json({ error: result.error || "Failed to send reply" }, { status: 500 });
        }

        // Store sent reply as incoming message (outbound)
        const { data: sentMsg } = await supabase
          .from("incoming_messages")
          .insert({
            user_id: user.id,
            lead_id: lead.id,
            outreach_message_id: incomingMsg.outreach_message_id,
            provider_message_id: result.id,
            from_email: senderEmail.toLowerCase(),
            to_email: lead.email.toLowerCase(),
            subject: replySubject || `Re: ${incomingMsg.subject || "Your message"}`,
            body: replyBody,
            direction: "outbound",
            classification: "unknown",
            classification_source: "human",
            classified_at: new Date().toISOString(),
          })
          .select("id")
          .single();

        // Create lead interaction
        await supabase.from("lead_interactions").insert({
          lead_id: lead.id,
          user_id: user.id,
          type: "email_sent",
          channel: "email",
          subject: replySubject || `Re: ${incomingMsg.subject || "Your message"}`,
          content: `Reply sent to ${lead.email}`,
          direction: "outbound",
          metadata: {
            incoming_message_id: incomingMessageId,
            reply_message_id: sentMsg?.id,
          },
        });

        // Mark incoming message as reviewed
        await supabase
          .from("incoming_messages")
          .update({
            requires_human_review: false,
            reviewed_by: user.id,
            reviewed_at: new Date().toISOString(),
          })
          .eq("id", incomingMessageId);

        return NextResponse.json({ success: true, messageId: sentMsg?.id });
      }

      case "reclassify": {
        if (!classification) {
          return NextResponse.json({ error: "classification is required" }, { status: 400 });
        }

        const validClassifications = [
          "positive", "question", "objection", "neutral", "negative",
          "unsubscribe", "out_of_office", "wrong_person", "referral",
          "meeting_request", "unknown",
        ];

        if (!validClassifications.includes(classification)) {
          return NextResponse.json({ error: "Invalid classification" }, { status: 400 });
        }

        await supabase
          .from("incoming_messages")
          .update({
            classification,
            classification_source: "human",
            classified_at: new Date().toISOString(),
            requires_human_review: false,
            reviewed_by: user.id,
            reviewed_at: new Date().toISOString(),
          })
          .eq("id", incomingMessageId);

        // Re-run classification effects
        if (lead?.id) {
          const now = new Date().toISOString();

          if (classification === "positive" || classification === "meeting_request") {
            await supabase
              .from("campaign_leads")
              .update({
                status: "stopped",
                stopped_reason: classification === "meeting_request" ? "meeting_scheduled" : "positive_reply",
                completed_at: now,
              })
              .eq("lead_id", lead.id)
              .eq("status", "active");

            await supabase
              .from("leads")
              .update({ status: classification === "meeting_request" ? "meeting_scheduled" : "positive_reply" })
              .eq("id", lead.id)
              .in("status", ["new", "researched", "contacted", "replied"]);
          } else if (classification === "unsubscribe") {
            await supabase
              .from("suppression_list")
              .upsert({ user_id: user.id, email: lead.email.toLowerCase(), reason: "unsubscribe" }, { onConflict: "user_id,email" });

            await supabase
              .from("leads")
              .update({ status: "do_not_contact" })
              .eq("id", lead.id);

            await supabase
              .from("campaign_leads")
              .update({ status: "stopped", stopped_reason: "unsubscribed", completed_at: now })
              .eq("lead_id", lead.id)
              .in("status", ["active", "queued", "pending"]);
          } else if (classification === "negative") {
            await supabase
              .from("campaign_leads")
              .update({ status: "stopped", stopped_reason: "manual_stop", completed_at: now })
              .eq("lead_id", lead.id)
              .eq("status", "active");
          } else if (classification === "question" || classification === "objection") {
            await supabase
              .from("campaign_leads")
              .update({ status: "stopped", stopped_reason: "manual_stop" })
              .eq("lead_id", lead.id)
              .eq("status", "active");
          }
        }

        return NextResponse.json({ success: true });
      }

      default:
        return NextResponse.json({ error: "Invalid action" }, { status: 400 });
    }
  } catch (error) {
    console.error("Reply API error:", error);
    return NextResponse.json({ error: "Internal server error" }, { status: 500 });
  }
}
