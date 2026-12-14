// Google Calendar Integration Provider
// Server-side only — never exposes tokens to the browser

const GOOGLE_CLIENT_ID = process.env.GOOGLE_CLIENT_ID;
const GOOGLE_CLIENT_SECRET = process.env.GOOGLE_CLIENT_SECRET;
const GOOGLE_REDIRECT_URI = process.env.GOOGLE_REDIRECT_URI || `${process.env.NEXT_PUBLIC_APP_URL}/api/auth/google/callback`;
const GOOGLE_CALENDAR_API = "https://www.googleapis.com/calendar/v3";
const GOOGLE_OAUTH_AUTH_URL = "https://accounts.google.com/o/oauth2/v2/auth";
const GOOGLE_OAUTH_TOKEN_URL = "https://oauth2.googleapis.com/token";

export interface GoogleCalendarListEntry {
  id: string;
  summary: string;
  primary?: boolean;
  backgroundColor?: string;
}

export interface GoogleCalendarEvent {
  id: string;
  summary: string;
  description?: string;
  start: { dateTime: string; timeZone?: string };
  end: { dateTime: string; timeZone?: string };
  attendees?: Array<{ email: string; displayName?: string }>;
  hangoutLink?: string;
  status?: string;
}

export function isGoogleCalendarConfigured(): boolean {
  if (!GOOGLE_CLIENT_ID || !GOOGLE_CLIENT_SECRET) return false;
  // Reject placeholder values
  if (
    GOOGLE_CLIENT_ID.startsWith("you") ||
    GOOGLE_CLIENT_ID === "placeholder" ||
    GOOGLE_CLIENT_SECRET.startsWith("you") ||
    GOOGLE_CLIENT_SECRET === "placeholder"
  ) {
    return false;
  }
  return true;
}

export function getGoogleAuthUrl(state: string): string {
  if (!GOOGLE_CLIENT_ID) {
    throw new Error("Google Calendar not configured. Add GOOGLE_CLIENT_ID and GOOGLE_CLIENT_SECRET.");
  }

  const params = new URLSearchParams({
    client_id: GOOGLE_CLIENT_ID,
    redirect_uri: GOOGLE_REDIRECT_URI,
    response_type: "code",
    scope: "https://www.googleapis.com/auth/calendar https://www.googleapis.com/auth/calendar.events",
    access_type: "offline",
    prompt: "consent",
    state,
  });

  return `${GOOGLE_OAUTH_AUTH_URL}?${params.toString()}`;
}

export async function exchangeCodeForTokens(code: string): Promise<{
  access_token: string;
  refresh_token?: string; // Google omits this if offline access was already granted
  expires_in: number;
  token_type: string;
}> {
  const response = await fetch(GOOGLE_OAUTH_TOKEN_URL, {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      code,
      client_id: GOOGLE_CLIENT_ID!,
      client_secret: GOOGLE_CLIENT_SECRET!,
      redirect_uri: GOOGLE_REDIRECT_URI,
      grant_type: "authorization_code",
    }),
  });

  if (!response.ok) {
    const error = await response.text();
    throw new Error(`Failed to exchange authorization code: ${error}`);
  }

  return response.json();
}

export async function refreshAccessToken(refreshToken: string): Promise<{
  access_token: string;
  expires_in: number;
}> {
  const response = await fetch(GOOGLE_OAUTH_TOKEN_URL, {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      refresh_token: refreshToken,
      client_id: GOOGLE_CLIENT_ID!,
      client_secret: GOOGLE_CLIENT_SECRET!,
      grant_type: "refresh_token",
    }),
  });

  if (!response.ok) {
    const error = await response.text();
    throw new Error(`Failed to refresh token: ${error}`);
  }

  return response.json();
}

export async function getAccessToken(refreshToken: string, tokenExpiry: string): Promise<string> {
  const expiryDate = new Date(tokenExpiry);
  const now = new Date();

  // If token expires in more than 5 minutes, use it as-is
  if (expiryDate.getTime() - now.getTime() > 5 * 60 * 1000) {
    return "";
  }

  // Need to refresh
  const result = await refreshAccessToken(refreshToken);
  return result.access_token;
}

export async function listCalendars(accessToken: string): Promise<GoogleCalendarListEntry[]> {
  const response = await fetch(`${GOOGLE_CALENDAR_API}/users/me/calendarList`, {
    headers: { Authorization: `Bearer ${accessToken}` },
  });

  if (!response.ok) {
    if (response.status === 401) {
      throw new Error("REAUTH_REQUIRED");
    }
    throw new Error(`Failed to list calendars: ${response.statusText}`);
  }

  const data = await response.json();
  return (data.items || []).map((cal: Record<string, unknown>) => ({
    id: cal.id as string,
    summary: cal.summary as string,
    primary: cal.primary as boolean | undefined,
    backgroundColor: cal.backgroundColor as string | undefined,
  }));
}

export async function createCalendarEvent(
  accessToken: string,
  calendarId: string,
  event: {
    summary: string;
    description?: string;
    startDateTime: string;
    endDateTime: string;
    timeZone: string;
    attendeeEmail?: string;
    attendeeName?: string;
    meetingUrl?: string;
  }
): Promise<GoogleCalendarEvent> {
  const eventData: Record<string, unknown> = {
    summary: event.summary,
    description: event.description,
    start: {
      dateTime: event.startDateTime,
      timeZone: event.timeZone,
    },
    end: {
      dateTime: event.endDateTime,
      timeZone: event.timeZone,
    },
  };

  if (event.meetingUrl) {
    eventData.location = event.meetingUrl;
    eventData.conferenceData = {
      createRequest: { requestId: `meet-${Date.now()}` },
    };
  }

  if (event.attendeeEmail) {
    eventData.attendees = [
      {
        email: event.attendeeEmail,
        displayName: event.attendeeName || undefined,
      },
    ];
  }

  const response = await fetch(
    `${GOOGLE_CALENDAR_API}/calendars/${encodeURIComponent(calendarId)}/events?conferenceDataVersion=1`,
    {
      method: "POST",
      headers: {
        Authorization: `Bearer ${accessToken}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify(eventData),
    }
  );

  if (!response.ok) {
    if (response.status === 401) {
      throw new Error("REAUTH_REQUIRED");
    }
    const error = await response.text();
    throw new Error(`Failed to create calendar event: ${error}`);
  }

  return response.json();
}

export async function updateCalendarEvent(
  accessToken: string,
  calendarId: string,
  eventId: string,
  event: {
    summary?: string;
    description?: string;
    startDateTime?: string;
    endDateTime?: string;
    timeZone?: string;
  }
): Promise<GoogleCalendarEvent> {
  const eventData: Record<string, unknown> = {};

  if (event.summary) eventData.summary = event.summary;
  if (event.description) eventData.description = event.description;
  if (event.startDateTime) {
    eventData.start = {
      dateTime: event.startDateTime,
      timeZone: event.timeZone,
    };
  }
  if (event.endDateTime) {
    eventData.end = {
      dateTime: event.endDateTime,
      timeZone: event.timeZone,
    };
  }

  const response = await fetch(
    `${GOOGLE_CALENDAR_API}/calendars/${encodeURIComponent(calendarId)}/events/${eventId}`,
    {
      method: "PUT",
      headers: {
        Authorization: `Bearer ${accessToken}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify(eventData),
    }
  );

  if (!response.ok) {
    if (response.status === 401) {
      throw new Error("REAUTH_REQUIRED");
    }
    throw new Error(`Failed to update calendar event: ${response.statusText}`);
  }

  return response.json();
}

export async function deleteCalendarEvent(
  accessToken: string,
  calendarId: string,
  eventId: string
): Promise<void> {
  const response = await fetch(
    `${GOOGLE_CALENDAR_API}/calendars/${encodeURIComponent(calendarId)}/events/${eventId}`,
    {
      method: "DELETE",
      headers: { Authorization: `Bearer ${accessToken}` },
    }
  );

  if (!response.ok) {
    if (response.status === 401) {
      throw new Error("REAUTH_REQUIRED");
    }
    throw new Error(`Failed to delete calendar event: ${response.statusText}`);
  }
}

export async function getCalendarEvent(
  accessToken: string,
  calendarId: string,
  eventId: string
): Promise<GoogleCalendarEvent | null> {
  const response = await fetch(
    `${GOOGLE_CALENDAR_API}/calendars/${encodeURIComponent(calendarId)}/events/${eventId}`,
    {
      headers: { Authorization: `Bearer ${accessToken}` },
    }
  );

  if (response.status === 404) return null;
  if (!response.ok) {
    if (response.status === 401) {
      throw new Error("REAUTH_REQUIRED");
    }
    throw new Error(`Failed to get calendar event: ${response.statusText}`);
  }

  return response.json();
}
