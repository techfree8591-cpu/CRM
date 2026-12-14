import { NextRequest, NextResponse } from "next/server";

/**
 * GET /api/cron/campaigns
 *
 * Vercel Cron entry point. Calls the campaign processor internally.
 * Protected by CRON_SECRET.
 *
 * vercel.json config:
 * { "crons": [{ "path": "/api/cron/campaigns", "schedule": "0,15,30,45 * * * *" }] }
 */
export async function GET(request: NextRequest) {
  // Verify Vercel Cron authorization
  const authHeader = request.headers.get("authorization");
  const cronSecret = process.env.CRON_SECRET;

  if (!cronSecret) {
    return NextResponse.json({ error: "Cron not configured" }, { status: 500 });
  }

  if (authHeader !== `Bearer ${cronSecret}`) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  try {
    // Call the campaign processor internally
    const baseUrl = process.env.NEXT_PUBLIC_APP_URL || "http://localhost:3000";
    const response = await fetch(`${baseUrl}/api/campaigns/process`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${cronSecret}`,
      },
    });

    const data = await response.json();

    return NextResponse.json({
      cron: "campaigns",
      result: data,
      timestamp: new Date().toISOString(),
    });
  } catch (error) {
    console.error("Cron error:", error);
    return NextResponse.json(
      { error: "Cron execution failed" },
      { status: 500 }
    );
  }
}
