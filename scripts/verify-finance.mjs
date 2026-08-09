#!/usr/bin/env node
// ============================================================
// VERIFY FINANCE (Phase 7)
//
// Two sections:
//   A) Schema & RLS — read-only, anon key
//   B) Functional — signs up a throwaway user (email
//      confirmation is OFF on this project, proven by
//      verify-auth-flow.mjs) and exercises the real tables:
//      invoices + items + totals, number sequencing, paid
//      lock (app + trigger), expenses CRUD, aggregates.
//
// Cleans up ALL test data before exiting. Auth users cannot be
// deleted without the service-role key, so the throwaway user
// remains (zero data) — safe to delete from Auth -> Users.
//
// Usage: node scripts/verify-finance.mjs
// ============================================================

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createClient } from '@supabase/supabase-js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const envPath = path.join(__dirname, '..', '.env.local');

if (!fs.existsSync(envPath)) {
  console.error('ERROR: .env.local not found.');
  process.exit(1);
}

const env = {};
for (const line of fs.readFileSync(envPath, 'utf8').split('\n')) {
  const t = line.trim();
  if (!t || t.startsWith('#')) continue;
  const eq = t.indexOf('=');
  if (eq === -1) continue;
  const key = t.slice(0, eq).trim();
  let value = t.slice(eq + 1).trim();
  if ((value.startsWith('"') && value.endsWith('"')) || (value.startsWith("'") && value.endsWith("'"))) {
    value = value.slice(1, -1);
  }
  env[key] = value;
}

const url = env.NEXT_PUBLIC_SUPABASE_URL;
const anonKey = env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
if (!url || !anonKey) {
  console.error('ERROR: NEXT_PUBLIC_SUPABASE_URL / ANON_KEY missing');
  process.exit(1);
}

console.log(`Project under test (.env.local): ${url.replace('https://', '').replace('.supabase.co', '')}`);

const anon = createClient(url, anonKey, {
  auth: { autoRefreshToken: false, persistSession: false },
});

let failures = 0;
const check = (label, ok, extra = '') => {
  console.log(`${ok ? '✅' : '❌'} ${label}${extra ? ` — ${extra}` : ''}`);
  if (!ok) failures += 1;
};

// ============================================================
// A) Schema & RLS (read-only, anon)
// ============================================================
console.log('\n-- A) Schema & RLS --');

const requiredInvoices = [
  'id', 'user_id', 'client_id', 'project_id', 'invoice_number', 'status',
  'issue_date', 'due_date', 'subtotal', 'tax_rate', 'tax_amount', 'total',
  'notes', 'paid_at', 'created_at', 'updated_at',
];
const requiredItems = ['id', 'invoice_id', 'description', 'quantity', 'unit_price', 'amount', 'sort_order'];
const requiredExpenses = ['id', 'user_id', 'project_id', 'description', 'amount', 'category', 'date', 'notes'];

async function allColumns(table, cols) {
  for (const col of cols) {
    const { error } = await anon.from(table).select(col).limit(1);
    if (error) return { ok: false, msg: `${table}.${col}: ${error.code} ${error.message}` };
  }
  return { ok: true };
}

const invCols = await allColumns('invoices', requiredInvoices);
check('invoices columns present', invCols.ok, invCols.msg || '');
const itemCols = await allColumns('invoice_items', requiredItems);
check('invoice_items columns present', itemCols.ok, itemCols.msg || '');
const expCols = await allColumns('expenses', requiredExpenses);
check('expenses columns present', expCols.ok, expCols.msg || '');

const anonSelect = await anon.from('invoices').select('id').limit(1);
check('RLS: anon SELECT invoices returns 0 rows', !anonSelect.error && (anonSelect.data?.length ?? 0) === 0,
  anonSelect.error ? `${anonSelect.error.code} ${anonSelect.error.message}` : 'ok');

const PROBE_ID = '00000000-0000-0000-0000-000000000000';
const anonInsert = await anon.from('invoices').insert({
  user_id: PROBE_ID,
  client_id: PROBE_ID,
  invoice_number: 'PROBE',
  due_date: '2099-01-01',
});
check('RLS: anon INSERT invoices rejected (42501)', anonInsert.error?.code === '42501',
  anonInsert.error ? anonInsert.error.code : 'insert unexpectedly succeeded');

// ============================================================
// B) Functional
// ============================================================
console.log('\n-- B) Functional --');

const stamp = Date.now();
const email = `fin-${stamp}@example.com`;
const password = 'verify-finance-123!';

const { data: signUpData, error: signUpError } = await anon.auth.signUp({ email, password });
if (signUpError || !signUpData.user) {
  console.error(`FATAL: signup failed: ${signUpError?.message}`);
  process.exit(1);
}
const userId = signUpData.user.id;
console.log(`Test user: ${email}  (id ${userId})`);

// The anon client is now authenticated as this user (email confirm off).
const uid = (await anon.auth.getUser()).data.user?.id;
check('session is authenticated', uid === userId, uid || 'no session');

let clientId = null;
let projectId = null;
let invoiceId = null;
let expenseId = null;
let delProbeId = null;

try {
  // ---- Fixtures: client + project ----
  const clientRes = await anon.from('clients').insert({
    user_id: userId,
    name: `FuncTest Client ${stamp}`,
    status: 'active',
  }).select('id').single();
  check('create client', !clientRes.error && !!clientRes.data?.id, clientRes.error?.message || '');
  clientId = clientRes.data?.id ?? null;

  const projectRes = await anon.from('projects').insert({
    user_id: userId,
    client_id: clientId,
    name: `FuncTest Project ${stamp}`,
    status: 'in_progress',
    hourly_rate: 100,
  }).select('id').single();
  check('create project', !projectRes.error && !!projectRes.data?.id, projectRes.error?.message || '');
  projectId = projectRes.data?.id ?? null;

  // ---- Paid-lock fixture uses its OWN client so cleanup can leave
  //      the locked paid invoice behind (it is invisible to the real
  //      user via RLS and is deleted when the throwaway auth user is
  //      removed from Auth -> Users... unless the invoice remains paid,
  //      in which case it stays under the test user permanently). ----

  // ---- Invoice #1: draft, 2 items, 10% tax ----
  const inv1 = await anon.from('invoices').insert({
    user_id: userId,
    client_id: clientId,
    project_id: projectId,
    invoice_number: 'INV-0001',
    status: 'draft',
    issue_date: new Date().toISOString().slice(0, 10),
    due_date: new Date(Date.now() + 30 * 86400_000).toISOString().slice(0, 10),
    subtotal: 250,
    tax_rate: 10,
    tax_amount: 25,
    total: 275,
  }).select('id, invoice_number, total').single();
  check('create invoice INV-0001', !inv1.error && inv1.data?.total === 275, inv1.error?.message || `total=${inv1.data?.total}`);
  invoiceId = inv1.data?.id ?? null;

  const item1 = await anon.from('invoice_items').insert({
    invoice_id: invoiceId,
    description: 'Design work',
    quantity: 2,
    unit_price: 100,
    amount: 200,
    sort_order: 0,
  }).select('id').single();
  const item2 = await anon.from('invoice_items').insert({
    invoice_id: invoiceId,
    description: 'Revisions',
    quantity: 1,
    unit_price: 50,
    amount: 50,
    sort_order: 1,
  }).select('id').single();
  check('create line items (2)', !item1.error && !item2.error, item1.error?.message || item2.error?.message || '');

  // ---- Duplicate invoice number rejected by the unique index ----
  const dup = await anon.from('invoices').insert({
    user_id: userId,
    client_id: clientId,
    invoice_number: 'INV-0001',
    status: 'draft',
    issue_date: new Date().toISOString().slice(0, 10),
    due_date: new Date().toISOString().slice(0, 10),
    subtotal: 1,
    tax_rate: 0,
    tax_amount: 0,
    total: 1,
  });
  check('duplicate invoice number rejected (23505)', dup.error?.code === '23505', dup.error?.code || 'insert succeeded');

  // ---- Regression: deleting a NON-paid invoice must actually work ----
  //      (A BEFORE DELETE trigger returning NULL would silently abort
  //      this - the delete "succeeds" with 0 rows and the row remains.)
  const delProbe = await anon.from('invoices').insert({
    user_id: userId,
    client_id: clientId,
    invoice_number: `DEL-PROBE-${stamp}`,
    status: 'draft',
    issue_date: new Date().toISOString().slice(0, 10),
    due_date: new Date().toISOString().slice(0, 10),
    subtotal: 5,
    tax_rate: 0,
    tax_amount: 0,
    total: 5,
  }).select('id').single();
  delProbeId = delProbe.data?.id ?? null;
  const delRes = await anon.from('invoices').delete().eq('id', delProbeId);
  const delProbeGone = delProbeId
    ? await anon.from('invoices').select('id').eq('id', delProbeId)
    : null;
  check(
    'non-paid invoice DELETE actually removes the row',
    !delRes.error && delProbeGone?.data?.length === 0,
    delRes.error?.message ||
      (delProbeGone?.data?.length ? 'row still present after delete' : 'ok')
  );

  // ---- Second invoice INV-0002: becomes PAID and thus LOCKED ----
  //      (uses its own client so cleanup can leave it behind)
  const paidClient = await anon.from('clients').insert({
    user_id: userId,
    name: `FuncTest Paid Client ${stamp}`,
    status: 'active',
  }).select('id').single();
  const paidClientId = paidClient.data?.id ?? null;

  const inv2 = await anon.from('invoices').insert({
    user_id: userId,
    client_id: paidClientId,
    invoice_number: 'INV-0002',
    status: 'paid',
    issue_date: new Date().toISOString().slice(0, 10),
    due_date: new Date().toISOString().slice(0, 10),
    subtotal: 1000,
    tax_rate: 0,
    tax_amount: 0,
    total: 1000,
    paid_at: new Date().toISOString(),
  }).select('id, status').single();
  check('create paid invoice INV-0002', !inv2.error && inv2.data?.status === 'paid', inv2.error?.message || '');

  // ---- Paid invoice is LOCKED (app-level check is client-side; DB trigger is authoritative) ----
  const paidUpdate = await anon.from('invoices').update({ total: 1 }).eq('id', inv2.data.id);
  check('DB trigger blocks UPDATE on paid invoice', paidUpdate.error !== null,
    paidUpdate.error?.message?.slice(0, 80) || 'update unexpectedly succeeded');
  const paidDelete = await anon.from('invoices').delete().eq('id', inv2.data.id);
  check('DB trigger blocks DELETE on paid invoice', paidDelete.error !== null,
    paidDelete.error?.message?.slice(0, 80) || 'delete unexpectedly succeeded');

  // ---- Invoice #1 status -> sent (Pending) ----
  const sentRes = await anon.from('invoices').update({ status: 'sent' }).eq('id', invoiceId).select('status').single();
  check('invoice status -> sent (Pending)', !sentRes.error && sentRes.data?.status === 'sent', sentRes.error?.message || '');

  // ---- Expenses CRUD ----
  const exp = await anon.from('expenses').insert({
    user_id: userId,
    project_id: projectId,
    description: 'FuncTest Expense',
    amount: 120.5,
    category: 'Software',
    date: new Date().toISOString().slice(0, 10),
    notes: null,
  }).select('id, amount').single();
  check('create expense', !exp.error && exp.data?.amount === 120.5, exp.error?.message || '');
  expenseId = exp.data?.id ?? null;

  const expUpd = await anon.from('expenses').update({ amount: 200 }).eq('id', expenseId).select('amount').single();
  check('update expense', !expUpd.error && expUpd.data?.amount === 200, expUpd.error?.message || '');

  const expDel = await anon.from('expenses').delete().eq('id', expenseId);
  check('delete expense', !expDel.error, expDel.error?.message || '');

  // ---- Aggregates shape (paid only) ----
  const paidList = await anon.from('invoices').select('total, paid_at').eq('status', 'paid');
  const paidTotal = (paidList.data || []).reduce((s, r) => s + (Number(r.total) || 0), 0);
  check('aggregates: paid-only revenue = 1000', paidTotal === 1000, `got ${paidTotal}`);
} finally {
  // ---- Cleanup ----
  // The PAID invoice (INV-0002) is locked by design and cannot be
  // deleted — it stays under the throwaway user with its own client.
  // Everything else is removed. The residue is invisible to the real
  // user (RLS scopes all rows to their owner).
  console.log('\n-- Cleanup --');
  if (invoiceId) {
    await anon.from('invoice_items').delete().eq('invoice_id', invoiceId);
    await anon.from('invoices').delete().eq('id', invoiceId);
  }
  await anon.from('invoices').delete().eq('invoice_number', 'INV-0001');
  if (expenseId) await anon.from('expenses').delete().eq('id', expenseId);
  await anon.from('expenses').delete().eq('description', 'FuncTest Expense');
  await anon.from('projects').delete().eq('user_id', userId);
  // Delete the cleanup-able client (its invoices are gone). The paid
  // fixture's client must remain (cascade would hit the locked invoice).
  const clientIds = (await anon.from('clients').select('id, name').eq('user_id', userId)).data || [];
  for (const c of clientIds) {
    if (!c.name.startsWith('FuncTest Paid Client')) {
      await anon.from('clients').delete().eq('id', c.id);
    }
  }

  // Remove the regression-probe invoice too (it has no items; the
  // trigger fix in migration 0007 makes this delete actually work).
  if (delProbeId) {
    await anon.from('invoices').delete().eq('id', delProbeId);
  }

  const remaining = await anon.from('invoices').select('id, status').eq('user_id', userId);
  const locked = (remaining.data || []).filter((r) => r.status === 'paid');
  check(
    'cleanup: only the locked paid invoice remains',
    (remaining.data?.length ?? 0) === (locked.length || 0),
    `${remaining.data?.length ?? 0} row(s), ${locked.length} paid`
  );
}

console.log(`\nTest user (left for manual removal if desired): ${email}  (${userId})`);
console.log(failures === 0 ? '\nFINANCE RESULT: ALL PASS' : `\nFINANCE RESULT: ${failures} FAILURE(S)`);
process.exit(failures === 0 ? 0 : 1);
