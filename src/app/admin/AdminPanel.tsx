'use client';

/**
 * The admin page: every user with their plan, credits and unlocks, and buttons to give credits, change plans,
 * unlock styles, set style levels and answer refund requests. Each button sends one action to
 * POST /api/admin/credits (see that file for the list) with `Authorization: Bearer <secret>`.
 *
 * The secret is remembered in this browser (localStorage) so it is pasted once, and Chrome can also save it like
 * a normal password. It is never sent anywhere but this site's admin endpoint. "Forget the secret" removes it.
 */
import { useCallback, useEffect, useState, type FormEvent, type ReactNode } from 'react';

const KEY = 'reelthetic:admin-secret';

type Json = Record<string, unknown>;
type Tab = 'users' | 'refunds' | 'styles';

interface UserRow {
  email: string;
  name: string;
  created_at: string;
  plan: string;
  balance: number;
  edits: number;
  unlocked: string[];
}

interface Plan {
  id: string;
  name: string;
  price_inr: number;
  monthly_credits: number;
}

interface Refund {
  id: string;
  email: string;
  style_id: string;
  video_name: string;
  duration_s: string;
  credits: number;
  failure_reason: string | null;
  refund_requested_at: string;
}

interface StyleRow {
  style_id: string;
  name: string;
  level: 'basic' | 'premium';
}

interface HistoryRow {
  at: string;
  kind: string;
  delta: number;
  balance_after: number;
  note: string;
}

const day = (iso: string) => new Date(iso).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' });

export function AdminPanel() {
  const [secret, setSecret] = useState('');
  const [ready, setReady] = useState(false);
  const [tab, setTab] = useState<Tab>('users');
  /** The last action's outcome, in plain words. */
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null);

  useEffect(() => {
    const s = localStorage.getItem(KEY);
    if (s) {
      setSecret(s);
      setReady(true);
    }
  }, []);

  /** Sends one admin action. Returns the reply, or null after showing what went wrong. */
  const run = useCallback(
    async (action: string, body: Json = {}): Promise<Json | null> => {
      const r = await fetch('/api/admin/credits', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${secret}` },
        body: JSON.stringify({ action, ...body }),
      }).catch(() => null);
      const json = (await r?.json().catch(() => null)) as Json | null;
      if (r?.ok) return json ?? {};
      const error = typeof json?.error === 'string' ? json.error : '';
      // The endpoint answers "Not found." to a wrong secret, on purpose, so nobody can tell it exists.
      setMessage({
        ok: false,
        text: !r ? 'No connection. Try again.' : error === 'Not found.' ? 'The admin secret doesn’t match the one in Vercel. Press “Forget the secret” and paste it again.' : error || 'Something went wrong.',
      });
      return null;
    },
    [secret],
  );

  const done = (text: string) => setMessage({ ok: true, text });

  const start = (e: FormEvent) => {
    e.preventDefault();
    const s = secret.trim();
    localStorage.setItem(KEY, s);
    setSecret(s);
    setReady(true);
  };

  const forget = () => {
    localStorage.removeItem(KEY);
    setSecret('');
    setReady(false);
    setMessage(null);
  };

  if (!ready)
    return (
      <Page>
        <form onSubmit={start} className="card-lift max-w-md space-y-3 rounded-[20px] p-6">
          <label htmlFor="secret" className="label block">Admin secret (ADMIN_SECRET from Vercel)</label>
          <input type="text" name="username" autoComplete="username" value="reelthetic-admin" readOnly hidden />
          <input id="secret" name="password" type="password" autoComplete="current-password" value={secret} onChange={(e) => setSecret(e.target.value)} className="field h-10" />
          {secret.trim().length > 0 && secret.trim().length < 32 && (
            <p role="alert" className="text-[13px] text-amber-200">
              This is {secret.trim().length} characters, but the admin secret is at least 32. Paste the password you saved, the same one you
              put in Vercel.
            </p>
          )}
          <button type="submit" disabled={secret.trim().length < 32} className="btn-primary h-10 px-5 !text-[14px]">Continue</button>
          <p className="text-[12.5px] text-muted">Paste it once: this browser remembers it, and Chrome can save it too.</p>
        </form>
      </Page>
    );

  return (
    <Page actions={<button type="button" onClick={forget} className="btn-ghost h-9 px-3 !text-[13px]">Forget the secret</button>}>
      <div role="tablist" aria-label="Admin sections" className="no-scrollbar -mx-4 mb-4 flex gap-1.5 overflow-x-auto px-4 md:mx-0 md:px-0">
        {(
          [
            ['users', 'Users'],
            ['refunds', 'Refund requests'],
            ['styles', 'Styles'],
          ] as [Tab, string][]
        ).map(([id, label]) => (
          <button
            key={id}
            type="button"
            role="tab"
            aria-selected={tab === id}
            onClick={() => setTab(id)}
            className={tab === id ? 'btn-primary h-9 shrink-0 px-4 !text-[13.5px]' : 'btn-ghost h-9 shrink-0 px-4 !text-[13.5px]'}
          >
            {label}
          </button>
        ))}
      </div>

      {message && (
        <p role="status" className={`mb-4 rounded-[12px] px-4 py-2.5 text-[13.5px] ${message.ok ? 'bg-emerald-500/10 text-emerald-200' : 'bg-red-500/10 text-red-200'}`}>
          {message.text}
        </p>
      )}

      {tab === 'users' && <Users run={run} done={done} />}
      {tab === 'refunds' && <Refunds run={run} done={done} />}
      {tab === 'styles' && <Styles run={run} done={done} />}
    </Page>
  );
}

type Run = (action: string, body?: Json) => Promise<Json | null>;
type Done = (text: string) => void;

/** Every user, newest first, with their plan, credits and unlocks, and what you can do for each. */
function Users({ run, done }: { run: Run; done: Done }) {
  const [users, setUsers] = useState<UserRow[] | null>(null);
  const [plans, setPlans] = useState<Plan[]>([]);
  const [total, setTotal] = useState(0);
  const [query, setQuery] = useState('');
  const [open, setOpen] = useState<{ email: string; panel: 'credits' | 'history' } | null>(null);

  const load = useCallback(
    async (q = query) => {
      const j = await run('list_users', { query: q });
      if (!j) return;
      setUsers(j.users as UserRow[]);
      setPlans(j.plans as Plan[]);
      setTotal(j.total as number);
    },
    [run, query],
  );

  useEffect(() => {
    void load('');
    // Only on first show; searching calls load itself.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const setPlan = async (u: UserRow, plan: string) => {
    if (plan === u.plan) return;
    const name = plans.find((p) => p.id === plan)?.name ?? plan;
    if (await run('set_plan', { email: u.email, plan })) {
      done(`${u.email} is now on the ${name} plan. Their monthly credits were reset to the new plan’s amount.`);
      void load();
    }
  };

  const unlockAll = async (u: UserRow) => {
    const j = await run('unlock_bundle', { email: u.email });
    if (j) {
      const added = (j.added as string[]) ?? [];
      done(added.length ? `Unlocked ${added.length} premium style${added.length === 1 ? '' : 's'} for ${u.email}.` : `${u.email} already has every premium style.`);
      void load();
    }
  };

  return (
    <section className="space-y-3">
      <form
        onSubmit={(e) => {
          e.preventDefault();
          void load();
        }}
        className="flex flex-wrap items-center gap-2"
      >
        <input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Search by email or name" className="field h-10 w-full sm:max-w-sm" aria-label="Search users" />
        <button type="submit" className="btn-outline h-10 px-4 !text-[13.5px]">Search</button>
        <button type="button" onClick={() => { setQuery(''); void load(''); }} className="btn-ghost h-10 px-3 !text-[13.5px]">Show all</button>
        <span className="text-[13px] text-muted">{users ? `${users.length} of ${total} users` : 'Loading…'}</span>
      </form>

      {/* Phones: one card per user. */}
      <ul className="space-y-3 md:hidden">
        {users?.map((u) => (
          <UserCard
            key={u.email}
            u={u}
            plans={plans}
            open={open?.email === u.email ? open.panel : null}
            onOpen={(panel) => setOpen(open?.email === u.email && open.panel === panel ? null : { email: u.email, panel })}
            onPlan={(p) => setPlan(u, p)}
            onUnlockAll={() => unlockAll(u)}
            run={run}
            done={done}
            reload={() => load()}
          />
        ))}
      </ul>

      {/* Tablets and computers: a table. */}
      <div className="card-lift hidden overflow-x-auto rounded-[20px] md:block">
        <table className="w-full min-w-[860px] text-left text-[13.5px]">
          <thead className="text-muted">
            <tr>
              <th scope="col" className="px-4 py-3 font-normal">User</th>
              <th scope="col" className="px-4 py-3 font-normal">Plan</th>
              <th scope="col" className="px-4 py-3 text-right font-normal">Credits</th>
              <th scope="col" className="px-4 py-3 text-right font-normal">Edits</th>
              <th scope="col" className="px-4 py-3 font-normal">Unlocked</th>
              <th scope="col" className="px-4 py-3 font-normal">Joined</th>
              <th scope="col" className="px-4 py-3 font-normal"><span className="sr-only">Actions</span></th>
            </tr>
          </thead>
          <tbody>
            {users?.map((u) => (
              <UserRowView
                key={u.email}
                u={u}
                plans={plans}
                open={open?.email === u.email ? open.panel : null}
                onOpen={(panel) => setOpen(open?.email === u.email && open.panel === panel ? null : { email: u.email, panel })}
                onPlan={(p) => setPlan(u, p)}
                onUnlockAll={() => unlockAll(u)}
                run={run}
                done={done}
                reload={() => load()}
              />
            ))}
          </tbody>
        </table>
      </div>
      {users && !users.length && <p className="px-1 py-4 text-[14px] text-secondary">No users found.</p>}
      <p className="text-[12.5px] text-muted">A user appears here after their first sign-in. Credits show once they have opened the dashboard.</p>
    </section>
  );
}

interface UserViewProps {
  u: UserRow;
  plans: Plan[];
  open: 'credits' | 'history' | null;
  onOpen: (panel: 'credits' | 'history') => void;
  onPlan: (plan: string) => void;
  onUnlockAll: () => void;
  run: Run;
  done: Done;
  reload: () => void;
}

function PlanSelect({ u, plans, onPlan, className }: Pick<UserViewProps, 'u' | 'plans' | 'onPlan'> & { className: string }) {
  return (
    <select value={u.plan} onChange={(e) => onPlan(e.target.value)} className={`field h-9 !text-[13px] ${className}`} aria-label={`Plan for ${u.email}`}>
      {plans.map((p) => (
        <option key={p.id} value={p.id}>
          {p.name} ({p.monthly_credits}/month)
        </option>
      ))}
    </select>
  );
}

function UserActions({ onOpen, onUnlockAll }: Pick<UserViewProps, 'onOpen' | 'onUnlockAll'>) {
  return (
    <>
      <button type="button" onClick={() => onOpen('credits')} className="btn-primary h-9 px-3 !text-[12.5px]">Give credits</button>
      <button type="button" onClick={onUnlockAll} className="btn-outline h-9 px-3 !text-[12.5px]">Unlock premium</button>
      <button type="button" onClick={() => onOpen('history')} className="btn-ghost h-9 px-3 !text-[12.5px]">History</button>
    </>
  );
}

function UserPanel({ u, open, run, done, reload }: Pick<UserViewProps, 'u' | 'open' | 'run' | 'done' | 'reload'>) {
  if (!open) return null;
  return open === 'credits' ? (
    <GiveCredits
      email={u.email}
      run={run}
      onDone={(text) => {
        done(text);
        reload();
      }}
    />
  ) : (
    <History email={u.email} run={run} />
  );
}

/** One user on a phone: who, plan, numbers, buttons, and the open panel underneath. */
function UserCard(props: UserViewProps) {
  const { u } = props;
  return (
    <li className="card-lift space-y-3 rounded-[18px] p-4 text-[13.5px]">
      <div>
        <p className="break-all font-medium">{u.email}</p>
        {u.name && <p className="text-[12.5px] text-muted">{u.name}</p>}
      </div>
      <dl className="grid grid-cols-3 gap-2 text-center">
        <div className="rounded-[12px] bg-raised py-2">
          <dt className="text-[11.5px] text-muted">Credits</dt>
          <dd className="text-[16px] font-semibold tabular-nums">{u.balance}</dd>
        </div>
        <div className="rounded-[12px] bg-raised py-2">
          <dt className="text-[11.5px] text-muted">Edits</dt>
          <dd className="text-[16px] font-semibold tabular-nums">{u.edits}</dd>
        </div>
        <div className="rounded-[12px] bg-raised py-2">
          <dt className="text-[11.5px] text-muted">Joined</dt>
          <dd className="text-[12.5px] font-medium">{u.created_at ? day(u.created_at) : '–'}</dd>
        </div>
      </dl>
      <label className="block space-y-1">
        <span className="label block">Plan</span>
        <PlanSelect u={u} plans={props.plans} onPlan={props.onPlan} className="w-full" />
      </label>
      <p className="text-[12.5px] text-secondary">Unlocked: {u.unlocked.length ? u.unlocked.join(', ') : 'none'}</p>
      <div className="flex flex-wrap gap-2">
        <UserActions onOpen={props.onOpen} onUnlockAll={props.onUnlockAll} />
      </div>
      {props.open && (
        <div className="rounded-[14px] bg-raised/60 p-3">
          <UserPanel {...props} />
        </div>
      )}
    </li>
  );
}

/** One user as a table row (tablets and computers). */
function UserRowView(props: UserViewProps) {
  const { u } = props;
  return (
    <>
      <tr className="border-t border-line align-middle">
        <td className="px-4 py-3">
          <p className="font-medium">{u.email}</p>
          {u.name && <p className="text-[12.5px] text-muted">{u.name}</p>}
        </td>
        <td className="px-4 py-3">
          <PlanSelect u={u} plans={props.plans} onPlan={props.onPlan} className="w-[160px]" />
        </td>
        <td className="px-4 py-3 text-right font-medium tabular-nums">{u.balance}</td>
        <td className="px-4 py-3 text-right tabular-nums text-secondary">{u.edits}</td>
        <td className="px-4 py-3 text-[12.5px] text-secondary">{u.unlocked.length ? u.unlocked.join(', ') : '–'}</td>
        <td className="whitespace-nowrap px-4 py-3 text-secondary">{u.created_at ? day(u.created_at) : '–'}</td>
        <td className="px-4 py-3">
          <div className="flex justify-end gap-1.5">
            <UserActions onOpen={props.onOpen} onUnlockAll={props.onUnlockAll} />
          </div>
        </td>
      </tr>
      {props.open && (
        <tr>
          <td colSpan={7} className="bg-raised/60 px-4 py-4">
            <UserPanel {...props} />
          </td>
        </tr>
      )}
    </>
  );
}

function GiveCredits({ email, run, onDone }: { email: string; run: Run; onDone: (text: string) => void }) {
  const [amount, setAmount] = useState('10');
  const [kind, setKind] = useState<'topup' | 'monthly'>('topup');
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);
  const n = Number(amount);
  const valid = Number.isInteger(n) && n >= 1 && n <= 10000;
  return (
    <form
      onSubmit={async (e) => {
        e.preventDefault();
        setBusy(true);
        const j = await run('grant', { email, amount: n, kind, note });
        setBusy(false);
        if (j) onDone(`Gave ${n} credit${n === 1 ? '' : 's'} to ${email}. Their balance is now ${j.balance as number}.`);
      }}
      className="flex flex-wrap items-end gap-3"
    >
      <label className="w-full space-y-1 sm:w-auto">
        <span className="label block">Credits to give</span>
        <input type="number" min={1} max={10000} value={amount} onChange={(e) => setAmount(e.target.value)} className="field h-9 w-full sm:w-28" />
      </label>
      <label className="w-full space-y-1 sm:w-auto">
        <span className="label block">How long they last</span>
        <select value={kind} onChange={(e) => setKind(e.target.value as 'topup' | 'monthly')} className="field h-9 w-full sm:w-[200px]">
          <option value="topup">12 months (top-up)</option>
          <option value="monthly">Until this month ends</option>
        </select>
      </label>
      <label className="w-full flex-1 space-y-1 sm:min-w-[220px]">
        <span className="label block">Note in their history (optional)</span>
        <input value={note} onChange={(e) => setNote(e.target.value)} maxLength={200} placeholder="Gift from Reelthetic" className="field h-9" />
      </label>
      <button type="submit" disabled={!valid || busy} className="btn-primary h-9 w-full px-4 !text-[13px] sm:w-auto">{busy ? 'Giving…' : `Give ${valid ? n : ''} credits`}</button>
    </form>
  );
}

function History({ email, run }: { email: string; run: Run }) {
  const [rows, setRows] = useState<HistoryRow[] | null>(null);
  useEffect(() => {
    void run('status', { email }).then((j) => j && setRows(j.history as HistoryRow[]));
  }, [email, run]);
  if (!rows) return <p className="text-[13px] text-muted">Loading…</p>;
  if (!rows.length) return <p className="text-[13px] text-secondary">No credit changes yet.</p>;
  return (
    <table className="w-full text-left text-[13px]">
      <tbody>
        {rows.map((r, i) => (
          <tr key={i} className="border-t border-line first:border-0">
            <td className="whitespace-nowrap py-1.5 pr-4 text-secondary">{day(r.at)}</td>
            <td className="py-1.5 pr-4">{r.note || r.kind}</td>
            <td className={`py-1.5 pr-4 text-right tabular-nums ${r.delta > 0 ? 'text-emerald-300' : ''}`}>{r.delta > 0 ? `+${r.delta}` : r.delta}</td>
            <td className="hidden py-1.5 text-right tabular-nums text-secondary sm:table-cell">balance {r.balance_after}</td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}

/** Refund requests users sent from their dashboard (or Claude sent for a failed edit). */
function Refunds({ run, done }: { run: Run; done: Done }) {
  const [refunds, setRefunds] = useState<Refund[] | null>(null);
  const load = useCallback(async () => {
    const j = await run('list_refunds');
    if (j) setRefunds(j.refunds as Refund[]);
  }, [run]);
  useEffect(() => void load(), [load]);

  const decide = async (r: Refund, yes: boolean) => {
    const j = await run(yes ? 'refund' : 'deny_refund', { edit_id: r.id });
    if (!j) return;
    done(yes ? `Refunded ${(j.refunded as number) ?? r.credits} credit(s) to ${r.email}.` : `Declined the refund for ${r.email}. The credits stay spent.`);
    void load();
  };

  if (!refunds) return <p className="text-[14px] text-muted">Loading…</p>;
  if (!refunds.length) return <p className="text-[14px] text-secondary">No refund requests waiting.</p>;
  return (
    <ul className="grid gap-3 md:grid-cols-2">
      {refunds.map((r) => (
        <li key={r.id} className="card-lift space-y-1.5 rounded-[18px] p-4 text-[13.5px]">
          <p className="break-all font-medium">{r.email}</p>
          <p className="text-secondary">
            {r.video_name || 'Video'} · {r.style_id} · {Math.round(Number(r.duration_s))} s · {r.credits} credit{r.credits === 1 ? '' : 's'} · asked {day(r.refund_requested_at)}
          </p>
          <p>“{r.failure_reason || 'No reason given'}”</p>
          <div className="flex gap-2 pt-1">
            <button type="button" onClick={() => decide(r, true)} className="btn-primary h-8 px-3 !text-[12.5px]">Refund the credits</button>
            <button type="button" onClick={() => decide(r, false)} className="btn-ghost h-8 px-3 !text-[12.5px]">Decline</button>
          </div>
        </li>
      ))}
    </ul>
  );
}

/** Every style and whether it is free for everyone (basic) or needs an unlock (premium). */
function Styles({ run, done }: { run: Run; done: Done }) {
  const [styles, setStyles] = useState<StyleRow[] | null>(null);
  const load = useCallback(async () => {
    const j = await run('list_styles');
    if (j) setStyles(j.styles as StyleRow[]);
  }, [run]);
  useEffect(() => void load(), [load]);

  const setLevel = async (s: StyleRow, level: 'basic' | 'premium') => {
    if (level === s.level) return;
    if (await run('set_style_level', { style_id: s.style_id, level })) {
      done(level === 'premium' ? `${s.style_id} is now premium: users need an unlock to use it.` : `${s.style_id} is now free for everyone.`);
      void load();
    }
  };

  if (!styles) return <p className="text-[14px] text-muted">Loading…</p>;
  return (
    <ul className="card-lift divide-y divide-line rounded-[20px]">
      {styles.map((s) => (
        <li key={s.style_id} className="flex flex-col gap-2 px-4 py-3 text-[13.5px] sm:flex-row sm:items-center sm:justify-between">
          <div className="min-w-0">
            <p className="break-all font-medium">{s.style_id}</p>
            <p className="text-[12.5px] text-muted">{s.name}</p>
          </div>
          <select value={s.level} onChange={(e) => setLevel(s, e.target.value as 'basic' | 'premium')} className="field h-9 w-full !text-[13px] sm:w-[230px]" aria-label={`Level of ${s.style_id}`}>
            <option value="basic">Basic (free for everyone)</option>
            <option value="premium">Premium (needs an unlock)</option>
          </select>
        </li>
      ))}
    </ul>
  );
}

function Page({ children, actions }: { children: ReactNode; actions?: ReactNode }) {
  return (
    <div className="h-[100dvh] overflow-y-auto bg-bg text-primary">
      <main className="mx-auto max-w-[1200px] px-4 pb-20 pt-8 md:px-6">
        <div className="mb-6 flex items-center justify-between gap-3">
          <h1 className="text-[24px] font-semibold tracking-tight md:text-[28px]">Admin</h1>
          {actions}
        </div>
        {children}
      </main>
    </div>
  );
}
