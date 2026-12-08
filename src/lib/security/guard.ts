import { NextRequest, NextResponse } from "next/server";
import { checkRateLimit } from "./rate-limit";

/** Label written to the audit log. The app has no accounts, so every action is "Exam Cell". */
export const AUDIT_ACTOR = "Exam Cell";

export function getClientIp(req: NextRequest): string {
  const forwarded = req.headers.get("x-forwarded-for");
  if (forwarded) return forwarded.split(",")[0]?.trim() || "unknown";
  return req.headers.get("x-real-ip") ?? "unknown";
}

export function isReadOnlyMode(env: NodeJS.ProcessEnv = process.env): boolean {
  return (env.READ_ONLY_MODE ?? "").trim().toLowerCase() === "true";
}

function tooMany(retryAfterSeconds: number): NextResponse {
  return NextResponse.json(
    { error: "Rate limit exceeded. Please wait a moment and try again." },
    { status: 429, headers: { "Retry-After": String(retryAfterSeconds) } }
  );
}

/**
 * Guard for endpoints that change data (upload, solve, seed).
 * 1. Refuses with 403 when READ_ONLY_MODE=true (use this after a public demo is live).
 * 2. Applies a per-IP rate limit so a bot cannot hammer the solver or database.
 * Returns a NextResponse to send back when the request must be refused, otherwise null.
 */
export function guardMutation(req: NextRequest, bucket: string): NextResponse | null {
  if (isReadOnlyMode()) {
    return NextResponse.json(
      { error: "This deployment is read-only. Data changes are disabled." },
      { status: 403 }
    );
  }
  const limit = checkRateLimit(`${bucket}:${getClientIp(req)}`, 20, 60_000);
  return limit.allowed ? null : tooMany(limit.retryAfterSeconds);
}

/** Guard for read endpoints: per-IP rate limit only. */
export function guardRead(
  req: NextRequest,
  bucket: string,
  maxPerMinute = 120
): NextResponse | null {
  const limit = checkRateLimit(`${bucket}:${getClientIp(req)}`, maxPerMinute, 60_000);
  return limit.allowed ? null : tooMany(limit.retryAfterSeconds);
}
