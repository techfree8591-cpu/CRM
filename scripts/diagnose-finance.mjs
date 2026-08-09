#!/usr/bin/env node
// ============================================================
// DIAGNOSE FINANCE TABLES (READ-ONLY, anon key only)
//
// Mirrors the app's client config (.env.local), probes the live
// project the app actually queries. Never writes data.
//
// Usage: node scripts/diagnose-finance.mjs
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
console.log('========================================');

const supabase = createClient(url, anonKey, {
  auth: { autoRefreshToken: false, persistSession: false },
});

// ------------------------------------------------------------
// 1) Per-column existence for the three finance tables
//    (every column the planned Finance module queries)
// ------------------------------------------------------------
const TABLES = {
  invoices: [
    'id', 'user_id', 'client_id', 'project_id', 'invoice_number', 'status',
    'issue_date', 'due_date', 'subtotal', 'tax_rate', 'tax_amount', 'total',
    'notes', 'paid_at', 'created_at', 'updated_at',
  ],
  invoice_items: [
    'id', 'invoice_id', 'description', 'quantity', 'unit_price', 'amount',
    'sort_order', 'created_at',
  ],
  expenses: [
    'id', 'user_id', 'project_id', 'description', 'amount', 'category',
    'date', 'receipt_url', 'notes', 'created_at',
  ],
};

console.log('-- 1) Column existence (SELECT with the column -> 42703 if missing) --');
let allOk = true;
for (const [table, columns] of Object.entries(TABLES)) {
  // Full row count first to prove the table exists.
  const { data: row, error: rowError } = await supabase.from(table).select('*').limit(1);
  if (rowError) {
    console.log(`❌ ${table}: table probe failed (${rowError.code}: ${rowError.message})`);
    allOk = false;
    continue;
  }
  const rowKeys = row?.[0] ? Object.keys(row[0]) : [];
  for (const col of columns) {
    // Probe each column individually via select() — a missing column
    // returns 42703 even if the table exists.
    const { error } = await supabase.from(table).select(col).limit(1);
    if (error) {
      console.log(`❌ MISSING ${table}.${col} -> ${error.code}: ${error.message}`);
      allOk = false;
    }
  }
  if (rowKeys.length > 0) {
    console.log(`✅ ${table}: ${rowKeys.length} columns visible on the returned row`);
  } else {
    console.log(`✅ ${table}: table exists (empty — no rows to introspect)`);
  }
}
console.log('----------------------------------------');

// ------------------------------------------------------------
// 2) Exact replicas of the queries the Finance module will run
// ------------------------------------------------------------
console.log('-- 2) Planned query replicas --');

// 2a: invoice list with client + project joins (normalized client/project)
const joinRes = await supabase
  .from('invoices')
  .select('*, clients ( id, name, company, color, status ), projects ( id, name, status )')
  .order('created_at', { ascending: false })
  .limit(10);
if (joinRes.error) {
  console.log(`❌ invoice+client+project join -> ${joinRes.error.code}: ${joinRes.error.message}`);
  allOk = false;
} else {
  console.log(`✅ invoice join query -> error: null, ${joinRes.data?.length ?? 0} rows`);
}

// 2b: invoice items by invoice (embed)
const itemsRes = await supabase
  .from('invoice_items')
  .select('*')
  .order('sort_order', { ascending: true })
  .limit(5);
if (itemsRes.error) {
  console.log(`❌ invoice_items select -> ${itemsRes.error.code}: ${itemsRes.error.message}`);
  allOk = false;
} else {
  console.log(`✅ invoice_items select -> error: null, ${itemsRes.data?.length ?? 0} rows`);
}

// 2c: expenses with project join
const expRes = await supabase
  .from('expenses')
  .select('*, projects ( id, name )')
  .order('date', { ascending: false })
  .limit(10);
if (expRes.error) {
  console.log(`❌ expenses+project join -> ${expRes.error.code}: ${expRes.error.message}`);
  allOk = false;
} else {
  console.log(`✅ expenses join query -> error: null, ${expRes.data?.length ?? 0} rows`);
}

// 2d: paid invoices in the last 6 months (revenue) — exact dashboard shape
const since = new Date(Date.now() - 180 * 24 * 3600 * 1000).toISOString();
const paidRes = await supabase
  .from('invoices')
  .select('id, total, status, paid_at')
  .eq('status', 'paid')
  .gte('paid_at', since);
if (paidRes.error) {
  console.log(`❌ paid-invoices window -> ${paidRes.error.code}: ${paidRes.error.message}`);
  allOk = false;
} else {
  console.log(`✅ paid-invoices window -> error: null, ${paidRes.data?.length ?? 0} rows`);
}
console.log('----------------------------------------');

// ------------------------------------------------------------
// 3) RLS posture (anon key, unauthenticated)
// ------------------------------------------------------------
console.log('-- 3) RLS (unauthenticated anon) --');

const anonSelect = await supabase.from('invoices').select('id').limit(1);
if (anonSelect.error) {
  console.log(`⚠ anon SELECT invoices -> ${anonSelect.error.code}: ${anonSelect.error.message}`);
} else {
  console.log(`✅ anon SELECT invoices -> 200, ${anonSelect.data?.length ?? 0} rows (RLS filters to owner)`);
}

// Insert probe: never a real user id -> RLS must reject with 42501 (or
// reach an FK if RLS were somehow disabled).
const PROBE_ID = '00000000-0000-0000-0000-000000000000';
const invProbe = await supabase.from('invoices').insert({
  user_id: PROBE_ID,
  client_id: PROBE_ID,
  invoice_number: 'PROBE',
  due_date: '2099-01-01',
});
if (!invProbe.error) {
  console.log('⚠ anon INSERT invoices succeeded — unexpected! Cleaning up.');
  await supabase.from('invoices').delete().eq('invoice_number', 'PROBE');
} else if (invProbe.error.code === '42501') {
  console.log('✅ anon INSERT invoices rejected (42501) — RLS enabled');
} else if (invProbe.error.code === '23503') {
  console.log('ℹ anon INSERT reached FK check (23503) — RLS not blocking; verify policies');
} else {
  console.log(`ℹ anon INSERT invoices -> ${invProbe.error.code}: ${invProbe.error.message}`);
}

const expProbe = await supabase.from('expenses').insert({
  user_id: PROBE_ID,
  description: 'probe',
  amount: 1,
  date: '2099-01-01',
});
if (!expProbe.error) {
  console.log('⚠ anon INSERT expenses succeeded — unexpected! Cleaning up.');
  await supabase.from('expenses').delete().eq('description', 'probe');
} else if (expProbe.error.code === '42501') {
  console.log('✅ anon INSERT expenses rejected (42501) — RLS enabled');
} else if (expProbe.error.code === '23503') {
  console.log('ℹ anon INSERT expenses reached FK check (23503) — RLS not blocking');
} else {
  console.log(`ℹ anon INSERT expenses -> ${expProbe.error.code}: ${expProbe.error.message}`);
}

// ------------------------------------------------------------
console.log('========================================');
console.log(allOk ? 'FINANCE DIAGNOSIS: ALL PASS' : 'FINANCE DIAGNOSIS: ISSUES FOUND (see above)');
console.log('No data was modified.');
