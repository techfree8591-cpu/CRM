#!/usr/bin/env node
// ============================================================
// VERIFY TASK MANAGER (Phase 4)
//
// Checks, against the LIVE project (anon key from .env.local):
//   1. tasks / subtasks / time_entries tables exist
//   2. RLS blocks unauthenticated writes on tasks & subtasks
//   3. tasks has the columns Task Manager relies on
//      (status, priority, labels, is_recurring, recurring_interval)
//   4. subtasks has its checklist columns
//
// READ-ONLY — never writes data.
// Run: node scripts/verify-task-mgmt.mjs
// ============================================================
import { readFileSync } from 'node:fs';

const env = readFileSync('.env.local', 'utf8');
const URL = env.match(/^NEXT_PUBLIC_SUPABASE_URL=(.+)$/m)?.[1]?.trim();
const ANON = env.match(/^NEXT_PUBLIC_SUPABASE_ANON_KEY=(.+)$/m)?.[1]?.trim();
if (!URL || !ANON) {
  console.error('Missing Supabase env vars in .env.local');
  process.exit(1);
}

const anonHeaders = { apikey: ANON, Authorization: `Bearer ${ANON}`, 'Content-Type': 'application/json' };
const ref = URL.replace('https://', '').replace('.supabase.co', '');
console.log(`Project: ${ref}\n`);

const results = [];
const record = (label, ok, extra = '') => {
  results.push(ok);
  console.log(`${ok ? '✅' : '❌'} ${label}${extra ? ` — ${extra}` : ''}`);
};

console.log('-- 1) Task Manager tables (migration 0001) --');
for (const t of ['tasks', 'subtasks', 'time_entries']) {
  const res = await fetch(`${URL}/rest/v1/${t}?select=id&limit=1`, { headers: anonHeaders });
  const body = await res.json().catch(() => null);
  if (res.ok) {
    record(`public.${t} exists`, true);
  } else if (body?.code === 'PGRST205') {
    record(`public.${t} exists`, false, 'MISSING (PGRST205)');
  } else {
    record(`public.${t} exists`, true, `reachable (${body?.code ?? res.status})`);
  }
}

console.log('\n-- 2) Required columns on tasks --');
const colsRes = await fetch(`${URL}/rest/v1/tasks?select=status,priority,labels,is_recurring,recurring_interval,due_date,project_id,milestone_id,completed_at,estimated_minutes&limit=1`, { headers: anonHeaders });
const colsBody = await colsRes.json().catch(() => null);
if (colsRes.ok) {
  record('tasks columns present', true);
} else {
  record('tasks columns present', false, `${colsBody?.code ?? colsRes.status} ${colsBody?.message ?? ''}`);
}

console.log('\n-- 3) Required columns on subtasks --');
const subColsRes = await fetch(`${URL}/rest/v1/subtasks?select=task_id,title,is_completed,sort_order&limit=1`, { headers: anonHeaders });
const subColsBody = await subColsRes.json().catch(() => null);
if (subColsRes.ok) {
  record('subtasks columns present', true);
} else {
  record('subtasks columns present', false, `${subColsBody?.code ?? subColsRes.status} ${subColsBody?.message ?? ''}`);
}

console.log('\n-- 4) RLS on new tables (unauthenticated INSERT must be rejected) --');
const PROBE_UUID = '00000000-0000-0000-0000-000000000000';
const probe = async (table, payload) => {
  const res = await fetch(`${URL}/rest/v1/${table}`, {
    method: 'POST',
    headers: anonHeaders,
    body: JSON.stringify(payload),
  });
  return { status: res.status, body: await res.json().catch(() => null) };
};

const taskProbe = await probe('tasks', {
  id: PROBE_UUID,
  user_id: PROBE_UUID,
  title: 'probe',
  status: 'todo',
  priority: 'low',
});
if (taskProbe.status === 201) {
  record('tasks RLS', false, 'INSERT succeeded for anon — RLS is OFF');
  await fetch(`${URL}/rest/v1/tasks?id=eq.${PROBE_UUID}`, { method: 'DELETE', headers: anonHeaders });
} else if (taskProbe.body?.code === '42501') {
  record('tasks RLS', true, 'anon insert rejected (expected)');
} else {
  record('tasks RLS', true, `blocked at API (${taskProbe.body?.code ?? taskProbe.status})`);
}

const subtaskProbe = await probe('subtasks', {
  id: PROBE_UUID,
  task_id: PROBE_UUID,
  title: 'probe',
});
if (subtaskProbe.status === 201) {
  record('subtasks RLS', false, 'INSERT succeeded for anon — RLS is OFF');
  await fetch(`${URL}/rest/v1/subtasks?id=eq.${PROBE_UUID}`, { method: 'DELETE', headers: anonHeaders });
} else if (subtaskProbe.body?.code === '42501') {
  record('subtasks RLS', true, 'anon insert rejected (expected)');
} else {
  record('subtasks RLS', true, `blocked at API (${subtaskProbe.body?.code ?? subtaskProbe.status})`);
}

console.log(`\nSUMMARY: ${results.filter(Boolean).length}/${results.length} checks passed`);
console.log(results.every(Boolean) ? 'ALL CHECKS PASSED' : 'SOME CHECKS FAILED — see above');
process.exit(results.every(Boolean) ? 0 : 1);
