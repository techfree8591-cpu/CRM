/**
 * Normalize an email address: trim whitespace, lowercase.
 */
export function normalizeEmail(email: string): string {
  return email.trim().toLowerCase();
}

/**
 * Normalize a LinkedIn URL:
 * - trim whitespace
 * - remove trailing slashes
 * - remove tracking parameters (e.g. ?utm_...)
 * - normalize www.linkedin.com → linkedin.com
 */
export function normalizeLinkedIn(url: string): string {
  let u = url.trim();
  if (!u) return "";

  // Ensure protocol
  if (!u.startsWith("http")) u = "https://" + u;

  try {
    const parsed = new URL(u);
    // Remove www.
    parsed.hostname = parsed.hostname.replace(/^www\./, "");
    // Remove trailing slash
    const pathname = parsed.pathname.replace(/\/+$/, "");
    // Remove tracking parameters
    const trackingParams = ["utm_source", "utm_medium", "utm_campaign", "utm_term", "utm_content", "refer"];
    for (const p of trackingParams) {
      parsed.searchParams.delete(p);
    }
    const search = parsed.searchParams.toString();
    return `https://${parsed.hostname}${pathname}${search ? "?" + search : ""}`;
  } catch {
    // If URL parsing fails, do basic normalization
    return u
      .replace(/\/+$/, "")
      .replace(/^https?:\/\/(www\.)?/, "https://");
  }
}

/**
 * Normalize a website URL:
 * - trim whitespace
 * - ensure protocol
 * - remove trailing slash
 * - remove common tracking parameters
 */
export function normalizeWebsite(url: string): string {
  let u = url.trim();
  if (!u) return "";

  // Ensure protocol
  if (!u.startsWith("http")) u = "https://" + u;

  try {
    const parsed = new URL(u);
    const pathname = parsed.pathname.replace(/\/+$/, "") || "/";
    // Remove common tracking parameters
    const trackingParams = ["utm_source", "utm_medium", "utm_campaign", "utm_term", "utm_content", "ref", "fbclid", "gclid"];
    for (const p of trackingParams) {
      parsed.searchParams.delete(p);
    }
    const search = parsed.searchParams.toString();
    return `${parsed.protocol}//${parsed.hostname}${pathname}${search ? "?" + search : ""}`;
  } catch {
    return u.replace(/\/+$/, "");
  }
}

/**
 * Normalize a full name: trim whitespace, collapse multiple spaces.
 */
export function normalizeName(name: string): string {
  return name.trim().replace(/\s+/g, " ");
}

/**
 * Split a full name into first and last name.
 * Handles: "John Doe", "John", "John Michael Doe"
 */
export function splitFullName(fullName: string): { firstName: string; lastName: string } {
  const parts = normalizeName(fullName).split(" ");
  if (parts.length === 0) return { firstName: "", lastName: "" };
  if (parts.length === 1) return { firstName: parts[0], lastName: "" };
  return { firstName: parts[0], lastName: parts.slice(1).join(" ") };
}

/**
 * Normalize a company name: trim whitespace, collapse multiple spaces.
 */
export function normalizeCompany(name: string): string {
  return name.trim().replace(/\s+/g, " ");
}

/**
 * Normalize a phone number: keep only digits, +, -, (, ), spaces.
 */
export function normalizePhone(phone: string): string {
  return phone.replace(/[^\d+\-() ]/g, "").trim();
}

/**
 * Create a deduplication key from lead data for within-CSV duplicate detection.
 */
export function createDedupeKey(data: {
  email?: string;
  linkedin_url?: string;
  company_name?: string;
  first_name?: string;
  last_name?: string;
}): string[] {
  const keys: string[] = [];
  if (data.email) keys.push(`email:${normalizeEmail(data.email)}`);
  if (data.linkedin_url) keys.push(`linkedin:${normalizeLinkedIn(data.linkedin_url)}`);
  if (data.company_name && data.first_name) {
    const fullName = `${normalizeName(data.first_name)} ${normalizeName(data.last_name || "")}`.trim().toLowerCase();
    keys.push(`company_name:${normalizeCompany(data.company_name).toLowerCase()}|name:${fullName}`);
  }
  return keys;
}
