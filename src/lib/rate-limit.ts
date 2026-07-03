import "server-only";

import { NextRequest, NextResponse } from "next/server";

type Bucket = {
  count: number;
  resetAt: number;
};

type RateLimitOptions = {
  limit: number;
  windowMs: number;
  key?: string;
};

type RateLimitStore = Map<string, Bucket>;

const globalRateLimit = globalThis as typeof globalThis & {
  __sphereRateLimitStore?: RateLimitStore;
  __sphereRateLimitLastCleanup?: number;
};

const store = globalRateLimit.__sphereRateLimitStore ?? new Map<string, Bucket>();
globalRateLimit.__sphereRateLimitStore = store;

function cleanup(now: number) {
  const lastCleanup = globalRateLimit.__sphereRateLimitLastCleanup ?? 0;
  if (now - lastCleanup < 60_000) return;
  globalRateLimit.__sphereRateLimitLastCleanup = now;

  for (const [key, bucket] of store.entries()) {
    if (bucket.resetAt <= now) store.delete(key);
  }
}

export function getClientIp(req: NextRequest) {
  const forwardedFor = req.headers.get("x-forwarded-for")?.split(",")[0]?.trim();
  return (
    forwardedFor ||
    req.headers.get("x-real-ip") ||
    req.headers.get("cf-connecting-ip") ||
    "local"
  );
}

export function checkRateLimit(
  req: NextRequest,
  namespace: string,
  { limit, windowMs, key }: RateLimitOptions,
) {
  const now = Date.now();
  cleanup(now);

  const id = `${namespace}:${key ?? getClientIp(req)}`;
  const current = store.get(id);
  const bucket = current && current.resetAt > now
    ? current
    : { count: 0, resetAt: now + windowMs };

  bucket.count += 1;
  store.set(id, bucket);

  const remaining = Math.max(0, limit - bucket.count);
  const retryAfterSeconds = Math.max(1, Math.ceil((bucket.resetAt - now) / 1000));
  const baseHeaders: Record<string, string> = {
    "X-RateLimit-Limit": String(limit),
    "X-RateLimit-Remaining": String(remaining),
    "X-RateLimit-Reset": String(Math.ceil(bucket.resetAt / 1000)),
  };

  if (bucket.count <= limit) {
    return {
      limited: false,
      remaining,
      retryAfterSeconds,
      headers: baseHeaders,
    };
  }

  return {
    limited: true,
    remaining: 0,
    retryAfterSeconds,
    headers: {
      ...baseHeaders,
      "Retry-After": String(retryAfterSeconds),
      "X-RateLimit-Remaining": "0",
    },
  };
}

export function rateLimitResponse(result: ReturnType<typeof checkRateLimit>) {
  return NextResponse.json(
    {
      error: "Too many requests. Please try again shortly.",
      retry_after_seconds: result.retryAfterSeconds,
    },
    { status: 429, headers: result.headers },
  );
}
