// One place for pricing so the homepage, dashboard and Stripe checkout always agree.

export const FREE_AI_LIMIT = 3;

// Every account (free, Pro and demo) gets at most this many AI requests per day.
// The day resets at midnight in AI_DAY_TIMEZONE.
export const DAILY_AI_LIMIT = 25;
export const AI_DAY_TIMEZONE = "America/New_York";

export const PRO = {
  name: "Seller Pro",
  priceCents: 100,
  priceLabel: "$1",
  interval: "month",
  pitch: "A dollar a month: sell one item and it's paid for. Cancel once you've moved out.",
};

// Each feature here is built into the app.
export const FREE_FEATURES = [
  "Unlimited listings and browsing",
  "Made for college students",
  `${FREE_AI_LIMIT} AI-written listings to try it out`,
];

export const PRO_FEATURES = [
  `Up to ${DAILY_AI_LIMIT} AI-written listings a day, with price suggestions`,
  "Featured placement at the top of Browse",
  "Featured badge on every listing you post",
  "Everything in Free",
];
