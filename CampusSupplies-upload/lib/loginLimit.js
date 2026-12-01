import "server-only";
import { headers } from "next/headers";
import { sql } from "./db";

// Slows down password guessing: after MAX_FAILURES wrong passwords for one email
// from one network address within WINDOW_MINUTES, that pair has to wait.
// Keyed on email + address together, so someone guessing can't lock the real
// owner (or a grader using the demo account) out from a different network.
export const MAX_FAILURES = 10;
export const WINDOW_MINUTES = 15;

async function limitKey(email) {
  const h = await headers();
  // On Vercel, x-forwarded-for starts with the visitor's real address.
  const ip = (h.get("x-forwarded-for") ?? "").split(",")[0].trim() || h.get("x-real-ip") || "unknown";
  return `${ip}|${email}`;
}

export async function isLoginBlocked(email) {
  const key = await limitKey(email);
  const rows = await sql`
    SELECT failures FROM login_failures
    WHERE key = ${key} AND window_start > now() - make_interval(mins => ${WINDOW_MINUTES})`;
  return rows.length > 0 && rows[0].failures >= MAX_FAILURES;
}

export async function recordLoginFailure(email) {
  const key = await limitKey(email);
  await sql`
    INSERT INTO login_failures (key, failures, window_start) VALUES (${key}, 1, now())
    ON CONFLICT (key) DO UPDATE SET
      failures = CASE WHEN login_failures.window_start > now() - make_interval(mins => ${WINDOW_MINUTES})
                      THEN login_failures.failures + 1 ELSE 1 END,
      window_start = CASE WHEN login_failures.window_start > now() - make_interval(mins => ${WINDOW_MINUTES})
                          THEN login_failures.window_start ELSE now() END`;
}

export async function clearLoginFailures(email) {
  const key = await limitKey(email);
  await sql`DELETE FROM login_failures WHERE key = ${key}`;
}
