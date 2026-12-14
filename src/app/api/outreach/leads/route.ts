import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { LeadService } from "@/lib/outreach/leads/service";

export async function GET(request: NextRequest) {
  try {
    const supabase = await createClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();

    if (!user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const { searchParams } = new URL(request.url);
    const page = parseInt(searchParams.get("page") || "1");
    const pageSize = parseInt(searchParams.get("pageSize") || "15");
    const query = searchParams.get("query") || "";
    const status = searchParams.get("status") || "";
    const temperature = searchParams.get("temperature") || "";

    let dbQuery = supabase
      .from("leads")
      .select("*", { count: "exact" })
      .eq("user_id", user.id);

    if (query) {
      dbQuery = dbQuery.or(
        `full_name.ilike.%${query}%,company_name.ilike.%${query}%,email.ilike.%${query}%`
      );
    }

    if (status) {
      const statuses = status.split(",");
      dbQuery = dbQuery.in("status", statuses);
    }

    if (temperature) {
      const temps = temperature.split(",");
      dbQuery = dbQuery.in("temperature", temps);
    }

    const from = (page - 1) * pageSize;
    const to = from + pageSize - 1;

    const { data, count, error } = await dbQuery
      .order("created_at", { ascending: false })
      .range(from, to);

    if (error) {
      return NextResponse.json({ error: "Failed to load leads" }, { status: 500 });
    }

    return NextResponse.json({
      data: data || [],
      total: count || 0,
      page,
      pageSize,
      totalPages: Math.ceil((count || 0) / pageSize),
    });
  } catch {
    return NextResponse.json(
      { error: "Internal server error" },
      { status: 500 }
    );
  }
}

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

    const result = await LeadService.createLead(user.id, body);

    if (!result.success) {
      return NextResponse.json(
        { error: result.error, duplicateOf: result.duplicateOf },
        { status: result.duplicateOf ? 409 : 500 }
      );
    }

    return NextResponse.json({ lead: result.lead }, { status: 201 });
  } catch {
    return NextResponse.json(
      { error: "Internal server error" },
      { status: 500 }
    );
  }
}
