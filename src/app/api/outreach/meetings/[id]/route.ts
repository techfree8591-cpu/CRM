// Individual meeting API
import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import {
  updateCalendarEvent,
  deleteCalendarEvent,
  getAccessToken,
  isGoogleCalendarConfigured,
} from "@/lib/outreach/calendar/google";

// GET - Get a single meeting
export async function GET(
  _request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { id } = await params;

  const { data: meeting, error } = await supabase
    .from("meetings")
    .select("*, leads(id, full_name, company_name, first_name, last_name, email)")
    .eq("id", id)
    .eq("user_id", user.id)
    .single();

  if (error || !meeting) {
    return NextResponse.json({ error: "Meeting not found" }, { status: 404 });
  }

  return NextResponse.json({ meeting });
}

// PATCH - Update meeting status
export async function PATCH(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { id } = await params;
  const body = await request.json();
  const { status, title, description, start_time, end_time } = body;

  // Get current meeting
  const { data: meeting, error: fetchError } = await supabase
    .from("meetings")
    .select("*")
    .eq("id", id)
    .eq("user_id", user.id)
    .single();

  if (fetchError || !meeting) {
    return NextResponse.json({ error: "Meeting not found" }, { status: 404 });
  }

  // Validate status transitions
  const validTransitions: Record<string, string[]> = {
    scheduled: ["completed", "cancelled", "no_show"],
    completed: [],
    cancelled: [],
    no_show: ["scheduled"], // Allow rescheduling
  };

  if (status && !validTransitions[meeting.status]?.includes(status)) {
    return NextResponse.json(
      { error: `Cannot transition from ${meeting.status} to ${status}` },
      { status: 400 }
    );
  }

  const updateData: Record<string, unknown> = {};
  if (status) updateData.status = status;
  if (title) updateData.title = title;
  if (description !== undefined) updateData.description = description;
  if (start_time) updateData.start_time = start_time;
  if (end_time) updateData.end_time = end_time;

  // Sync with Google Calendar if event exists
  if (meeting.provider_event_id && meeting.calendar_id && isGoogleCalendarConfigured()) {
    const { data: token } = await supabase
      .from("google_calendar_tokens")
      .select("access_token, refresh_token, token_expiry, status")
      .eq("user_id", user.id)
      .single();

    if (token && token.status === "connected") {
      try {
        let accessToken = token.access_token;
        const fullToken = await supabase
          .from("google_calendar_tokens")
          .select("refresh_token, token_expiry")
          .eq("user_id", user.id)
          .single();

        if (fullToken.data) {
          const newToken = await getAccessToken(fullToken.data.refresh_token, fullToken.data.token_expiry);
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
        }

        if (status === "cancelled") {
          await deleteCalendarEvent(accessToken, meeting.calendar_id, meeting.provider_event_id);
        } else {
          const eventUpdate: Record<string, unknown> = {};
          if (title) eventUpdate.summary = title;
          if (description !== undefined) eventUpdate.description = description;
          if (start_time) eventUpdate.startDateTime = start_time;
          if (end_time) eventUpdate.endDateTime = end_time;
          if (meeting.timezone) eventUpdate.timeZone = meeting.timezone;

          if (Object.keys(eventUpdate).length > 0) {
            await updateCalendarEvent(
              accessToken,
              meeting.calendar_id,
              meeting.provider_event_id,
              eventUpdate
            );
          }
        }
      } catch (err: unknown) {
        const errorMessage = err instanceof Error ? err.message : "Unknown error";
        if (errorMessage === "REAUTH_REQUIRED") {
          await supabase
            .from("google_calendar_tokens")
            .update({ status: "reauth_required" })
            .eq("user_id", user.id);
        }
        // Continue with local update even if Google sync fails
        console.error("Google Calendar sync error:", errorMessage);
      }
    }
  }

  // Update meeting in database
  const { data: updated, error: updateError } = await supabase
    .from("meetings")
    .update(updateData)
    .eq("id", id)
    .select()
    .single();

  if (updateError) {
    return NextResponse.json({ error: updateError.message }, { status: 500 });
  }

  // Create interaction record for status change
  if (status) {
    const interactionTypes: Record<string, string> = {
      completed: "meeting_completed",
      cancelled: "meeting_cancelled",
      no_show: "meeting_no_show",
    };

    const interactionType = interactionTypes[status];
    if (interactionType) {
      await supabase.from("lead_interactions").insert({
        lead_id: meeting.lead_id,
        user_id: user.id,
        type: interactionType,
        channel: "other",
        subject: `Meeting ${status.replace(/_/g, " ")}: ${meeting.title}`,
        content: `Meeting "${meeting.title}" was ${status.replace(/_/g, " ")}.`,
        direction: "outbound",
        metadata: {
          meeting_id: meeting.id,
          status,
        },
      });
    }
  }

  return NextResponse.json({ meeting: updated });
}

// DELETE - Delete a meeting
export async function DELETE(
  _request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { id } = await params;

  // Get meeting
  const { data: meeting } = await supabase
    .from("meetings")
    .select("*")
    .eq("id", id)
    .eq("user_id", user.id)
    .single();

  if (!meeting) {
    return NextResponse.json({ error: "Meeting not found" }, { status: 404 });
  }

  // Cancel Google Calendar event if it exists
  if (meeting.provider_event_id && meeting.calendar_id && isGoogleCalendarConfigured()) {
    const { data: token } = await supabase
      .from("google_calendar_tokens")
      .select("access_token, refresh_token, token_expiry, status")
      .eq("user_id", user.id)
      .single();

    if (token && token.status === "connected") {
      try {
        let accessToken = token.access_token;
        const fullToken = await supabase
          .from("google_calendar_tokens")
          .select("refresh_token, token_expiry")
          .eq("user_id", user.id)
          .single();

        if (fullToken.data) {
          const newToken = await getAccessToken(fullToken.data.refresh_token, fullToken.data.token_expiry);
          if (newToken) accessToken = newToken;
        }

        await deleteCalendarEvent(accessToken, meeting.calendar_id, meeting.provider_event_id);
      } catch {
        // Continue with local deletion even if Google sync fails
      }
    }
  }

  // Mark as cancelled rather than deleting
  await supabase
    .from("meetings")
    .update({ status: "cancelled" })
    .eq("id", id);

  return NextResponse.json({ success: true });
}
