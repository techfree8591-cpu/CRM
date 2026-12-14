import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import {
  LINKEDIN_MESSAGE_SYSTEM_PROMPT,
  buildLinkedInMessageUserPrompt,
} from "@/lib/outreach/ai/prompts/linkedin";
import { checkRateLimit, RATE_LIMITS } from "@/lib/outreach/rate-limit";

/**
 * POST /api/linkedin/generate
 * Generate a LinkedIn message using Gemini AI.
 *
 * Body:
 * - leadId: string (required)
 * - messageType: "connection_request" | "inmail" | "follow_up"
 * - tone: string
 * - customInstructions?: string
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
    const rateLimit = checkRateLimit(`ai:${user.id}`, RATE_LIMITS.ai);
    if (!rateLimit.allowed) {
      return NextResponse.json(
        { error: "AI rate limit exceeded. Please wait before trying again." },
        { status: 429, headers: { "Retry-After": String(Math.ceil((rateLimit.resetAt - Date.now()) / 1000)) } }
      );
    }

    const body = await request.json();
    const {
      leadId,
      messageType = "connection_request",
      tone = "professional",
      customInstructions,
    } = body;

    if (!leadId) {
      return NextResponse.json({ error: "leadId is required" }, { status: 400 });
    }

    // Fetch lead data
    const { data: lead, error: leadError } = await supabase
      .from("leads")
      .select("*")
      .eq("id", leadId)
      .eq("user_id", user.id)
      .single();

    if (leadError || !lead) {
      return NextResponse.json({ error: "Lead not found" }, { status: 404 });
    }

    // Fetch AI research if available
    const { data: research } = await supabase
      .from("ai_research")
      .select("company_summary, prospect_summary, personalization_points, business_problems")
      .eq("lead_id", leadId)
      .eq("user_id", user.id)
      .order("created_at", { ascending: false })
      .limit(1)
      .single();

    // Fetch previous interactions for context
    const { data: interactions } = await supabase
      .from("lead_interactions")
      .select("type, content, occurred_at")
      .eq("lead_id", leadId)
      .eq("user_id", user.id)
      .order("occurred_at", { ascending: false })
      .limit(5);

    const previousInteractions = interactions
      ?.map(
        (i) =>
          `${new Date(i.occurred_at).toLocaleDateString()}: ${i.type} - ${i.content || "(no content)"}`
      )
      .join("\n") || null;

    // Get user settings for tone
    const { data: settings } = await supabase
      .from("user_settings")
      .select("ai_default_instructions, ai_model")
      .eq("user_id", user.id)
      .single();

    const userTone = tone || settings?.ai_default_instructions || "professional";

    // Build prompt
    const userPrompt = buildLinkedInMessageUserPrompt({
      leadFirstName: lead.first_name,
      leadLastName: lead.last_name,
      leadJobTitle: lead.job_title,
      leadCompanyName: lead.company_name,
      leadIndustry: lead.industry,
      leadLocation: lead.location,
      companySummary: research?.company_summary || null,
      prospectSummary: research?.prospect_summary || null,
      personalizationPoints: research?.personalization_points || null,
      businessProblems: research?.business_problems || null,
      previousInteractions,
      campaignContext: null,
      messageType: messageType as "connection_request" | "inmail" | "follow_up",
      tone: userTone,
      customInstructions,
    });

    // Check if Gemini API key is configured
    const geminiKey = process.env.GEMINI_API_KEY || "";
    if (!geminiKey || geminiKey.length < 10 || geminiKey.startsWith("placeholder")) {
      return NextResponse.json(
        { error: "Gemini AI not configured. Add GEMINI_API_KEY to your environment variables." },
        { status: 500 }
      );
    }

    // Use Gemini API directly for LinkedIn message generation
    const geminiModel = settings?.ai_model || process.env.GEMINI_MODEL || "gemini-2.5-flash";

    const response = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${geminiModel}:generateContent?key=${geminiKey}`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        contents: [{ parts: [{ text: userPrompt }] }],
        systemInstruction: { parts: [{ text: LINKEDIN_MESSAGE_SYSTEM_PROMPT }] },
        generationConfig: { temperature: 0.7, maxOutputTokens: 500 },
      }),
    });

    if (!response.ok) {
      const errorText = await response.text();
      console.error("Gemini API error:", errorText);
      return NextResponse.json({ error: "AI generation failed" }, { status: 500 });
    }

    const data = await response.json();
    const content = data.candidates?.[0]?.content?.parts?.[0]?.text;

    if (!content) {
      return NextResponse.json({ error: "No content generated" }, { status: 500 });
    }

    // Parse AI response
    let parsed;
    try {
      const jsonMatch = content.match(/\{[\s\S]*\}/);
      if (jsonMatch) {
        parsed = JSON.parse(jsonMatch[0]);
      } else {
        throw new Error("No JSON found in AI response");
      }
    } catch {
      parsed = {
        subject: null,
        body: content.trim(),
        tone,
        reasoning: "AI generated message",
        confidence: 0.7,
      };
    }

    return NextResponse.json({
      subject: parsed.subject || null,
      body: parsed.body,
      tone: parsed.tone || tone,
      reasoning: parsed.reasoning || "",
      confidence: parsed.confidence || 0.7,
    });
  } catch (error) {
    console.error("LinkedIn generate error:", error);
    const msg = error instanceof Error ? error.message : "";
    if (msg.includes("not configured")) {
      return NextResponse.json({ error: msg }, { status: 503 });
    }
    return NextResponse.json({ error: "Failed to generate LinkedIn message" }, { status: 500 });
  }
}
