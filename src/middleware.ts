import { NextResponse, type NextRequest } from 'next/server';

/*
 * Route gate for protected pages.
 *
 * Production incident (504 GATEWAY_TIMEOUT / MIDDLEWARE_INVOCATION_TIMEOUT):
 * this middleware previously created a Supabase server client and awaited
 * `supabase.auth.getUser()` on EVERY request. `getUser()` performs a live
 * network round-trip to the Supabase Auth API. When that upstream call stalls,
 * the middleware never returns inside Vercel's execution window and the whole
 * site times out (the matcher covers every page).
 *
 * The middleware is therefore an *optimistic* gate only: it synchronously
 * inspects the Supabase session cookie(s) already present on the request and
 * makes NO network, database, or internal-API calls. This is the pattern the
 * framework docs recommend for proxy/middleware auth checks ("only read the
 * session from the cookie ... avoid database checks").
 *
 * Real authorization is NOT decided here. Every data access still validates
 * the user server-side via `supabase.auth.getUser()` (see
 * `src/lib/supabase/server.ts` and the API routes) and is enforced by Postgres
 * RLS. A forged cookie can only affect this cosmetic redirect, never data.
 */

const SUPABASE_AUTH_TOKEN_SUFFIX = '-auth-token';
// @supabase/ssr prefixes base64url-encoded cookie payloads with this.
const SUPABASE_COOKIE_BASE64_PREFIX = 'base64-';

// Protected routes - redirect to login if not authenticated
const PROTECTED_ROUTES = [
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

function isSupabaseConfigured(): boolean {
  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const supabaseAnonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;

  return Boolean(
    supabaseUrl &&
      supabaseAnonKey &&
      supabaseUrl.startsWith('https://') &&
      !supabaseUrl.includes('your-project')
  );
}

/**
 * Supabase's auth-js derives its default cookie name from the project URL:
 * `sb-<first-hostname-label>-auth-token` (e.g. sb-jzjhuocyxhgwtmnjxwct-auth-token).
 * Oversized sessions are stored across `<name>.0`, `<name>.1`, ... chunks.
 */
function sessionCookieBaseName(supabaseUrl: string): string | null {
  try {
    const label = new URL(supabaseUrl).hostname.split('.')[0];
    if (!label) return null;
    return `sb-${label}${SUPABASE_AUTH_TOKEN_SUFFIX}`;
  } catch {
    return null;
  }
}

/** Collects a (possibly chunked) cookie under `baseName`, or null if absent. */
function collectCookieValue(
  request: NextRequest,
  baseName: string
): string | null {
  const cookiesByName = new Map(
    request.cookies.getAll().map((cookie) => [cookie.name, cookie.value])
  );

  const single = cookiesByName.get(baseName);
  if (single !== undefined) return single;

  // Chunked session: values are stored at baseName.0, baseName.1, ...
  const chunks: string[] = [];
  for (let index = 0; ; index += 1) {
    const chunk = cookiesByName.get(`${baseName}.${index}`);
    if (chunk === undefined) break;
    chunks.push(chunk);
  }
  return chunks.length > 0 ? chunks.join('') : null;
}

/**
 * @supabase/ssr can write the session JSON as `base64-<base64url>` when
 * `cookieEncoding: 'base64url'`. Decode only when the marker is present;
 * otherwise the cookie holds the raw JSON.
 */
function decodeCookiePayload(value: string): string | null {
  if (!value.startsWith(SUPABASE_COOKIE_BASE64_PREFIX)) return value;

  try {
    const base64 = value
      .slice(SUPABASE_COOKIE_BASE64_PREFIX.length)
      .replace(/-/g, '+')
      .replace(/_/g, '/');
    const padded = base64 + '='.repeat((4 - (base64.length % 4)) % 4);
    return atob(padded);
  } catch {
    return null;
  }
}

/**
 * Returns `true` when the request carries a plausible Supabase session cookie.
 * Purely local: no signature verification, no network. Parser failures are
 * treated as "no session" so every path returns deterministically.
 */
function hasSessionCookie(request: NextRequest): boolean {
  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
  if (!supabaseUrl) return false;

  const baseName = sessionCookieBaseName(supabaseUrl);
  if (!baseName) return false;

  const raw = collectCookieValue(request, baseName);
  if (!raw) return false;

  const payload = decodeCookiePayload(raw);
  if (!payload) return false;

  try {
    const session = JSON.parse(payload) as { access_token?: unknown };
    return (
      typeof session?.access_token === 'string' &&
      session.access_token.length > 0
    );
  } catch {
    return false;
  }
}

export function middleware(request: NextRequest) {
  const response = NextResponse.next({ request });

  // Preview mode: skip auth checks when Supabase isn't configured.
  if (!isSupabaseConfigured()) {
    return response;
  }

  const pathname = request.nextUrl.pathname;
  const isAuthenticated = hasSessionCookie(request);
  const isProtectedRoute = PROTECTED_ROUTES.some((route) =>
    pathname.startsWith(route)
  );

  if (isProtectedRoute && !isAuthenticated) {
    const url = request.nextUrl.clone();
    url.pathname = '/login';
    return NextResponse.redirect(url);
  }

  // Redirect to dashboard if already logged in and trying to access login
  if (pathname === '/login' && isAuthenticated) {
    const url = request.nextUrl.clone();
    url.pathname = '/dashboard';
    return NextResponse.redirect(url);
  }

  return response;
}

export const config = {
  matcher: [
    /*
     * Match all request paths except for the ones starting with:
     * - _next/static (static files)
     * - _next/image (image optimization files)
     * - favicon.ico (favicon file)
     * Feel free to modify this pattern to include more paths.
     */
    '/((?!_next/static|_next/image|favicon.ico|.*\\.(?:svg|png|jpg|jpeg|gif|webp)$).*)',
  ],
};
