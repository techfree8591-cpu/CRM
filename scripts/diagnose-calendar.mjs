#!/usr/bin/env node
// ============================================================
// DIAGNOSE CALENDAR ERRORS (read-only, anon key only)
//
// 1) Is migration 0004 applied? (Phase 5 columns present?)
// 2) Exact replica of fetchCalendarEvents  (the reported
//    "Error fetching calendar events" path)
// 3) Exact replica of syncRecurringEvents:
//    a) as-written with EMPTY user_id  (what happens if the
//       auth session is not hydrated yet)
//    b) with a VALID uuid user_id      (post-hydration)
// 4) RLS sanity (anon SELECT + anon INSERT must be rejected)
//
// Reports exact Supabase error codes/messages. Never writes data.
// Run: node scripts/diagnose-calendar.mjs
// ============================================================
import { readFileSync } from 'node:fs';
import { createClient } from '@supabase/supabase-js';

const env = readFileSync('.env.local', 'utf8');
const URL = env.match(/^NEXT_PUBLIC_SUPABASE_URL=(.+)$/m)?.[1]?.trim();
const ANON = env.match(/^NEXT_PUBLIC_SUPABASE_ANON_KEY=(.+)$/m)?.[1]?.trim();
if (!URL || !ANON) {
  console.error('Missing Supabase env vars in .env.local');
  process.exit(1);
}

const ref = URL.replace('https://', '').replace('.supabase.co', '');
console.log(`Project queried by the app (.env.local): ${ref}\n`);

const supabase = createClient(URL, ANON);
const section = (t) => console.log(`\n===== ${t} =====`);
const showError = (error) =>
  error
    ? JSON.stringify({ code: error.code, message: error.message, details: error.details, hint: error.hint }, null, 2)
    : 'null';

// ------------------------------------------------------------
// 1) Migration 0004 applied? — Phase 5 columns
// ------------------------------------------------------------
section('1) Phase 5 columns (migration 0004 applied?)');
{
  const { data, error } = await supabase
    .from('calendar_events')
    .select(
      'task_id,milestone_id,is_recurring,recurring_interval,recurring_end_date,recurring_base_id'
    )
    .limit(1);
  console.log('error:', showError(error));
  console.log('rows returned:', data?.length ?? 0);
}

// ------------------------------------------------------------
// 1b) Every column the Calendar code queries, probed individually
//     (each missing column -> 42703 naming it; existing -> 200)
// ------------------------------------------------------------
section('1b) Per-column existence (all columns the Calendar code queries)');
const ALL_COLUMNS = [
  'id',
  'user_id',
  'project_id',
  'task_id',
  'milestone_id',
  'title',
  'description',
  'event_type',
  'start_time',
  'end_time',
  'all_day',
  'location',
  'google_event_id',
  'is_recurring',
  'recurring_interval',
  'recurring_end_date',
  'recurring_base_id',
  'created_at',
  'updated_at',
];
for (const col of ALL_COLUMNS) {
  const { error } = await supabase.from('calendar_events').select(col).limit(1);
  if (!error) {
    console.log(`  OK    ${col}`);
  } else {
    console.log(`  MISSING ${col} -> ${error.code}: ${error.message}`);
  }
}

// ------------------------------------------------------------
// 2) EXACT fetchCalendarEvents replica
// ------------------------------------------------------------
section('2) EXACT fetchCalendarEvents query (browser "Error fetching calendar events")');
{
  const start = '2026-07-01';
  const end = '2026-09-30T23:59:59';
  const { data, error } = await supabase
    .from('calendar_events')
    .select(
      '*, projects ( id, name, status ), tasks ( id, title, status ), milestones ( id, name, status )'
    )
    .or(`start_time.lte.${end},end_time.is.null`)
    .gte('start_time', start)
    .order('start_time', { ascending: true });
  console.log('error:', showError(error));
  console.log('rows returned:', data?.length ?? 0);
}

// ------------------------------------------------------------
// 3a) EXACT syncRecurringEvents replica — EMPTY user_id
//     (replicates the query when getUser() resolves to no user)
// ------------------------------------------------------------
section('3a) EXACT syncRecurringEvents query — user_id="" (session not hydrated)');
{
  const { data, error } = await supabase
    .from('calendar_events')
    .select('*')
    .eq('is_recurring', true)
    .eq('user_id', '');
  console.log('error:', showError(error));
  console.log('rows returned:', data?.length ?? 0);
}

// ------------------------------------------------------------
// 3b) Same query — VALID uuid user_id (post-hydration)
// ------------------------------------------------------------
section('3b) syncRecurringEvents query — user_id=<valid uuid>');
{
  const { data, error } = await supabase
    .from('calendar_events')
    .select('*')
    .eq('is_recurring', true)
    .eq('user_id', '00000000-0000-0000-0000-000000000001');
  console.log('error:', showError(error));
  console.log('rows returned:', data?.length ?? 0);
}

// ------------------------------------------------------------
// 4) RLS sanity
// ------------------------------------------------------------
section('4) RLS sanity (anon key)');
{
  const { data, error } = await supabase.from('calendar_events').select('id').limit(5);
  console.log(
    'anon SELECT ->',
    error ? JSON.stringify(error) : `OK, ${data.length} row(s) visible to anon`
  );
}
{
  const res = await fetch(`${URL}/rest/v1/calendar_events`, {
    method: 'POST',
    headers: {
      apikey: ANON,
      Authorization: `Bearer ${ANON}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      id: '00000000-0000-0000-0000-000000000000',
      user_id: '00000000-0000-0000-0000-000000000000',
      title: 'probe',
      event_type: 'meeting',
      start_time: '2030-01-01T09:00:00.000Z',
    }),
  });
  const body = await res.json().catch(() => null);
  console.log('anon INSERT ->', res.status, body?.code ?? JSON.stringify(body));
}

console.log('\n===== END =====');
