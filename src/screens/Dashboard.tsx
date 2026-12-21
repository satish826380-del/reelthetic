'use client';

/**
 * The signed-in home with NEW_DASHBOARD on (/app): credits, how to edit a video with Claude, the styles, and the
 * credit history. Nothing is rendered or exported here: Claude edits the video in the chat and sends the MP4 back.
 * Data comes from /api/account and /api/styles, which only ever return the signed-in user's own rows.
 */
import Link from 'next/link';
import { Check, Copy, Lock, LogOut, Sparkles, Unlock } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { Wordmark } from '../components/Wordmark';
import { STYLE_CARDS } from '../data/styles';
import { go, href } from '../lib/router';
import { cx } from '../lib/utils';
import { useSession } from '../store/session';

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

interface Account {
  credits: boolean;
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

const day = (iso?: string | null) => (iso ? new Date(iso).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' }) : '');

export default function Dashboard() {
  const user = useSession((s) => s.user);
  const [account, setAccount] = useState<Account | null>(null);
  const [styles, setStyles] = useState<Style[] | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const get = (url: string) => fetch(url, { credentials: 'include' }).then((r) => (r.ok ? r.json() : Promise.reject(new Error(r.status === 401 ? 'Sign in again.' : 'Could not load your account.'))));
    get('/api/account').then(setAccount).catch((e: Error) => setError(e.message));
    get('/api/styles').then((j: { styles: Style[] }) => setStyles(inSiteOrder(j.styles))).catch((e: Error) => setError(e.message));
  }, []);

  const signOut = () => {
    go('home');
    void useSession.getState().signOut();
  };

  return (
    <div className="h-[100dvh] overflow-y-auto bg-bg text-primary">
      <header className="sticky top-0 z-30 bg-bg/80 backdrop-blur-xl">
        <nav aria-label="Main" className="mx-auto flex h-16 max-w-[1200px] items-center justify-between gap-3 px-4 md:px-6">
          <Link href={href('home')} rel="home" className="rounded-md text-[23px]">
            <Wordmark />
          </Link>
          <div className="flex items-center gap-1.5">
            <Link href="/pricing" className="btn-ghost h-9 px-3 !text-[14px]">Pricing</Link>
            <button type="button" onClick={signOut} className="btn-ghost h-9 px-3 !text-[14px]" title={user?.email}>
              <LogOut size={15} aria-hidden /> Sign out
            </button>
          </div>
        </nav>
      </header>

      <main className="mx-auto max-w-[1200px] space-y-10 px-4 pb-20 pt-4 md:px-6">
        <h1 className="text-[28px] font-semibold tracking-tight md:text-[34px]">Hi {user?.name ?? 'there'}</h1>
        {error && <p role="alert" className="rounded-[14px] bg-red-500/10 px-4 py-3 text-[14px] text-red-300">{error}</p>}

        <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.4fr)]">
          <Credits account={account} />
          <Connect url={account?.mcp_url} />
        </div>

        <Styles styles={styles} />
        {account?.credits && <History rows={account.history ?? []} />}
      </main>
    </div>
  );
}

function Credits({ account }: { account: Account | null }) {
  if (!account) return <section aria-busy className="card-lift min-h-[220px] animate-pulse rounded-[24px]" />;
  if (!account.credits)
    return (
      <section className="card-lift rounded-[24px] p-6">
        <h2 className="text-[17px] font-semibold">Credits</h2>
        <p className="mt-2 text-[14px] text-secondary">Credits are coming soon. Until then, editing with Claude is free.</p>
      </section>
    );
  return (
    <section aria-labelledby="credits-h" className="card-lift flex flex-col rounded-[24px] p-6">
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

function Connect({ url }: { url?: string }) {
  const [copied, setCopied] = useState(false);
  const copy = () => {
    if (!url) return;
    void navigator.clipboard.writeText(url).then(() => {
      setCopied(true);
      setTimeout(() => setCopied(false), 1500);
    });
  };
  return (
    <section aria-labelledby="connect-h" className="card-lift rounded-[24px] p-6">
      <h2 id="connect-h" className="flex items-center gap-2 text-[17px] font-semibold">
        <Sparkles size={17} className="text-accent" aria-hidden /> Edit a video with Claude
      </h2>
      <ol className="mt-4 space-y-4 text-[14px] leading-relaxed text-secondary">
        <li>
          <span className="font-medium text-primary">1. Connect Reelthetic once.</span> In Claude, open Settings, then Connectors, choose{' '}
          <em>Add custom connector</em>, and paste this address. Then sign in with your Reelthetic account.
          <div className="mt-2 flex items-center gap-2">
            <code className="min-w-0 flex-1 truncate rounded-[10px] bg-well px-3 py-2 text-[13px] text-primary">{url ?? '…'}</code>
            <button type="button" onClick={copy} disabled={!url} className="btn-outline h-9 shrink-0 px-3 !text-[13px]" aria-live="polite">
              {copied ? <Check size={14} aria-hidden /> : <Copy size={14} aria-hidden />} {copied ? 'Copied' : 'Copy'}
            </button>
          </div>
        </li>
        <li>
          <span className="font-medium text-primary">2. Attach your raw video in a new chat.</span> Up to 3 minutes. Say which style you want,
          for example <em>“Edit this in Reelthetic style r7”</em>.
        </li>
        <li>
          <span className="font-medium text-primary">3. Say yes to the cost.</span> Claude tells you how many credits it takes and your
          balance, and waits for your yes.
        </li>
        <li>
          <span className="font-medium text-primary">4. Get your reel.</span> Claude checks preview frames, then sends the finished MP4 in
          the chat. Changes to the same video are free for 48 hours.
        </li>
      </ol>
    </section>
  );
}

const BADGE: Record<Access, { label: string; cls: string; icon: typeof Lock | null }> = {
  basic: { label: 'Basic', cls: 'bg-white/10 text-white/80', icon: null },
  unlocked: { label: 'Unlocked', cls: 'bg-emerald-500/15 text-emerald-300', icon: Unlock },
  premium: { label: 'Premium', cls: 'bg-amber-400/15 text-amber-200', icon: Lock },
};

function Styles({ styles }: { styles: Style[] | null }) {
  return (
    <section aria-labelledby="styles-h">
      <div className="flex items-end justify-between gap-3">
        <h2 id="styles-h" className="text-[20px] font-semibold">Styles</h2>
        <p className="text-[13px] text-muted">Copy a style’s name and give it to Claude with your video. Premium styles unlock once, forever.</p>
      </div>
      <ul className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
        {(styles ?? Array.from({ length: 4 }, () => null)).map((s, i) =>
          s ? <StyleCard key={s.style_id} s={s} /> : <li key={i} aria-busy className="card-lift aspect-[9/16] animate-pulse rounded-[18px]" />,
        )}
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
function Preview({ src, poster, label }: { src: string; poster: string | null; label: string }) {
  const ref = useRef<HTMLVideoElement>(null);
  useEffect(() => {
    const v = ref.current;
    if (!v) return;
    const io = new IntersectionObserver(([e]) => (e.isIntersecting ? void v.play().catch(() => {}) : v.pause()), { threshold: 0.25 });
    io.observe(v);
    return () => io.disconnect();
  }, [src]);
  return <video ref={ref} src={src} poster={poster ?? undefined} muted loop playsInline preload="none" className="size-full object-cover" aria-label={label} />;
}

/** The site's own card for a style (short name, who it suits, example video), when there is one. */
const CARD = new Map(STYLE_CARDS.map((c) => [c.id, c]));

function StyleCard({ s }: { s: Style }) {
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
          <Preview src={video} poster={poster} label={`${s.name} preview`} />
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
        <div className="flex items-baseline justify-between gap-2">
          <p className="truncate text-[14.5px] font-medium">{card?.name ?? s.name}</p>
          {card && <span className="truncate text-[11px] text-muted">{card.tag}</span>}
        </div>
        <p className="line-clamp-3 text-[12.5px] leading-snug text-secondary">{card?.blurb ?? s.description}</p>
        <button
          type="button"
          onClick={copy}
          aria-label={`Copy the style name ${s.style_id}`}
          className="mt-auto flex h-8 w-full items-center gap-2 rounded-full bg-white/[.05] pl-3 pr-1.5 text-left shadow-rim transition-colors hover:bg-white/[.09]"
        >
          <span className="min-w-0 flex-1 truncate font-mono text-[11px] text-white/70">{s.style_id}</span>
          <span className={cx('flex h-6 shrink-0 items-center gap-1 rounded-full px-2 text-[11px] font-medium', copied ? 'bg-emerald-400/20 text-emerald-200' : 'bg-white/[.1] text-primary')}>
            {copied ? <Check size={12} aria-hidden /> : <Copy size={12} aria-hidden />}
            {copied ? 'Copied' : 'Copy'}
          </span>
        </button>
        {s.access === 'premium' && (
          <Link href="/pricing" className="btn-outline h-8 self-start px-3 !text-[12.5px]">Unlock</Link>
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
        <div className="card-lift mt-4 overflow-x-auto rounded-[20px]">
          <table className="w-full min-w-[520px] text-left text-[13.5px]">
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
      ) : (
        <p className="mt-3 text-[14px] text-secondary">Nothing yet.</p>
      )}
    </section>
  );
}
