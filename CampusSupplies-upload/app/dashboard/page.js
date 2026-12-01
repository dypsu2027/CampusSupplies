import { redirect } from "next/navigation";
import { currentUser } from "@/lib/auth";
import { sql, FREE_AI_LIMIT, DAILY_AI_LIMIT } from "@/lib/db";
import { PRO, PRO_FEATURES } from "@/lib/plans";
import ListingHelper from "./ListingHelper";

export const metadata = { title: "Dashboard · Reduce, Reuse, CampusSupplies" };
export const dynamic = "force-dynamic";

export default async function Dashboard({ searchParams }) {
  const user = await currentUser();
  if (!user) redirect("/login");
  const { checkout } = await searchParams;
  const pro = user.plan === "pro";
  const usesLeft = pro ? null : Math.max(0, FREE_AI_LIMIT - user.ai_uses);
  const dailyLeft = Math.max(0, DAILY_AI_LIMIT - user.ai_today);
  const mine = await sql`SELECT id, title, price_cents, category, created_at FROM listings WHERE user_id = ${user.id} ORDER BY created_at DESC`;

  return (
    <main>
      <section className="stack">
        <div className="row">
          <span className="label">Dashboard</span>
          <span className={`pill ${pro ? "pro" : ""}`}>{pro ? "Seller Pro" : "Free plan"}</span>
        </div>
        <h1>Hi, {user.name.split(" ")[0]}</h1>
        {checkout === "cancelled" && <p className="muted">Checkout cancelled. You haven't been charged.</p>}
        {checkout === "unavailable" && <p className="error" role="alert">Payments aren't set up yet (STRIPE_SECRET_KEY is missing). You haven't been charged.</p>}
        {checkout === "error" && <p className="error" role="alert">We couldn't start checkout. Please try again in a minute. You haven't been charged.</p>}
      </section>

      <ListingHelper usesLeft={usesLeft} dailyLeft={dailyLeft} dailyLimit={DAILY_AI_LIMIT} />

      {pro ? (
        <section className="panel" id="upgrade">
          <span className="label">Your plan</span>
          <h3>You're on {PRO.name}</h3>
          <ul className="checks">{PRO_FEATURES.map((f) => <li key={f}>{f}</li>)}</ul>
        </section>
      ) : (
        <section className="panel" id="upgrade">
          <span className="label">{PRO.name} · {PRO.priceLabel}/{PRO.interval}</span>
          <h3>Sell faster with {PRO.name}</h3>
          <ul className="checks">{PRO_FEATURES.map((f) => <li key={f}>{f}</li>)}</ul>
          <p className="muted">Pay securely with Stripe. Cancel any time.</p>
          <form action="/api/checkout" method="POST">
            <button className="btn">Upgrade to {PRO.name} · {PRO.priceLabel}/{PRO.interval}</button>
          </form>
        </section>
      )}

      <section className="stack">
        <h2>Your listings</h2>
        {mine.length === 0 ? (
          <p className="muted">Nothing posted yet. Use the helper above to write your first listing.</p>
        ) : (
          <div className="grid">
            {mine.map((l) => (
              <div key={l.id} className="panel listing-card">
                <span className="price-tag">${(l.price_cents / 100).toFixed(0)}</span>
                <h3>{l.title}</h3>
                <span className="meta">{l.category}</span>
              </div>
            ))}
          </div>
        )}
      </section>
    </main>
  );
}
