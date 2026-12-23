'use client';

/**
 * The signed-in home (/app): the "How to connect to Claude" button, the styles, credits, recent edits (with refund
 * requests), the referral link and the credit history. Nothing is rendered or exported here: Claude edits the video in the chat and sends the MP4 back.
 * Data comes from /api/account and /api/styles, which only ever return the signed-in user's own rows.
 */
import Link from 'next/link';
import { Check, Copy, Gift, Lock, Unlock, Volume2, VolumeX } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { ProfileMenu } from '../components/ProfileMenu';
import { Logo } from '../components/Logo';
import { Wordmark } from '../components/Wordmark';
import { STYLE_CARDS } from '../data/styles';
import { REF_KEY } from '../lib/referral';
import { href } from '../lib/router';
import { cx, day } from '../lib/utils';
import { useSession } from '../store/session';
import { ConnectGuide } from './ConnectGuide';

type Access = 'basic' | 'premium' | 'unlocked';

interface Style {
  style_id: string;
  name: string;
  description: string;
  preview_image_url: string | null;
  preview_video_url: string | null;
  access?: Access;
}

interface HistoryRow {
  at: string;
  kind: 'grant' | 'spend' | 'refund' | 'expire';
  delta: number;
  balance_after: number;
  note: string;
}

interface Edit {
  id: string;
  style_id: string;
  video_name: string;
  duration_s: string;
  credits: number;
  status: 'active' | 'failed' | 'refunded' | 'refund_denied';
  refund_requested_at: string | null;
  created_at: string;
}

interface Account {
  credits: boolean;
  edits?: Edit[];
  refund_days?: number;
  bonus_claimed?: boolean;
  referral?: { code: string; joined: number; link: string } | null;
  pricing?: { bonus: { signup: number; referral: number; referral_cap: number } };
  mcp_url: string;
  plan?: string;
  monthly_credits?: number;
  balance?: number;
  monthly_left?: number;
  topup_left?: number;
  cycle_end?: string;
  next_topup_expiry?: string | null;
  unlocked_styles?: string[];
  history?: HistoryRow[];
}

/** Low priority: browsers hold video downloads back while more important requests are running, and the reels come first. */
const getJson = (url: string) =>
  fetch(url, { credentials: 'include', priority: 'low' }).then(async (r) => {
    if (r.ok) return r.json();
    if (r.status === 401) void useSession.getState().recheck().catch(() => {});
    // 403 explains itself: this account signs in another way.
    const reason = r.status === 403 ? ((await r.json().catch(() => null)) as { error?: string } | null)?.error : null;
    throw new Error(reason ?? (r.status === 401 ? 'Sign in again.' : 'Could not load your account.'));
  });

/**
 * The site's own styles, shown at once so the reels never wait for the server. /api/styles then adds the
 * Basic, Premium and Unlocked labels (and any style the site has no card for).
 */
const SITE_STYLES: Style[] = STYLE_CARDS.map((c) => ({
  style_id: c.id,
  name: c.name,
  description: c.blurb,
  preview_image_url: c.poster,
  preview_video_url: c.video,
}));

export default function Dashboard() {
  const user = useSession((s) => s.user);
  const [account, setAccount] = useState<Account | null>(null);
  const [styles, setStyles] = useState<Style[]>(SITE_STYLES);
  const [error, setError] = useState<string | null>(null);

  const loadAccount = () => getJson('/api/account').then(setAccount).catch((e: Error) => setError(e.message));

  useEffect(() => {
    void loadAccount();
    getJson('/api/styles').then((j: { styles: Style[] }) => setStyles(inSiteOrder(j.styles))).catch((e: Error) => setError(e.message));
  }, []);

  // First visit with bonuses on: claim the sign-up bonus (with the friend's referral code saved when the user
  // arrived through /signup?ref=CODE), then reload so the new credits show. The server gives it only once.
  useEffect(() => {
    if (account?.bonus_claimed !== false) return;
    const ref = localStorage.getItem(REF_KEY);
    void fetch('/api/account/welcome', {
      method: 'POST',
      credentials: 'include',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ ref }),
    })
      .then(() => {
        localStorage.removeItem(REF_KEY);
        return loadAccount();
      })
      .catch(() => {});
  }, [account?.bonus_claimed]);

  return (
    <div className="h-[100dvh] overflow-y-auto bg-bg text-primary">
      <header className="sticky top-0 z-30 bg-bg/80 backdrop-blur-xl">
        <nav aria-label="Main" className="mx-auto flex h-16 max-w-[1200px] items-center justify-between gap-2 px-4 md:px-6">
          <Link href={href('home')} rel="home" className="tap inline-flex items-center gap-2 rounded-md text-[23px]">
            <Logo /><Wordmark />
          </Link>
          <div className="flex items-center gap-1.5">
            <Link href="/pricing" className="btn-ghost h-9 px-3 !text-[14px]">Pricing</Link>
            <ProfileMenu account={account} onDashboard />
          </div>
        </nav>
      </header>

      <main className="mx-auto max-w-[1200px] space-y-8 px-4 md:space-y-10 pb-20 pt-4 md:px-6">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="min-w-0">
            <h1 className="break-words text-[28px] font-semibold leading-tight tracking-tight md:text-[34px]">Hi {user?.name ?? 'there'}</h1>
            {/* One line kept free from the start, so the styles below don't jump when the account loads. */}
            <p className="mt-1 min-h-[20px] text-[14px] leading-snug text-secondary">
              {account?.credits && `${account.balance} credit${account.balance === 1 ? '' : 's'} left`}
            </p>
          </div>
          <ConnectGuide url={account?.mcp_url} />
        </div>
        {error && <p role="alert" className="rounded-[14px] bg-red-500/10 px-4 py-3 text-[14px] text-red-300">{error}</p>}

        <Styles styles={styles} />
        {account?.credits && <Credits account={account} />}
        {account?.credits && <Edits edits={account.edits ?? []} refundDays={account.refund_days ?? 7} onChange={loadAccount} />}
        {account?.referral && account.pricing && <Invite referral={account.referral} bonus={account.pricing.bonus} />}
        {account?.credits && <History rows={account.history ?? []} />}
      </main>
    </div>
  );
}

function Credits({ account }: { account: Account }) {
  return (
    <section aria-labelledby="credits-h" className="card-lift flex flex-col rounded-[24px] p-5 sm:p-6">
      <div className="flex items-start justify-between gap-3">
        <h2 id="credits-h" className="text-[17px] font-semibold">Credits</h2>
        <span className="rounded-full bg-raised px-3 py-1 text-[12.5px] capitalize text-secondary">{account.plan} plan</span>
      </div>
      <p className="mt-4 text-[56px] font-semibold leading-none tracking-tight">{account.balance}</p>
      <p className="mt-1 text-[14px] text-secondary">credits left. 1 credit edits up to 30 seconds of video.</p>
      <dl className="mt-5 grid grid-cols-2 gap-3 text-[13.5px]">
        <div className="rounded-[14px] bg-raised p-3">
          <dt className="text-secondary">This month</dt>
          <dd className="mt-0.5 font-medium">{account.monthly_left} of {account.monthly_credits}</dd>
          <dd className="text-muted">Renews {day(account.cycle_end)}</dd>
        </div>
        <div className="rounded-[14px] bg-raised p-3">
          <dt className="text-secondary">Top-up</dt>
          <dd className="mt-0.5 font-medium">{account.topup_left}</dd>
          <dd className="text-muted">{account.next_topup_expiry ? `First expire ${day(account.next_topup_expiry)}` : 'Lasts 12 months'}</dd>
        </div>
      </dl>
      <Link href="/pricing" className="btn-primary mt-5 h-10 self-start px-5 !text-[14px]">Get more credits</Link>
    </section>
  );
}

const BADGE: Record<Access, { label: string; cls: string; icon: typeof Lock | null }> = {
  basic: { label: 'Basic', cls: 'bg-white/10 text-white/80', icon: null },
  unlocked: { label: 'Unlocked', cls: 'bg-emerald-500/15 text-emerald-300', icon: Unlock },
  premium: { label: 'Premium', cls: 'bg-black/60 text-gold ring-1 ring-gold/50', icon: Lock },
};

function Styles({ styles }: { styles: Style[] }) {
  /** The one style video playing with sound; every other stays muted. */
  const [sound, setSound] = useState<string | null>(null);
  return (
    <section aria-labelledby="styles-h">
      <div className="flex flex-col gap-1 sm:flex-row sm:items-end sm:justify-between sm:gap-3">
        <h2 id="styles-h" className="text-[20px] font-semibold">Styles</h2>
        <p className="text-[13px] text-muted">Copy a style’s name and give it to Claude with your video. Creator and Pro include every Premium style.</p>
      </div>
      <ul className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
        {styles.map((s) => (
          <StyleCard key={s.style_id} s={s} loud={sound === s.style_id} onSound={(on) => setSound(on ? s.style_id : null)} />
        ))}
      </ul>
    </section>
  );
}

/** Styles in the home page's order (newest first); any style the site has no card for goes last. */
function inSiteOrder(styles: Style[]) {
  const rank = (id: string) => {
    const i = STYLE_CARDS.findIndex((c) => c.id === id);
    return i < 0 ? STYLE_CARDS.length : i;
  };
  return [...styles].sort((a, b) => rank(a.style_id) - rank(b.style_id));
}

/**
 * A muted example clip. It shows its still image straight away and only downloads and plays while it is on
 * screen, so a phone doesn't fetch every video at once.
 */
function Preview({ src, poster, label, loud, onSound }: { src: string; poster: string | null; label: string; loud: boolean; onSound: (on: boolean) => void }) {
  const ref = useRef<HTMLVideoElement>(null);
  useEffect(() => {
    const v = ref.current;
    if (!v) return;
    const io = new IntersectionObserver(([e]) => (e.isIntersecting ? void v.play().catch(() => {}) : v.pause()), { threshold: 0.25 });
    io.observe(v);
    return () => io.disconnect();
  }, [src]);
  // Unmuting starts from a click, so browsers allow the sound.
  useEffect(() => {
    const v = ref.current;
    if (!v) return;
    v.muted = !loud;
    if (loud) void v.play().catch(() => {});
  }, [loud]);
  return (
    <>
      <video ref={ref} src={src} poster={poster ?? undefined} muted loop playsInline preload="none" className="size-full object-cover" aria-label={label} />
      <button
        type="button"
        aria-label={loud ? 'Mute' : 'Unmute'}
        aria-pressed={loud}
        onClick={() => onSound(!loud)}
        className="absolute bottom-2.5 right-2.5 grid size-10 place-items-center rounded-full bg-black/45 lg:size-9 text-white backdrop-blur-md transition-[background-color,transform] hover:bg-black/65 active:scale-90"
      >
        {loud ? <Volume2 size={16} aria-hidden /> : <VolumeX size={16} aria-hidden />}
      </button>
    </>
  );
}

/** The site's own card for a style (short name, who it suits, example video), when there is one. */
const CARD = new Map(STYLE_CARDS.map((c) => [c.id, c]));

function StyleCard({ s, loud, onSound }: { s: Style; loud: boolean; onSound: (on: boolean) => void }) {
  const b = s.access ? BADGE[s.access] : null;
  const card = CARD.get(s.style_id);
  // The example edit in public/styles wins; the database's preview is the fallback.
  const video = card?.video ?? s.preview_video_url;
  const poster = card?.poster ?? s.preview_image_url;
  const [copied, setCopied] = useState(false);

  // Copies the style's id, the name Claude knows it by, to paste into a chat with the video.
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(s.style_id);
    } catch {
      const t = document.createElement('textarea');
      t.value = s.style_id;
      document.body.append(t);
      t.select();
      document.execCommand('copy');
      t.remove();
    }
    setCopied(true);
    setTimeout(() => setCopied(false), 1600);
  };

  return (
    <li className="card-frame flex flex-col">
      <div className="relative aspect-[9/16] overflow-hidden rounded-[14px] bg-well">
        {video ? (
          <Preview src={video} poster={poster} label={`${s.name} preview`} loud={loud} onSound={onSound} />
        ) : poster ? (
          <img src={poster} alt={`${s.name} preview`} loading="lazy" className="size-full object-cover" />
        ) : (
          <div className="grid size-full place-items-center text-[13px] text-muted">No preview yet</div>
        )}
        {b && (
          <span className={cx('absolute left-2 top-2 inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-[12px] font-medium backdrop-blur', b.cls)}>
            {b.icon && <b.icon size={12} aria-hidden />} {b.label}
          </span>
        )}
      </div>
      <div className="flex flex-1 flex-col gap-2 p-2.5">
        <div className="flex flex-col justify-between gap-x-2 sm:flex-row sm:items-baseline">
          <p className="truncate text-[14.5px] font-medium">{card?.name ?? s.name}</p>
          {card && <span className="truncate text-[11px] text-muted">{card.tag}</span>}
        </div>
        <p className="line-clamp-3 text-[12.5px] leading-snug text-secondary">{card?.blurb ?? s.description}</p>
        <button
          type="button"
          onClick={copy}
          aria-label={`Copy the style name ${s.style_id}`}
          className="tap mt-auto flex h-8 w-full items-center gap-2 rounded-full bg-white/[.05] pl-3 pr-1.5 text-left shadow-rim transition-colors hover:bg-white/[.09]"
        >
          <span className="min-w-0 flex-1 truncate font-mono text-[11px] text-white/70">{s.style_id}</span>
          <span className={cx('flex h-6 shrink-0 items-center gap-1 rounded-full px-2 text-[11px] font-medium', copied ? 'bg-emerald-400/20 text-emerald-200' : 'bg-white/[.1] text-primary')}>
            {copied ? <Check size={12} aria-hidden /> : <Copy size={12} aria-hidden />}
            {copied ? 'Copied' : 'Copy'}
          </span>
        </button>
        {s.access === 'premium' && (
          <Link href="/pricing" className="btn h-8 self-start bg-gold px-3.5 !text-[12.5px] text-ink hover:brightness-110">Unlock</Link>
        )}
      </div>
    </li>
  );
}

const KIND: Record<HistoryRow['kind'], string> = { grant: 'Added', spend: 'Used', refund: 'Refunded', expire: 'Expired' };

function History({ rows }: { rows: HistoryRow[] }) {
  return (
    <section aria-labelledby="history-h">
      <h2 id="history-h" className="text-[20px] font-semibold">Credit history</h2>
      {rows.length ? (
        <>
        {/* Phones: one row per change, so nothing scrolls sideways. */}
        <ul className="card-lift mt-4 divide-y divide-line rounded-[20px] text-[13.5px] sm:hidden">
          {rows.map((r, i) => (
            <li key={i} className="flex items-start justify-between gap-4 px-4 py-3">
              <div className="min-w-0">
                <p className="break-words">
                  {KIND[r.kind]} {r.note && <span className="text-secondary">· {r.note}</span>}
                </p>
                <p className="mt-0.5 text-[12.5px] text-muted">{day(r.at)}</p>
              </div>
              <div className="shrink-0 text-right tabular-nums">
                <p className={cx('font-medium', r.delta > 0 ? 'text-emerald-300' : 'text-primary')}>{r.delta > 0 ? `+${r.delta}` : r.delta}</p>
                <p className="mt-0.5 text-[12.5px] text-muted">Balance {r.balance_after}</p>
              </div>
            </li>
          ))}
        </ul>
        <div className="card-lift mt-4 hidden overflow-x-auto rounded-[20px] sm:block">
          <table className="w-full text-left text-[13.5px]">
            <thead className="text-muted">
              <tr>
                <th scope="col" className="px-4 py-3 font-normal">Date</th>
                <th scope="col" className="px-4 py-3 font-normal">What</th>
                <th scope="col" className="px-4 py-3 text-right font-normal">Change</th>
                <th scope="col" className="px-4 py-3 text-right font-normal">Balance</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((r, i) => (
                <tr key={i} className="border-t border-line">
                  <td className="whitespace-nowrap px-4 py-3 text-secondary">{day(r.at)}</td>
                  <td className="px-4 py-3">
                    <span className="text-secondary">{KIND[r.kind]}</span> {r.note && <span className="text-muted">· {r.note}</span>}
                  </td>
                  <td className={cx('px-4 py-3 text-right font-medium tabular-nums', r.delta > 0 ? 'text-emerald-300' : 'text-primary')}>
                    {r.delta > 0 ? `+${r.delta}` : r.delta}
                  </td>
                  <td className="px-4 py-3 text-right tabular-nums text-secondary">{r.balance_after}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        </>
      ) : (
        <p className="mt-3 text-[14px] text-secondary">Nothing yet.</p>
      )}
    </section>
  );
}

/** Copies text and shows "Copied" for a moment. */
function useCopy() {
  const [copied, setCopied] = useState(false);
  const copy = (text: string) =>
    void navigator.clipboard.writeText(text).then(() => {
      setCopied(true);
      setTimeout(() => setCopied(false), 1500);
    });
  return { copied, copy };
}

const STATUS: Record<Edit['status'], { label: string; cls: string }> = {
  active: { label: 'Done', cls: 'bg-white/10 text-white/80' },
  failed: { label: 'Refund requested', cls: 'bg-amber-400/15 text-amber-200' },
  refunded: { label: 'Refunded', cls: 'bg-emerald-500/15 text-emerald-300' },
  refund_denied: { label: 'Refund declined', cls: 'bg-red-500/15 text-red-300' },
};

/** The user's recent edits made through Claude, with a way to ask for credits back when one went wrong. */
function Edits({ edits, refundDays, onChange }: { edits: Edit[]; refundDays: number; onChange: () => void }) {
  const [asking, setAsking] = useState<string | null>(null);
  return (
    <section aria-labelledby="edits-h">
      <h2 id="edits-h" className="text-[20px] font-semibold">Recent edits</h2>
      {edits.length ? (
        <ul className="card-lift mt-4 divide-y divide-line rounded-[20px]">
          {edits.map((e) => {
            const st = STATUS[e.status];
            const canAsk = e.status === 'active' && Date.now() - new Date(e.created_at).getTime() < refundDays * 86_400_000;
            const name = CARD.get(e.style_id)?.name ?? e.style_id;
            return (
              <li key={e.id} className="px-4 py-3">
                <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-[13.5px]">
                  <span className="w-full min-w-0 truncate font-medium sm:w-auto sm:flex-1">{e.video_name || 'Video'}</span>
                  <span className="text-secondary">{name}</span>
                  <span className="tabular-nums text-secondary">{Math.round(Number(e.duration_s))} s</span>
                  <span className="tabular-nums text-secondary">{e.credits} credit{e.credits === 1 ? '' : 's'}</span>
                  <span className="text-muted">{day(e.created_at)}</span>
                  <span className={cx('rounded-full px-2.5 py-0.5 text-[12px] font-medium', st.cls)}>{st.label}</span>
                  {canAsk && asking !== e.id && (
                    <button type="button" onClick={() => setAsking(e.id)} className="btn-ghost h-8 px-3 !text-[12.5px]">Request refund</button>
                  )}
                </div>
                {asking === e.id && <RefundForm editId={e.id} onDone={() => { setAsking(null); onChange(); }} onCancel={() => setAsking(null)} />}
              </li>
            );
          })}
        </ul>
      ) : (
        <p className="mt-3 text-[14px] text-secondary">No edits yet. Attach a video in Claude to make your first one.</p>
      )}
      <p className="mt-2 text-[12.5px] text-muted">If an edit went wrong, you can ask for its credits back within {refundDays} days. We check each request.</p>
    </section>
  );
}

function RefundForm({ editId, onDone, onCancel }: { editId: string; onDone: () => void; onCancel: () => void }) {
  const [reason, setReason] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const send = async () => {
    setBusy(true);
    setError(null);
    const r = await fetch('/api/account/refund', {
      method: 'POST',
      credentials: 'include',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ edit_id: editId, reason }),
    }).catch(() => null);
    setBusy(false);
    if (r?.ok) return onDone();
    setError(((await r?.json().catch(() => null)) as { error?: string } | null)?.error ?? 'Could not send the request.');
  };
  return (
    <div className="mt-3 space-y-2">
      <label className="label block" htmlFor={`why-${editId}`}>What went wrong?</label>
      <textarea id={`why-${editId}`} value={reason} onChange={(e) => setReason(e.target.value)} maxLength={500} rows={2} className="field py-2" placeholder="For example: the captions were wrong, or no video came back" />
      {error && <p role="alert" className="text-[13px] text-red-300">{error}</p>}
      <div className="flex gap-2">
        <button type="button" disabled={busy || reason.trim().length < 5} onClick={send} className="btn-primary h-9 px-4 !text-[13px]">{busy ? 'Sending…' : 'Send request'}</button>
        <button type="button" onClick={onCancel} className="btn-ghost h-9 px-3 !text-[13px]">Cancel</button>
      </div>
    </div>
  );
}

/** The user's referral link: both people get bonus credits when a friend signs up with it. */
function Invite({ referral, bonus }: { referral: { link: string; joined: number }; bonus: { referral: number; referral_cap: number } }) {
  const { copied, copy } = useCopy();
  return (
    <section aria-labelledby="invite-h" className="card-lift rounded-[24px] p-5 sm:p-6">
      <h2 id="invite-h" className="flex items-center gap-2 text-[17px] font-semibold">
        <Gift size={17} className="text-accent" aria-hidden /> Invite friends, get credits
      </h2>
      <p className="mt-2 text-[14px] text-secondary">
        When a friend signs up with your link, you both get {bonus.referral} credits (for up to {bonus.referral_cap} friends).
        {referral.joined > 0 && ` ${referral.joined} friend${referral.joined === 1 ? ' has' : 's have'} joined so far.`}
      </p>
      <div className="mt-3 flex items-center gap-2">
        <code className="min-w-0 flex-1 truncate rounded-[10px] bg-well px-3 py-2 text-[13px] text-primary">{referral.link}</code>
        <button type="button" onClick={() => copy(referral.link)} className="btn-outline h-9 shrink-0 px-3 !text-[13px]" aria-live="polite">
          {copied ? <Check size={14} aria-hidden /> : <Copy size={14} aria-hidden />} {copied ? 'Copied' : 'Copy link'}
        </button>
      </div>
    </section>
  );
}
