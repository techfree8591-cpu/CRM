// End-to-end auth/profile flow verification against the LIVE Supabase project.
// Uses only NEXT_PUBLIC_SUPABASE_URL + NEXT_PUBLIC_SUPABASE_ANON_KEY from .env.local.
// Creates throwaway test users; deletes nothing. Run: node scripts/verify-auth-flow.mjs
import { readFileSync } from 'node:fs';

const env = readFileSync('.env.local', 'utf8');
const URL = env.match(/^NEXT_PUBLIC_SUPABASE_URL=(.+)$/m)?.[1]?.trim();
const ANON = env.match(/^NEXT_PUBLIC_SUPABASE_ANON_KEY=(.+)$/m)?.[1]?.trim();
if (!URL || !ANON) {
  console.error('Missing Supabase env vars in .env.local');
  process.exit(1);
}

const headers = (token) => ({
  apikey: ANON,
  Authorization: `Bearer ${token || ANON}`,
  'Content-Type': 'application/json',
});

const pass = (label, ok, extra = '') =>
  console.log(`${ok ? '✅' : '❌'} ${label}${extra ? ` — ${extra}` : ''}`);

const results = [];
const record = (label, ok, extra) => {
  results.push(ok);
  pass(label, ok, extra);
};

// 1) Sign up a fresh user (email confirmation is OFF on this project)
const email = `flow-${Date.now()}@example.com`;
const password = 'FlowTest#2026';
const signupRes = await fetch(`${URL}/auth/v1/signup`, {
  method: 'POST',
  headers: headers(),
  body: JSON.stringify({ email, password }),
});
const signup = await signupRes.json();
const uid = signup.user?.id || signup.id; // Supabase nests the user object
record('1. signup succeeds', signupRes.ok && !!uid, `user ${uid}`);
const token1 = signup.access_token;
if (!token1) {
  console.error('\nNo access_token returned — email confirmation may be ON. Cannot continue automated flow.');
  process.exit(1);
}

// 2) Auto-created profile (trigger) must exist and be readable (SELECT policy)
await new Promise((r) => setTimeout(r, 1500)); // allow trigger + cache
const profRes1 = await fetch(`${URL}/rest/v1/profiles?select=*&id=eq.${uid}`, { headers: headers(token1) });
const prof1 = await profRes1.json();
record(
  '2. profile auto-created by trigger + SELECT policy works',
  profRes1.ok && Array.isArray(prof1) && prof1.length === 1,
  `${prof1.length ?? 0} profile row(s)`
);

// 3) Update the profile (UPDATE policy) — full_name is what onboarding saves
const updateRes = await fetch(`${URL}/rest/v1/profiles?id=eq.${uid}`, {
  method: 'PATCH',
  headers: headers(token1),
  body: JSON.stringify({ full_name: 'Flow Test User', company_name: 'Acme', timezone: 'UTC', currency: 'USD' }),
});
record('3. profile update (UPDATE policy)', updateRes.ok, `HTTP ${updateRes.status}`);

// 4) Refresh / re-read — profile persists with saved data
const profRes2 = await fetch(`${URL}/rest/v1/profiles?select=*&id=eq.${uid}`, { headers: headers(token1) });
const prof2 = await profRes2.json();
record(
  '4. profile persists after refresh',
  profRes2.ok && prof2?.[0]?.full_name === 'Flow Test User',
  `full_name=${prof2?.[0]?.full_name}`
);

// 5) Logout (discard session) then login again
const loginRes = await fetch(`${URL}/auth/v1/token?grant_type=password`, {
  method: 'POST',
  headers: headers(),
  body: JSON.stringify({ email, password }),
});
const login = await loginRes.json();
const token2 = login.access_token;
record('5. login again works', loginRes.ok && !!token2);

// 6) Same profile remains after re-login
const profRes3 = await fetch(`${URL}/rest/v1/profiles?select=*&id=eq.${uid}`, { headers: headers(token2) });
const prof3 = await profRes3.json();
record(
  '6. same profile remains after re-login',
  profRes3.ok && prof3?.[0]?.full_name === 'Flow Test User' && prof3?.[0]?.id === uid
);

// 7) Exactly ONE profile row for this user
record('7. exactly one profile row', prof3.length === 1, `${prof3.length} row(s)`);

// 8) RLS isolation: a second user must NOT see the first user's profile
const email2 = `other-${Date.now()}@example.com`;
const signup2 = await (
  await fetch(`${URL}/auth/v1/signup`, {
    method: 'POST',
    headers: headers(),
    body: JSON.stringify({ email: email2, password }),
  })
).json();
const uid2 = signup2.user?.id || signup2.id;
const profOther = await (
  await fetch(`${URL}/rest/v1/profiles?select=id&id=eq.${uid}`, { headers: headers(signup2.access_token) })
).json();
record('8. RLS isolation (other user cannot read this profile)', Array.isArray(profOther) && profOther.length === 0);

console.log(`\nTest user 1: ${email}  (id ${uid})`);
console.log(`Test user 2: ${email2} (id ${uid2})`);
console.log(results.every(Boolean) ? '\nFLOW RESULT: ALL PASS' : '\nFLOW RESULT: FAILURES PRESENT');
process.exit(results.every(Boolean) ? 0 : 1);
