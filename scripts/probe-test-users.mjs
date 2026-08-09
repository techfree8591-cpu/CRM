#!/usr/bin/env node
// ============================================================
// ONE-SHOT: probe which known test users still exist in Auth.
// Signing in with the CORRECT known password is definitive:
//   success  -> the account still exists
//   failure  -> the account no longer exists (or password changed)
// Read-only. No data is fetched or modified.
// Usage: node scripts/probe-test-users.mjs
// ============================================================
import { createClient } from '@supabase/supabase-js';
import { readFileSync } from 'node:fs';

const env = {};
for (const line of readFileSync('.env.local', 'utf8').split('\n')) {
  const t = line.trim();
  if (!t || t.startsWith('#')) continue;
  const i = t.indexOf('=');
  env[t.slice(0, i).trim()] = t.slice(i + 1).trim();
}

const sb = createClient(env.NEXT_PUBLIC_SUPABASE_URL, env.NEXT_PUBLIC_SUPABASE_ANON_KEY, {
  auth: { autoRefreshToken: false, persistSession: false },
});

const CASES = [
  ['ai-p10-1786261860709@example.com', 'verify-ai-phase10!', 'EXPECTED: EXISTS (preserved locked test data)'],
  ['ai-empty-1786261860709@example.com', 'verify-ai-phase10!', 'EXPECTED: DELETED'],
];

let failures = 0;
for (const [email, password, note] of CASES) {
  const r = await sb.auth.signInWithPassword({ email, password });
  if (r.error) {
    console.log(`NOT-FOUND ${email}  [${note}]  -> ${r.error.message}`);
    if (note.includes('EXISTS')) failures += 1;
  } else {
    console.log(`EXISTS    ${email}  [${note}]  uid=${r.data.user.id.slice(0, 8)}`);
    if (note.includes('DELETED')) failures += 1;
  }
}
console.log(failures === 0 ? '\nPROBE RESULT: ALL EXPECTED' : `\nPROBE RESULT: ${failures} UNEXPECTED`);
process.exit(failures === 0 ? 0 : 1);
