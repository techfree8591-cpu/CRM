// Meetings API
import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import {
  createCalendarEvent,
  getAccessToken,
  isGoogleCalendarConfigured,
} from "@/lib/outreach/calendar/google";

// GET - List meetings for current user
export async function GET(request: NextRequest) {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { searchParams } = new URL(request.url);
  const status = searchParams.get("status");
  const upcoming = searchParams.get("upcoming");

  let query = supabase
    .from("meetings")
    .select("*, leads(id, full_name, company_name, first_name, last_name, email)")
    .eq("user_id", user.id);

  if (status) {
    query = query.eq("status", status);
  }

  if (upcoming === "true") {
    query = query
      .gte("start_time", new Date().toISOString())
      .order("start_time", { ascending: true })
      .limit(5);
  } else {
    query = query.order("start_time", { ascending: false });
  }

  const { data, error } = await query;

  if (error) {
    return NextResponse.json({ error: "Failed to load meetings" }, { status: 500 });
  }

  return NextResponse.json({ meetings: data });
}

// POST - Create a new meeting
export async function POST(request: NextRequest) {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const body = await request.json();
  const {
    lead_id,
    title,
    description,
    start_time,
    end_time,
    timezone,
    location,
    meeting_url,
    attendee_email,
    attendee_name,
    create_google_event,
  } = body;

  // Validate required fields
  if (!lead_id || !title || !start_time || !end_time) {
    return NextResponse.json(
      { error: "lead_id, title, start_time, and end_time are required" },
      { status: 400 }
    );
  }

  // Verify lead belongs to user
  const { data: lead } = await supabase
    .from("leads")
    .select("id, full_name, email, converted_client_id")
    .eq("id", lead_id)
    .eq("user_id", user.id)
    .single();

  if (!lead) {
    return NextResponse.json({ error: "Lead not found" }, { status: 404 });
  }

  // Check for meeting conflicts
  const { data: conflicts } = await supabase
    .from("meetings")
    .select("id, title, start_time, end_time")
    .eq("user_id", user.id)
    .eq("status", "scheduled")
    .lt("start_time", end_time)
    .gt("end_time", start_time);

  if (conflicts && conflicts.length > 0) {
    return NextResponse.json(
      {
        error: "Time conflict detected",
        conflicts: conflicts.map((c) => ({
          id: c.id,
          title: c.title,
          start: c.start_time,
          end: c.end_time,
        })),
      },
      { status: 409 }
    );
  }

  const userTimezone = timezone || "UTC";
  let providerEventId: string | null = null;
  let provider: "google_calendar" | "manual" = "manual";

  // Try to create Google Calendar event if requested and connected
  if (create_google_event && isGoogleCalendarConfigured()) {
    const { data: token } = await supabase
      .from("google_calendar_tokens")
      .select("access_token, refresh_token, token_expiry, calendar_id, status")
      .eq("user_id", user.id)
      .single();

    if (token && token.status === "connected" && token.calendar_id) {
      try {
        let accessToken = token.access_token;
        const newToken = await getAccessToken(token.refresh_token, token.token_expiry);
        if (newToken) {
          accessToken = newToken;
          await supabase
            .from("google_calendar_tokens")
            .update({
              access_token: newToken,
              token_expiry: new Date(Date.now() + 3600 * 1000).toISOString(),
            })
            .eq("user_id", user.id);
        }

        const event = await createCalendarEvent(accessToken, token.calendar_id, {
          summary: title,
          description: description || undefined,
          startDateTime: start_time,
          endDateTime: end_time,
          timeZone: userTimezone,
          attendeeEmail: attendee_email || lead.email || undefined,
          attendeeName: attendee_name || lead.full_name || undefined,
          meetingUrl: meeting_url || undefined,
        });

        providerEventId = event.id;
        provider = "google_calendar";

        // Update last synced time
        await supabase
          .from("google_calendar_tokens")
          .update({ last_synced_at: new Date().toISOString() })
          .eq("user_id", user.id);
      } catch (err: unknown) {
        const errorMessage = err instanceof Error ? err.message : "Unknown error";
        if (errorMessage === "REAUTH_REQUIRED") {
          await supabase
            .from("google_calendar_tokens")
            .update({ status: "reauth_required" })
            .eq("user_id", user.id);
          return NextResponse.json(
            { error: "Google Calendar reauthorization required. Please reconnect." },
            { status: 401 }
          );
        }
        // Fall back to manual meeting on error
        console.error("Failed to create Google Calendar event:", errorMessage);
      }
    }
  }

  // Create meeting record
  const { data: meeting, error: meetingError } = await supabase
    .from("meetings")
    .insert({
      user_id: user.id,
      lead_id,
      title,
      description: description || null,
      start_time,
      end_time,
      timezone: userTimezone,
      location: location || null,
      provider,
      provider_event_id: providerEventId,
      calendar_event_id: providerEventId,
      attendee_email: attendee_email || lead.email || null,
      attendee_name: attendee_name || lead.full_name || null,
      organizer_email: user.email || null,
      meeting_url: meeting_url || null,
      booking_source: "manual",
      status: "scheduled",
    })
    .select()
    .single();

  if (meetingError) {
    return NextResponse.json({ error: meetingError.message }, { status: 500 });
  }

  // Update lead status
  await supabase
    .from("leads")
    .update({
      status: "meeting_scheduled",
      last_interaction_at: new Date().toISOString(),
    })
    .eq("id", lead_id);

  // Create interaction record
  await supabase.from("lead_interactions").insert({
    lead_id,
    user_id: user.id,
    type: "meeting_scheduled",
    channel: "other",
    subject: `Meeting Scheduled: ${title}`,
    content: `Meeting scheduled for ${new Date(start_time).toLocaleDateString()} at ${new Date(start_time).toLocaleTimeString()}${provider === "google_calendar" ? " (Google Calendar)" : ""}`,
    direction: "outbound",
    metadata: {
      meeting_id: meeting.id,
      provider,
      start_time,
      end_time,
    },
  });

  // Stop active campaigns for this lead
  await supabase
    .from("campaign_leads")
    .update({
      status: "stopped",
      stopped_reason: "meeting_scheduled",
      completed_at: new Date().toISOString(),
    })
    .eq("lead_id", lead_id)
    .eq("status", "active");

  // Cross-CRM auto-sync: mirror this outreach meeting into the main CRM
  // calendar_events table so it appears on /calendar + Dashboard Today.
  // Linked to the converted client's latest project when available,
  // otherwise tagged [Outreach]. Failure here never fails the meeting.
  try {
    let projectId: string | null = null;
    if (lead.converted_client_id) {
      const { data: proj } = await supabase
        .from("projects")
        .select("id")
        .eq("client_id", lead.converted_client_id)
        .order("created_at", { ascending: false })
        .limit(1)
        .maybeSingle();
      projectId = proj?.id ?? null;
    }
    const calendarTitle = projectId ? title : `[Outreach] ${title}`;
    const notes = [
      description || null,
      meeting_url ? `Meeting link: ${meeting_url}` : null,
      `Outreach lead: ${lead.full_name || lead.email || lead_id}`,
      `Outreach meeting id: ${meeting.id}`,
    ]
      .filter(Boolean)
      .join("\n");
    const { error: calendarError } = await supabase.from("calendar_events").insert({
      user_id: user.id,
      project_id: projectId,
      title: calendarTitle,
      description: notes || null,
      event_type: "meeting",
      start_time,
      end_time,
      all_day: false,
      location: location || meeting_url || null,
    });
    if (calendarError) {
      console.error("Failed to sync outreach meeting to CRM calendar:", calendarError.message);
    }
  } catch (err) {
    console.error("Failed to sync outreach meeting to CRM calendar:", err);
  }

  return NextResponse.json({ meeting }, { status: 201 });
}
