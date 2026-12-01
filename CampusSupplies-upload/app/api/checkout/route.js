import { NextResponse } from "next/server";
import { currentUser } from "@/lib/auth";
import { stripe, PRO } from "@/lib/stripe";
import { DAILY_AI_LIMIT } from "@/lib/plans";

// Creates a Stripe Checkout session on the server and sends the browser to it.
// The price comes from lib/plans.js, never from the browser, so it can't be changed by the buyer.
// Paid access is NOT granted here - only on /billing/success after Stripe confirms payment.
export async function POST(req) {
  const origin = new URL(req.url).origin;
  const user = await currentUser();
  if (!user) return NextResponse.redirect(`${origin}/login`, 303);
  if (user.plan === "pro") return NextResponse.redirect(`${origin}/dashboard`, 303);

  if (!process.env.STRIPE_SECRET_KEY) {
    console.error("Checkout error: STRIPE_SECRET_KEY is not set");
    return NextResponse.redirect(`${origin}/dashboard?checkout=unavailable`, 303);
  }

  try {
    const session = await stripe().checkout.sessions.create({
      mode: "subscription",
      customer_email: user.email,
      client_reference_id: String(user.id), // checked again on the success page
      metadata: { user_id: String(user.id) },
      subscription_data: { metadata: { user_id: String(user.id) } },
      line_items: [
        {
          quantity: 1,
          price_data: {
            currency: "usd",
            unit_amount: PRO.priceCents,
            recurring: { interval: PRO.interval },
            product_data: {
              name: PRO.name,
              description: `Up to ${DAILY_AI_LIMIT} AI listings a day and featured placement on Reduce, Reuse, CampusSupplies`,
            },
          },
        },
      ],
      success_url: `${origin}/billing/success?session_id={CHECKOUT_SESSION_ID}`,
      cancel_url: `${origin}/dashboard?checkout=cancelled`,
    });
    return NextResponse.redirect(session.url, 303);
  } catch (err) {
    console.error("Checkout error:", err);
    return NextResponse.redirect(`${origin}/dashboard?checkout=error`, 303);
  }
}
