/**
 * Simple in-memory rate limiter for API endpoints.
 * 
 * For production, consider using Redis-based rate limiting
 * (e.g., @upstash/ratelimit) for distributed systems.
 */

interface RateLimitEntry {
  count: number;
  resetAt: number;
}

const store = new Map<string, RateLimitEntry>();

// Clean up expired entries every 5 minutes
if (typeof setInterval !== "undefined") {
  setInterval(() => {
    const now = Date.now();
    for (const [key, entry] of store.entries()) {
      if (entry.resetAt <= now) {
        store.delete(key);
      }
    }
  }, 5 * 60 * 1000);
}

export interface RateLimitConfig {
  /** Maximum requests allowed in the window */
  maxRequests: number;
  /** Time window in milliseconds (default: 60000 = 1 minute) */
  windowMs?: number;
}

export interface RateLimitResult {
  allowed: boolean;
  remaining: number;
  resetAt: number;
}

/**
 * Check rate limit for a given key (typically user ID + endpoint).
 * Returns whether the request is allowed and metadata.
 */
export function checkRateLimit(
  key: string,
  config: RateLimitConfig
): RateLimitResult {
  const { maxRequests, windowMs = 60000 } = config;
  const now = Date.now();
  const resetAt = now + windowMs;

  const existing = store.get(key);

  if (!existing || existing.resetAt <= now) {
    // New window
    store.set(key, { count: 1, resetAt });
    return { allowed: true, remaining: maxRequests - 1, resetAt };
  }

  if (existing.count >= maxRequests) {
    // Rate limit exceeded
    return { allowed: false, remaining: 0, resetAt: existing.resetAt };
  }

  // Increment
  existing.count++;
  return { allowed: true, remaining: maxRequests - existing.count, resetAt: existing.resetAt };
}

/**
 * Pre-configured rate limit configurations for different endpoint types.
 */
export const RATE_LIMITS = {
  /** AI generation endpoints — expensive to run */
  ai: { maxRequests: 10, windowMs: 60000 },
  /** Email sending — must be throttled */
  emailSend: { maxRequests: 30, windowMs: 60000 },
  /** General API reads */
  read: { maxRequests: 100, windowMs: 60000 },
  /** Write/mutation endpoints */
  write: { maxRequests: 30, windowMs: 60000 },
  /** Campaign processing (cron) — very restricted */
  campaignProcess: { maxRequests: 5, windowMs: 60000 },
  /** Webhook endpoints — high throughput */
  webhook: { maxRequests: 200, windowMs: 60000 },
} as const;
