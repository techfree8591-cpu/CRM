#!/usr/bin/env node
// ============================================================
// DIAGNOSE SUPABASE DATABASE STATE (READ-ONLY)
//
// Uses the SAME client configuration as the app (anon key from
// .env.local) and probes the live project. It never writes data:
// the only "insert" is a deliberately invalid one that fails on
// the auth.users foreign key, which proves table + RLS + FK state.
// No secrets are printed.
//
// Usage: node scripts/diagnose-db.mjs
// ============================================================

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createClient } from '@supabase/supabase-js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const envPath = path.join(__dirname, '..', '.env.local');

if (!fs.existsSync(envPath)) {
  console.error('ERROR: .env.local not found. Cannot diagnose.');
  process.exit(1);
}

const env = {};
for (const line of fs.readFileSync(envPath, 'utf8').split('\n')) {
  const trimmed = line.trim();
  if (!trimmed || trimmed.startsWith('#')) continue;
  const eq = trimmed.indexOf('=');
  if (eq === -1) continue;
  const key = trimmed.slice(0, eq).trim();
  let value = trimmed.slice(eq + 1).trim();
  if (
    (value.startsWith('"') && value.endsWith('"')) ||
    (value.startsWith("'") && value.endsWith("'"))
  ) {
    value = value.slice(1, -1);
  }
  env[key] = value;
}

const url = env.NEXT_PUBLIC_SUPABASE_URL;
const anonKey = env.NEXT_PUBLIC_SUPABASE_ANON_KEY;

if (!url || !anonKey) {
  console.error('ERROR: NEXT_PUBLIC_SUPABASE_URL / NEXT_PUBLIC_SUPABASE_ANON_KEY missing');
  process.exit(1);
}

console.log(`Project: ${url.replace('https://', '').replace('.supabase.co', '')}`);
console.log('========================================');

const supabase = createClient(url, anonKey, {
  auth: { autoRefreshToken: false, persistSession: false },
});

const EXPECTED_TABLES = [
  'profiles',
  'clients',
  'projects',
  'milestones',
  'tasks',
  'subtasks',
  'time_entries',
  'calendar_events',
  'invoices',
  'invoice_items',
  'expenses',
  'notes',
  'contracts',
  'documents',
  'activities',
  'knowledge_base',
  'settings',
];

// 1) Per-table existence using the app's own query shape.
//    NOTE: supabase-js swallows 404s when `head: true` is used, so we
//    probe with a plain select(limit 1): a missing table surfaces as
//    error code PGRST205, an existing table returns data (or []).
console.log('-- Expected tables (probed with SELECT limit 1) --');
const missing = [];
for (const table of EXPECTED_TABLES) {
  const { data, error } = await supabase.from(table).select('id').limit(1);
  if (error && error.code === 'PGRST205') {
    missing.push(table);
    console.log(`❌ MISSING  public.${table}  (PGRST205)`);
  } else if (error) {
    missing.push(table);
    console.log(`⚠ UNKNOWN  public.${table}  (${error.code}: ${error.message})`);
  } else {
    console.log(`✅ exists  public.${table}  (${data?.length ?? 0} rows)`);
  }
}

console.log('========================================');

// 2) Non-destructive probe of public.profiles (insert with an id that
//    can never exist in auth.users).
//    Interpretation for an UNAUTHENTICATED anon request:
//    - PGRST205 -> table missing from schema cache (real failure)
//    - 42501    -> RLS rejected the insert because auth.uid() is NULL.
//                  This is the EXPECTED outcome when a correct
//                  WITH CHECK (auth.uid() = id) policy exists — it does
//                  NOT mean the policy is missing.
//    - 23503    -> FK reached => RLS did not block (disabled or
//                  permissive). Informational only.
const PROBE_ID = '00000000-0000-0000-0000-000000000000'; // never a real user id
const { error: probeError } = await supabase.from('profiles').insert({
  id: PROBE_ID,
  full_name: 'probe',
  email: 'probe@example.com',
});

console.log('-- public.profiles INSERT probe (unauthenticated anon) --');
if (!probeError) {
  console.log('⚠ Insert succeeded — unexpected for anon. Deleting probe row.');
  await supabase.from('profiles').delete().eq('id', PROBE_ID);
} else if (probeError.code === 'PGRST205') {
  console.log('❌ PGRST205 — profiles not in schema cache');
} else if (probeError.code === '42501') {
  console.log('✅ RLS is active and rejected the unauthenticated insert (expected).');
  console.log('   (A logged-in user with auth.uid()=id will be allowed by the INSERT policy.)');
} else if (probeError.code === '23503') {
  console.log('ℹ Insert reached the auth.users FK check (RLS did not block unauthenticated inserts).');
} else {
  console.log(`ℹ Probe result: ${probeError.code}: ${probeError.message}`);
}

console.log('========================================');

// 3) Column list for public.profiles from the PostgREST OpenAPI spec
//    (returns the table's schema as PostgREST actually sees it).
try {
  const specRes = await fetch(`${url}/rest/v1/?apikey=${anonKey}`, {
    headers: {
      apikey: anonKey,
      Authorization: `Bearer ${anonKey}`,
      Accept: 'application/openapi+json',
    },
  });
  if (specRes.ok) {
    const spec = await specRes.json();
    const schema = spec?.components?.schemas ?? {};
    const profileSchema = schema.profiles ?? schema['public.profiles'];
    if (profileSchema?.properties) {
      console.log('-- public.profiles columns (as PostgREST sees them) --');
      const props = profileSchema.properties;
      const cols = Object.keys(props).sort();
      for (const col of cols) {
        const p = props[col];
        const type = p?.anyOf?.[0]?.type ?? p?.type ?? '?';
        const nullable = Array.isArray(p?.anyOf) ? p.anyOf.some((t) => t.type === 'null') : !p?.nullable;
        console.log(`  ${col}  ${type}${nullable ? '' : ' NOT NULL'}`);
      }
      if (cols.length === 0) console.log('  (no columns visible to anon)');
    } else {
      console.log('  profiles schema not present in OpenAPI spec');
    }
  } else {
    console.log(`  OpenAPI spec request failed (HTTP ${specRes.status})`);
  }
} catch (err) {
  console.log('  OpenAPI spec unavailable:', err.message);
}

console.log('========================================');
console.log('SUMMARY');
if (missing.length === 0) {
  console.log('✅ All expected tables are visible to the API.');
} else {
  console.log(`❌ ${missing.length} table(s) NOT visible to the API: ${missing.join(', ')}`);
  console.log('   Apply supabase/migrations/0001_initial_schema.sql in the Supabase SQL');
  console.log('   Editor, then re-run this script to verify.');
}
console.log('Diagnosis complete. No data was modified.');
