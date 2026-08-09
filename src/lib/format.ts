// ============================================================
// FORMATTING HELPERS
// Shared display formatters for money, hours, and numbers
// ============================================================

/**
 * Format an amount as currency in the user's profile currency.
 * Rounds to whole units for large figures (KPI cards), 2 decimals for tables.
 */
export function formatCurrency(amount: number, currency: string = 'USD'): string {
  return new Intl.NumberFormat('en-US', {
    style: 'currency',
    currency,
    minimumFractionDigits: 0,
    maximumFractionDigits: 0,
  }).format(amount || 0);
}

/** Precise currency formatting (2 decimals) for detailed views. */
export function formatCurrencyPrecise(amount: number, currency: string = 'USD'): string {
  return new Intl.NumberFormat('en-US', {
    style: 'currency',
    currency,
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(amount || 0);
}

/** Format a duration in minutes as a compact hours string, e.g. 207 -> "3.5h". */
export function formatHours(minutes: number): string {
  const hours = Math.round((minutes / 60) * 10) / 10;
  return `${hours}h`;
}

/** Format a percentage trend, e.g. 12 -> "+12%". */
export function formatTrend(pct: number): string {
  const sign = pct >= 0 ? '+' : '';
  return `${sign}${pct}%`;
}
