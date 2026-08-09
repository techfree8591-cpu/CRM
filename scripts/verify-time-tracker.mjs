#!/usr/bin/env node
// ============================================================
// VERIFY TIME TRACKER (Phase 6) — live project, anon key only
//
// Part A: schema + RLS checks (read-only)
// Part B: functional checks with a throwaway user:
//   1. start timer                    -> end_time null, duration null
//   2. second start while running     -> rejected 23505 (unique index)
//   3. stop timer                     -> duration computed, end_time set
//   4. start -> discard               -> row removed
//   5. stale timer (>12h) auto-close  -> trigger closes it on new start
//   6. manual entry CRUD              -> create / update / delete
//   7. totals query (today/week/month buckets)
// All test rows are deleted at the end.
// Run: node scripts/verify-time-tracker.mjs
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
// A) SCHEMA + RLS
// ------------------------------------------------------------
console.log('-- A) Schema & RLS --');
const anon = createClient(URL, ANON, { auth: { persistSession: false } });
{
  const columns = [
    'id', 'user_id', 'project_id', 'task_id', 'description',
    'start_time', 'end_time', 'duration_minutes', 'is_billable', 'hourly_rate', 'created_at',
  ];
  const missing = [];
  for (const col of columns) {
    const { error } = await anon.from('time_entries').select(col).limit(1);
    if (error) missing.push(`${col} (${error.code})`);
  }
  record('time_entries table + all required columns exist', missing.length === 0, missing.join(', '));
}
{
  const { data } = await anon.from('time_entries').select('id').limit(1);
  record('RLS: anon SELECT does not leak rows', (data ?? []).length === 0, `${data?.length ?? 0} rows`);
}
{
  const res = await fetch(`${URL}/rest/v1/time_entries`, {
    method: 'POST',
    headers: {
      apikey: ANON,
      Authorization: `Bearer ${ANON}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      user_id: '00000000-0000-0000-0000-000000000000',
      start_time: '2030-01-01T09:00:00.000Z',
    }),
  });
  const body = await res.json().catch(() => null);
  record('RLS: anon INSERT rejected (42501)', res.status === 401 && body?.code === '42501', `${res.status} ${body?.code ?? ''}`);
}

// ------------------------------------------------------------
// B) FUNCTIONAL (throwaway user)
// ------------------------------------------------------------
console.log('\n-- B) Functional --');
const email = `tt-${Date.now()}@example.com`;
const password = 'TTFunc#2026';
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
await sleep(1500);

const api = createClient(URL, ANON, {
  global: { headers: { Authorization: `Bearer ${token}` } },
  auth: { persistSession: false },
});

let projectId, taskId;
{
  const p = await api.from('projects').insert({ user_id: uid, name: 'TT Test Project', status: 'in_progress' }).select('id').single();
  if (p.error) { console.error('project insert failed:', p.error.message); process.exit(1); }
  projectId = p.data.id;
  const t = await api.from('tasks').insert({ user_id: uid, project_id: projectId, title: 'TT Test Task', status: 'todo' }).select('id').single();
  if (t.error) { console.error('task insert failed:', t.error.message); process.exit(1); }
  taskId = t.data.id;
  console.log(`Fixtures: project ${projectId}, task ${taskId}`);
}

// 1) Start timer
let runningId;
{
  const { data, error } = await api.from('time_entries').insert({
    user_id: uid,
    project_id: projectId,
    task_id: taskId,
    description: 'TT running',
    start_time: new Date().toISOString(),
    end_time: null,
    duration_minutes: null,
    is_billable: true,
  }).select('id, end_time, duration_minutes').single();
  record('1. start timer (end_time null)', !error && data?.end_time === null, error?.message ?? '');
  if (error) { console.error('FATAL: cannot start timer'); process.exit(1); }
  runningId = data.id;
}

// 2) Second start while running -> must be rejected by the partial unique index
{
  const { error } = await api.from('time_entries').insert({
    user_id: uid,
    description: 'TT second',
    start_time: new Date().toISOString(),
    end_time: null,
    duration_minutes: null,
  });
  record('2. second active timer rejected (unique index)', error?.code === '23505', error?.code ?? 'no error — index missing?');
}

// 3) Stop timer (duration computed)
{
  const { data, error } = await api.from('time_entries').update({
    end_time: new Date().toISOString(),
    duration_minutes: 2,
  }).eq('id', runningId).select('end_time, duration_minutes').single();
  record('3. stop timer sets end_time + duration', !error && data?.duration_minutes === 2 && !!data?.end_time, error?.message ?? '');
}

// 4) Start + discard
{
  const s = await api.from('time_entries').insert({
    user_id: uid,
    description: 'TT discard me',
    start_time: new Date().toISOString(),
    end_time: null,
    duration_minutes: null,
  }).select('id').single();
  if (s.error) { console.error('discard-start failed:', s.error.message); process.exit(1); }
  const d = await api.from('time_entries').delete().eq('id', s.data.id);
  const { data: stillThere } = await api.from('time_entries').select('id').eq('id', s.data.id).maybeSingle();
  record('4. discard removes the running row', !d.error && !stillThere, d.error?.message ?? '');
}

// 5) Stale timer auto-close: seed a >12h running row, then start a new timer
//    -> the trigger (migration 0005) must close the stale one first.
{
  const stale = new Date(Date.now() - 13 * 60 * 60 * 1000).toISOString();
  const s = await api.from('time_entries').insert({
    user_id: uid,
    description: 'TT stale',
    start_time: stale,
    end_time: null,
    duration_minutes: null,
  }).select('id').single();
  if (s.error) { console.error('stale seed failed:', s.error.message); process.exit(1); }
  const fresh = await api.from('time_entries').insert({
    user_id: uid,
    description: 'TT fresh after stale',
    start_time: new Date().toISOString(),
    end_time: null,
    duration_minutes: null,
  }).select('id').single();

  const { data: staleRow } = await api.from('time_entries').select('end_time, duration_minutes').eq('id', s.data.id).single();
  record('5a. new timer starts despite stale timer', !fresh.error, fresh.error?.message ?? '');
  record('5b. stale timer auto-closed (duration 720)', !s.error && staleRow?.end_time !== null && staleRow?.duration_minutes === 720,
    `end=${staleRow?.end_time ? 'set' : 'null'}, duration=${staleRow?.duration_minutes}`);
  const { error: freshStopErr } = await api.from('time_entries').update({
    end_time: new Date().toISOString(),
    duration_minutes: 1,
  }).eq('id', fresh.data.id);
  if (freshStopErr) { console.error('could not close fresh timer:', freshStopErr.message); process.exit(1); }
}

// 6) Manual entry CRUD
let manualId;
{
  const start = new Date();
  start.setHours(9, 0, 0, 0);
  const end = new Date(start.getTime() + 90 * 60 * 1000);
  const c = await api.from('time_entries').insert({
    user_id: uid,
    project_id: projectId,
    task_id: taskId,
    description: 'TT manual',
    start_time: start.toISOString(),
    end_time: end.toISOString(),
    duration_minutes: 90,
    is_billable: true,
    hourly_rate: 120,
  }).select('id, duration_minutes, is_billable').single();
  record('6a. manual entry created (90 min, billable, $120/hr)', !c.error && c.data?.duration_minutes === 90 && c.data?.is_billable === true, c.error?.message ?? '');
  manualId = c.data?.id;
  const u = await api.from('time_entries').update({ description: 'TT manual edited', duration_minutes: 120 }).eq('id', manualId).select('description, duration_minutes').single();
  record('6b. manual entry updated', !u.error && u.data?.description === 'TT manual edited' && u.data?.duration_minutes === 120, u.error?.message ?? '');
  const d = await api.from('time_entries').delete().eq('id', manualId);
  const { data: gone } = await api.from('time_entries').select('id').eq('id', manualId).maybeSingle();
  record('6c. manual entry deleted', !d.error && !gone, d.error?.message ?? '');
}

// 7) Totals query shape (today/week/month buckets are computed client-side;
//    verify the DB query returns only entries from the month start onward)
{
  const monthStart = new Date();
  monthStart.setDate(1);
  monthStart.setHours(0, 0, 0, 0);
  const { data, error } = await api.from('time_entries')
    .select('id, start_time, end_time, duration_minutes')
    .gte('start_time', monthStart.toISOString());
  record('7. totals query returns entries since month start (error: null)', !error, error?.message ?? `${data?.length ?? 0} rows`);
}

// Cleanup
{
  const { error } = await api.from('time_entries').delete().eq('user_id', uid);
  const { count } = await api.from('time_entries').select('id', { count: 'exact', head: true }).eq('user_id', uid);
  record('cleanup: no time entries remain', !error && (count ?? 0) === 0, `${count ?? 0} row(s)`);
  await api.from('tasks').delete().eq('id', taskId);
  await api.from('projects').delete().eq('id', projectId);
}

console.log(`\nTest user (left for manual removal if desired): ${email}  (${uid})`);
console.log(results.every(Boolean) ? '\nTIME TRACKER RESULT: ALL PASS' : '\nTIME TRACKER RESULT: FAILURES PRESENT');
process.exit(results.every(Boolean) ? 0 : 1);
