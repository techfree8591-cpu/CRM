import type { NextConfig } from "next";

const isProduction = process.env.NODE_ENV === "production";

// Pragmatic Content-Security-Policy.
// - `script-src 'self' 'unsafe-inline'` still blocks loading any script from an
//   external origin (the highest-risk XSS vector) while allowing Next.js's own
//   inline hydration/RSC payloads.
// - `connect-src`/`img-src` allow https: because Supabase storage URLs, signed
//   image URLs and the (configurable) AI provider endpoint are all https.
//   NOTE: a custom AI_BASE_URL must be https — a plain-http endpoint would be
//   blocked by connect-src.
// - Dev mode additionally needs `unsafe-eval` (Turbopack/webpack) and a plain
//   `ws:` for HMR; production gets the stricter set.
const csp = [
  "default-src 'self'",
  `script-src 'self' 'unsafe-inline'${isProduction ? "" : " 'unsafe-eval'"}`,
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' data: blob: https:",
  "font-src 'self' data:",
  `connect-src 'self' https: wss:${isProduction ? "" : " ws:"}`,
  "object-src 'none'",
  "base-uri 'self'",
  "frame-ancestors 'none'",
  "form-action 'self'",
].join("; ");

const securityHeaders = [
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "X-Frame-Options", value: "DENY" },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  {
    key: "Permissions-Policy",
    value: "camera=(), microphone=(), geolocation=(), payment=(), usb=()",
  },
  { key: "X-DNS-Prefetch-Control", value: "on" },
  // HSTS only in production (browsers ignore it over plain http, but keeping
  // it out of dev avoids confusion when testing over http://localhost).
  ...(isProduction
    ? [{ key: "Strict-Transport-Security", value: "max-age=63072000; includeSubDomains" }]
    : []),
  { key: "Content-Security-Policy", value: csp },
];

const nextConfig: NextConfig = {
  poweredByHeader: false,
  async headers() {
    return [
      {
        source: "/:path*",
        headers: securityHeaders,
      },
    ];
  },
};

export default nextConfig;
