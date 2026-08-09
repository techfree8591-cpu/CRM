#!/usr/bin/env node
// ============================================================
// VERIFY AI IN THE BROWSER (Phase 10)
//
// Drives the real UI in headless Chrome (system install) against
// the LIVE dev server, covering the Phase 10 validation list:
//   dashboard AI Insights widget, assistant finance/task/project
//   questions, daily priorities, project insights, invoice
//   assistance, knowledge, empty states, console cleanliness and
//   secret leakage (real service-role key value must never reach
//   the browser).
//
// Requires: playwright-core (dev) + system Chrome.
// Usage: node scripts/verify-ai-browser.mjs
// ============================================================
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright-core';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const envPath = path.join(__dirname, '..', '.env.local');
const env = {};
for (const line of fs.readFileSync(envPath, 'utf8').split('\n')) {
  const t = line.trim();
  if (!t || t.startsWith('#')) continue;
  const i = t.indexOf('=');
  env[t.slice(0, i).trim()] = t.slice(i + 1).trim().replace(/^["']|["']$/g, '');
}

const BASE = 'http://localhost:3000';
// The Phase 10 built-in test accounts were removed during pre-production
// cleanup — supply live accounts via env instead.
const RICH = { email: process.env.AI_RICH_EMAIL, password: process.env.AI_TEST_PASSWORD ?? 'verify-ai-phase10!' };
const EMPTY = { email: process.env.AI_EMPTY_EMAIL, password: process.env.AI_TEST_PASSWORD ?? 'verify-ai-phase10!' };
if (!RICH.email || !EMPTY.email) {
  console.error('ERROR: set AI_RICH_EMAIL and AI_EMPTY_EMAIL to run this suite — built-in Phase 10 test accounts were removed.');
  process.exit(1);
}

let failures = 0;
const report = (label, ok, extra = '') => {
  console.log(`${ok ? '✅' : '❌'} ${label}${extra ? ` — ${extra}` : ''}`);
  if (!ok) failures += 1;
};
const quote = (s) => (s ?? '').replace(/\s+/g, ' ').trim().slice(0, 240);
const bodyText = (page) => page.evaluate(() => document.body.innerText);

/** Poll until the page text contains `needle` (case-insensitive). */
async function waitForText(page, needle, timeout = 15000) {
  const start = Date.now();
  while (Date.now() - start < timeout) {
    if ((await bodyText(page)).toLowerCase().includes(needle.toLowerCase())) return true;
    await page.waitForTimeout(400);
  }
  return false;
}

/** Last assistant answer bubble text (paragraphs with whitespace-pre-wrap). */
async function lastAnswer(page) {
  return page.evaluate(() => {
    const ps = [...document.querySelectorAll('p.whitespace-pre-wrap')];
    return ps.length ? (ps[ps.length - 1].textContent ?? '') : '';
  });
}

async function login(page, creds) {
  await page.goto(`${BASE}/login`, { waitUntil: 'networkidle' });
  await page.fill('#email', creds.email);
  await page.fill('#password', creds.password);
  await page.click('button[type="submit"]');
  await page.waitForURL('**/dashboard', { timeout: 20000 }).catch(() => {});
  return page.url().includes('/dashboard');
}

async function openAssistant(page) {
  await page.click('button[aria-label="Open AI assistant"]').catch(() => {});
  await page.waitForTimeout(800);
  return page.locator('text=Business Assistant').first().isVisible().catch(() => false);
}

const consoleErrors = [];
function watch(page) {
  page.on('console', (m) => { if (m.type() === 'error') consoleErrors.push(`[console] ${m.text()}`); });
  page.on('pageerror', (e) => consoleErrors.push(`[pageerror] ${e.message}`));
}

let browser;
try {
  browser = await chromium.launch({ channel: 'chrome', headless: true });

  // ============ RICH USER ============
  console.log('--- RICH USER ---');
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  const page = await ctx.newPage();
  watch(page);

  report('login (rich user)', await login(page, RICH));

  // ---- Dashboard AI Insights widget ----
  report('widget: "AI Insights" card', await waitForText(page, 'AI Insights'));
  report('widget: today\'s priorities', await waitForText(page, "Today's priorities") && (await bodyText(page)).includes('Deploy landing page'));
  const dashText = await bodyText(page);
  report('widget: needs attention badges', dashText.includes('1 overdue invoice') && dashText.includes('1 overdue task') && dashText.includes('at-risk project'), quote(dashText));
  report('widget: suggested action', await waitForText(page, 'Suggested action'), '');

  await page.getByRole('button', { name: /run checks/i }).click().catch(() => {});
  report('widget: "Run checks" summary', await waitForText(page, 'Found 4 items needing attention'));

  // ---- Assistant questions ----
  report('assistant panel opens', await openAssistant(page));
  const questions = [
    ['How much did I earn this month?', '$2,000', 'earnings this month'],
    ['Which clients owe me money?', 'Acme Corp', 'clients who owe'],
    ['What tasks are overdue?', 'Fix checkout bug', 'overdue tasks'],
    ['What projects are behind schedule?', 'Website Redesign', 'projects behind'],
    ['Which invoices are overdue?', 'INV-1001', 'overdue invoices'],
    ['How many hours did I track this week?', '7h', 'hours this week'],
    ['What should I work on today?', 'Deploy landing page', 'daily priorities'],
    ['Do I have anything about design tokens?', 'Design Tokens Checklist', 'knowledge answer'],
  ];
  for (const [q, needle, label] of questions) {
    const input = page.locator('input[placeholder*="Ask about your business"]');
    await input.fill(q);
    await input.press('Enter');
    await page.waitForFunction(
      () => !document.body.innerText.includes('Thinking…'),
      { timeout: 20000 }
    ).catch(() => {});
    const answer = await lastAnswer(page);
    report(`assistant: ${label}`, answer.includes(needle), quote(answer));
  }

  // ---- Project insights ----
  await page.goto(`${BASE}/projects`, { waitUntil: 'networkidle' });
  await page.waitForTimeout(1500);
  await page.getByText('Website Redesign', { exact: true }).first().click().catch(async () => {
    await page.locator('text=Website Redesign').first().click().catch(() => {});
  });
  await page.waitForTimeout(1500);
  await page.getByRole('tab', { name: /insight/i }).click().catch(async () => {
    await page.locator('text=Insights').first().click().catch(() => {});
  });
  const projTextOk = await waitForText(page, 'What the data says');
  const projText = await bodyText(page);
  report('project insights: tab renders', projTextOk, '');
  report('project insights: progress 40%', projText.includes('40%'), '');
  report('project insights: 1 overdue task', projText.includes('1 overdue'), '');
  report('project insights: tracked 5.5h', /5\.5\s?h/.test(projText), '');
  report('project insights: revenue $2,000 / profit $1,900', projText.includes('$2,000') && projText.includes('$1,900'), quote(projText));

  // ---- Invoice assistance ----
  await page.goto(`${BASE}/finance`, { waitUntil: 'networkidle' });
  await page.waitForTimeout(1500);
  await page.getByText('INV-1001', { exact: false }).first().click().catch(async () => {
    await page.locator('text=INV-1001').first().click().catch(() => {});
  });
  const invTextOk = await waitForText(page, 'Payment reminder draft');
  const invText = await bodyText(page);
  report('invoice assistant: panel renders', invTextOk, '');
  report('invoice assistant: labelled', await waitForText(page, 'Invoice Assistant'), '');
  report('invoice assistant: 5 days overdue', /5 day.*overdue|overdue.*5 day/.test(invText), quote(invText));
  report('invoice assistant: reminder draft with $1,500', invText.includes('$1,500'), '');
  report('invoice assistant: no auto-send note', invText.includes('Nothing is sent automatically'), '');

  // ============ EMPTY USER ============
  console.log('\n--- EMPTY USER ---');
  const ctx2 = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  const page2 = await ctx2.newPage();
  watch(page2);
  report('login (empty user)', await login(page2, EMPTY));
  report('empty state: widget shows "Nothing demanding attention"', await waitForText(page2, 'Nothing demanding attention'));

  await openAssistant(page2);
  let input2 = page2.locator('input[placeholder*="Ask about your business"]');
  await input2.fill('Which clients owe me money?');
  await input2.press('Enter');
  await page2.waitForFunction(() => !document.body.innerText.includes('Thinking…'), { timeout: 20000 }).catch(() => {});
  let answer2 = await lastAnswer(page2);
  report('empty state: no clients owe money (no invented amounts)', /no clients?/i.test(answer2) && !/\$/.test(answer2), quote(answer2));

  input2 = page2.locator('input[placeholder*="Ask about your business"]');
  await input2.fill('How much did I earn this month?');
  await input2.press('Enter');
  await page2.waitForFunction(() => !document.body.innerText.includes('Thinking…'), { timeout: 20000 }).catch(() => {});
  answer2 = await lastAnswer(page2);
  report('empty state: earnings $0 (no invented numbers)', /\$0/.test(answer2), quote(answer2));

  // ============ SAFETY / CONSOLE ============
  console.log('\n--- SAFETY / CONSOLE ---');
  report('no console/page errors', consoleErrors.length === 0, consoleErrors.slice(0, 3).join(' | '));

  const serviceRole = env.SUPABASE_SERVICE_ROLE_KEY ?? null;
  const aiKey = env.AI_API_KEY ?? null;
  let leaked = [];
  const scan = async (p) => {
    p.on('response', async (res) => {
      try {
        const ct = res.headers()['content-type'] ?? '';
        if (ct.includes('javascript') || res.url().includes('.js')) {
          const body = await res.text().catch(() => '');
          if ((serviceRole && body.includes(serviceRole)) ||
              (aiKey && body.includes(aiKey)) ||
              /sk-[A-Za-z0-9]{20,}/.test(body)) {
            leaked.push(res.url());
          }
        }
      } catch { /* ignore */ }
    });
  };
  await scan(page2);
  await page2.goto(`${BASE}/dashboard`, { waitUntil: 'networkidle' });
  await page2.waitForTimeout(3000);
  report('no secret keys in client bundles', leaked.length === 0, leaked.join(', '));
  console.log(`   (checked ${serviceRole ? 'real service-role key' : '(no service-role key set)'}${aiKey ? ' + AI_API_KEY' : ''} across JS bundles)`);
} catch (err) {
  console.error('SCRIPT ERROR:', err.message);
  failures += 1;
} finally {
  await browser?.close().catch(() => {});
}

console.log(failures === 0 ? '\nBROWSER RESULT: ALL PASS' : `\nBROWSER RESULT: ${failures} FAILURE(S)`);
process.exit(failures === 0 ? 0 : 1);
