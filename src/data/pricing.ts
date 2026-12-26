/** Prices, in rupees, for the pricing page, the price card and messages. No server code here, so the browser can use it. Plan credits live in the credit_plans table. */
export const PRICING = {
  // every_style: Premium styles are included for as long as the account is on the plan.
  plans: [
    { id: 'free', name: 'Free', price_inr: 0, monthly_credits: 3, every_style: false },
    { id: 'creator', name: 'Creator', price_inr: 199, monthly_credits: 40, every_style: true },
    { id: 'pro', name: 'Pro', price_inr: 499, monthly_credits: 120, every_style: true },
  ],
  topup: { price_inr: 99, credits: 15, valid_months: 12 },
  // Premium styles: one style forever, or every one forever, including those added later.
  unlock: { single_inr: 199, bundle_inr: 1999 },
  // Bonus top-up credits (12 months): on sign-up, and for both people when a friend joins with a referral link.
  // A referrer is rewarded for at most `referral_cap` friends.
  bonus: { signup: 2, referral: 3, referral_cap: 10 },
} as const;
