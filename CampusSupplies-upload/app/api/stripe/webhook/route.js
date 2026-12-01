import { NextResponse } from "next/server";
import { stripe } from "@/lib/stripe";
import { activateFromCheckoutSession, syncSubscription } from "@/lib/billing";

// Stripe calls this address directly whenever a payment or subscription changes,
// so paid access is saved even if the buyer closes the tab before the thank-you
// page loads, and removed when a subscription is cancelled.
//
// Setup: Stripe Dashboard > Developers > Webhooks > Add endpoint
//   URL:    https://<your-site>.vercel.app/api/stripe/webhook
//   Events: checkout.session.completed, checkout.session.async_payment_succeeded,
//           customer.subscription.updated, customer.subscription.deleted
// Then put the endpoint's signing secret (starts with whsec_) in Vercel as
// STRIPE_WEBHOOK_SECRET.
export async function POST(request) {
  const secret = process.env.STRIPE_WEBHOOK_SECRET;
  if (!secret || !process.env.STRIPE_SECRET_KEY) {
    console.error("Stripe webhook error: STRIPE_WEBHOOK_SECRET or STRIPE_SECRET_KEY is not set");
    return NextResponse.json({ error: "Webhook not configured" }, { status: 500 });
  }

  // The signature is checked against the exact raw text Stripe sent, so read it
  // as text (not JSON) before anything else touches it.
  const body = await request.text();
  const signature = request.headers.get("stripe-signature");

  let event;
  try {
    event = stripe().webhooks.constructEvent(body, signature ?? "", secret);
  } catch (err) {
    // Not from Stripe, or tampered with: ignore it.
    console.error("Stripe webhook signature check failed:", err.message);
    return NextResponse.json({ error: "Invalid signature" }, { status: 400 });
  }

  try {
    switch (event.type) {
      case "checkout.session.completed":
      case "checkout.session.async_payment_succeeded":
        await activateFromCheckoutSession(event.data.object);
        break;
      case "customer.subscription.updated":
      case "customer.subscription.deleted":
        await syncSubscription(event.data.object);
        break;
      default:
        // Other events aren't needed.
        break;
    }
  } catch (err) {
    // Tell Stripe it failed so it retries later (e.g. if the database was briefly down).
    console.error(`Stripe webhook error handling ${event.type}:`, err);
    return NextResponse.json({ error: "Handler failed" }, { status: 500 });
  }

  return NextResponse.json({ received: true });
}
