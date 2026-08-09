#!/usr/bin/env node
// ============================================================
// ONE-SHOT: console-error walk across every major route.
// Logs in as the preserved test user, visits each route, and
// captures console errors + page errors per route. Read-only.
// Requires playwright-core + system Chrome and a running app
// instance (default http://localhost:3100, override WALK_BASE).
// Usage: node scripts/verify-console-walk.mjs
// ============================================================
import { chromium } from 'playwright-core';

const PASSWORD = 'verify-ai-phase10!';
const RICH = { email: 'ai-p10-1786261860709@example.com', password: PASSWORD };
const BASE = process.env.WALK_BASE ?? 'http://localhost:3100';
const ROUTES = [
  '/dashboard',
  '/clients',
  '/projects',
  '/tasks',
  '/calendar',
  '/time-tracker',
  '/finance',
  '/knowledge',
  '/analytics',
  '/settings',
];

let failures = 0;
let browser;
try {
  browser = await chromium.launch({ channel: 'chrome', headless: true });
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 800 } });
  const page = await ctx.newPage();

  const consoleErrors = [];
  page.on('console', (msg) => {
    if (msg.type() === 'error') consoleErrors.push(msg.text());
  });
  page.on('pageerror', (err) => consoleErrors.push(`PAGEERROR: ${err.message}`));

  // Login
  await page.goto(`${BASE}/login`, { waitUntil: 'networkidle' }).catch(() => {});
  await page.fill('#email', RICH.email).catch(() => {});
  await page.fill('#password', RICH.password).catch(() => {});
  await page.click('button[type="submit"]').catch(() => {});
  await page.waitForURL('**/dashboard', { timeout: 25000 }).catch(() => {});
  const loggedIn = page.url().includes('/dashboard');
  console.log(`${loggedIn ? '✅' : '❌'} login as test user on ${BASE}`);
  if (!loggedIn) {
    console.log('Could not log in — aborting walk.');
    process.exit(1);
  }

  for (const route of ROUTES) {
    consoleErrors.length = 0;
    await page.goto(`${BASE}${route}`, { waitUntil: 'networkidle' }).catch(() => {});
    await page.waitForTimeout(900);
    const errs = [...consoleErrors];
    const ok = errs.length === 0;
    console.log(`${ok ? '✅' : '❌'} ${route} — ${errs.length} console error(s)`);
    errs.slice(0, 3).forEach((e) => console.log(`     ${e.slice(0, 180)}`));
    if (!ok) failures += 1;
  }
} catch (err) {
  console.error('SCRIPT ERROR:', err.message);
  failures += 1;
} finally {
  await browser?.close().catch(() => {});
}

console.log(failures === 0 ? '\nCONSOLE WALK RESULT: ALL PASS' : `\nCONSOLE WALK RESULT: ${failures} FAILURE(S)`);
process.exit(failures === 0 ? 0 : 1);
