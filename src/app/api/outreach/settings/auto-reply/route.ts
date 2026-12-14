// Auto-reply rules API
import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";

// GET - List auto-reply rules
export async function GET() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { data, error } = await supabase
    .from("auto_reply_rules")
    .select("*")
    .eq("user_id", user.id)
    .order("classification");

  if (error) {
    return NextResponse.json({ error: "Failed to load rules" }, { status: 500 });
  }

  return NextResponse.json({ rules: data });
}

// POST - Create or update auto-reply rules
export async function POST(request: NextRequest) {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const body = await request.json();
  const { classification, enabled, confidence_threshold, template } = body;

  if (!classification) {
    return NextResponse.json({ error: "classification is required" }, { status: 400 });
  }

  // Validate confidence threshold
  if (confidence_threshold !== undefined && (confidence_threshold < 0.5 || confidence_threshold > 1.0)) {
    return NextResponse.json(
      { error: "confidence_threshold must be between 0.5 and 1.0" },
      { status: 400 }
    );
  }

  // Upsert rule
  const { data, error } = await supabase
    .from("auto_reply_rules")
    .upsert(
      {
        user_id: user.id,
        classification,
        enabled: enabled ?? false,
        confidence_threshold: confidence_threshold ?? 0.90,
        template: template || null,
      },
      { onConflict: "user_id,classification" }
    )
    .select()
    .single();

  if (error) {
    return NextResponse.json({ error: "Failed to save rule" }, { status: 500 });
  }

  return NextResponse.json({ rule: data });
}

// PUT - Bulk update rules
export async function PUT(request: NextRequest) {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const body = await request.json();
  const { rules } = body;

  if (!Array.isArray(rules)) {
    return NextResponse.json({ error: "rules must be an array" }, { status: 400 });
  }

  const results = [];
  for (const rule of rules) {
    const { data, error } = await supabase
      .from("auto_reply_rules")
      .upsert(
        {
          user_id: user.id,
          classification: rule.classification,
          enabled: rule.enabled ?? false,
          confidence_threshold: rule.confidence_threshold ?? 0.90,
          template: rule.template || null,
        },
        { onConflict: "user_id,classification" }
      )
      .select()
      .single();

    if (!error) {
      results.push(data);
    }
  }

  return NextResponse.json({ rules: results });
}
