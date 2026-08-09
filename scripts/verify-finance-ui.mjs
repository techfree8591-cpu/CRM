#!/usr/bin/env node
// ============================================================
// VERIFY FINANCE UI CORRECTION (Phase 11 follow-up)
//
// Drives the real Finance page in headless Chrome against the
// LIVE dev server. Covers: compact layout + header actions,
// real-data KPIs, Monthly Finance chart, breakdowns, workspace
// tabs, period/sort/status filters, CSV export, New Invoice /
// Add Expense dialogs, paid-invoice protection, zero-data user,
// responsive (1440/1280/1024/768/390), console cleanliness.
//
// Requires: playwright-core (dev) + system Chrome.
// Usage: node scripts/verify-finance-ui.mjs
// ============================================================
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright-core';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const env = {};
for (const line of fs.readFileSync(path.join(__dirname, '..', '.env.local'), 'utf8').split('\n')) {
  const t = line.trim();
  if (!t || t.startsWith('#')) continue;
  const i = t.indexOf('=');
  env[t.slice(0, i).trim()] = t.slice(i + 1).trim();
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
const bodyText = (page) => page.evaluate(() => document.body.innerText);

async function waitForText(page, needle, timeout = 15000) {
  const start = Date.now();
  while (Date.now() - start < timeout) {
    if ((await bodyText(page)).includes(needle)) return true;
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

async function gotoFinance(page) {
  await page.goto(`${BASE}/finance`, { waitUntil: 'networkidle' });
  await page.waitForTimeout(1500);
}

async function selectOption(page, triggerLabel, optionText) {
  await page.getByRole('combobox', { name: triggerLabel }).first().click();
  await page.waitForTimeout(300);
  await page.getByRole('option', { name: optionText }).first().click().catch(async () => {
    await page.locator(`text="${optionText}"`).last().click();
  });
  await page.waitForTimeout(400);
}

const consoleErrors = [];
function watch(page) {
  page.on('console', (m) => { if (m.type() === 'error') consoleErrors.push(`[console] ${m.text()}`); });
  page.on('pageerror', (e) => consoleErrors.push(`[pageerror] ${e.message}`));
}

let browser;
try {
  browser = await chromium.launch({ channel: 'chrome', headless: true });
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, acceptDownloads: true });
  const page = await ctx.newPage();
  watch(page);

  // ============ RICH USER ============
  console.log('--- RICH USER (real data) ---');
  report('login (rich user)', await login(page, RICH));
  await gotoFinance(page);
  await waitForText(page, 'Monthly Finance');

  // Header actions
  const headerText = await bodyText(page);
  report('header: New Invoice button', (await page.getByRole('button', { name: 'New Invoice' }).first().isVisible()));
  report('header: Export button', (await page.getByRole('button', { name: /export/i }).first().isVisible()));
  report('header: period (date range) select', (await page.getByRole('combobox', { name: 'Date range' }).isVisible()));

  // Real-data KPIs (cash-basis, unchanged)
  const kpiText = await bodyText(page);
  report('KPI revenue $2,000', kpiText.includes('$2,000'), '');
  report('KPI expenses $100', kpiText.includes('$100'), '');
  report('KPI profit $1,900', kpiText.includes('$1,900'), '');
  report('KPI outstanding $3,900', kpiText.includes('$3,900'), '');
  report('KPI overdue $1,500', kpiText.includes('$1,500'), '');

  // Chart + breakdown
  report('chart: Monthly Finance', (await page.locator('text=Monthly Finance').first().isVisible()));
  report('breakdown: Revenue by Client', await waitForText(page, 'Revenue by Client'));
  report('breakdown: Project Income', await waitForText(page, 'Project Income'));

  // Workspace
  report('tab: Invoices active with 3 rows', await waitForText(page, 'INV-1003'));
  report('invoices count line', await waitForText(page, '3 invoices'));
  report('invoice column: Project present', (await page.locator('th', { hasText: 'Project' }).count()) > 0);
  report('paid invoice protected (no edit/delete)', (await page.locator('tr', { hasText: 'INV-1003' }).locator('button').count()) === 1, `actions=${await page.locator('tr', { hasText: 'INV-1003' }).locator('button').count()}`);

  // Period filter (real data: only INV-1002 was issued this month)
  await selectOption(page, 'Date range', 'This month');
  const monthText = await bodyText(page);
  report('period "This month": INV-1002 present', monthText.includes('INV-1002'));
  report('period "This month": INV-1001 excluded', !monthText.includes('INV-1001'));
  report('period "This month": count line "1 invoice"', monthText.includes('1 invoice'));
  await selectOption(page, 'Date range', 'All time');
  await waitForText(page, '3 invoices');

  // Sort (amount desc → INV-1002 $2,400 first)
  await selectOption(page, 'Sort invoices', 'Amount');
  const firstRow = await page.locator('tbody tr').first().innerText().catch(() => '');
  report('sort by amount: INV-1002 first', firstRow.includes('INV-1002'), firstRow.slice(0, 40));
  await selectOption(page, 'Sort invoices', 'Newest');

  // Status filter (overdue → only INV-1001)
  await selectOption(page, 'Filter by status', 'Overdue');
  const overdueText = await bodyText(page);
  report('status "Overdue": INV-1001 present', overdueText.includes('INV-1001'));
  report('status "Overdue": INV-1002 excluded', !overdueText.includes('INV-1002'));
  report('status "Overdue": count line "1 invoice"', overdueText.includes('1 invoice'));
  await selectOption(page, 'Filter by status', 'All statuses');

  // Search + export parity (export must match the visible rows)
  await page.locator('input[placeholder*="Search by number or client"]').fill('Acme');
  await page.waitForTimeout(500);
  const acmeText = await bodyText(page);
  report('search "Acme": only INV-1001 shown', acmeText.includes('INV-1001') && !acmeText.includes('INV-1002'));
  const [searchDownload] = await Promise.all([
    page.waitForEvent('download', { timeout: 10000 }),
    page.getByRole('button', { name: /export/i }).first().click(),
  ]);
  const searchCsv = fs.readFileSync(await searchDownload.path(), 'utf8');
  report('export respects search (no INV-1002)', searchCsv.includes('INV-1001') && !searchCsv.includes('INV-1002'));
  await page.locator('input[placeholder*="Search by number or client"]').fill('');
  await page.waitForTimeout(500);
  await waitForText(page, '3 invoices');

  // Export CSV
  const [download] = await Promise.all([
    page.waitForEvent('download', { timeout: 10000 }),
    page.getByRole('button', { name: /export/i }).first().click(),
  ]);
  const filename = download.suggestedFilename();
  const csvPath = await download.path();
  const csv = csvPath ? fs.readFileSync(csvPath, 'utf8') : '';
  report('export: csv filename', filename.startsWith('invoices-') && filename.endsWith('.csv'), filename);
  report('export: contains header + INV-1001', csv.includes('Invoice #') && csv.includes('INV-1001'));

  // New Invoice dialog (header button)
  await page.getByRole('button', { name: 'New Invoice' }).first().click();
  await page.waitForTimeout(500);
  report('New Invoice dialog opens', await page.locator('text=/New Invoice/').first().isVisible().catch(() => false) && (await page.locator('#client_id, #invoice_number, [data-slot="dialog-content"]').first().isVisible().catch(() => false)));
  await page.keyboard.press('Escape');
  await page.waitForTimeout(400);

  // Expenses tab
  await page.getByRole('tab', { name: 'Expenses' }).click().catch(async () => {
    await page.locator('text=Expenses').first().click();
  });
  await page.waitForTimeout(800);
  const expText = await bodyText(page);
  report('expenses tab: row with $100', expText.includes('$100.00') || expText.includes('$100'), '');
  report('expenses count line "1 expense"', expText.includes('1 expense'));
  report('expense column: Category present', (await page.locator('th', { hasText: 'Category' }).count()) > 0);
  await selectOption(page, 'Sort expenses', 'Amount');
  await page.getByRole('button', { name: 'Add Expense' }).click();
  await page.waitForTimeout(500);
  report('Add Expense dialog opens', await page.locator('[data-slot="dialog-content"]').isVisible().catch(() => false));
  await page.keyboard.press('Escape');
  await page.waitForTimeout(400);

  // ============ EMPTY USER ============
  console.log('\n--- EMPTY USER (zero data) ---');
  const ectx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  const ep = await ectx.newPage();
  watch(ep);
  report('login (empty user)', await login(ep, EMPTY));
  await gotoFinance(ep);
  await waitForText(ep, 'Monthly Finance');
  const emptyText = await bodyText(ep);
  report('empty chart state: "No financial activity yet"', emptyText.includes('No financial activity yet'));
  report('empty workspace: "No invoices yet"', emptyText.includes('No invoices yet'));
  report('empty KPI: $0 revenue', emptyText.includes('$0'));
  report('export disabled with no data', await ep.getByRole('button', { name: /export/i }).isDisabled().catch(() => false));
  await ep.getByRole('tab', { name: 'Expenses' }).click().catch(() => {});
  await ep.waitForTimeout(600);
  report('empty expenses: "No expenses yet"', (await bodyText(ep)).includes('No expenses yet'));
  await ectx.close();

  // ============ RESPONSIVE ============
  console.log('\n--- RESPONSIVE (/finance) ---');
  for (const vp of [
    ['1440px', 1440, 900],
    ['1280px', 1280, 800],
    ['1024px', 1024, 800],
    ['768px', 768, 900],
    ['mobile 390px', 390, 844],
  ]) {
    const [label, w, h] = vp;
    const c = await browser.newContext({ viewport: { width: w, height: h } });
    const p = await c.newPage();
    await login(p, RICH);
    await gotoFinance(p);
    const overflow = await p.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
    const text = await bodyText(p);
    report(`${label}: no horizontal overflow`, overflow <= 1, `overflow=${overflow}px`);
    report(`${label}: content visible`, text.length > 300);
    await c.close();
  }

  // ============ CONSOLE ============
  console.log('\n--- CONSOLE ---');
  report('no console/page errors', consoleErrors.length === 0, consoleErrors.slice(0, 3).join(' | '));
} catch (err) {
  console.error('SCRIPT ERROR:', err.message);
  failures += 1;
} finally {
  await browser?.close().catch(() => {});
}

console.log(failures === 0 ? '\nFINANCE UI RESULT: ALL PASS' : `\nFINANCE UI RESULT: ${failures} FAILURE(S)`);
process.exit(failures === 0 ? 0 : 1);
