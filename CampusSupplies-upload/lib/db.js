import { neon } from "@neondatabase/serverless";
import bcrypt from "bcryptjs";

import { DAILY_AI_LIMIT, AI_DAY_TIMEZONE } from "./plans";

export { FREE_AI_LIMIT, DAILY_AI_LIMIT } from "./plans";

let _neon;
let _ready;

function client() {
  if (!process.env.DATABASE_URL) {
    throw new Error("DATABASE_URL is not set. Add your Neon connection string to Vercel's Environment Variables (or .env.local).");
  }
  _neon ??= neon(process.env.DATABASE_URL);
  return _neon;
}

// Creates the tables and the demo account the first time the app talks to Neon.
// Safe to run again: every step checks before it changes anything.
async function setup() {
  const db = client();
  await db`
    CREATE TABLE IF NOT EXISTS users (
      id            SERIAL PRIMARY KEY,
      email         TEXT UNIQUE NOT NULL,
      name          TEXT NOT NULL,
      password_hash TEXT NOT NULL,
      plan          TEXT NOT NULL DEFAULT 'free',
      ai_uses       INTEGER NOT NULL DEFAULT 0,
      stripe_customer_id TEXT,
      created_at    TIMESTAMPTZ NOT NULL DEFAULT now()
    )`;
  // Daily AI usage: which day the count is for, and how many requests that day.
  // Added separately so databases created before this change get the columns too.
  await db`ALTER TABLE users ADD COLUMN IF NOT EXISTS ai_day DATE`;
  await db`ALTER TABLE users ADD COLUMN IF NOT EXISTS ai_day_count INTEGER NOT NULL DEFAULT 0`;
  await db`ALTER TABLE users ADD COLUMN IF NOT EXISTS stripe_subscription_id TEXT`;
  // Wrong-password counts, used to slow down password guessing (lib/loginLimit.js).
  await db`
    CREATE TABLE IF NOT EXISTS login_failures (
      key          TEXT PRIMARY KEY,
      failures     INTEGER NOT NULL,
      window_start TIMESTAMPTZ NOT NULL
    )`;
  await db`
    CREATE TABLE IF NOT EXISTS listings (
      id          SERIAL PRIMARY KEY,
      user_id     INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      title       TEXT NOT NULL,
      description TEXT NOT NULL,
      category    TEXT NOT NULL,
      condition   TEXT NOT NULL,
      price_cents INTEGER NOT NULL,
      pickup_note TEXT,
      created_at  TIMESTAMPTZ NOT NULL DEFAULT now()
    )`;

  // The grader's demo login. Required by the assignment, so it's the default.
  const DEMO_EMAIL = process.env.DEMO_EMAIL || "demo@demo.com";
  const DEMO_PASSWORD = process.env.DEMO_PASSWORD || "password123!";

  const email = DEMO_EMAIL.trim().toLowerCase();
  const [existing] = await db`SELECT id, password_hash FROM users WHERE email = ${email}`;
  let demoId = existing?.id;
  if (!existing) {
    const hash = await bcrypt.hash(DEMO_PASSWORD, 10);
    [{ id: demoId }] = await db`
      INSERT INTO users (email, name, password_hash, plan)
      VALUES (${email}, 'Demo Student', ${hash}, 'pro')
      ON CONFLICT (email) DO UPDATE SET plan = 'pro'
      RETURNING id`;
  } else {
    // Keep the demo account on Pro and in sync with the current DEMO_PASSWORD.
    const same = await bcrypt.compare(DEMO_PASSWORD, existing.password_hash);
    if (same) {
      await db`UPDATE users SET plan = 'pro' WHERE id = ${demoId}`;
    } else {
      const hash = await bcrypt.hash(DEMO_PASSWORD, 10);
      await db`UPDATE users SET plan = 'pro', password_hash = ${hash} WHERE id = ${demoId}`;
    }
  }

  const [{ count }] = await db`SELECT count(*)::int AS count FROM listings WHERE user_id = ${demoId}`;
  if (count === 0) {
    await db`
      INSERT INTO listings (user_id, title, description, category, condition, price_cents, pickup_note) VALUES
      (${demoId}, 'Grey 3-seat couch, lightly used', 'Comfy grey fabric couch from our living room. No stains or tears, cushions still firm. About 80 inches long, so bring a friend and a van or SUV.', 'Seating', 'Good', 4500, 'Near campus, available May 8-12'),
      (${demoId}, 'White IKEA desk with drawer', 'Simple white desk that fits a dorm room. Light scratches on top, drawer slides smoothly. Legs unscrew for easy transport.', 'Tables & Desks', 'Good', 2000, 'Pick up any weekday after 4pm'),
      (${demoId}, 'Warm-white string lights (2 sets)', 'Two 20-foot plug-in string lights. All bulbs work. Great for dorm walls.', 'Lighting', 'Like new', 800, 'Can meet on campus')`;
  }
}

// Claims one of today's AI requests for this user, in a single database step so
// two requests sent at once can't both slip past the limit.
// Returns how many the user has left today, or null if they've hit the limit.
export async function reserveAiRequest(userId) {
  const rows = await sql`
    UPDATE users SET
      ai_day_count = CASE WHEN ai_day = (now() AT TIME ZONE ${AI_DAY_TIMEZONE})::date
                          THEN ai_day_count + 1 ELSE 1 END,
      ai_day = (now() AT TIME ZONE ${AI_DAY_TIMEZONE})::date
    WHERE id = ${userId}
      AND (ai_day IS DISTINCT FROM (now() AT TIME ZONE ${AI_DAY_TIMEZONE})::date
           OR ai_day_count < ${DAILY_AI_LIMIT})
    RETURNING ai_day_count`;
  return rows.length ? DAILY_AI_LIMIT - rows[0].ai_day_count : null;
}

// Gives back a request claimed by reserveAiRequest when the AI call failed,
// so errors don't use up someone's daily allowance.
export async function releaseAiRequest(userId) {
  await sql`
    UPDATE users SET ai_day_count = GREATEST(ai_day_count - 1, 0)
    WHERE id = ${userId} AND ai_day = (now() AT TIME ZONE ${AI_DAY_TIMEZONE})::date`;
}

// Use like: await sql`SELECT * FROM users WHERE id = ${id}`
export async function sql(strings, ...values) {
  const db = client();
  _ready ??= setup().catch((err) => {
    _ready = undefined; // try again on the next request
    throw err;
  });
  await _ready;
  return db(strings, ...values);
}
