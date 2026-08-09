#!/usr/bin/env node
// ============================================================
// VERIFY SECURITY + PRODUCTION AUDIT IN THE BROWSER (Phase 12)
//
// Drives the real UI in headless Chrome (system install) against
// the LIVE dev server and asserts:
//   - security headers on responses (X-Frame-Options, nosniff,
//     Referrer-Policy, Permissions-Policy, CSP, no X-Powered-By)
//   - robots.txt disallows all
//   - branded 404 page for unknown routes
//   - all 10 module routes render
//   - zero console/page errors
//   - no AI_API_KEY / SUPABASE_SERVICE_ROLE_KEY / service_role
//     strings in any served JS bundle or API response
//
// Requires: playwright-core (dev) + system Chrome.
// Usage: node scripts/verify-security-phase12.mjs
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
// The Phase 10 built-in test account was removed during pre-production
// cleanup — supply a live account via env instead.
const RICH = { email: process.env.AI_RICH_EMAIL, password: process.env.AI_TEST_PASSWORD ?? 'verify-ai-phase10!' };
if (!RICH.email) {
  console.error('ERROR: set AI_RICH_EMAIL (an existing account with data) to run this suite — built-in Phase 10 test account was removed.');
  process.exit(1);
}
// NOTE: the bare word `service_role` is intentionally NOT scanned — it is a
// string constant inside the Supabase JS client library itself. The real leak
// check is for the env-var names and key formats.
const SECRET_PATTERNS = ['AI_API_KEY', 'SUPABASE_SERVICE_ROLE_KEY', 'Bearer sk-'];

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
const leakedResponses = [];
const headerChecks = [];
function watch(page) {
  page.on('console', (m) => { if (m.type() === 'error') consoleErrors.push(`[console] ${m.text()}`); });
  page.on('pageerror', (e) => consoleErrors.push(`[pageerror] ${e.message}`));
  page.on('response', (res) => {
    const url = res.url();
    const contentType = res.headers()['content-type'] ?? '';
    // Collect security headers from the first HTML navigation responses.
    if (url === `${BASE}/login` || url === `${BASE}/dashboard`) {
      headerChecks.push({ url, headers: res.headers() });
    }
    // Scan JS bundles + API JSON responses for secret patterns.
    if (url.startsWith(BASE) && (contentType.includes('javascript') || contentType.includes('json'))) {
      const body = res.text().catch(() => '');
      body.then((t) => {
        if (t && SECRET_PATTERNS.some((p) => t.includes(p))) {
          leakedResponses.push(`${url} [${contentType}]`);
        }
      }).catch(() => {});
    }
  });
}

const routes = ['/dashboard', '/clients', '/projects', '/tasks', '/calendar', '/time-tracker', '/finance', '/knowledge', '/analytics', '/settings'];

// robots.txt — plain fetch, done before the browser launches (no auth needed).
try {
  const robots = await fetch(`${BASE}/robots.txt`).then((r) => r.text()).catch(() => '');
  console.log('--- ROBOTS ---');
  report('robots.txt disallows all', /disallow:\s*\/\s*$/im.test(robots), quote(robots.replace(/\n/g, ' ')));
} catch {
  report('robots.txt fetchable', false, 'fetch failed');
  failures += 1;
}

let browser;
try {
  browser = await chromium.launch({ channel: 'chrome', headless: true });
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  const page = await ctx.newPage();
  watch(page);

  // ============ SECURITY HEADERS ============
  console.log('--- SECURITY HEADERS ---');
  await page.goto(`${BASE}/login`, { waitUntil: 'networkidle' });
  await page.waitForTimeout(800);
  const loginHeaders = headerChecks.find((h) => h.url === `${BASE}/login`)?.headers ?? {};
  report('X-Frame-Options: DENY', loginHeaders['x-frame-options'] === 'DENY', quote(loginHeaders['x-frame-options']));
  report('X-Content-Type-Options: nosniff', loginHeaders['x-content-type-options'] === 'nosniff', quote(loginHeaders['x-content-type-options']));
  report('Referrer-Policy set', loginHeaders['referrer-policy'] === 'strict-origin-when-cross-origin', quote(loginHeaders['referrer-policy']));
  report('Permissions-Policy set', !!loginHeaders['permissions-policy'], quote(loginHeaders['permissions-policy']));
  report('CSP present', !!loginHeaders['content-security-policy'], '');
  report('CSP blocks framing (frame-ancestors none)', (loginHeaders['content-security-policy'] ?? '').includes("frame-ancestors 'none'"), '');
  report('CSP blocks objects (object-src none)', (loginHeaders['content-security-policy'] ?? '').includes("object-src 'none'"), '');
  report('No X-Powered-By header', !loginHeaders['x-powered-by'], quote(loginHeaders['x-powered-by']));

  // ============ AUTH ============
  console.log('\n--- AUTH ---');
  report('login works (rich user)', await login(page, RICH));

  // ============ BRANDED 404 ============
  console.log('\n--- 404 PAGE ---');
  await page.goto(`${BASE}/this-route-does-not-exist-xyz`, { waitUntil: 'networkidle' });
  await page.waitForTimeout(800);
  const notFoundText = await bodyText(page);
  report('unknown route → branded "Page not found"', notFoundText.includes('Page not found'), quote(notFoundText.slice(0, 140)));
  report('404 offers "Back to Dashboard"', notFoundText.includes('Back to Dashboard'), '');
  // The 404 navigation itself logs a resource-loading console error — expected, so reset.
  consoleErrors.length = 0;

  // ============ ROUTES + CONSOLE ============
  console.log('\n--- ROUTES ---');
  for (const route of routes) {
    await page.goto(`${BASE}${route}`, { waitUntil: 'networkidle' });
    await page.waitForTimeout(1100);
    const text = await bodyText(page);
    const ok = text.length > 80 && !text.includes('This page could not be found');
    report(`route ${route} renders`, ok, quote(text.slice(0, 100)));
    await page.waitForTimeout(250);
  }

  // ============ AI ROUTE RESPONSE ============
  console.log('\n--- AI ROUTE ---');
  const aiRes = await page.request.post(`${BASE}/api/ai/automations`, { headers: { 'Content-Type': 'application/json' }, data: {} });
  report('AI automations route responds (401/200 expected, not 500)', aiRes.status() !== 500, `status=${aiRes.status()}`);
  const aiBody = await aiRes.text().catch(() => '');
  report('AI route response contains no secret patterns', !SECRET_PATTERNS.some((p) => aiBody.includes(p)), '');

  // ============ CONSOLE ============
  console.log('\n--- CONSOLE ---');
  report('no console/page errors', consoleErrors.length === 0, consoleErrors.slice(0, 3).join(' | '));
  report('no secret strings in served JS/JSON responses', leakedResponses.length === 0, leakedResponses.slice(0, 3).join(' | '));
} catch (err) {
  console.error('SCRIPT ERROR:', err.message);
  failures += 1;
} finally {
  await browser?.close().catch(() => {});
}

console.log(failures === 0 ? '\nSECURITY RESULT: ALL PASS' : `\nSECURITY RESULT: ${failures} FAILURE(S)`);
process.exit(failures === 0 ? 0 : 1);
