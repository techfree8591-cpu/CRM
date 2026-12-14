import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { createEmailProvider } from "@/lib/outreach/email/provider";
import { isValidEmail } from "@/lib/outreach/utils";
import { checkRateLimit, RATE_LIMITS } from "@/lib/outreach/rate-limit";

/**
 * POST /api/email/send
 * 
 * Send a single email to a lead.
 * 
 * Body:
 *   leadId - Lead to send to
 *   messageId - Optional: existing outreach_message ID (to update) or null to create
 *   subject - Email subject
 *   body - Email body (plain text or HTML)
 *   testEmail - Optional: if true, send as test email to this address instead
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

    // --- Rate limit check ---
    const rateLimit = checkRateLimit(`email-send:${user.id}`, RATE_LIMITS.emailSend);
    if (!rateLimit.allowed) {
      return NextResponse.json(
        { error: "Rate limit exceeded. Please try again shortly." },
        { status: 429, headers: { "Retry-After": String(Math.ceil((rateLimit.resetAt - Date.now()) / 1000)) } }
      );
    }

    const body = await request.json();
    const { leadId, messageId, subject, body: emailBody, testEmail } = body;

    // --- Validation ---
    if (!leadId) {
      return NextResponse.json({ error: "Lead ID is required" }, { status: 400 });
    }
    if (!subject || !subject.trim()) {
      return NextResponse.json({ error: "Subject is required" }, { status: 400 });
    }
    if (!emailBody || !emailBody.trim()) {
      return NextResponse.json({ error: "Email body is required" }, { status: 400 });
    }

    // --- Verify lead ownership ---
    const { data: lead, error: leadError } = await supabase
      .from("leads")
      .select("id, user_id, email, status, first_name, last_name, full_name, company_name")
      .eq("id", leadId)
      .eq("user_id", user.id)
      .single();

    if (leadError || !lead) {
      return NextResponse.json({ error: "Lead not found or access denied" }, { status: 404 });
    }

    // --- Test email path ---
    if (testEmail) {
      if (!isValidEmail(testEmail)) {
        return NextResponse.json({ error: "Invalid test email address" }, { status: 400 });
      }

      const emailConfig = createEmailProvider("resend");
      if (!emailConfig.isConfigured()) {
        return NextResponse.json(
          { error: "Email provider not configured. Add RESEND_API_KEY to your environment." },
          { status: 400 }
        );
      }

      const fromEmail = process.env.RESEND_FROM_EMAIL || "onboarding@resend.dev";
      const result = await emailConfig.sendTest({
        from: fromEmail,
        to: testEmail,
        subject: `[TEST] ${subject}`,
        html: `<div style="font-family: sans-serif; white-space: pre-wrap;">${emailBody.replace(/\n/g, "<br>")}</div>`,
      });

      if (!result.success) {
        return NextResponse.json({ error: result.error || "Failed to send test email" }, { status: 500 });
      }

      // Store test message
      await supabase.from("outreach_messages").insert({
        lead_id: leadId,
        user_id: user.id,
        channel: "email",
        message_type: "initial_outreach",
        subject: subject.trim(),
        body: emailBody.trim(),
        status: "sent",
        generated_by_ai: false,
        edited_by_user: true,
        sent_at: new Date().toISOString(),
        provider_message_id: result.id,
        is_test: true,
      });

      return NextResponse.json({ success: true, testEmail: true, messageId: result.id });
    }

    // --- Suppress check: Do Not Contact ---
    if (lead.status === "do_not_contact") {
      return NextResponse.json(
        { error: "This lead is marked as Do Not Contact", reason: "do_not_contact" },
        { status: 403 }
      );
    }

    // --- Suppress check: Unsubscribed ---
    const { data: suppression } = await supabase
      .from("suppression_list")
      .select("id")
      .eq("user_id", user.id)
      .eq("email", lead.email?.toLowerCase() || "")
      .limit(1);

    if (suppression && suppression.length > 0) {
      return NextResponse.json(
        { error: "This email is suppressed (unsubscribed or bounced)", reason: "suppressed" },
        { status: 403 }
      );
    }

    // --- Suppress check: Bounced ---
    // Check if any message to this lead has bounced
    if (lead.email) {
      const { data: bouncedMsg } = await supabase
        .from("outreach_messages")
        .select("id")
        .eq("user_id", user.id)
        .eq("status", "bounced")
        .eq("lead_id", leadId)
        .limit(1);

      if (bouncedMsg && bouncedMsg.length > 0) {
        return NextResponse.json(
          { error: "This email address has bounced previously", reason: "bounced" },
          { status: 403 }
        );
      }
    }

    // --- Daily send limit ---
    const { data: settings } = await supabase
      .from("user_settings")
      .select("daily_send_limit, sending_email, sender_name")
      .eq("user_id", user.id)
      .single();

    const dailyLimit = settings?.daily_send_limit || 20;

    // Count emails sent today
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    const { count: sentToday } = await supabase
      .from("outreach_messages")
      .select("id", { count: "exact", head: true })
      .eq("user_id", user.id)
      .not("is_test", "eq", true)
      .in("status", ["sent", "delivered", "opened"])
      .gte("sent_at", today.toISOString());

    if (sentToday && sentToday >= dailyLimit) {
      return NextResponse.json(
        {
          error: `Daily send limit reached (${dailyLimit}/${dailyLimit}). Try again tomorrow.`,
          reason: "daily_limit",
        },
        { status: 429 }
      );
    }

    // --- No email on lead ---
    if (!lead.email || !isValidEmail(lead.email)) {
      return NextResponse.json(
        { error: "Lead does not have a valid email address" },
        { status: 400 }
      );
    }

    // --- Email provider check ---
    // Graceful degradation: without RESEND_API_KEY the email is saved as a
    // draft instead of failing, so work is never lost.
    const emailProvider = createEmailProvider("resend");
    if (!emailProvider.isConfigured()) {
      const { data: draft, error: draftError } = await supabase
        .from("outreach_messages")
        .insert({
          lead_id: leadId,
          user_id: user.id,
          channel: "email",
          message_type: "initial_outreach",
          subject: subject.trim(),
          body: emailBody.trim(),
          status: "draft",
          generated_by_ai: false,
          edited_by_user: true,
        })
        .select("id")
        .single();

      if (draftError) {
        return NextResponse.json(
          { error: "Email provider not configured. Add RESEND_API_KEY to your environment." },
          { status: 400 }
        );
      }

      return NextResponse.json({
        success: true,
        draftSaved: true,
        messageId: draft?.id,
        message:
          "Email provider not configured (RESEND_API_KEY missing) — message saved as draft.",
      });
    }

    // --- Build from address ---
    const senderName = settings?.sender_name || user.email?.split("@")[0] || "User";
    const fromEmail = settings?.sending_email || process.env.RESEND_FROM_EMAIL || "onboarding@resend.dev";
    const from = `${senderName} <${fromEmail}>`;

    // --- Send via provider ---
    const sendResult = await emailProvider.send({
      from,
      to: lead.email,
      subject: subject.trim(),
      html: `<div style="font-family: sans-serif; white-space: pre-wrap;">${emailBody.replace(/\n/g, "<br>")}</div>`,
      text: emailBody.trim(),
      tags: [
        { name: "outreach", value: "campaign" },
        { name: "lead_id", value: leadId },
      ],
    });

    if (!sendResult.success) {
      return NextResponse.json(
        { error: sendResult.error || "Failed to send email" },
        { status: 502 }
      );
    }

    // --- Provider confirmed send — persist ---
    const now = new Date().toISOString();

    // Update existing message or create new one
    let outreachMessageId: string;

    if (messageId) {
      // Update existing message
      const { error: updateError } = await supabase
        .from("outreach_messages")
        .update({
          status: "sent",
          sent_at: now,
          provider_message_id: sendResult.id,
          subject: subject.trim(),
          body: emailBody.trim(),
        })
        .eq("id", messageId)
        .eq("user_id", user.id);

      if (updateError) {
        console.error("Failed to update outreach message:", updateError);
      }
      outreachMessageId = messageId;
    } else {
      // Create new message
      const { data: newMessage, error: insertError } = await supabase
        .from("outreach_messages")
        .insert({
          lead_id: leadId,
          user_id: user.id,
          channel: "email",
          message_type: "initial_outreach",
          subject: subject.trim(),
          body: emailBody.trim(),
          status: "sent",
          generated_by_ai: false,
          edited_by_user: true,
          sent_at: now,
          provider_message_id: sendResult.id,
        })
        .select("id")
        .single();

      if (insertError) {
        console.error("Failed to create outreach message:", insertError);
        // Still continue — the email was sent
      }
      outreachMessageId = newMessage?.id || "";
    }

    // --- Create lead interaction: Email Sent ---
    await supabase.from("lead_interactions").insert({
      lead_id: leadId,
      user_id: user.id,
      type: "email_sent",
      channel: "email",
      subject: subject.trim(),
      content: `Email sent to ${lead.email}`,
      direction: "outbound",
      metadata: {
        outreach_message_id: outreachMessageId,
        provider_message_id: sendResult.id,
      },
    });

    // --- Update lead ---
    const leadUpdates: Record<string, unknown> = {
      last_interaction_at: now,
    };

    // Update status to "contacted" if currently new or researched
    if (lead.status === "new" || lead.status === "researched") {
      leadUpdates.status = "contacted";
    }

    await supabase
      .from("leads")
      .update(leadUpdates)
      .eq("id", leadId)
      .eq("user_id", user.id);

    return NextResponse.json({
      success: true,
      messageId: outreachMessageId,
      providerMessageId: sendResult.id,
    });
  } catch (error) {
    console.error("Email send error:", error);
    return NextResponse.json(
      { error: "Internal server error" },
      { status: 500 }
    );
  }
}
