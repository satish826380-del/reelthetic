'use client';

/**
 * The signed-in person's button in the header. It opens a small panel with their name and email, plan, credits,
 * the way to upgrade, and sign out. The dashboard hands it the account it already loaded; on other pages it asks
 * the server the first time it is opened, so those pages stay light.
 */
import { ArrowUpRight, LayoutDashboard, LogOut, Zap } from 'lucide-react';
import Link from 'next/link';
import { useEffect, useId, useRef, useState } from 'react';
import { go, href } from '../lib/router';
import { cx, day } from '../lib/utils';
import { startSession, useSession } from '../store/session';

export interface AccountSummary {
  /** False while credits are switched off on the server; the rest is then missing. */
  credits: boolean;
  plan?: string;
  monthly_credits?: number;
  balance?: number;
  monthly_left?: number;
  topup_left?: number;
  cycle_end?: string;
}

export function ProfileMenu({ account: given, onDashboard }: { account?: AccountSummary | null; onDashboard?: boolean }) {
  const user = useSession((s) => s.user);
  const [open, setOpen] = useState(false);
  const [fetched, setFetched] = useState<AccountSummary | null>(null);
  const [failed, setFailed] = useState(false);
  const box = useRef<HTMLDivElement>(null);
  const button = useRef<HTMLButtonElement>(null);
  const id = useId();
  const account = given ?? fetched;

  // Asks again each time it opens, so credits just spent in Claude show up. The dashboard brings its own.
  useEffect(() => {
    if (!open || onDashboard) return;
    let live = true;
    setFailed(false);
    fetch('/api/account', { credentials: 'include' })
      .then((r) => (r.ok ? r.json() : Promise.reject()))
      .then((a: AccountSummary) => live && setFetched(a))
      .catch(() => live && setFailed(true));
    return () => {
      live = false;
    };
  }, [open, onDashboard]);

  useEffect(() => {
    if (!open) return;
    const key = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      setOpen(false);
      button.current?.focus();
    };
    const outside = (e: PointerEvent) => !box.current?.contains(e.target as Node) && setOpen(false);
    addEventListener('keydown', key);
    addEventListener('pointerdown', outside);
    return () => {
      removeEventListener('keydown', key);
      removeEventListener('pointerdown', outside);
    };
  }, [open]);

  if (!user) return null;
  const initial = (user.name.trim()[0] ?? user.email[0]).toUpperCase();

  const signOut = () => {
    setOpen(false);
    go('home');
    void useSession.getState().signOut();
  };

  return (
    <div ref={box} className="relative">
      <button
        ref={button}
        type="button"
        aria-label="Your profile"
        aria-expanded={open}
        aria-controls={id}
        onClick={() => setOpen(!open)}
        className={cx('tap flex h-10 items-center gap-2 rounded-full p-1 transition-colors', account?.credits && 'pr-3', open ? 'bg-hover' : 'bg-raised hover:bg-hover')}
      >
        <Avatar initial={initial} className="size-8 text-[14px]" />
        {account?.credits && (
          <span className="tnum text-[13.5px] font-medium">
            {account.balance}
            <span className="text-secondary"> credit{account.balance === 1 ? '' : 's'}</span>
          </span>
        )}
      </button>

      {open && (
        <div id={id} className="fixed inset-x-4 top-[66px] z-50 rounded-[22px] sm:absolute sm:inset-x-auto sm:right-0 sm:top-[calc(100%+8px)] sm:w-[320px] bg-panel p-2 shadow-float">
          <div className="flex items-center gap-3 px-3 pb-3 pt-2.5">
            <Avatar initial={initial} className="size-11 text-[18px]" />
            <div className="min-w-0">
              <p className="truncate text-[15px] font-semibold">{user.name}</p>
              <p className="truncate text-[13px] text-secondary">{user.email}</p>
            </div>
          </div>

          {account ? <Plan account={account} onUpgrade={() => setOpen(false)} /> : <p role="status" className="min-h-[168px] rounded-[16px] bg-raised p-4 text-[13.5px] text-secondary">{failed ? 'Couldn’t load your credits. Close this and try again.' : 'Loading your credits…'}</p>}

          <div className="mt-2">
            {!onDashboard && (
              <Link href={href('app')} className={ROW}>
                <LayoutDashboard size={16} aria-hidden /> Dashboard
              </Link>
            )}
            <button type="button" onClick={signOut} className={ROW}>
              <LogOut size={16} aria-hidden /> Sign out
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

const ROW = 'flex h-11 w-full items-center gap-2.5 rounded-[14px] px-3 text-left text-[14px] text-secondary transition-colors hover:bg-raised hover:text-primary';

function Avatar({ initial, className }: { initial: string; className: string }) {
  return (
    <span aria-hidden className={cx('grid shrink-0 place-items-center rounded-full bg-[linear-gradient(180deg,#1D4DFF,#0A9DFF)] font-semibold text-white shadow-[inset_0_1px_0_rgba(255,255,255,.45)]', className)}>
      {initial}
    </span>
  );
}

function Plan({ account, onUpgrade }: { account: AccountSummary; onUpgrade: () => void }) {
  if (!account.credits) {
    return <p className="rounded-[16px] bg-raised p-4 text-[13.5px] leading-snug text-secondary">Credits are coming soon. Until then, editing is free.</p>;
  }
  const { plan = 'free', balance = 0, monthly_left = 0, monthly_credits = 0, topup_left = 0 } = account;
  const share = monthly_credits ? Math.min(100, (monthly_left / monthly_credits) * 100) : 0;
  return (
    <div className="rounded-[16px] bg-raised p-4">
      <div className="flex items-center justify-between gap-3">
        <p className="flex items-baseline gap-1.5">
          <span className="tnum text-[30px] font-semibold leading-none tracking-tight">{balance}</span>
          <span className="text-[13.5px] text-secondary">credit{balance === 1 ? '' : 's'} left</span>
        </p>
        <span className="rounded-full bg-accent/15 px-2.5 py-1 text-[12.5px] font-medium capitalize text-accent-hover">{plan} plan</span>
      </div>
      <div aria-hidden className="mt-4 h-1.5 overflow-hidden rounded-full bg-white/10">
        <div className="h-full rounded-full bg-accent" style={{ width: `${share}%` }} />
      </div>
      <dl className="tnum mt-3 space-y-1.5 text-[13px]">
        <div className="flex justify-between gap-3">
          <dt className="text-secondary">This month</dt>
          <dd>{monthly_left} of {monthly_credits}</dd>
        </div>
        {topup_left > 0 && (
          <div className="flex justify-between gap-3">
            <dt className="text-secondary">Bonus and top-up</dt>
            <dd>{topup_left}</dd>
          </div>
        )}
        <div className="flex justify-between gap-3">
          <dt className="text-secondary">Renews</dt>
          <dd>{day(account.cycle_end)}</dd>
        </div>
      </dl>
      <Link href="/pricing" onClick={onUpgrade} className="btn-primary mt-4 h-10 w-full !text-[14px]">
        <Zap size={15} aria-hidden /> {plan === 'pro' ? 'Get more credits' : 'Upgrade plan'}
      </Link>
    </div>
  );
}

/** The right end of the pricing page's header: the profile when signed in, or the way in. */
export function AccountNav() {
  const { user, ready } = useSession();
  useEffect(() => startSession(), []);
  if (!ready) return <span className="h-10" />;
  return user ? (
    <div className="flex items-center gap-1.5">
      <Link href={href('app')} className="btn-ghost h-9 px-3 !text-[14px]">Dashboard</Link>
      <ProfileMenu />
    </div>
  ) : (
    <Link href={href('signin')} className="btn-ghost h-9 px-3 !text-[14px]">
      Sign in <ArrowUpRight size={14} aria-hidden />
    </Link>
  );
}
