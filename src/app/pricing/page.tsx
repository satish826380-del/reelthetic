/**
 * /pricing: plans, the top-up and style unlocks. A plain server page (no editor code loads here).
 * It exists only while NEW_DASHBOARD or CREDITS_ENABLED is on; otherwise it is a 404, so nothing changes for users.
 * There is no payment gateway yet, so the buttons say payments open soon. Prices come from PRICING in
 * server/credits.ts, the same numbers the MCP tools use.
 */
import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { Wordmark } from '../../components/Wordmark';
import { MAX_SECONDS, PRICING, SECONDS_PER_CREDIT } from '../../../server/credits.ts';

export const metadata: Metadata = { title: 'Pricing · Reelthetic' };

const inr = (n: number) => (n === 0 ? 'Free' : `₹${n}`);
/** Minutes of video a number of credits covers, at 30 s per credit. */
const minutes = (credits: number) => (credits * SECONDS_PER_CREDIT) / 60;

export default function PricingPage() {
  if (process.env.NEW_DASHBOARD !== 'true' && process.env.CREDITS_ENABLED !== 'true') notFound();
  const { plans, topup } = PRICING;
  const maxCredits = MAX_SECONDS / SECONDS_PER_CREDIT;

  return (
    <div className="h-[100dvh] overflow-y-auto bg-bg text-primary">
      <nav aria-label="Main" className="mx-auto flex h-16 max-w-[1100px] items-center justify-between px-4 md:px-6">
        <Link href="/" rel="home" className="tap inline-flex items-center rounded-md text-[23px]">
          <Wordmark />
        </Link>
        <Link href="/app" className="btn-ghost h-9 px-3 !text-[14px]">Dashboard</Link>
      </nav>

      <main className="mx-auto max-w-[1100px] px-4 pb-20 pt-6 md:px-6">
        <p className="mb-3 inline-flex items-center rounded-[14px] bg-accent/15 sm:rounded-full px-3 py-1 text-[13px] font-medium text-accent">
          Ready-made styles: Claude edits in one go, with less trial and error and fewer tokens
        </p>
        <h1 className="text-[32px] font-semibold leading-tight tracking-tight md:text-[42px]">Pricing</h1>
        <p className="mt-2 max-w-[640px] text-[15px] leading-relaxed text-secondary">
          Claude edits your video in the chat and sends the finished reel back. 1 credit covers up to {SECONDS_PER_CREDIT} seconds of
          video, rounded up, and one edit can be up to {MAX_SECONDS / 60} minutes ({maxCredits} credits). A 45-second video costs 2
          credits. Changes to the same video within 48 hours are free.
        </p>

        <p role="status" className="mt-6 rounded-[14px] bg-accent/10 px-4 py-3 text-[14px] text-primary">
          Payments open soon. Until then, every account gets the free plan.
        </p>

        <h2 className="mt-10 text-[20px] font-semibold">Monthly plans</h2>
        <ul className="mt-4 grid gap-4 md:grid-cols-3">
          {plans.map((p) => (
            <li key={p.id} className="card-lift flex flex-col rounded-[24px] p-5 sm:p-6">
              <h3 className="text-[17px] font-semibold">{p.name}</h3>
              <p className="mt-3 text-[36px] font-semibold leading-none">
                {inr(p.price_inr)}
                {p.price_inr > 0 && <span className="text-[15px] font-normal text-secondary"> / month</span>}
              </p>
              <p className="mt-3 text-[14px] text-secondary">
                {p.monthly_credits} credits a month, up to {minutes(p.monthly_credits)} minutes of video.
              </p>
              <p className="mt-1 text-[13px] text-muted">Unused monthly credits end with the billing month.</p>
              <button type="button" disabled className="btn-outline mt-5 h-10 self-start px-5 !text-[14px]">
                {p.price_inr === 0 ? 'Included' : 'Coming soon'}
              </button>
            </li>
          ))}
        </ul>

        <h2 className="mt-10 text-[20px] font-semibold">Top-up</h2>
        <div className="card-lift mt-4 flex flex-col gap-3 rounded-[24px] p-5 sm:p-6 md:flex-row md:items-center md:justify-between">
          <div>
            <p className="text-[28px] font-semibold leading-none">{inr(topup.price_inr)} <span className="text-[15px] font-normal text-secondary">once</span></p>
            <p className="mt-2 text-[14px] text-secondary">
              {topup.credits} credits, up to {minutes(topup.credits)} minutes of video. They last {topup.valid_months} months.
              Monthly credits are used first, then the top-up that expires soonest.
            </p>
          </div>
          <button type="button" disabled className="btn-outline h-10 shrink-0 self-start px-5 !text-[14px]">Coming soon</button>
        </div>

        <h2 className="mt-10 text-[20px] font-semibold">Premium styles</h2>
        <div className="mt-4 grid gap-4 md:grid-cols-2">
          <div className="card-lift rounded-[24px] p-5 sm:p-6">
            <h3 className="text-[17px] font-semibold">One style</h3>
            <p className="mt-3 text-[28px] font-semibold leading-none">{inr(PRICING.unlock.single_inr)} <span className="text-[15px] font-normal text-secondary">once</span></p>
            <p className="mt-2 text-[14px] text-secondary">Unlock one premium style forever. Edits in it still use credits as normal.</p>
            <button type="button" disabled className="btn-outline mt-5 h-10 px-5 !text-[14px]">Coming soon</button>
          </div>
          <div className="card-lift rounded-[24px] p-5 sm:p-6">
            <h3 className="text-[17px] font-semibold">All premium styles</h3>
            <p className="mt-3 text-[28px] font-semibold leading-none">{inr(PRICING.unlock.bundle_inr)} <span className="text-[15px] font-normal text-secondary">once</span></p>
            <p className="mt-2 text-[14px] text-secondary">
              Unlock every premium style available today, forever. Basic styles are always free to use.
            </p>
            <button type="button" disabled className="btn-outline mt-5 h-10 px-5 !text-[14px]">Coming soon</button>
          </div>
        </div>
      </main>
    </div>
  );
}
