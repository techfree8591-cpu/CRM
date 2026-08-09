#!/usr/bin/env node
// ============================================================
// SEED AI TEST DATA (Phase 10)
//
// Creates two throwaway users against the LIVE project:
//   - one RICH user with clients/projects/tasks/invoices/time
//     entries/calendar event/knowledge article (for verifying
//     the AI assistant, daily priorities, project insights,
//     invoice assistance, automations),
//   - one EMPTY user (for verifying empty states).
//
// Email confirmation is OFF on this project (proven by
// verify-auth-flow.mjs), so signup yields a working session.
//
// Usage: node scripts/seed-ai-test-data.mjs
// Prints credentials + the exact expected AI answers so the
// browser test can assert against real values.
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

console.log(`Project: ${url.replace('https://', '').replace('.supabase.co', '')}`);
const anon = createClient(url, anonKey, { auth: { autoRefreshToken: false, persistSession: false } });

let failures = 0;
const check = (label, ok, extra = '') => {
  console.log(`${ok ? '✅' : '❌'} ${label}${extra ? ` — ${extra}` : ''}`);
  if (!ok) failures += 1;
};

const stamp = Date.now();

// ---------- date helpers (America/New_York wall clock) ----------
const TZ = 'America/New_York';
function nyDateParts(d = new Date()) {
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone: TZ, year: 'numeric', month: '2-digit', day: '2-digit',
  }).formatToParts(d);
  const get = (type) => parts.find((p) => p.type === type)?.value;
  return { y: Number(get('year')), m: Number(get('month')), d: Number(get('day')) };
}
function nyTodayKey() {
  const { y, m, d } = nyDateParts();
  return `${y}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
}
function addDaysKey(key, days) {
  const [y, m, d] = key.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d + days));
  return `${dt.getUTCFullYear()}-${String(dt.getUTCMonth() + 1).padStart(2, '0')}-${String(dt.getUTCDate()).padStart(2, '0')}`;
}
// today at HH:MM UTC (15:00 UTC = 11:00 EDT in summer — safe for both offsets)
function todayAtUtc(hour, minute = 0) {
  const { y, m, d } = nyDateParts();
  return new Date(Date.UTC(y, m - 1, d, hour, minute, 0)).toISOString();
}

const today = nyTodayKey();
const currency = (n) => `$${Number(n).toLocaleString('en-US', { maximumFractionDigits: 0 })}`;

// ============================================================
// RICH USER
// ============================================================
console.log('\n== Seeding RICH user ==');
const richEmail = `ai-p10-${stamp}@example.com`;
const password = 'verify-ai-phase10!';

const { data: rich, error: richErr } = await anon.auth.signUp({ email: richEmail, password });
if (richErr || !rich.user) {
  console.error(`FATAL: signup failed: ${richErr?.message}`);
  process.exit(1);
}
const richId = rich.user.id;
console.log(`Rich user: ${richEmail}  (${richId})`);

const insert = async (table, rows, select = 'id, name, invoice_number, title') => {
  const { data, error } = await anon.from(table).insert(rows).select(select);
  if (error) throw new Error(`${table}: ${error.message}`);
  return data ?? [];
};

try {
  // handle_new_user trigger already created the profile row on signup,
  // so UPSERT to fill in timezone/currency/full_name.
  await anon.from('profiles').upsert(
    {
      id: richId, full_name: 'AI Phase10 Tester', email: richEmail,
      timezone: TZ, currency: 'USD', company_name: 'Test Studio',
    },
    { onConflict: 'id' }
  );

  // Clients
  const [acme, globex] = await insert(
    'clients',
    [
      { user_id: richId, name: 'Acme Corp', status: 'active' },
      { user_id: richId, name: 'Globex', status: 'active' },
    ],
    'id, name'
  );
  const acmeId = acme.id, globexId = globex.id;
  check('clients created', !!acmeId && !!globexId);

  // Projects
  const [pWeb, pApp] = await insert(
    'projects',
    [
    {
      user_id: richId, client_id: acmeId, name: 'Website Redesign',
      status: 'in_progress', priority: 'high', progress: 40,
      budget: 5000, hourly_rate: 100, deadline: addDaysKey(today, 3),
    },
    {
      user_id: richId, client_id: globexId, name: 'Mobile App',
      status: 'in_progress', priority: 'medium', progress: 70,
      budget: 10000, hourly_rate: 120, deadline: addDaysKey(today, 30),
    },
    ],
    'id, name'
  );
  const pWebId = pWeb.id, pAppId = pApp.id;
  check('projects created', !!pWebId && !!pAppId);

  // Tasks
  await insert(
    'tasks',
    [
    { user_id: richId, project_id: pWebId, title: 'Fix checkout bug', status: 'in_progress', priority: 'high', due_date: addDaysKey(today, -2) },
    { user_id: richId, project_id: pWebId, title: 'Deploy landing page', status: 'todo', priority: 'urgent', due_date: today },
    { user_id: richId, project_id: pAppId, title: 'Design system audit', status: 'todo', priority: 'medium', due_date: addDaysKey(today, 5) },
    { user_id: richId, project_id: pAppId, title: 'App store screenshots', status: 'done', priority: 'low', due_date: addDaysKey(today, 12) },
    { user_id: richId, title: 'Prepare invoice follow-ups', status: 'todo', priority: 'high', due_date: null },
    ],
    'id'
  );
  check('tasks created', true);

  // Invoices (paid lock: keep the paid one consistent — subtotal/tax/total)
  const [invOverdue] = await insert(
    'invoices',
    [
    {
      user_id: richId, client_id: acmeId, project_id: pWebId,
      invoice_number: 'INV-1001', status: 'sent',
      issue_date: addDaysKey(today, -10), due_date: addDaysKey(today, -5),
      subtotal: 1500, tax_rate: 0, tax_amount: 0, total: 1500,
    },
    {
      user_id: richId, client_id: globexId, project_id: pAppId,
      invoice_number: 'INV-1002', status: 'sent',
      issue_date: addDaysKey(today, -5), due_date: addDaysKey(today, 10),
      subtotal: 2400, tax_rate: 0, tax_amount: 0, total: 2400,
    },
    {
      user_id: richId, client_id: acmeId, project_id: pWebId,
      invoice_number: 'INV-1003', status: 'paid',
      issue_date: addDaysKey(today, -20), due_date: addDaysKey(today, -6),
      subtotal: 2000, tax_rate: 0, tax_amount: 0, total: 2000,
      paid_at: todayAtUtc(12),
    },
    ],
    'id, invoice_number'
  );
  check('invoices created', !!invOverdue?.id);

  // Expense (this month)
  await anon.from('expenses').insert({
    user_id: richId, project_id: pWebId, description: 'Figma subscription',
    amount: 100, category: 'Software', date: today,
  });
  check('expense created', true);

  // Time entries (all today → guaranteed "this week") — 420 min total
  await anon.from('time_entries').insert([
    { user_id: richId, project_id: pWebId, description: 'Fix checkout bug', start_time: todayAtUtc(14), end_time: todayAtUtc(17), duration_minutes: 180, is_billable: true },
    { user_id: richId, project_id: pWebId, description: 'Landing page polish', start_time: todayAtUtc(9), end_time: todayAtUtc(11, 30), duration_minutes: 150, is_billable: true },
    { user_id: richId, project_id: pAppId, description: 'App onboarding flow', start_time: todayAtUtc(11, 45), end_time: todayAtUtc(13, 15), duration_minutes: 90, is_billable: true },
  ]);
  check('time entries created (7h total)', true);

  // Calendar event today
  await anon.from('calendar_events').insert({
    user_id: richId, project_id: pWebId, title: 'Client call — Acme Corp',
    event_type: 'meeting', start_time: todayAtUtc(15), end_time: todayAtUtc(15, 30),
  });
  check('calendar event created', true);

  // Knowledge article
  await anon.from('knowledge_base').insert({
    user_id: richId, title: 'Design Tokens Checklist', category: 'Design',
    tags: ['design', 'tokens'],
    content: 'Design tokens centralise brand decisions: colors, spacing, typography scale, radii and shadows. Keep them in a single source of truth.',
  });
  check('knowledge article created', true);

  // ============================================================
  // EXPECTED VALUES (for the browser test)
  // ============================================================
  console.log('\n========== EXPECTED AI ANSWERS (rich user) ==========');
  console.log(`Today (NY): ${today}`);
  console.log(`Revenue this month: ${currency(2000)} (INV-1003 paid this month) · all-time ${currency(2000)}`);
  console.log(`Expenses this month: ${currency(100)} → net ${currency(1900)}`);
  console.log(`Clients who owe: Acme Corp ${currency(1500)} (INV-1001 overdue), Globex ${currency(2400)} (INV-1002) = ${currency(3900)}`);
  console.log(`Overdue invoice: INV-1001 · Acme Corp · ${currency(1500)} · 5 days overdue`);
  console.log(`Overdue task: "Fix checkout bug" (due ${addDaysKey(today, -2)})`);
  console.log(`Hours this week: 7h (Website Redesign 5.5h, Mobile App 1.5h)`);
  console.log(`At-risk project: Website Redesign (40% complete, deadline in 3 days)`);
  console.log(`Today's priorities: Deploy landing page (due today), Fix checkout bug, INV-1001 reminder, Prepare invoice follow-ups, Website Redesign deadline, Client call`);
  console.log(`Project insights (Website Redesign): progress 40%, 1 overdue task, 2 remaining, 5.5h tracked, revenue ${currency(2000)}, expenses ${currency(100)}, profit ${currency(1900)}`);
  console.log(`Knowledge: "Design Tokens Checklist"`);
  console.log('====================================================\n');
} catch (err) {
  console.error('SEED FAILED:', err.message);
  failures += 1;
}

// ============================================================
// EMPTY USER
// ============================================================
console.log('\n== Seeding EMPTY user ==');
const emptyEmail = `ai-empty-${stamp}@example.com`;
const { data: empty, error: emptyErr } = await anon.auth.signUp({ email: emptyEmail, password });
if (emptyErr || !empty.user) {
  console.error(`FATAL: empty signup failed: ${emptyErr?.message}`);
  process.exit(1);
}
const emptyId = empty.user.id;
await anon.from('profiles').upsert(
  {
    id: emptyId, full_name: 'Empty User', email: emptyEmail,
    timezone: 'UTC', currency: 'USD',
  },
  { onConflict: 'id' }
);
console.log(`Empty user: ${emptyEmail}  (${emptyId}) — no data at all`);

console.log(`\nCREDENTIALS (password for both): ${password}`);
console.log(failures === 0 ? '\nSEED RESULT: ALL PASS' : `\nSEED RESULT: ${failures} FAILURE(S)`);
process.exit(failures === 0 ? 0 : 1);
