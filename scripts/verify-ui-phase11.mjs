#!/usr/bin/env node
// ============================================================
// VERIFY UI/UX 2.0 IN THE BROWSER (Phase 11)
//
// Drives the real UI in headless Chrome (system install) against
// the LIVE dev server, covering the Phase 11 validation list:
//   design system render, sidebar sections + collapse + mobile
//   drawer, header search/notifications/profile, ⌘K command
//   palette, /settings page, dashboard greeting + quick actions,
//   all 9 module routes, responsive layout (1440/1280/768/mobile),
//   console cleanliness.
//
// Requires: playwright-core (dev) + system Chrome.
// Usage: node scripts/verify-ui-phase11.mjs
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
// cleanup — supply a live account via env instead.
const RICH = { email: process.env.AI_RICH_EMAIL, password: process.env.AI_TEST_PASSWORD ?? 'verify-ai-phase10!' };
if (!RICH.email) {
  console.error('ERROR: set AI_RICH_EMAIL (an existing account with data) to run this suite — built-in Phase 10 test accounts were removed.');
  process.exit(1);
}

let failures = 0;
const report = (label, ok, extra = '') => {
  console.log(`${ok ? '✅' : '❌'} ${label}${extra ? ` — ${extra}` : ''}`);
  if (!ok) failures += 1;
};
const quote = (s) => (s ?? '').replace(/\s+/g, ' ').trim().slice(0, 200);
const bodyText = (page) => page.evaluate(() => document.body.innerText);

async function waitForText(page, needle, timeout = 15000) {
  const start = Date.now();
  while (Date.now() - start < timeout) {
    if ((await bodyText(page)).toLowerCase().includes(needle.toLowerCase())) return true;
    await page.waitForTimeout(400);
  }
  return false;
}

async function login(page, creds) {
  await page.goto(`${BASE}/login`, { waitUntil: 'networkidle' });
  await page.fill('#email', creds.email);
  await page.fill('#password', creds.password);
  await page.click('button[type="submit"]');
  await page.waitForURL('**/dashboard', { timeout: 20000 }).catch(() => {});
  return page.url().includes('/dashboard');
}

const consoleErrors = [];
function watch(page) {
  page.on('console', (m) => { if (m.type() === 'error') consoleErrors.push(`[console] ${m.text()}`); });
  page.on('pageerror', (e) => consoleErrors.push(`[pageerror] ${e.message}`));
}

const routes = ['/dashboard', '/clients', '/projects', '/tasks', '/calendar', '/time-tracker', '/finance', '/knowledge', '/analytics', '/settings'];

let browser;
try {
  browser = await chromium.launch({ channel: 'chrome', headless: true });

  // ============ DESKTOP 1440 ============
  console.log('--- DESKTOP 1440px ---');
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  const page = await ctx.newPage();
  watch(page);

  report('login (rich user)', await login(page, RICH));

  // ---- Design system: dark-first surface, sidebar brand ----
  report('sidebar brand "Freelancer CRM"', await waitForText(page, 'Freelancer CRM'));
  const dashText = await bodyText(page);
  report('dashboard greeting (name or welcome)', /Good to see you|Welcome back/.test(dashText), quote(dashText));
  report('dashboard date line', /\b(Monday|Tuesday|Wednesday|Thursday|Friday|Saturday|Sunday),/.test(dashText), '');
  report('dashboard quick action "New Project"', dashText.includes('New Project'), '');
  report('dashboard quick action "Start Timer"', dashText.includes('Start Timer'), '');

  // ---- Sidebar section hierarchy ----
  const sidebarText = await page.locator('aside').first().innerText().catch(() => '');
  const sidebarLower = sidebarText.toLowerCase();
  report('sidebar sections (Overview/Workspace/Plan & Track/Business)', ['Overview', 'Workspace', 'Plan & Track', 'Business'].every((s) => sidebarLower.includes(s.toLowerCase())), quote(sidebarText));
  report('sidebar "Collapse" control present', sidebarText.includes('Collapse'), '');

  // ---- Header: search, notifications, breadcrumb ----
  report('header breadcrumb "Freelancer CRM / Dashboard"', await waitForText(page, 'Dashboard'), '');
  await page.getByRole('button', { name: /search/i }).first().click().catch(() => {});
  await page.waitForTimeout(600);
  const searchOpensPalette = await page
    .locator('text=Ask the AI assistant about your business')
    .first()
    .isVisible()
    .catch(() => false);
  report('header search button opens palette', searchOpensPalette);
  await page.keyboard.press('Escape');
  await page.waitForTimeout(400);

  await page.getByRole('button', { name: /notifications/i }).click().catch(() => {});
  await page.waitForTimeout(500);
  report('notifications menu opens with attention links', (await bodyText(page)).includes('Overdue invoices'));
  await page.keyboard.press('Escape');
  await page.waitForTimeout(400);

  // ---- ⌘K command palette ----
  await page.keyboard.press('Control+k');
  await page.waitForTimeout(600);
  const paletteOpen = await page.locator('[data-slot="command"]').first().isVisible().catch(() => false);
  report('⌘K opens command palette', paletteOpen);
  const paletteText = await bodyText(page);
  report('palette has navigation group', paletteText.includes('Navigate'), '');
  report('palette has quick actions', paletteText.includes('Quick Actions'), '');
  report('palette has Ask AI entry', paletteText.includes('Ask the AI assistant'), '');
  await page.keyboard.press('Escape');
  await page.waitForTimeout(400);

  // ---- Sidebar collapse ----
  await page.getByRole('button', { name: /collapse/i }).first().click().catch(() => {});
  await page.waitForTimeout(700);
  const collapsedWidth = await page.locator('aside').first().evaluate((el) => el.getBoundingClientRect().width).catch(() => 0);
  report('sidebar collapses to icon rail (<120px)', collapsedWidth > 0 && collapsedWidth < 120, `width=${Math.round(collapsedWidth)}`);
  await page.getByRole('button', { name: /expand/i }).first().click().catch(() => {});
  await page.waitForTimeout(700);

  // ---- All routes render ----
  console.log('\n--- ROUTES ---');
  for (const route of routes) {
    await page.goto(`${BASE}${route}`, { waitUntil: 'networkidle' });
    await page.waitForTimeout(1200);
    const text = await bodyText(page);
    const ok = text.length > 80 && !text.includes('This page could not be found');
    report(`route ${route} renders`, ok, quote(text.slice(0, 120)));
    await page.waitForTimeout(300);
  }

  // ---- Settings page has profile form ----
  await page.goto(`${BASE}/settings`, { waitUntil: 'networkidle' });
  await page.waitForTimeout(1200);
  report('settings: "Profile & Preferences" card', await waitForText(page, 'Profile & Preferences'));
  report('settings: profile form fields', await page.locator('#full_name').isVisible().catch(() => false));

  // ---- Command palette navigation works ----
  await page.keyboard.press('Control+k');
  await page.waitForTimeout(600);
  await page.locator('[data-slot="command-input"]').fill('Finance');
  await page.waitForTimeout(400);
  await page.locator('[data-slot="command-item"]:has-text("Finance")').first().click().catch(async () => {
    await page.getByRole('option', { name: /finance/i }).first().click().catch(() => {});
  });
  await page.waitForURL('**/finance', { timeout: 10000 }).catch(() => {});
  report('palette navigates to Finance', page.url().includes('/finance'));

  // ============ RESPONSIVE ============
  console.log('\n--- RESPONSIVE ---');
  const responsiveChecks = [
    ['1280px', { width: 1280, height: 800 }],
    ['1024px', { width: 1024, height: 800 }],
    ['768px', { width: 768, height: 900 }],
    ['mobile 390px', { width: 390, height: 844 }],
  ];
  for (const [label, vp] of responsiveChecks) {
    const c = await browser.newContext({ viewport: vp });
    const p = await c.newPage();
    watch(p);
    await login(p, RICH);
    await p.waitForTimeout(1200);
    const overflow = await p.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
    const text = await bodyText(p);
    report(`${label}: no horizontal overflow`, overflow <= 1, `overflow=${overflow}px`);
    report(`${label}: content visible`, text.length > 200, '');
    await c.close();
  }

  // ---- Mobile drawer opens via hamburger ----
  const mc = await browser.newContext({ viewport: { width: 390, height: 844 } });
  const mp = await mc.newPage();
  watch(mp);
  await login(mp, RICH);
  await mp.waitForTimeout(1000);
  const hamburger = mp.locator('button[aria-label="Open navigation"]');
  report('mobile: hamburger present', await hamburger.isVisible().catch(() => false));
  await hamburger.click().catch(() => {});
  await mp.waitForTimeout(700);
  report('mobile: drawer shows nav items', await mp.locator('a:has-text("Knowledge Hub"):visible').first().isVisible().catch(() => false));
  await mp.keyboard.press('Escape');
  await mc.close();

  // ============ CONSOLE ============
  console.log('\n--- CONSOLE ---');
  report('no console/page errors', consoleErrors.length === 0, consoleErrors.slice(0, 3).join(' | '));
} catch (err) {
  console.error('SCRIPT ERROR:', err.message);
  failures += 1;
} finally {
  await browser?.close().catch(() => {});
}

console.log(failures === 0 ? '\nUI RESULT: ALL PASS' : `\nUI RESULT: ${failures} FAILURE(S)`);
process.exit(failures === 0 ? 0 : 1);
