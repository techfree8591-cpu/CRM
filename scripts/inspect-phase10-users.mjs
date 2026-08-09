#!/usr/bin/env node
// ============================================================
// INSPECT PHASE 10 TEST USERS (read-only)
//
// Logs in as the two Phase 10 throwaway AI test users using the
// ANON key + their credentials (RLS scopes every query to the
// signed-in user — no secrets required) and dumps every row they
// own, so we can CONFIRM the data is exactly the seeded test set
// before any cleanup happens.
//
// Usage: node scripts/inspect-phase10-users.mjs
// ============================================================
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createClient } from '@supabase/supabase-js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const envPath = path.join(__dirname, '..', '.env.local');
const env = {};
for (const line of fs.readFileSync(envPath, 'utf8').split('\n')) {
  const t = line.trim();
  if (!t || t.startsWith('#')) continue;
  const i = t.indexOf('=');
  env[t.slice(0, i).trim()] = t.slice(i + 1).trim().replace(/^["']|["']$/g, '');
}

const url = env.NEXT_PUBLIC_SUPABASE_URL;
const anonKey = env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
if (!url || !anonKey) {
  console.error('ERROR: NEXT_PUBLIC_SUPABASE_URL / ANON_KEY missing in .env.local');
  process.exit(1);
}

const PASSWORD = 'verify-ai-phase10!';
// FINAL STATE after pre-production cleanup:
//   - EMPTY user: auth identity deleted via Dashboard → sign-in MUST fail.
//   - RICH user: kept by choice (paid-invoice lock); only the locked set
//     remains (2 clients, 2 projects, 3 invoices incl. paid INV-1003) +
//     profile. Everything else was deleted.
const USERS = [
  {
    label: 'RICH  ',
    email: 'ai-p10-1786261860709@example.com',
    expectDeleted: false,
    expect: { profiles: 1, clients: 2, projects: 2, tasks: 0, invoices: 3, invoice_items: 0, expenses: 0, time_entries: 0, calendar_events: 0, knowledge_base: 0, contracts: 0, documents: 0, milestones: 0, notes: 0, project_comments: 0, project_dependencies: 0, subtasks: 0 },
  },
  {
    label: 'EMPTY ',
    email: 'ai-empty-1786261860709@example.com',
    expectDeleted: true,
    expect: {},
  },
];

// Tables keyed by their user-scoping column. subtasks / milestones /
// invoice_items have no user_id — they scope through their parent entity
// (task / project / invoice) via the *_id column below.
const TABLES = {
  profiles: 'id',
  clients: 'user_id',
  projects: 'user_id',
  tasks: 'user_id',
  invoices: 'user_id',
  expenses: 'user_id',
  time_entries: 'user_id',
  calendar_events: 'user_id',
  knowledge_base: 'user_id',
  contracts: 'user_id',
  documents: 'user_id',
  notes: 'user_id',
  project_comments: 'user_id',
  project_dependencies: 'user_id',
  activities: 'user_id',
};
// child tables: { table, parentTable, parentIds } — resolved after the parent rows load.
const CHILDREN = [
  { table: 'subtasks', parentTable: 'tasks', parentCol: 'task_id' },
  { table: 'milestones', parentTable: 'projects', parentCol: 'project_id' },
  { table: 'invoice_items', parentTable: 'invoices', parentCol: 'invoice_id' },
];

let failures = 0;
const report = (label, ok, extra = '') => {
  console.log(`${ok ? '✅' : '❌'} ${label}${extra ? ` — ${extra}` : ''}`);
  if (!ok) failures += 1;
};

for (const user of USERS) {
  console.log(`\n========== ${user.label} ${user.email} ==========`);
  const anon = createClient(url, anonKey, { auth: { autoRefreshToken: false, persistSession: false } });
  const { data: session, error: signInErr } = await anon.auth.signInWithPassword({
    email: user.email,
    password: PASSWORD,
  });
  if (signInErr || !session.user) {
    if (user.expectDeleted) {
      report(`auth identity deleted (sign-in fails as expected)`, true, signInErr?.message ?? 'no user returned');
      continue;
    }
    report(`sign in as ${user.email}`, false, signInErr?.message ?? 'no user returned');
    failures += 1;
    continue;
  }
  if (user.expectDeleted) {
    report(`auth identity deleted (sign-in fails as expected)`, false, 'user can still sign in!');
    failures += 1;
    continue;
  }
  const uid = session.user.id;
  console.log(`user id: ${uid}`);

  const rows = {};
  for (const [table, ownerCol] of Object.entries(TABLES)) {
    const { data, error } = await anon
      .from(table)
      .select('*')
      .eq(ownerCol, uid);
    if (error) {
      rows[table] = `ERROR: ${error.message}`;
    } else {
      rows[table] = data ?? [];
    }
  }
  // Child tables scoped through their parents' ids.
  for (const child of CHILDREN) {
    const parentRows = rows[child.parentTable];
    const parentIds = Array.isArray(parentRows) ? parentRows.map((r) => r.id) : [];
    if (parentIds.length === 0) {
      rows[child.table] = [];
      continue;
    }
    const { data, error } = await anon.from(child.table).select('*').in(child.parentCol, parentIds);
    if (error) rows[child.table] = `ERROR: ${error.message}`;
    else rows[child.table] = data ?? [];
  }

  // Storage objects under the user's folder in the private bucket.
  let storage = [];
  try {
    const { data, error } = await anon.storage.from('client-documents').list(uid, { limit: 100 });
    if (!error) storage = data ?? [];
    else storage = [`ERROR: ${error.message}`];
  } catch (e) {
    storage = [`ERROR: ${e.message}`];
  }

  // --- Print summary ---
  for (const [table, val] of Object.entries(rows)) {
    const count = Array.isArray(val) ? val.length : '?';
    const names =
      Array.isArray(val) && val.length > 0
        ? val
            .map((r) => r.name || r.title || r.invoice_number || r.description || r.full_name || r.email || r.id?.slice(0, 8))
            .join(', ')
        : '';
    console.log(`  ${table.padEnd(22)} ${String(count).padStart(2)}${names ? `  → ${names}` : ''}`);
  }
  console.log(`  ${'storage(client-documents)'.padEnd(22)} ${Array.isArray(storage) ? storage.length : '?'}${Array.isArray(storage) && storage.length ? `  → ${storage.map((f) => f.name).join(', ')}` : ''}`);

  // --- Assertions: exact seeded counts (activities intentionally not asserted — app usage may log some) ---
  console.log('  --- assertions ---');
  for (const [table, expected] of Object.entries(user.expect)) {
    const val = rows[table];
    const ok = Array.isArray(val) && val.length === expected;
    report(`  ${table} count = ${expected}`, ok, Array.isArray(val) ? `got ${val.length}` : String(val));
  }
  report('  storage empty', Array.isArray(storage) && storage.length === 0, Array.isArray(storage) ? `got ${storage.length} file(s)` : String(storage));

  // Sanity: profile identity
  const profile = rows.profiles?.[0];
  report(`  profile full_name = "AI Phase10 Tester"/"Empty User"`, !!profile && (profile.full_name === 'AI Phase10 Tester' || profile.full_name === 'Empty User'), profile?.full_name ?? 'none');

  // Confirm every direct row belongs to this user (RLS already guarantees it, but double-check).
  const foreign = Object.entries(rows)
    .filter(([t, v]) => t !== 'profiles' && Array.isArray(v) && t !== 'subtasks' && t !== 'milestones' && t !== 'invoice_items')
    .flatMap(([t, v]) => v.filter((r) => r.user_id !== uid).map((r) => `${t}:${r.id}`));
  report('  no rows owned by other users', foreign.length === 0, foreign.slice(0, 3).join(', '));
}

console.log(failures === 0 ? '\nINSPECT RESULT: ALL EXPECTED (test-only data confirmed)' : `\nINSPECT RESULT: ${failures} MISMATCH(ES)`);
process.exit(failures === 0 ? 0 : 1);
