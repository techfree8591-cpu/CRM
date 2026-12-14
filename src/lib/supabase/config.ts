/**
 * Supabase configuration resolution.
 *
 * The deployed build previously surfaced `ERR_NAME_NOT_RESOLVED` against the
 * Supabase host. That class of failure comes from a malformed
 * `NEXT_PUBLIC_SUPABASE_URL` in the hosting environment (typo, missing
 * protocol, stray whitespace/newline, or a trailing path) — never from the
 * query layer — so we normalise defensively and fail loudly with a message
 * that names the offending variable instead of letting `fetch` fail later
 * with an opaque DNS error.
 */

const SUPABASE_HOST_PATTERN =
  /^[a-z0-9](?:[a-z0-9-]*[a-z0-9])?\.supabase\.(co|in)$/i;

export interface SupabaseConfig {
  url: string;
  anonKey: string;
  host: string;
}

// NOTE: NEXT_PUBLIC_ values must be read with static member access
// (process.env.NEXT_PUBLIC_X), never via a dynamic process.env[name] lookup.
// Next.js inlines NEXT_PUBLIC_ vars into the client bundle at build time by
// statically replacing member expressions; a dynamic lookup compiles to
// `undefined` in production builds (it only appears to work in dev, where the
// runtime env object is exposed), which breaks every deployed page.
function readSupabaseUrl(): string {
  return (process.env.NEXT_PUBLIC_SUPABASE_URL ?? '').trim();
}

function readSupabaseAnonKey(): string {
  return (process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ?? '').trim();
}

/**
 * Normalises a Supabase project URL:
 * strips whitespace + trailing slashes, and prepends `https://` when the
 * protocol was omitted. Returns `null` when the value is empty or unusable.
 */
export function normalizeSupabaseUrl(raw: string): string | null {
  let value = raw.trim().replace(/^['"]|['"]$/g, '').replace(/\/+$/, '');
  if (!value) return null;

  if (!/^https?:\/\//i.test(value)) {
    value = `https://${value.replace(/^\/+/, '')}`;
  }

  try {
    const parsed = new URL(value);
    if (!parsed.hostname) return null;
    return `${parsed.protocol}//${parsed.host}`;
  } catch {
    return null;
  }
}

/**
 * Returns the resolved Supabase config, or throws a descriptive error.
 * The URL itself is public (it ships to the browser), so it is safe to echo
 * the host in the message — the anon key is never logged.
 */
export function getSupabaseConfig(): SupabaseConfig {
  const rawUrl = readSupabaseUrl();
  const anonKey = readSupabaseAnonKey();

  if (!rawUrl) {
    throw new Error(
      'Missing NEXT_PUBLIC_SUPABASE_URL. Set it in .env.local and in the hosting provider environment.'
    );
  }
  if (!anonKey) {
    throw new Error(
      'Missing NEXT_PUBLIC_SUPABASE_ANON_KEY. Set it in .env.local and in the hosting provider environment.'
    );
  }

  const url = normalizeSupabaseUrl(rawUrl);
  if (!url) {
    throw new Error(
      `NEXT_PUBLIC_SUPABASE_URL is not a valid URL (received "${rawUrl}"). Expected https://<project-ref>.supabase.co`
    );
  }

  const host = new URL(url).host;
  if (!SUPABASE_HOST_PATTERN.test(host)) {
    // Not fatal for self-hosted/custom domains, but almost always a typo of
    // the hosted project ref — warn so the mistake is obvious in logs.
    console.warn(
      `[supabase] NEXT_PUBLIC_SUPABASE_URL host "${host}" does not match <ref>.supabase.co. DNS lookups will fail if this is a typo.`
    );
  }

  return { url, anonKey, host };
}
