import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { createAIProvider } from "@/lib/outreach/ai/provider";
import { LeadService } from "@/lib/outreach/leads/service";
import type { AIResearchResult } from "@/types/outreach";

export async function POST(request: NextRequest) {
  try {
    const supabase = await createClient();
    const { data: { user } } = await supabase.auth.getUser();

    if (!user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const { leadId, tone } = await request.json();

    if (!leadId) {
      return NextResponse.json({ error: "leadId is required" }, { status: 400 });
    }

    // Get lead — verify ownership
    const leadDetail = await LeadService.getLeadDetail(leadId, user.id);
    if (!leadDetail) {
      return NextResponse.json({ error: "Lead not found or access denied" }, { status: 404 });
    }

    // Get latest research for this lead
    const { data: researchData } = await supabase
      .from("ai_research")
      .select("*")
      .eq("lead_id", leadId)
      .eq("user_id", user.id)
      .order("created_at", { ascending: false })
      .limit(1)
      .single();

    if (!researchData) {
      return NextResponse.json(
        { error: "No research found for this lead. Run research first." },
        { status: 400 }
      );
    }

    // Reconstruct research result from stored data
    let personalizationPoints;
    try {
      personalizationPoints = JSON.parse(researchData.personalization_points || "[]");
    } catch {
      personalizationPoints = [];
    }

    const research: AIResearchResult = {
      companySummary: researchData.company_summary || "",
      prospectSummary: researchData.prospect_summary || "",
      businessModel: "",
      businessProblems: (researchData.business_problems || "").split("\n").filter(Boolean),
      potentialOpportunities: [],
      personalizationPoints,
      suggestedOffer: researchData.suggested_offer || "",
      reasonTheyMayCare: "",
      suggestedOpening: `Hi ${leadDetail.lead.first_name},`,
      confidence: researchData.confidence || 0.5,
    };

    // Get user settings for AI config
    const { data: settings } = await supabase
      .from("user_settings")
      .select("ai_provider, ai_model, ai_tone")
      .eq("user_id", user.id)
      .single();

    const aiProvider = createAIProvider(
      settings?.ai_provider || "gemini",
      undefined,
      undefined,
      settings?.ai_model
    );

    if (!aiProvider.isConfigured()) {
      return NextResponse.json(
        { error: "Gemini AI not configured. Add GEMINI_API_KEY to your environment variables." },
        { status: 400 }
      );
    }

    // Generate email and LinkedIn message in parallel
    const [emailDraft, linkedinDraft] = await Promise.all([
      aiProvider.generateEmail(leadDetail.lead, research, tone || settings?.ai_tone || "professional"),
      aiProvider.generateLinkedInMessage(leadDetail.lead, research),
    ]);

    return NextResponse.json({ emailDraft, linkedinDraft });
  } catch (error) {
    console.error("AI personalization error:", error);
    const msg = error instanceof Error ? error.message : "";
    if (msg.includes("not configured")) {
      return NextResponse.json({ error: msg }, { status: 503 });
    }
    return NextResponse.json({ error: "AI personalization failed. Please try again." }, { status: 500 });
  }
}
