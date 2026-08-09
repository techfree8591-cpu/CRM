#!/usr/bin/env node
// ============================================================
// CLEANUP PHASE 10 TEST USERS — DATA ROWS ONLY
//
// Deletes every row owned by the two Phase 10 throwaway AI test
// users (rich + empty). Each user is signed in with the ANON key
// and their own credentials, so every delete is scoped by RLS to
// exactly their own rows — real users/business data are never
// touched. Auth identities are NOT deleted here (that requires
// the service-role admin API and is handled separately).
//
// Usage: node scripts/cleanup-phase10-test-users.mjs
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
const USERS = [
  { label: 'RICH  ', email: 'ai-p10-1786261860709@example.com' },
  { label: 'EMPTY ', email: 'ai-empty-1786261860709@example.com' },
];

// user_id-scoped tables, deleted in safe order (children before parents).
const OWNED_TABLES = [
  'activities',
  'time_entries',
  'calendar_events',
  'knowledge_base',
  'expenses',
  'invoices',
  'tasks',
  'contracts',
  'documents',
  'notes',
  'project_comments',
  'project_dependencies',
  'clients',
  'projects',
];

let failures = 0;
const report = (label, ok, extra = '') => {
  console.log(`${ok ? '✅' : '❌'} ${label}${extra ? ` — ${extra}` : ''}`);
  if (!ok) failures += 1;
};

for (const user of USERS) {
  console.log(`\n========== CLEANUP ${user.label} ${user.email} ==========`);
  const anon = createClient(url, anonKey, { auth: { autoRefreshToken: false, persistSession: false } });
  const { data: session, error: signInErr } = await anon.auth.signInWithPassword({
    email: user.email,
    password: PASSWORD,
  });
  if (signInErr || !session.user) {
    report(`sign in as ${user.email}`, false, signInErr?.message ?? 'no user');
    failures += 1;
    continue;
  }
  const uid = session.user.id;

  const del = async (table, column, value) => {
    const { error, count } = await anon.from(table).delete({ count: 'exact' }).eq(column, value);
    if (error) return { ok: false, error: error.message };
    return { ok: true, count: count ?? 0 };
  };
  const delIn = async (table, column, ids) => {
    const { error, count } = await anon.from(table).delete({ count: 'exact' }).in(column, ids);
    if (error) return { ok: false, error: error.message };
    return { ok: true, count: count ?? 0 };
  };
  const isPaidLock = (msg) => (msg ?? '').includes('Paid invoices are locked');

  // Resolve parent ids for child-scoped tables.
  const ids = {};
  for (const t of ['tasks', 'projects', 'invoices']) {
    const { data } = await anon.from(t).select('id').eq('user_id', uid);
    ids[t] = (data ?? []).map((r) => r.id);
  }

  // Child tables first (subtasks → tasks, milestones → projects, invoice_items → invoices).
  let total = 0;
  const preserved = [];
  for (const { table, parent, col } of [
    { table: 'subtasks', parent: 'tasks', col: 'task_id' },
    { table: 'milestones', parent: 'projects', col: 'project_id' },
    { table: 'invoice_items', parent: 'invoices', col: 'invoice_id' },
  ]) {
    if (ids[parent].length === 0) continue;
    const r = await delIn(table, col, ids[parent]);
    if (r.ok) { if (r.count > 0) console.log(`  deleted ${r.count} from ${table}`); total += r.count; }
    else if (isPaidLock(r.error)) preserved.push(table);
    else { report(`delete ${table}`, false, r.error); failures += 1; }
  }

  // Owned tables.
  for (const table of OWNED_TABLES) {
    const r = await del(table, 'user_id', uid);
    if (r.ok) { if (r.count > 0) console.log(`  deleted ${r.count} from ${table}`); total += r.count; }
    else if (isPaidLock(r.error)) preserved.push(table);
    else { report(`delete ${table}`, false, r.error); failures += 1; }
  }

  if (preserved.length > 0) {
    console.log(`  ⚠️  preserved (paid-invoice lock — financial history, by design): ${preserved.join(', ')}`);
  }

  // Profile last.
  const pr = await del('profiles', 'id', uid);
  if (pr.ok) { if (pr.count > 0) console.log(`  deleted ${pr.count} from profiles`); total += pr.count; }
  else { report('delete profiles', false, pr.error); failures += 1; }

  // Storage objects under the user's folder (verified empty, but clean anyway).
  try {
    const { data: files, error: listErr } = await anon.storage.from('client-documents').list(uid, { limit: 100 });
    if (listErr) throw new Error(listErr.message);
    let removed = 0;
    for (const f of files ?? []) {
      const { error: rmErr } = await anon.storage.from('client-documents').remove([`${uid}/${f.name}`]);
      if (!rmErr) removed += 1;
      else { report(`remove storage ${f.name}`, false, rmErr.message); failures += 1; }
    }
    if (removed > 0) console.log(`  removed ${removed} storage file(s)`);
  } catch (e) {
    report('storage cleanup', false, e.message);
    failures += 1;
  }

  report(`data cleanup for ${user.email}`, true, `${total} row(s) deleted`);
}

console.log(failures === 0 ? '\nCLEANUP RESULT: ALL PASS' : `\nCLEANUP RESULT: ${failures} FAILURE(S)`);
process.exit(failures === 0 ? 0 : 1);
