import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { createAIProvider } from "@/lib/outreach/ai/provider";
import { LeadService } from "@/lib/outreach/leads/service";

export async function POST(request: NextRequest) {
  try {
    const supabase = await createClient();
    const { data: { user } } = await supabase.auth.getUser();

    if (!user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const { leadId } = await request.json();

    if (!leadId) {
      return NextResponse.json({ error: "leadId is required" }, { status: 400 });
    }

    // Get lead — verify ownership
    const leadDetail = await LeadService.getLeadDetail(leadId, user.id);
    if (!leadDetail) {
      return NextResponse.json({ error: "Lead not found or access denied" }, { status: 404 });
    }

    // Get user settings for AI config
    const { data: settings } = await supabase
      .from("user_settings")
      .select("ai_provider, ai_model")
      .eq("user_id", user.id)
      .single();

    const aiProvider = createAIProvider(
      settings?.ai_provider || "gemini",
      undefined,
      undefined,
      settings?.ai_model
    );

    // Check if AI is configured
    if (!aiProvider.isConfigured()) {
      return NextResponse.json(
        { error: "Gemini AI not configured. Add GEMINI_API_KEY to your environment variables." },
        { status: 400 }
      );
    }

    // Try to fetch website content for additional context
    let websiteContext = "";
    if (leadDetail.lead.website) {
      try {
        const controller = new AbortController();
        const timeout = setTimeout(() => controller.abort(), 5000);
        const resp = await fetch(leadDetail.lead.website, {
          signal: controller.signal,
          headers: { "User-Agent": "OutreachAI-Bot/1.0 (research)" },
        });
        clearTimeout(timeout);
        if (resp.ok) {
          const html = await resp.text();
          // Extract text content (basic)
          const text = html
            .replace(/<script[^>]*>[\s\S]*?<\/script>/gi, "")
            .replace(/<style[^>]*>[\s\S]*?<\/style>/gi, "")
            .replace(/<[^>]+>/g, " ")
            .replace(/\s+/g, " ")
            .trim()
            .slice(0, 3000);
          if (text.length > 100) {
            websiteContext = `\n\nWebsite content from ${leadDetail.lead.website}:\n${text}`;
          }
        }
      } catch {
        // Website research unavailable — continue without it
      }
    }

    // Run AI research
    const research = await aiProvider.researchLead(leadDetail.lead, websiteContext || undefined);

    // Save research to database
    const { data: savedResearch, error: saveError } = await supabase
      .from("ai_research")
      .insert({
        lead_id: leadId,
        user_id: user.id,
        company_summary: research.companySummary,
        prospect_summary: research.prospectSummary,
        business_problems: research.businessProblems.join("\n"),
        personalization_points: JSON.stringify(research.personalizationPoints),
        suggested_offer: research.suggestedOffer,
        confidence: research.confidence,
        raw_response: JSON.stringify(research),
      })
      .select()
      .single();

    if (saveError) {
      console.error("Failed to save research:", saveError);
      return NextResponse.json({ error: "Failed to save research" }, { status: 500 });
    }

    // Update lead status to researched
    await LeadService.updateStatus(leadId, user.id, "researched");

    // Score the lead
    const scoring = aiProvider.scoreLead(leadDetail.lead, true);
    await supabase
      .from("leads")
      .update({ score: scoring.score })
      .eq("id", leadId);

    // Create timeline interaction
    await supabase.from("lead_interactions").insert({
      lead_id: leadId,
      user_id: user.id,
      type: "status_change",
      content: `AI research completed (confidence: ${Math.round(research.confidence * 100)}%)`,
      direction: "outbound",
      metadata: {
        type: "ai_research",
        confidence: research.confidence,
        signals_count: research.personalizationPoints.length,
      },
    });

    return NextResponse.json({
      research,
      scoring,
      researchId: savedResearch?.id,
    });
  } catch (error) {
    console.error("AI research error:", error);
    const msg = error instanceof Error ? error.message : "";
    if (msg.includes("not configured")) {
      return NextResponse.json({ error: msg }, { status: 503 });
    }
    return NextResponse.json({ error: "AI research failed. Please try again." }, { status: 500 });
  }
}
