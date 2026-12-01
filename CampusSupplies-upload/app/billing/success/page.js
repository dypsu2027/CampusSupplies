import Link from "next/link";
import { redirect } from "next/navigation";
import { currentUser } from "@/lib/auth";
import { stripe } from "@/lib/stripe";
import { DAILY_AI_LIMIT } from "@/lib/db";
import { activateFromCheckoutSession } from "@/lib/billing";

export const metadata = { title: "Welcome to Seller Pro" };
export const dynamic = "force-dynamic";

// Asks Stripe directly (server to server) for this checkout. The session_id in the
// address bar is only used to look it up; nothing the browser sends is trusted as
// proof of payment. The Stripe webhook does the same upgrade in the background, so
// paid access is saved even if this page never loads.
async function retrieveOwnCheckout(sessionId, userId) {
  if (!sessionId || !process.env.STRIPE_SECRET_KEY) return null;
  try {
    const s = await stripe().checkout.sessions.retrieve(sessionId);
    return s.client_reference_id === String(userId) ? s : null; // must be this user's checkout
  } catch (err) {
    console.error("Couldn't confirm checkout with Stripe:", err);
    return null;
  }
}

export default async function Success({ searchParams }) {
  const user = await currentUser();
  if (!user) redirect("/login");
  const { session_id } = await searchParams;

  let upgraded = user.plan === "pro"; // e.g. the webhook already did it
  const session = await retrieveOwnCheckout(session_id, user.id);
  if (session && (await activateFromCheckoutSession(session)) === user.id) {
    upgraded = true;
  }

  return (
    <main className="narrow stack">
      <span className="label">Billing</span>
      <h1>{upgraded ? "You're on Seller Pro" : "We couldn't confirm your payment"}</h1>
      <p className="muted">
        {upgraded
          ? `Thanks! Your account now has up to ${DAILY_AI_LIMIT} AI listings a day and featured placement.`
          : "Stripe hasn't confirmed a payment for your account. If you just paid, refresh this page in a moment. Otherwise head back to your account and try again. You haven't been upgraded or charged twice."}
      </p>
      <Link className="btn" href="/dashboard">Go to your account</Link>
    </main>
  );
}
