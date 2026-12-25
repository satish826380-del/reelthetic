/**
 * /pricing: plans, the top-up and style unlocks.
 * There is no payment gateway yet, so the buttons say payments open soon. Prices come from PRICING in
 * server/credits.ts, the same numbers the MCP tools use.
 *
 * Colours: blue is for plans and credits, gold only for Premium styles, as on the dashboard's badges.
 */
import { Check, Crown } from 'lucide-react';
import type { Metadata } from 'next';
import Link from 'next/link';
import type { ReactNode } from 'react';
import { AccountNav } from '../../components/ProfileMenu';
import { Logo } from '../../components/Logo';
import { Wordmark } from '../../components/Wordmark';
import { cx } from '../../lib/utils';
import { MAX_SECONDS, PRICING, SECONDS_PER_CREDIT } from '../../../server/credits.ts';

export const metadata: Metadata = {
  title: 'Pricing · Reelthetic',
  description: 'Reelthetic plans and credits: start free, then pick a monthly plan by how many reels you post. One credit covers up to 30 seconds of video.',
  alternates: { canonical: '/pricing' },
};

const inr = (n: number) => `₹${n}`;
/** Minutes of video a number of credits covers, at 30 s per credit. */
const minutes = (credits: number) => (credits * SECONDS_PER_CREDIT) / 60;
const perCredit = (price: number, credits: number) => `₹${(price / credits).toFixed(1)} per credit`;

type PlanId = (typeof PRICING.plans)[number]['id'];

/** How each plan's card looks: plain, tinted blue, then solid blue for the biggest. */
const LOOK: Record<PlanId, { card: string; soft: string; tick: string; button: string }> = {
  free: { card: 'card-lift', soft: 'text-secondary', tick: 'bg-white/10 text-white/80', button: 'border border-line bg-raised text-secondary' },
  creator: {
    card: 'bg-[linear-gradient(180deg,#0B2238_0%,#101418_100%)] shadow-[inset_0_0_0_1px_rgba(10,157,255,.45),inset_0_1px_0_rgba(255,255,255,.08)]',
    soft: 'text-secondary',
    tick: 'bg-accent/20 text-accent-hover',
    button: 'border border-accent/40 bg-accent/15 text-accent-hover',
  },
  pro: {
    card: 'bg-[linear-gradient(165deg,#1D4DFF_0%,#0B6FC4_100%)] shadow-[inset_0_1px_0_rgba(255,255,255,.4),0_24px_60px_-28px_rgba(10,120,255,.9)]',
    soft: 'text-white/85',
    tick: 'bg-white/20 text-white',
    button: 'bg-white text-ink',
  },
};

export default function PricingPage() {
  const { plans, topup, unlock } = PRICING;
  const maxCredits = MAX_SECONDS / SECONDS_PER_CREDIT;

  return (
    <div className="h-[100dvh] overflow-y-auto bg-bg text-primary">
      <header className="sticky top-0 z-30 bg-bg/80 backdrop-blur-xl">
        <nav aria-label="Main" className="mx-auto flex h-16 max-w-[1100px] items-center justify-between px-4 md:px-6">
          <Link href="/" rel="home" className="tap inline-flex items-center gap-2 rounded-md text-[23px]">
            <Logo /><Wordmark />
          </Link>
          <AccountNav />
        </nav>
      </header>

      <main className="mx-auto max-w-[1100px] px-4 pb-20 pt-6 md:px-6">
        <h1 className="hero-title text-[clamp(36px,5vw,56px)] leading-[1.05]">Pick how much you post</h1>
        <p className="mt-3 max-w-[60ch] text-[15px] leading-relaxed text-secondary">
          1 credit covers up to {SECONDS_PER_CREDIT} seconds of video, rounded up, so a 45-second video costs 2 credits. One edit can be
          up to {MAX_SECONDS / 60} minutes ({maxCredits} credits).
        </p>
        <p role="status" className="mt-5 rounded-[14px] bg-accent/10 px-4 py-3 text-[14px] text-primary">
          Payments open soon. Until then, every account gets the free plan.
        </p>

        <h2 className="sr-only">Monthly plans</h2>
        <ul className="mt-8 grid gap-4 md:grid-cols-3">
          {plans.map((p) => {
            const look = LOOK[p.id];
            return (
              <li key={p.id} className={cx('flex flex-col rounded-[26px] p-5 sm:p-6', look.card)}>
                <h3 className="text-[17px] font-semibold">{p.name}</h3>
                <Price amount={p.price_inr ? inr(p.price_inr) : '₹0'} per="a month" soft={look.soft} />
                <p className={cx('tnum mt-2 min-h-[20px] text-[13.5px]', look.soft)}>
                  {p.price_inr ? perCredit(p.price_inr, p.monthly_credits) : 'No card needed'}
                </p>
                <Ticks tick={look.tick}>
                  {[
                    <><b className="font-semibold">{p.monthly_credits} credits</b> every month</>,
                    `Up to ${minutes(p.monthly_credits)} minutes of video`,
                    p.every_style ? <><b className="font-semibold">Every style unlocked</b>, Premium included</> : 'Every Basic style',
                    'Free changes to a video for 48 hours',
                  ]}
                </Ticks>
                <Soon className={look.button}>{p.price_inr ? 'Coming soon' : 'Included'}</Soon>
              </li>
            );
          })}
        </ul>
        <p className="mt-3 text-[13px] text-secondary">Unused monthly credits end with the billing month. Premium styles are unlocked for as long as you are on Creator or Pro.</p>

        <section aria-labelledby="topup-h" className="card-lift mt-10 flex flex-col gap-5 rounded-[26px] p-5 sm:p-6 md:flex-row md:items-center md:justify-between">
          <div>
            <h2 id="topup-h" className="text-[17px] font-semibold">Top-up</h2>
            <p className="mt-1.5 max-w-[56ch] text-[14px] leading-relaxed text-secondary">
              {topup.credits} extra credits, up to {minutes(topup.credits)} minutes of video. They last {topup.valid_months} months and are
              used after your monthly ones.
            </p>
          </div>
          <div className="flex shrink-0 items-center justify-between gap-5">
            <p className="tnum text-[32px] font-semibold leading-none tracking-tight">
              {inr(topup.price_inr)} <span className="text-[14px] font-normal tracking-normal text-secondary">once</span>
            </p>
            <Soon className="border border-line bg-raised text-secondary" inline>Coming soon</Soon>
          </div>
        </section>

        <section aria-labelledby="premium-h" className="mt-12">
          <h2 id="premium-h" className="flex items-center gap-2.5 text-[24px] font-semibold tracking-tight">
            <Crown size={22} className="text-gold" aria-hidden /> Premium styles
          </h2>
          <p className="mt-1.5 text-[14px] text-secondary">Included in Creator and Pro. On the Free plan, pay once and keep the style forever. Edits still use credits as normal.</p>
          <div className="mt-4 grid gap-4 md:grid-cols-2">
            <div className="flex flex-col rounded-[26px] bg-[linear-gradient(180deg,#2A2110_0%,#141312_100%)] p-5 shadow-[inset_0_0_0_1px_rgba(245,196,81,.4),inset_0_1px_0_rgba(255,255,255,.08)] sm:p-6">
              <h3 className="text-[17px] font-semibold">One style</h3>
              <Price amount={inr(unlock.single_inr)} per="once" soft="text-secondary" className="text-gold" />
              <Ticks tick="bg-gold/20 text-gold">{['Any one Premium style', 'Yours forever']}</Ticks>
              <Soon className="border border-gold/40 bg-gold/10 text-gold">Coming soon</Soon>
            </div>
            <div className="flex flex-col rounded-[26px] bg-[linear-gradient(165deg,#FFE08A_0%,#F5C451_45%,#D9962B_100%)] p-5 text-ink shadow-[inset_0_1px_0_rgba(255,255,255,.7),0_24px_60px_-28px_rgba(245,180,60,.7)] sm:p-6">
              <h3 className="text-[17px] font-semibold">All Premium styles</h3>
              <Price amount={inr(unlock.bundle_inr)} per="once" soft="text-ink/80" />
              <Ticks tick="bg-ink/15 text-ink">{['Every Premium style, now and in the future', 'Yours forever']}</Ticks>
              <Soon className="bg-ink text-white">Coming soon</Soon>
            </div>
          </div>
        </section>
      </main>
    </div>
  );
}

function Price({ amount, per, soft, className }: { amount: string; per: string; soft: string; className?: string }) {
  return (
    <p className={cx('tnum mt-4 text-[46px] font-semibold leading-none tracking-[-0.04em]', className)}>
      {amount} <span className={cx('text-[15px] font-normal tracking-normal', soft)}>{per}</span>
    </p>
  );
}

function Ticks({ tick, children }: { tick: string; children: ReactNode[] }) {
  return (
    <ul className="mb-6 mt-5 space-y-2.5 text-[14px]">
      {children.map((c, i) => (
        <li key={i} className="flex items-start gap-2.5">
          <span aria-hidden className={cx('mt-px grid size-[18px] shrink-0 place-items-center rounded-full', tick)}>
            <Check size={11} strokeWidth={3} />
          </span>
          <span>{c}</span>
        </li>
      ))}
    </ul>
  );
}

/** A button that can't be pressed yet. It stays easy to read instead of fading out. */
function Soon({ className, inline, children }: { className: string; inline?: boolean; children: ReactNode }) {
  return (
    <button type="button" disabled className={cx('btn h-11 px-5 !text-[14px] disabled:!opacity-100', !inline && 'mt-auto w-full', className)}>
      {children}
    </button>
  );
}
