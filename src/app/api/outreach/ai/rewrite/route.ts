import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { createAIProvider } from "@/lib/outreach/ai/provider";
import { checkRateLimit, RATE_LIMITS } from "@/lib/outreach/rate-limit";
import type { RewriteAction } from "@/lib/outreach/ai/prompts/rewrite";

const VALID_ACTIONS: RewriteAction[] = [
  "shorten", "rewrite", "more_conversational", "more_professional",
  "stronger_cta", "less_salesy", "new_version",
];

export async function POST(request: NextRequest) {
  try {
    const supabase = await createClient();
    const { data: { user } } = await supabase.auth.getUser();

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

    const { subject, body, action } = await request.json();

    if (!subject || !body) {
      return NextResponse.json({ error: "subject and body are required" }, { status: 400 });
    }

    if (!action || !VALID_ACTIONS.includes(action)) {
      return NextResponse.json(
        { error: `Invalid action. Must be one of: ${VALID_ACTIONS.join(", ")}` },
        { status: 400 }
      );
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

    if (!aiProvider.isConfigured()) {
      return NextResponse.json(
        { error: "Gemini AI not configured. Add GEMINI_API_KEY to your environment variables." },
        { status: 400 }
      );
    }

    const result = await aiProvider.rewriteMessage(subject, body, action);

    return NextResponse.json(result);
  } catch (error) {
    console.error("AI rewrite error:", error);
    const msg = error instanceof Error ? error.message : "";
    if (msg.includes("not configured")) {
      return NextResponse.json({ error: msg }, { status: 503 });
    }
    return NextResponse.json({ error: "Failed to rewrite message" }, { status: 500 });
  }
}
