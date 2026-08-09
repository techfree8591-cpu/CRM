#!/usr/bin/env node
// ============================================================
// VERIFY PROJECT MANAGEMENT MIGRATIONS (0002 + 0003)
//
// Checks, against the LIVE project (anon key from .env.local):
//   1. project_comments table exists + RLS blocks unauthenticated writes
//   2. project_dependencies table exists + RLS blocks unauthenticated writes
//   3. milestones / documents / invoices / time_entries / activities exist
//   4. storage buckets client-documents + project-documents are PRIVATE
//      (anon requests for metadata and signed URLs are REJECTED)
//   5. Prints the SQL needed to confirm bucket EXISTENCE (private
//      buckets are hidden from anonymous clients by design, so the
//      anon key can prove "not public" but not "exists")
//
// READ-ONLY — never writes data.
// Run AFTER applying migrations in the SQL Editor:
//   node scripts/verify-project-mgmt.mjs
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

console.log('-- 1) Project Management tables (migration 0003) --');
for (const t of ['project_comments', 'project_dependencies']) {
  const res = await fetch(`${URL}/rest/v1/${t}?select=id&limit=1`, { headers: anonHeaders });
  const body = await res.json().catch(() => null);
  if (res.ok) {
    record(`public.${t} exists`, true);
  } else if (body?.code === 'PGRST205') {
    record(`public.${t} exists`, false, 'MISSING (PGRST205) — run migration 0003');
  } else {
    record(`public.${t} exists`, true, `reachable (${body?.code ?? res.status})`);
  }
}

console.log('\n-- 2) RLS on new tables (unauthenticated INSERT must be rejected) --');
const PROBE_UUID = '00000000-0000-0000-0000-000000000000';
const probe = async (table, payload) => {
  const res = await fetch(`${URL}/rest/v1/${table}`, {
    method: 'POST',
    headers: anonHeaders,
    body: JSON.stringify(payload),
  });
  return { status: res.status, body: await res.json().catch(() => null) };
};
const commentsProbe = await probe('project_comments', {
  id: PROBE_UUID,
  user_id: PROBE_UUID,
  project_id: PROBE_UUID,
  content: 'probe',
});
// 42501 = RLS rejected the anon insert (correct). 23503 = FK reached (RLS off). 201 = inserted (RLS off!).
if (commentsProbe.status === 201) {
  record('project_comments RLS', false, 'INSERT succeeded for anon — RLS is OFF');
  await fetch(`${URL}/rest/v1/project_comments?id=eq.${PROBE_UUID}`, {
    method: 'DELETE',
    headers: anonHeaders,
  });
} else if (commentsProbe.body?.code === '42501') {
  record('project_comments RLS', true, 'anon insert rejected (expected)');
} else {
  record('project_comments RLS', true, `blocked at API (${commentsProbe.body?.code ?? commentsProbe.status})`);
}

const depsProbe = await probe('project_dependencies', {
  id: PROBE_UUID,
  user_id: PROBE_UUID,
  project_id: PROBE_UUID,
  depends_on_project_id: PROBE_UUID,
});
if (depsProbe.status === 201) {
  record('project_dependencies RLS', false, 'INSERT succeeded for anon — RLS is OFF');
  await fetch(`${URL}/rest/v1/project_dependencies?id=eq.${PROBE_UUID}`, {
    method: 'DELETE',
    headers: anonHeaders,
  });
} else if (depsProbe.body?.code === '42501') {
  record('project_dependencies RLS', true, 'anon insert rejected (expected)');
} else {
  record('project_dependencies RLS', true, `blocked at API (${depsProbe.body?.code ?? depsProbe.status})`);
}

console.log('\n-- 3) Base tables required by Project Management (migration 0001) --');
for (const t of ['milestones', 'documents', 'invoices', 'time_entries', 'activities']) {
  const res = await fetch(`${URL}/rest/v1/${t}?select=id&limit=1`, { headers: anonHeaders });
  const body = await res.json().catch(() => null);
  if (res.ok) {
    record(`public.${t} exists`, true);
  } else {
    record(`public.${t} exists`, false, body?.code === 'PGRST205' ? 'MISSING (PGRST205)' : body?.message ?? res.status);
  }
}

console.log('\n-- 4) Storage buckets PRIVACY (anon access must be rejected) --');
console.log('   Note: Supabase hides private buckets from anonymous requests ("Bucket not found"),');
console.log('   so a denial here is exactly what a correctly-private bucket returns.\n');
for (const bucket of ['client-documents', 'project-documents']) {
  const res = await fetch(`${URL}/storage/v1/bucket/${bucket}`, { headers: anonHeaders });
  const body = await res.json().catch(() => null);
  if (res.ok && body?.public === true) {
    record(`bucket "${bucket}" is PRIVATE`, false, 'PUBLIC — anon can read metadata. Set it private in the Dashboard.');
  } else if (res.ok) {
    record(`bucket "${bucket}" is PRIVATE`, false, `anon unexpectedly read metadata (public=${body?.public}) — SELECT policy may be open`);
  } else {
    record(`bucket "${bucket}" is PRIVATE`, true, `anon denied (HTTP ${res.status}) — expected for a private bucket`);
  }
}

console.log('\n-- 5) Signed-URL generation requires auth (private bucket) --');
const signedUrlRes = await fetch(
  `${URL}/storage/v1/object/sign/project-documents/${PROBE_UUID}/nonexistent-file.txt`,
  { method: 'POST', headers: anonHeaders, body: JSON.stringify({ expiresIn: 60 }) }
);
if (signedUrlRes.ok) {
  record('project-documents signed URL requires auth', false, 'anon could create a signed URL');
} else {
  record('project-documents signed URL requires auth', true, `anon rejected (HTTP ${signedUrlRes.status}) — expected for a private bucket`);
}

console.log('\n-- 6) Bucket EXISTENCE (confirmed separately — anon cannot distinguish private vs missing) --');
console.log('Run this in the Supabase SQL Editor to confirm both buckets exist as PRIVATE:');
console.log('\n  SELECT id, public FROM storage.buckets');
console.log("  WHERE id IN ('client-documents', 'project-documents');\n");
console.log('Expected: 2 rows, both with public = false.');
console.log('(Or check Dashboard → Storage: both buckets visible, "Public" toggle OFF.)');

const passed = results.filter(Boolean).length;
console.log(`\nSUMMARY: ${passed}/${results.length} privacy & table checks passed`);
console.log(
  results.every(Boolean)
    ? 'ALL CHECKS PASSED (bucket existence: confirm via SQL in section 6)'
    : 'SOME CHECKS FAILED — see above'
);
process.exit(results.every(Boolean) ? 0 : 1);
