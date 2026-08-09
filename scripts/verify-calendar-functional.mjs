#!/usr/bin/env node
// ============================================================
// VERIFY CALENDAR — FUNCTIONAL (live project, anon key + throwaway user)
//
// End-to-end test of the Phase 5 Calendar module against the LIVE
// Supabase project in .env.local. Mirrors the EXACT queries the app
// runs (src/queries/calendar.ts) so "error: null" here means the
// browser will fetch successfully too.
//
// Tests:
//   1. fetchCalendarEvents replica loads normal + deep_work events
//   2. task-linked and milestone-linked events resolve via joins
//   3. Recurrence: exactly ONE next occurrence created (no duplicates)
//   4. Re-running sync creates ZERO extra occurrences (duplicate guard)
//   5. recurring_end_date boundary respected (no occurrence past it)
//   6. RLS: anon key cannot see the test user's events
//   7. Cleanup: all test data deleted (events/task/milestone/project)
//
// Uses only NEXT_PUBLIC_SUPABASE_URL + NEXT_PUBLIC_SUPABASE_ANON_KEY.
// Creates a throwaway auth user (email confirmation is OFF on this
// project — proven by verify-auth-flow.mjs). All ROW data it creates
// is deleted at the end; the auth user itself is left (deleting auth
// users requires the service-role key, which we never use) and its
// email is printed so it can be removed manually if desired.
// Run: node scripts/verify-calendar-functional.mjs
// ============================================================
import { readFileSync } from 'node:fs';
import { addDays, addMonths, addWeeks, format } from 'date-fns';
import { createClient } from '@supabase/supabase-js';

const env = readFileSync('.env.local', 'utf8');
const URL = env.match(/^NEXT_PUBLIC_SUPABASE_URL=(.+)$/m)?.[1]?.trim();
const ANON = env.match(/^NEXT_PUBLIC_SUPABASE_ANON_KEY=(.+)$/m)?.[1]?.trim();
if (!URL || !ANON) {
  console.error('Missing Supabase env vars in .env.local');
  process.exit(1);
}
const ref = URL.replace('https://', '').replace('.supabase.co', '');
console.log(`Project under test (.env.local): ${ref}\n`);

const pass = (label, ok, extra = '') =>
  console.log(`${ok ? '✅' : '❌'} ${label}${extra ? ` — ${extra}` : ''}`);
const results = [];
const record = (label, ok, extra) => {
  results.push(ok);
  pass(label, ok, extra);
};
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

// ------------------------------------------------------------
// Auth: sign up a throwaway user (email confirmation is OFF)
// ------------------------------------------------------------
const email = `cal-${Date.now()}@example.com`;
const password = 'CalFunc#2026';
const anon = createClient(URL, ANON, { auth: { persistSession: false } });

let uid, token;
{
  const { data, error } = await anon.auth.signUp({ email, password });
  if (error || !data.session?.access_token) {
    console.error('signup failed:', error?.message ?? 'no session');
    process.exit(1);
  }
  uid = data.user.id;
  token = data.session.access_token;
}
console.log(`Test user: ${email}  (id ${uid})`);
await sleep(1500); // let the profile trigger run

// Authenticated client (acts like the app's session)
const api = createClient(URL, ANON, {
  global: { headers: { Authorization: `Bearer ${token}` } },
  auth: { persistSession: false },
});

// ------------------------------------------------------------
// Fixtures: project -> milestone + task (all owned by uid)
// ------------------------------------------------------------
let projectId, milestoneId, taskId;
{
  const { data, error } = await api
    .from('projects')
    .insert({ user_id: uid, name: 'FuncTest Project', status: 'in_progress' })
    .select('id')
    .single();
  if (error) { console.error('project insert failed:', error.message); process.exit(1); }
  projectId = data.id;
  const m = await api
    .from('milestones')
    .insert({ project_id: projectId, name: 'FuncTest Milestone', status: 'pending' })
    .select('id')
    .single();
  if (m.error) { console.error('milestone insert failed:', m.error.message); process.exit(1); }
  milestoneId = m.data.id;
  const t = await api
    .from('tasks')
    .insert({ user_id: uid, project_id: projectId, milestone_id: milestoneId, title: 'FuncTest Task', status: 'todo' })
    .select('id')
    .single();
  if (t.error) { console.error('task insert failed:', t.error.message); process.exit(1); }
  taskId = t.data.id;
  console.log(`Fixtures created: project ${projectId}, milestone ${milestoneId}, task ${taskId}\n`);
}

// ------------------------------------------------------------
// 1) Event loading: normal + deep_work + task-linked + milestone-linked
// ------------------------------------------------------------
const inRange = (daysFromNow, hour) => {
  const d = addDays(new Date(), daysFromNow);
  d.setHours(hour, 0, 0, 0);
  return d.toISOString();
};
const now = new Date();
const rangeStart = format(addDays(now, -1), "yyyy-MM-dd'T'00:00:00");
const rangeEnd = format(addDays(now, 31), "yyyy-MM-dd'T'23:59:59");

let evMeeting, evDeepWork, evTaskLinked, evMilestoneLinked;
{
  const mk = (payload) =>
    api.from('calendar_events').insert({ user_id: uid, ...payload }).select('id').single();

  evMeeting = await mk({
    title: 'FuncTest Meeting', event_type: 'meeting', project_id: projectId,
    start_time: inRange(1, 10), end_time: inRange(1, 11), all_day: false,
  });
  evDeepWork = await mk({
    title: 'FuncTest Deep Work', event_type: 'deep_work',
    start_time: inRange(1, 13), end_time: inRange(1, 15), all_day: false,
  });
  evTaskLinked = await mk({
    title: 'FuncTest Task Event', event_type: 'meeting', task_id: taskId,
    start_time: inRange(2, 9), end_time: inRange(2, 10), all_day: false,
  });
  evMilestoneLinked = await mk({
    title: 'FuncTest Milestone Event', event_type: 'deadline', milestone_id: milestoneId,
    start_time: inRange(3, 9), end_time: inRange(3, 10), all_day: false,
  });
  for (const [name, r] of [
    ['meeting', evMeeting], ['deep_work', evDeepWork],
    ['task-linked', evTaskLinked], ['milestone-linked', evMilestoneLinked],
  ]) {
    if (r.error) { console.error(`${name} insert failed:`, r.error.message); process.exit(1); }
    record(`insert ${name} event`, true, r.data.id);
  }
}

console.log('\n-- fetchCalendarEvents replica (exact app query) --');
{
  const { data, error } = await api
    .from('calendar_events')
    .select('*, projects ( id, name, status ), tasks ( id, title, status ), milestones ( id, name, status )')
    .or(`start_time.lte.${rangeEnd},end_time.is.null`)
    .gte('start_time', rangeStart)
    .order('start_time', { ascending: true });

  record('fetchCalendarEvents -> error: null', !error, error ? JSON.stringify(error) : '');
  if (error) { console.error('FATAL: fetchCalendarEvents still errors:', error); process.exit(1); }

  const byId = Object.fromEntries((data || []).map((e) => [e.id, e]));
  record('all 4 test events returned', [evMeeting.data.id, evDeepWork.data.id, evTaskLinked.data.id, evMilestoneLinked.data.id].every((id) => byId[id]));

  // PostgREST returns embedded rows under 'projects'/'tasks'/'milestones';
  // the app's normalizeEvent() maps these to project/task/milestone.
  const first = (v) => (Array.isArray(v) ? v?.[0] : v);
  const m = byId[evMeeting.data.id];
  const dw = byId[evDeepWork.data.id];
  const tl = byId[evTaskLinked.data.id];
  const ml = byId[evMilestoneLinked.data.id];

  record('normal event: project join resolves', first(m?.projects)?.name === 'FuncTest Project', first(m?.projects)?.name ?? 'no join');
  record('deep_work event: event_type preserved', dw?.event_type === 'deep_work', dw?.event_type ?? 'n/a');
  record('task-linked event: task join resolves', first(tl?.tasks)?.title === 'FuncTest Task', first(tl?.tasks)?.title ?? 'no join');
  record('milestone-linked event: milestone join resolves', first(ml?.milestones)?.name === 'FuncTest Milestone', first(ml?.milestones)?.name ?? 'no join');
}

// ------------------------------------------------------------
// 2-5) Recurrence: exactly one next occurrence, no duplicates,
//      recurring_end_date respected
// ------------------------------------------------------------
console.log('\n-- Recurrence (weekly, ended 2 weeks ago) --');
let recId;
{
  // Mirror createCalendarEventRecord(): anchor event, then series key
  // is set to the event's own id.
  const { data, error } = await api
    .from('calendar_events')
    .insert({
      user_id: uid,
      title: 'FuncTest Recurring Weekly',
      event_type: 'reminder',
      start_time: inRange(-14, 9),
      end_time: inRange(-14, 10),
      all_day: false,
      is_recurring: true,
      recurring_interval: 'weekly',
    })
    .select('id, start_time')
    .single();
  if (error) { console.error('recurring anchor insert failed:', error.message); process.exit(1); }
  recId = data.id;
  const { error: baseErr } = await api
    .from('calendar_events')
    .update({ recurring_base_id: recId })
    .eq('id', recId);
  if (baseErr) { console.error('anchor update failed:', baseErr.message); process.exit(1); }
  record('recurring anchor created + series id anchored', true, recId);
}

// --- syncRecurringEvents replica (exact app logic) ---
const eventDurationMs = (e) =>
  e.end_time
    ? Math.max(new Date(e.end_time).getTime() - new Date(e.start_time).getTime(), 0)
    : 60 * 60 * 1000;

const nextOccurrenceStart = (e) => {
  if (!e.is_recurring || !e.recurring_interval) return null;
  const base = new Date(e.start_time);
  let next = base;
  for (let i = 0; i < 370; i++) {
    if (e.recurring_interval === 'daily') next = addDays(next, 1);
    else if (e.recurring_interval === 'weekly') next = addWeeks(next, 1);
    else if (e.recurring_interval === 'monthly') next = addMonths(next, 1);
    if (e.recurring_end_date && format(next, 'yyyy-MM-dd') > e.recurring_end_date) return null;
    if (next.getTime() > Date.now()) break;
  }
  if (next.getTime() <= Date.now()) return null;
  return next;
};

async function syncReplica() {
  const { data: recurring, error } = await api
    .from('calendar_events')
    .select('*')
    .eq('is_recurring', true)
    .eq('user_id', uid);
  if (error) throw new Error(`sync fetch: ${error.message}`);

  let created = 0;
  for (const event of recurring || []) {
    const occurrenceEnd = event.end_time
      ? new Date(event.end_time).getTime()
      : new Date(event.start_time).getTime() + 60 * 60 * 1000;
    if (occurrenceEnd > Date.now()) continue; // still active/upcoming

    const next = nextOccurrenceStart(event);
    if (!next) continue; // past recurring_end_date

    const nextStart = next.toISOString();
    const seriesKey = event.recurring_base_id ?? event.id;
    const { data: siblings, error: siblingError } = await api
      .from('calendar_events')
      .select('id')
      .eq('recurring_base_id', seriesKey)
      .gte('start_time', nextStart);
    if (siblingError) { console.warn('sibling check failed:', siblingError.message); continue; }
    if (siblings && siblings.length > 0) continue; // duplicate guard

    const nextEnd = new Date(new Date(nextStart).getTime() + eventDurationMs(event)).toISOString();
    const { error: insertError } = await api.from('calendar_events').insert({
      user_id: uid,
      title: event.title,
      description: event.description,
      event_type: event.event_type,
      project_id: event.project_id,
      task_id: event.task_id,
      milestone_id: event.milestone_id,
      start_time: nextStart,
      end_time: event.all_day ? null : nextEnd,
      all_day: event.all_day,
      location: event.location,
      is_recurring: true,
      recurring_interval: event.recurring_interval,
      recurring_end_date: event.recurring_end_date,
      recurring_base_id: event.recurring_base_id ?? event.id,
    });
    if (insertError) { console.warn('occurrence insert failed:', insertError.message); continue; }
    created += 1;
  }
  return created;
}

const seriesCount = async (id) => {
  const { count } = await api
    .from('calendar_events')
    .select('id', { count: 'exact', head: true })
    .eq('recurring_base_id', id);
  return count ?? 0;
};

{
  const first = await syncReplica();
  record('sync run #1 creates exactly 1 next occurrence', first === 1, `${first} created`);

  // Occurrences exclude the anchor itself (the anchor also carries the
  // series id after anchoring).
  const occ = await api
    .from('calendar_events')
    .select('id, start_time, is_recurring, recurring_base_id')
    .eq('recurring_base_id', recId)
    .neq('id', recId)
    .order('start_time', { ascending: true });
  const occurrences = occ.data ?? [];
  record('exactly 1 occurrence exists (excluding anchor)', occurrences.length === 1, `${occurrences.length} occurrence(s)`);
  record('occurrence is in the future', occurrences[0] && new Date(occurrences[0].start_time).getTime() > Date.now(), occurrences[0]?.start_time ?? 'none');
  record('occurrence carries series id + recurrence flags', occurrences[0]?.is_recurring === true && occurrences[0]?.recurring_base_id === recId);
  record('series total = anchor + 1 (no duplicates yet)', (await seriesCount(recId)) === 2, `${await seriesCount(recId)} rows`);

  const second = await syncReplica();
  record('sync run #2 creates 0 more (duplicate guard)', second === 0, `${second} created`);
  record('series still = 2 after 2nd sync (no duplicates)', (await seriesCount(recId)) === 2, `${await seriesCount(recId)} rows`);
}

// recurring_end_date boundary: monthly event 3 months ago, end date = start + 1 month
console.log('\n-- Recurrence end-date boundary --');
let expiredId;
{
  const start = addMonths(new Date(), -3);
  start.setHours(9, 0, 0, 0);
  const endDateStr = format(addMonths(start, 1), 'yyyy-MM-dd'); // only the 1st roll lands ON it -> must stop
  const { data, error } = await api
    .from('calendar_events')
    .insert({
      user_id: uid,
      title: 'FuncTest Recurring Expired',
      event_type: 'reminder',
      start_time: start.toISOString(),
      end_time: new Date(start.getTime() + 3600_000).toISOString(),
      all_day: false,
      is_recurring: true,
      recurring_interval: 'monthly',
      recurring_end_date: endDateStr,
    })
    .select('id')
    .single();
  if (error) { console.error('expired anchor insert failed:', error.message); process.exit(1); }
  expiredId = data.id;
  const { error: baseErr } = await api.from('calendar_events').update({ recurring_base_id: expiredId }).eq('id', expiredId);
  if (baseErr) { console.error('expired anchor update failed:', baseErr.message); process.exit(1); }

  const created = await syncReplica();
  record('expired series creates 0 occurrences (end date respected)', created === 0, `${created} created`);
  record('expired series has no siblings', (await seriesCount(expiredId)) === 1, `${await seriesCount(expiredId)} rows (anchor only)`);
}

// ------------------------------------------------------------
// 6) RLS: anon key must not see the test user's events
//    (uses a FRESH anonymous client — the `anon` client above was
//    used for signUp, so it holds the test user's session)
// ------------------------------------------------------------
{
  const anonProbe = createClient(URL, ANON, { auth: { persistSession: false } });
  await anonProbe.auth.signOut(); // guarantee no lingering session
  const { data, error } = await anonProbe.from('calendar_events').select('id').limit(50);
  const visible = (data || []).length;
  record('RLS: anon key sees 0 rows (events are private)', !error && visible === 0, `${visible} visible to anon`);
}

// ------------------------------------------------------------
// 7) Cleanup: remove every row this test created
// ------------------------------------------------------------
console.log('\n-- Cleanup --');
{
  // recId anchor + its occurrence + the expired-series anchor
  const seriesRows = (await api.from('calendar_events').select('id').eq('recurring_base_id', recId)).data ?? [];
  const ids = [
    evMeeting.data.id, evDeepWork.data.id, evTaskLinked.data.id,
    evMilestoneLinked.data.id, recId, expiredId,
    ...seriesRows.map((r) => r.id),
  ];
  const { error: evDel } = await api.from('calendar_events').delete().in('id', ids);
  record('delete test events', !evDel, evDel?.message ?? '');

  const { error: tDel } = await api.from('tasks').delete().eq('id', taskId);
  const { error: mDel } = await api.from('milestones').delete().eq('id', milestoneId);
  const { error: pDel } = await api.from('projects').delete().eq('id', projectId);
  record('delete task', !tDel, tDel?.message ?? '');
  record('delete milestone', !mDel, mDel?.message ?? '');
  record('delete project', !pDel, pDel?.message ?? '');

  const { count } = await api.from('calendar_events').select('id', { count: 'exact', head: true }).eq('user_id', uid);
  record('no calendar rows remain for test user', count === 0, `${count} row(s)`);
}

console.log(`\nTest user (left for manual removal if desired): ${email}  (${uid})`);
console.log(results.every(Boolean) ? '\nFUNCTIONAL RESULT: ALL PASS' : '\nFUNCTIONAL RESULT: FAILURES PRESENT');
process.exit(results.every(Boolean) ? 0 : 1);
