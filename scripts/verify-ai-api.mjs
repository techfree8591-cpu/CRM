#!/usr/bin/env node
// ============================================================
// VERIFY AI API (Phase 10)
//
// End-to-end check of /api/ai/assistant + /api/ai/automations
// against the LIVE dev server (localhost:3000), using the
// seeded test user from scripts/seed-ai-test-data.mjs.
//
// Signs in via Supabase password grant, builds the @supabase/ssr
// session cookie, and asserts the deterministic answers match the
// REAL seeded values. Also checks auth (401) and validation (400).
//
// Usage: node scripts/verify-ai-api.mjs <richEmail>
// ============================================================
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const envPath = path.join(__dirname, '..', '.env.local');
const email = process.argv[2];
const password = process.argv[3] ?? 'verify-ai-phase10!';

if (!email) {
  console.error('Usage: node scripts/verify-ai-api.mjs <rich-email>');
  process.exit(1);
}

const env = {};
for (const line of fs.readFileSync(envPath, 'utf8').split('\n')) {
  const t = line.trim();
  if (!t || t.startsWith('#')) continue;
  const eq = t.indexOf('=');
  if (eq === -1) continue;
  env[t.slice(0, eq).trim()] = t.slice(eq + 1).trim().replace(/^["']|["']$/g, '');
}
const url = env.NEXT_PUBLIC_SUPABASE_URL;
const anonKey = env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
const ref = url.replace('https://', '').replace('.supabase.co', '');

let failures = 0;
const check = (label, ok, extra = '') => {
  console.log(`${ok ? '✅' : '❌'} ${label}${extra ? ` — ${extra}` : ''}`);
  if (!ok) failures += 1;
};

// ---- sign in ----
const tokenRes = await fetch(`${url}/auth/v1/token?grant_type=password`, {
  method: 'POST',
  headers: { apikey: anonKey, 'Content-Type': 'application/json' },
  body: JSON.stringify({ email, password }),
});
const tokenBody = await tokenRes.json().catch(() => null);
if (!tokenRes.ok || !tokenBody?.access_token) {
  console.error(`FATAL: sign-in failed: ${tokenBody?.error_description ?? tokenBody?.msg ?? tokenRes.status}`);
  process.exit(1);
}
const session = {
  access_token: tokenBody.access_token,
  refresh_token: tokenBody.refresh_token,
  expires_in: tokenBody.expires_in,
  expires_at: Math.floor(Date.now() / 1000) + tokenBody.expires_in,
  token_type: 'bearer',
  user: tokenBody.user,
};
const cookie = `sb-${ref}-auth-token=base64-${Buffer.from(JSON.stringify(session)).toString('base64url')}`;
console.log(`Signed in as ${tokenBody.user?.email}\n`);

const BASE = 'http://localhost:3000';
const ask = async (question) => {
  const res = await fetch(`${BASE}/api/ai/assistant`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Cookie: cookie },
    body: JSON.stringify({ question }),
  });
  return { status: res.status, body: await res.json().catch(() => null) };
};
const contains = (hay, needle) => (hay ?? '').includes(needle);

// ---- factual finance ----
console.log('-- Assistant answers (vs seeded data) --');
let r = await ask('How much did I earn this month?');
check('earnings this month → $2,000 / net $1,900', r.status === 200 && contains(r.body?.answer, '$2,000') && contains(r.body?.answer, '$1,900'), `${r.status} ${r.body?.answer ?? ''}`.slice(0, 120));

r = await ask('Which clients owe me money?');
check('clients who owe → Acme + Globex = $3,900', r.status === 200 && contains(r.body?.answer, 'Acme Corp') && contains(r.body?.answer, 'Globex') && contains(r.body?.answer, '$3,900'), `${r.status}`);

r = await ask('Which invoices are overdue?');
check('overdue invoices → INV-1001, 5d, $1,500', r.status === 200 && contains(r.body?.answer, 'INV-1001') && contains(r.body?.answer, '5d'), `${r.status} ${r.body?.answer ?? ''}`.slice(0, 120));

r = await ask('What tasks are overdue?');
check('overdue tasks → Fix checkout bug', r.status === 200 && contains(r.body?.answer, 'Fix checkout bug'), `${r.status}`);

r = await ask('How many hours did I track this week?');
check('hours this week → 7h', r.status === 200 && contains(r.body?.answer, '7h'), `${r.status} ${r.body?.answer ?? ''}`.slice(0, 80));

r = await ask('What projects are behind schedule?');
check('projects behind → Website Redesign', r.status === 200 && contains(r.body?.answer, 'Website Redesign'), `${r.status}`);

r = await ask('What should I work on today?');
check('daily priorities → Deploy landing page + Fix checkout bug', r.status === 200 && contains(r.body?.answer, 'Deploy landing page') && contains(r.body?.answer, 'Fix checkout bug'), `${r.status}`);

r = await ask('Do I have anything about design tokens?');
check('knowledge → Design Tokens Checklist', r.status === 200 && contains(r.body?.answer, 'Design Tokens Checklist'), `${r.status} ${r.body?.answer ?? ''}`.slice(0, 120));

r = await ask('How profitable is Website Redesign?');
check('profitability → Website Redesign has financial data', r.status === 200 && contains(r.body?.answer, 'Website Redesign'), `${r.status}`);

r = await ask('Give me a business overview');
check('business overview → 200', r.status === 200 && r.body?.answer?.length > 40, `${r.status}`);

// ---- automations ----
console.log('\n-- Automation engine --');
const autoRes = await fetch(`${BASE}/api/ai/automations`, {
  method: 'POST',
  headers: { Cookie: cookie },
});
const autoBody = await autoRes.json().catch(() => null);
check('automations → 200', autoRes.status === 200, String(autoRes.status));
check('automations detect overdue invoice', contains(autoBody?.summary, '1 overdue invoice'), autoBody?.summary ?? '');
check('automations detect overdue task', contains(autoBody?.summary, '1 overdue task'), '');
check('automations detect at-risk project', contains(autoBody?.summary, 'at-risk project'), '');
check('automations return structured items', Array.isArray(autoBody?.overdue_invoices) && autoBody.overdue_invoices.length === 1, '');

// ---- safety / validation ----
console.log('\n-- Safety & validation --');
const noAuth = await fetch(`${BASE}/api/ai/assistant`, {
  method: 'POST',
  headers: { 'Content-Type': 'application/json' },
  body: JSON.stringify({ question: 'How much did I earn this month?' }),
});
check('unauthenticated → 401', noAuth.status === 401, String(noAuth.status));

const badBody = await fetch(`${BASE}/api/ai/assistant`, {
  method: 'POST',
  headers: { 'Content-Type': 'application/json', Cookie: cookie },
  body: JSON.stringify({}),
});
check('invalid request body → 400', badBody.status === 400, String(badBody.status));

const tooLong = await fetch(`${BASE}/api/ai/assistant`, {
  method: 'POST',
  headers: { 'Content-Type': 'application/json', Cookie: cookie },
  body: JSON.stringify({ question: 'x'.repeat(2000) }),
});
check('oversized question → 400', tooLong.status === 400, String(tooLong.status));

console.log(failures === 0 ? '\nAI API RESULT: ALL PASS' : `\nAI API RESULT: ${failures} FAILURE(S)`);
process.exit(failures === 0 ? 0 : 1);
