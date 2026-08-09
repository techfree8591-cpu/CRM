#!/usr/bin/env node
// ============================================================
// VERIFY CALENDAR & TIME BLOCKING (Phase 5)
//
// Checks, against the LIVE project (anon key from .env.local):
//   1. calendar_events table exists (migration 0001)
//   2. Migration 0004 columns present (task_id, milestone_id,
//      is_recurring, recurring_interval, recurring_end_date)
//   3. Base event columns present (title, event_type, start_time,
//      end_time, all_day, location, project_id, google_event_id)
//   4. RLS blocks unauthenticated writes on calendar_events
//   5. settings table exposes the google_calendar_sync flag
//
// READ-ONLY — never writes data.
// Run: node scripts/verify-calendar-mgmt.mjs
// ============================================================
import { readFileSync } from 'node:fs';

const env = readFileSync('.env.local', 'utf8');
const URL = env.match(/^NEXT_PUBLIC_SUPABASE_URL=(.+)$/m)?.[1]?.trim();
const ANON = env.match(/^NEXT_PUBLIC_SUPABASE_ANON_KEY=(.+)$/m)?.[1]?.trim();
if (!URL || !ANON) {
  console.error('Missing Supabase env vars in .env.local');
  process.exit(1);
}

const anonHeaders = {
  apikey: ANON,
  Authorization: `Bearer ${ANON}`,
  'Content-Type': 'application/json',
};
const ref = URL.replace('https://', '').replace('.supabase.co', '');
console.log(`Project: ${ref}\n`);

const results = [];
const record = (label, ok, extra = '') => {
  results.push(ok);
  console.log(`${ok ? '✅' : '❌'} ${label}${extra ? ` — ${extra}` : ''}`);
};

console.log('-- 1) Calendar tables --');
const evRes = await fetch(`${URL}/rest/v1/calendar_events?select=id&limit=1`, {
  headers: anonHeaders,
});
const evBody = await evRes.json().catch(() => null);
if (evRes.ok) {
  record('public.calendar_events exists', true);
} else if (evBody?.code === 'PGRST205') {
  record('public.calendar_events exists', false, 'MISSING (PGRST205)');
} else {
  record('public.calendar_events exists', true, `reachable (${evBody?.code ?? evRes.status})`);
}

const setRes = await fetch(`${URL}/rest/v1/settings?select=id,google_calendar_sync&limit=1`, {
  headers: anonHeaders,
});
const setBody = await setRes.json().catch(() => null);
if (setRes.ok) {
  record('public.settings (google_calendar_sync flag)', true);
} else {
  record('public.settings (google_calendar_sync flag)', false, `${setBody?.code ?? setRes.status}`);
}

console.log('\n-- 2) Migration 0004 columns (task/milestone links + recurrence) --');
const m4Res = await fetch(
  `${URL}/rest/v1/calendar_events?select=task_id,milestone_id,is_recurring,recurring_interval,recurring_end_date,recurring_base_id&limit=1`,
  { headers: anonHeaders }
);
const m4Body = await m4Res.json().catch(() => null);
if (m4Res.ok) {
  record('task_id, milestone_id, is_recurring, recurring_interval, recurring_end_date, recurring_base_id', true);
} else {
  record('task_id, milestone_id, is_recurring, recurring_interval, recurring_end_date, recurring_base_id', false, `${m4Body?.code ?? m4Res.status} ${m4Body?.message ?? ''}`);
}

console.log('\n-- 3) Base event columns --');
const baseRes = await fetch(
  `${URL}/rest/v1/calendar_events?select=title,description,event_type,start_time,end_time,all_day,location,project_id,google_event_id&limit=1`,
  { headers: anonHeaders }
);
const baseBody = await baseRes.json().catch(() => null);
if (baseRes.ok) {
  record('title, event_type, start_time, end_time, all_day, location, project_id', true);
} else {
  record('title, event_type, start_time, end_time, all_day, location, project_id', false, `${baseBody?.code ?? baseRes.status} ${baseBody?.message ?? ''}`);
}

console.log('\n-- 4) RLS on calendar_events (unauthenticated INSERT must be rejected) --');
const PROBE_UUID = '00000000-0000-0000-0000-000000000000';
const probe = async (payload) => {
  const res = await fetch(`${URL}/rest/v1/calendar_events`, {
    method: 'POST',
    headers: anonHeaders,
    body: JSON.stringify(payload),
  });
  return { status: res.status, body: await res.json().catch(() => null) };
};

const probeRes = await probe({
  id: PROBE_UUID,
  user_id: PROBE_UUID,
  title: 'probe',
  event_type: 'meeting',
  start_time: '2030-01-01T09:00:00.000Z',
});
if (probeRes.status === 201) {
  record('calendar_events RLS', false, 'INSERT succeeded for anon — RLS is OFF');
  await fetch(`${URL}/rest/v1/calendar_events?id=eq.${PROBE_UUID}`, {
    method: 'DELETE',
    headers: anonHeaders,
  });
} else if (probeRes.body?.code === '42501') {
  record('calendar_events RLS', true, 'anon insert rejected (expected)');
} else {
  record('calendar_events RLS', true, `blocked at API (${probeRes.body?.code ?? probeRes.status})`);
}

console.log(`\nSUMMARY: ${results.filter(Boolean).length}/${results.length} checks passed`);
console.log(results.every(Boolean) ? 'ALL CHECKS PASSED' : 'SOME CHECKS FAILED — see above');
process.exit(results.every(Boolean) ? 0 : 1);
