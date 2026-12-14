import { NextRequest, NextResponse } from "next/server";
import { createServiceClient } from "@/lib/supabase/server";
import { createEmailProvider } from "@/lib/outreach/email/provider";

/**
 * POST /api/campaigns/process
 *
 * Cron endpoint to process campaign sequences.
 * Should be called every 15-30 minutes by Vercel Cron or equivalent.
 *
 * Security: Bearer token via CRON_SECRET
 *
 * Process:
 * 1. Find active campaigns
 * 2. Find campaign leads whose next_action_at is due
 * 3. Check campaign is active
 * 4. Check lead eligibility (not replied, bounced, DNC, client, etc.)
 * 5. Check suppression
 * 6. Check daily send limit (min of user + campaign limits)
 * 7. Check sending window
 * 8. Load current campaign step
 * 9. Idempotency check (no duplicate sends)
 * 10. Send email through EmailProvider
 * 11. Store outreach_messages
 * 12. Create lead_interactions
 * 13. Increment current step
 * 14. Calculate next_action_at
 * 15. Complete campaign when no steps remain
 */
export async function POST(request: NextRequest) {
  // --- Security: Verify cron secret ---
  const authHeader = request.headers.get("authorization");
  const cronSecret = process.env.CRON_SECRET;

  if (!cronSecret) {
    console.warn("CRON_SECRET not configured — rejecting request");
    return NextResponse.json({ error: "Cron not configured" }, { status: 500 });
  }

  if (authHeader !== `Bearer ${cronSecret}`) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  try {
    const supabase = await createServiceClient();
    const emailProvider = createEmailProvider("resend");

    if (!emailProvider.isConfigured()) {
      return NextResponse.json({ error: "Email provider not configured" }, { status: 500 });
    }

    // --- Find active campaigns ---
    const { data: activeCampaigns } = await supabase
      .from("campaigns")
      .select("*")
      .eq("status", "active");

    if (!activeCampaigns || activeCampaigns.length === 0) {
      return NextResponse.json({ message: "No active campaigns", processed: 0 });
    }

    let totalProcessed = 0;
    let totalFailed = 0;
    const now = new Date();

    for (const campaign of activeCampaigns) {
      // Set campaign-specific timezone
      const currentCampaignTimezone = campaign.timezone || "UTC";

      // --- Find due campaign leads ---
      const { data: dueLeads } = await supabase
        .from("campaign_leads")
        .select("*")
        .eq("campaign_id", campaign.id)
        .eq("status", "active")
        .lte("next_action_at", now.toISOString())
        .order("next_action_at");

      if (!dueLeads || dueLeads.length === 0) continue;

      // --- Get campaign steps ---
      const { data: steps } = await supabase
        .from("campaign_steps")
        .select("*")
        .eq("campaign_id", campaign.id)
        .order("step_number");

      if (!steps || steps.length === 0) continue;

      // --- Calculate daily send limit ---
      const todayStart = new Date();
      todayStart.setHours(0, 0, 0, 0);

      // User global limit
      const { data: userSettings } = await supabase
        .from("user_settings")
        .select("daily_send_limit, sending_email, sender_name, sending_window_start, sending_window_end, timezone")
        .eq("user_id", campaign.user_id)
        .single();

      const userDailyLimit = userSettings?.daily_send_limit || 20;
      const campaignDailyLimit = campaign.daily_send_limit || 20;
      const effectiveLimit = Math.min(userDailyLimit, campaignDailyLimit);

      // Count sends today (user-wide, excluding test emails)
      const { count: sendsToday } = await supabase
        .from("outreach_messages")
        .select("id", { count: "exact", head: true })
        .eq("user_id", campaign.user_id)
        .not("is_test", "eq", true)
        .in("status", ["sent", "delivered", "opened", "replied"])
        .gte("sent_at", todayStart.toISOString());

      const remainingSlots = effectiveLimit - (sendsToday || 0);
      if (remainingSlots <= 0) continue;

      let sent = 0;

      for (const cl of dueLeads) {
        if (sent >= remainingSlots) break;

        // --- Get lead data ---
        const { data: lead } = await supabase
          .from("leads")
          .select("id, email, status, first_name, last_name, full_name, company_name, linkedin_url")
          .eq("id", cl.lead_id)
          .single();

        if (!lead) {
          await stopCampaignLead(supabase, campaign.id, cl.lead_id, "missing_email", "Lead not found");
          continue;
        }

        // --- Eligibility checks ---
        const ineligibleStatuses = ["replied", "positive_reply", "client", "lost", "do_not_contact", "meeting_scheduled"];
        if (ineligibleStatuses.includes(lead.status as string)) {
          await stopCampaignLead(supabase, campaign.id, cl.lead_id, lead.status === "do_not_contact" ? "do_not_contact" : "manual_stop", `Lead status: ${lead.status}`);
          continue;
        }

        // Check missing email
        if (!lead.email || !lead.email.trim()) {
          await stopCampaignLead(supabase, campaign.id, cl.lead_id, "missing_email", "No email address");
          continue;
        }

        // Check suppression
        const { data: suppressed } = await supabase
          .from("suppression_list")
          .select("id")
          .eq("user_id", campaign.user_id)
          .ilike("email", lead.email)
          .limit(1);

        if (suppressed && suppressed.length > 0) {
          await stopCampaignLead(supabase, campaign.id, cl.lead_id, "unsubscribed", "Email suppressed");
          continue;
        }

        // Check previous bounce for this lead
        const { data: bouncedMsg } = await supabase
          .from("outreach_messages")
          .select("id")
          .eq("user_id", campaign.user_id)
          .eq("lead_id", cl.lead_id)
          .eq("status", "bounced")
          .limit(1);

        if (bouncedMsg && bouncedMsg.length > 0) {
          await stopCampaignLead(supabase, campaign.id, cl.lead_id, "bounced", "Previously bounced");
          continue;
        }

        // --- Check previous reply ---
        const { data: replyMsg } = await supabase
          .from("outreach_messages")
          .select("id")
          .eq("user_id", campaign.user_id)
          .eq("lead_id", cl.lead_id)
          .eq("status", "replied")
          .limit(1);

        if (replyMsg && replyMsg.length > 0) {
          await stopCampaignLead(supabase, campaign.id, cl.lead_id, "replied", "Lead replied");
          continue;
        }

        // --- Determine current step ---
        const stepNumber = (cl.current_step || 0) + 1;
        const step = steps.find((s) => s.step_number === stepNumber);

        if (!step) {
          // No more steps — campaign complete
          await supabase
            .from("campaign_leads")
            .update({
              status: "completed",
              completed_at: now.toISOString(),
              stopped_reason: "completed",
            })
            .eq("campaign_id", campaign.id)
            .eq("lead_id", cl.lead_id);
          continue;
        }

        // --- Check channel availability ---
        if (step.channel === "linkedin") {
          // LinkedIn channel processing
          const { createLinkedInProvider: createLinkedInProviderFn } = await import("@/lib/outreach/linkedin/provider");
          const userSettingsForLinkedin = await supabase
            .from("user_settings")
            .select("linkedin_provider, linkedin_daily_limit, linkedin_sending_window_start, linkedin_sending_window_end")
            .eq("user_id", campaign.user_id)
            .single();

          const linkedinProviderName = userSettingsForLinkedin?.data?.linkedin_provider || "none";
          const linkedinProvider = createLinkedInProviderFn(linkedinProviderName);
          const providerStatus = await linkedinProvider.getStatus(campaign.user_id);

          if (providerStatus.status !== "connected") {
            // Provider not available — mark step and require handling
            const nextStep = stepNumber + 1;
            const nextStepData = steps.find((s) => s.step_number === nextStep);
            const nextDelay = nextStepData ? nextStepData.delay_days : 0;
            const nextActionAt = new Date(now);
            nextActionAt.setDate(nextActionAt.getDate() + nextDelay);

            await supabase
              .from("campaign_leads")
              .update({
                current_step: stepNumber,
                next_action_at: nextStep > steps.length ? null : nextActionAt.toISOString(),
                status: nextStep > steps.length ? "completed" : "active",
                last_error: `Provider Unavailable: ${providerStatus.error || "LinkedIn provider not connected"}`,
                last_processed_at: now.toISOString(),
              })
              .eq("campaign_id", campaign.id)
              .eq("lead_id", cl.lead_id);
            continue;
          }

          // Check lead has LinkedIn URL
          if (!lead.linkedin_url) {
            // No LinkedIn URL — skip this lead for this step
            const nextStep = stepNumber + 1;
            const nextStepData = steps.find((s) => s.step_number === nextStep);
            const nextDelay = nextStepData ? nextStepData.delay_days : 0;
            const nextActionAt = new Date(now);
            nextActionAt.setDate(nextActionAt.getDate() + nextDelay);

            await supabase
              .from("campaign_leads")
              .update({
                current_step: stepNumber,
                next_action_at: nextStep > steps.length ? null : nextActionAt.toISOString(),
                status: nextStep > steps.length ? "completed" : "active",
                last_error: "Lead has no LinkedIn URL",
                last_processed_at: now.toISOString(),
              })
              .eq("campaign_id", campaign.id)
              .eq("lead_id", cl.lead_id);
            continue;
          }

          // Check LinkedIn daily limit
          const todayStartForLinkedin = new Date();
          todayStartForLinkedin.setHours(0, 0, 0, 0);
          const { count: linkedinSendsToday } = await supabase
            .from("linkedin_messages")
            .select("id", { count: "exact", head: true })
            .eq("user_id", campaign.user_id)
            .in("status", ["sent", "delivered", "read"])
            .gte("sent_at", todayStartForLinkedin.toISOString());

          const linkedinDailyLimit = userSettingsForLinkedin?.data?.linkedin_daily_limit || 25;
          if ((linkedinSendsToday || 0) >= linkedinDailyLimit) {
            continue; // LinkedIn daily limit reached
          }

          // IDEMPOTENCY: Check if we already sent a LinkedIn message for this campaign/lead/step
          const { data: existingLinkedinMsg } = await supabase
            .from("linkedin_messages")
            .select("id")
            .eq("campaign_id", campaign.id)
            .eq("lead_id", cl.lead_id)
            .not("status", "eq", "draft")
            .limit(1);

          if (existingLinkedinMsg && existingLinkedinMsg.length > 0) {
            // Already processed — advance
            const nextStep = stepNumber + 1;
            const nextStepData = steps.find((s) => s.step_number === nextStep);
            const nextDelay = nextStepData ? nextStepData.delay_days : 0;
            const nextActionAt = new Date(now);
            nextActionAt.setDate(nextActionAt.getDate() + nextDelay);

            await supabase
              .from("campaign_leads")
              .update({
                current_step: stepNumber,
                next_action_at: nextStep > steps.length ? null : nextActionAt.toISOString(),
                status: nextStep > steps.length ? "completed" : "active",
                last_processed_at: now.toISOString(),
              })
              .eq("campaign_id", campaign.id)
              .eq("lead_id", cl.lead_id);
            continue;
          }

          // Sending window check for LinkedIn
          const linkedinWindowStart = userSettingsForLinkedin?.data?.linkedin_sending_window_start || "09:00";
          const linkedinWindowEnd = userSettingsForLinkedin?.data?.linkedin_sending_window_end || "17:00";
          const [lStartHour, lStartMin] = linkedinWindowStart.split(":").map(Number);
          const [lEndHour, lEndMin] = linkedinWindowEnd.split(":").map(Number);
          const nowInTZ = new Date(now.toLocaleString("en-US", { timeZone: currentCampaignTimezone }));
          const currentMinutesTotalLinkedin = nowInTZ.getHours() * 60 + nowInTZ.getMinutes();

          if (currentMinutesTotalLinkedin < lStartHour * 60 + lStartMin || currentMinutesTotalLinkedin > lEndHour * 60 + lEndMin) {
            continue; // Outside LinkedIn sending window
          }

          // Get step body for LinkedIn message
          if (!step.body) {
            console.warn(`Campaign ${campaign.id} step ${stepNumber} (LinkedIn): no body configured`);
            continue;
          }

          // Send LinkedIn message
          const linkedinResult = await linkedinProvider.sendMessage({
            userId: campaign.user_id,
            recipientLinkedInUrl: lead.linkedin_url,
            messageBody: step.body,
          });

          if (!linkedinResult.success) {
            console.error(`LinkedIn send failed for lead ${cl.lead_id}:`, linkedinResult.error);
            const retryCount = (cl.retry_count || 0) + 1;
            if (retryCount >= 3) {
              await supabase
                .from("campaign_leads")
                .update({
                  status: "failed",
                  retry_count: retryCount,
                  last_error: linkedinResult.error || "LinkedIn send failed",
                  last_processed_at: now.toISOString(),
                })
                .eq("campaign_id", campaign.id)
                .eq("lead_id", cl.lead_id);
            } else {
              const retryAt = new Date(now);
              retryAt.setMinutes(retryAt.getMinutes() + [15, 30, 60][retryCount - 1] || 60);
              await supabase
                .from("campaign_leads")
                .update({
                  retry_count: retryCount,
                  last_error: linkedinResult.error || "LinkedIn send failed",
                  next_action_at: retryAt.toISOString(),
                  last_processed_at: now.toISOString(),
                })
                .eq("campaign_id", campaign.id)
                .eq("lead_id", cl.lead_id);
            }
            continue;
          }

          // SUCCESS: LinkedIn message sent
          const sentAtLinkedin = now.toISOString();

          // Store in linkedin_messages
          await supabase.from("linkedin_messages").insert({
            lead_id: cl.lead_id,
            user_id: campaign.user_id,
            campaign_id: campaign.id,
            provider: linkedinProviderName,
            provider_message_id: linkedinResult.providerMessageId || null,
            conversation_id: linkedinResult.conversationId || null,
            message_body: step.body,
            direction: "outbound",
            status: "sent",
            generated_by_ai: step.generated_by_ai,
            sent_at: sentAtLinkedin,
          });

          // Create interaction
          await supabase.from("lead_interactions").insert({
            lead_id: cl.lead_id,
            user_id: campaign.user_id,
            type: "linkedin_message",
            channel: "linkedin",
            content: `LinkedIn message sent via campaign step ${stepNumber}`,
            direction: "outbound",
            metadata: {
              campaign_id: campaign.id,
              step: stepNumber,
              provider: linkedinProviderName,
              provider_message_id: linkedinResult.providerMessageId,
            },
          });

          // Update lead status
          if (lead.status === "new" || lead.status === "researched") {
            await supabase
              .from("leads")
              .update({ status: "contacted", last_interaction_at: sentAtLinkedin })
              .eq("id", cl.lead_id);
          } else {
            await supabase
              .from("leads")
              .update({ last_interaction_at: sentAtLinkedin })
              .eq("id", cl.lead_id);
          }

          // Advance to next step
          const nextLinkedinStep = stepNumber + 1;
          const nextLinkedinStepData = steps.find((s) => s.step_number === nextLinkedinStep);
          const nextLinkedinDelay = nextLinkedinStepData ? nextLinkedinStepData.delay_days : 0;
          const nextLinkedinActionAt = new Date(now);
          nextLinkedinActionAt.setDate(nextLinkedinActionAt.getDate() + nextLinkedinDelay);
          const isLastLinkedinStep = nextLinkedinStep > steps.length;

          await supabase
            .from("campaign_leads")
            .update({
              current_step: stepNumber,
              next_action_at: isLastLinkedinStep ? null : nextLinkedinActionAt.toISOString(),
              status: isLastLinkedinStep ? "completed" : "active",
              completed_at: isLastLinkedinStep ? now.toISOString() : null,
              stopped_reason: isLastLinkedinStep ? "completed" : null,
              retry_count: 0,
              last_error: null,
              last_processed_at: now.toISOString(),
            })
            .eq("campaign_id", campaign.id)
            .eq("lead_id", cl.lead_id);

          sent++;
          totalProcessed++;
          continue;
        }

        // --- IDEMPOTENCY CHECK (atomic lock) ---
        // Atomically claim this campaign_lead to prevent double-processing
        const { data: lockResult } = await supabase
          .from("campaign_leads")
          .update({
            last_processed_at: now.toISOString(),
          })
          .eq("campaign_id", campaign.id)
          .eq("lead_id", cl.lead_id)
          .eq("status", "active")
          .is("last_processed_at", null)
          .select("lead_id")
          .limit(1);

        // If another processor already claimed it, skip
        if (!lockResult || lockResult.length === 0) {
          // Check if already processed recently (within 5 minutes)
          const recentThreshold = new Date(now.getTime() - 5 * 60 * 1000).toISOString();
          if (cl.last_processed_at && cl.last_processed_at > recentThreshold) {
            continue;
          }
          // Re-lock for processing
          await supabase
            .from("campaign_leads")
            .update({ last_processed_at: now.toISOString() })
            .eq("campaign_id", campaign.id)
            .eq("lead_id", cl.lead_id)
            .eq("status", "active");
        }

        // Check if we already sent an email for this campaign/lead/step
        const messageType = stepNumber === 1 ? "initial_outreach" : `follow_up_${stepNumber - 1}`;
        const { data: existingMessage } = await supabase
          .from("outreach_messages")
          .select("id, status")
          .eq("campaign_id", campaign.id)
          .eq("lead_id", cl.lead_id)
          .eq("message_type", messageType)
          .not("is_test", "eq", true)
          .limit(1);

        if (existingMessage && existingMessage.length > 0) {
          // Already processed this step — advance
          const nextStep = stepNumber + 1;
          const nextStepData = steps.find((s) => s.step_number === nextStep);
          const nextDelay = nextStepData ? nextStepData.delay_days : 0;
          const nextActionAt = new Date(now);
          nextActionAt.setDate(nextActionAt.getDate() + nextDelay);

          await supabase
            .from("campaign_leads")
            .update({
              current_step: stepNumber,
              next_action_at: nextStep > steps.length ? null : nextActionAt.toISOString(),
              status: nextStep > steps.length ? "completed" : "active",
              last_processed_at: now.toISOString(),
            })
            .eq("campaign_id", campaign.id)
            .eq("lead_id", cl.lead_id);
          continue;
        }

        // --- Sending window check ---
        const windowStart = campaign.sending_window_start || "09:00";
        const windowEnd = campaign.sending_window_end || "17:00";

        // Simple timezone-aware window check
        const [startHour, startMin] = windowStart.split(":").map(Number);
        const [endHour, endMin] = windowEnd.split(":").map(Number);

        // Get current time in campaign timezone
        const nowInTZ = new Date(
          now.toLocaleString("en-US", { timeZone: currentCampaignTimezone })
        );
        const currentHour = nowInTZ.getHours();
        const currentMinutes = nowInTZ.getMinutes();
        const currentMinutesTotal = currentHour * 60 + currentMinutes;

        const windowStartMinutes = startHour * 60 + startMin;
        const windowEndMinutes = endHour * 60 + endMin;

        if (currentMinutesTotal < windowStartMinutes || currentMinutesTotal > windowEndMinutes) {
          // Outside sending window — reschedule to next window start
          const nextWindowStart = new Date(now);
          if (currentMinutesTotal >= windowEndMinutes) {
            // Past end of window — schedule for tomorrow
            nextWindowStart.setDate(nextWindowStart.getDate() + 1);
          }
          nextWindowStart.setHours(startHour, startMin, 0, 0);

          await supabase
            .from("campaign_leads")
            .update({ next_action_at: nextWindowStart.toISOString() })
            .eq("campaign_id", campaign.id)
            .eq("lead_id", cl.lead_id);
          continue;
        }

        // --- Get step content ---
        if (!step.subject || !step.body) {
          // Step has no content configured — skip
          console.warn(`Campaign ${campaign.id} step ${stepNumber}: no subject/body configured`);
          continue;
        }

        // --- Send email ---
        const senderName = userSettings?.sender_name || "Outreach";
        const senderEmail = userSettings?.sending_email || process.env.RESEND_FROM_EMAIL || "noreply@example.com";

        const result = await emailProvider.send({
          from: `${senderName} <${senderEmail}>`,
          to: lead.email,
          subject: step.subject,
          html: `<div style="font-family: sans-serif; max-width: 600px; white-space: pre-wrap;">${step.body.replace(/\n/g, "<br>")}</div>`,
          text: step.body,
          tags: [
            { name: "campaign_id", value: campaign.id },
            { name: "lead_id", value: cl.lead_id },
            { name: "step", value: String(stepNumber) },
          ],
        });

        if (!result.success) {
          // --- Failure handling ---
          console.error(`Failed to send email to ${lead.email}:`, result.error);

          const retryCount = (cl.retry_count || 0) + 1;
          const maxRetries = 3;

          if (retryCount >= maxRetries) {
            // Max retries exceeded — mark as failed
            await supabase
              .from("campaign_leads")
              .update({
                status: "failed",
                retry_count: retryCount,
                last_error: result.error || "Send failed",
                last_processed_at: now.toISOString(),
              })
              .eq("campaign_id", campaign.id)
              .eq("lead_id", cl.lead_id);
            totalFailed++;
          } else {
            // Retry later (exponential backoff: 15min, 30min, 60min)
            const retryDelayMinutes = [15, 30, 60][retryCount - 1] || 60;
            const retryAt = new Date(now);
            retryAt.setMinutes(retryAt.getMinutes() + retryDelayMinutes);

            await supabase
              .from("campaign_leads")
              .update({
                retry_count: retryCount,
                last_error: result.error || "Send failed",
                next_action_at: retryAt.toISOString(),
                last_processed_at: now.toISOString(),
              })
              .eq("campaign_id", campaign.id)
              .eq("lead_id", cl.lead_id);
          }
          continue;
        }

        // --- SUCCESS: Email sent ---
        const sentAt = now.toISOString();

        // Create outreach message
        const { data: newMessage } = await supabase
          .from("outreach_messages")
          .insert({
            lead_id: cl.lead_id,
            user_id: campaign.user_id,
            campaign_id: campaign.id,
            channel: "email",
            message_type: messageType,
            subject: step.subject,
            body: step.body,
            status: "sent",
            generated_by_ai: step.generated_by_ai,
            edited_by_user: false,
            sent_at: sentAt,
            provider_message_id: result.id,
          })
          .select("id")
          .single();

        // Create interaction record
        await supabase.from("lead_interactions").insert({
          lead_id: cl.lead_id,
          user_id: campaign.user_id,
          type: "email_sent",
          channel: "email",
          subject: step.subject,
          content: `Campaign step ${stepNumber} sent to ${lead.email}`,
          direction: "outbound",
          metadata: {
            campaign_id: campaign.id,
            step: stepNumber,
            outreach_message_id: newMessage?.id,
            provider_message_id: result.id,
          },
        });

        // Update lead status if appropriate
        if (lead.status === "new" || lead.status === "researched") {
          await supabase
            .from("leads")
            .update({ status: "contacted", last_interaction_at: sentAt })
            .eq("id", cl.lead_id);
        } else {
          await supabase
            .from("leads")
            .update({ last_interaction_at: sentAt })
            .eq("id", cl.lead_id);
        }

        // --- Advance to next step ---
        const nextStep = stepNumber + 1;
        const nextStepData = steps.find((s) => s.step_number === nextStep);
        const nextDelay = nextStepData ? nextStepData.delay_days : 0;
        const nextActionAt = new Date(now);
        nextActionAt.setDate(nextActionAt.getDate() + nextDelay);

        const isLastStep = nextStep > steps.length;

        await supabase
          .from("campaign_leads")
          .update({
            current_step: stepNumber,
            next_action_at: isLastStep ? null : nextActionAt.toISOString(),
            status: isLastStep ? "completed" : "active",
            completed_at: isLastStep ? now.toISOString() : null,
            stopped_reason: isLastStep ? "completed" : null,
            retry_count: 0,
            last_error: null,
            last_processed_at: now.toISOString(),
          })
          .eq("campaign_id", campaign.id)
          .eq("lead_id", cl.lead_id);

        sent++;
        totalProcessed++;
      }
    }

    return NextResponse.json({
      message: "Campaign processing complete",
      processed: totalProcessed,
      failed: totalFailed,
      timestamp: now.toISOString(),
    });
  } catch (error) {
    console.error("Campaign processing error:", error);
    return NextResponse.json(
      { error: "Internal server error" },
      { status: 500 }
    );
  }
}

/**
 * GET /api/campaigns/process
 * Health check endpoint for the campaign processor.
 */
export async function GET() {
  return NextResponse.json({
    status: "ok",
    message: "Campaign processor is running",
    timestamp: new Date().toISOString(),
  });
}

/**
 * Helper: Stop a campaign lead with a reason.
 */
async function stopCampaignLead(
  supabase: Awaited<ReturnType<typeof createServiceClient>>,
  campaignId: string,
  leadId: string,
  reason: string,
  detail: string
) {
  await supabase
    .from("campaign_leads")
    .update({
      status: "stopped",
      stopped_reason: reason,
      last_error: detail,
      last_processed_at: new Date().toISOString(),
    })
    .eq("campaign_id", campaignId)
    .eq("lead_id", leadId);
}
