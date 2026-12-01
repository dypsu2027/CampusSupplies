import "server-only";
import { sql } from "./db";

// Shared by the thank-you page (app/billing/success/page.js) and the Stripe webhook
// (app/api/stripe/webhook/route.js), so both apply exactly the same rules.

const idOf = (v) => (typeof v === "string" ? v : v?.id ?? null);

// True only when Stripe says this Checkout Session finished AND the money arrived.
export function isPaidCheckout(session) {
  return (
    session?.mode === "subscription" &&
    session.status === "complete" &&
    session.payment_status === "paid" &&
    /^\d+$/.test(session.client_reference_id ?? "")
  );
}

// Unlocks Seller Pro for the user who paid, and saves their Stripe ids in Neon.
// The session must come from Stripe itself (retrieved with the secret key, or
// delivered in a webhook whose signature checked out). Safe to run more than once.
// Returns the user id that was upgraded, or null if the payment isn't confirmed.
export async function activateFromCheckoutSession(session) {
  if (!isPaidCheckout(session)) return null;
  const userId = Number(session.client_reference_id);
  const rows = await sql`
    UPDATE users
    SET plan = 'pro',
        stripe_customer_id = ${idOf(session.customer)},
        stripe_subscription_id = ${idOf(session.subscription)}
    WHERE id = ${userId}
    RETURNING id`;
  return rows.length ? userId : null;
}

// Subscription states that mean the person is no longer paying.
const ENDED = new Set(["canceled", "unpaid", "incomplete_expired", "paused"]);

// Keeps the plan in Neon in step with the subscription in Stripe.
// Only touches the account linked to this exact subscription, so accounts without
// a Stripe subscription (like the demo account) are never changed.
export async function syncSubscription(subscription) {
  if (!subscription?.id) return;
  if (ENDED.has(subscription.status)) {
    await sql`UPDATE users SET plan = 'free' WHERE stripe_subscription_id = ${subscription.id}`;
  } else if (subscription.status === "active" || subscription.status === "trialing") {
    await sql`UPDATE users SET plan = 'pro' WHERE stripe_subscription_id = ${subscription.id}`;
  }
  // "past_due" and "incomplete": Stripe is still retrying the card, so leave access as it is.
}
