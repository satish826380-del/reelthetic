'use client';

/**
 * The admin page's controls. Each form sends one action to POST /api/admin/credits (see that file for the list)
 * with `Authorization: Bearer <secret>`. The secret is remembered in this browser (localStorage) so it is pasted
 * once, and Chrome can also save it like a normal password. It is never sent anywhere but this site's admin endpoint.
 * "Forget the secret" removes it.
 */
import { useEffect, useState, type FormEvent, type ReactNode } from 'react';

const KEY = 'reelthetic:admin-secret';

type Json = Record<string, unknown>;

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

export function AdminPanel() {
  const [secret, setSecret] = useState('');
  const [saved, setSaved] = useState(false);
  const [result, setResult] = useState<{ ok: boolean; body: unknown } | null>(null);
  const [refunds, setRefunds] = useState<Refund[] | null>(null);

  useEffect(() => {
    const s = localStorage.getItem(KEY);
    if (s) {
      setSecret(s);
      setSaved(true);
    }
  }, []);

  /** Sends one admin action and shows the reply. */
  const run = async (action: string, body: Json = {}) => {
    const r = await fetch('/api/admin/credits', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${secret}` },
      body: JSON.stringify({ action, ...body }),
    }).catch(() => null);
    const json = (await r?.json().catch(() => null)) as Json | null;
    const ok = !!r?.ok;
    // The endpoint answers 404 to a wrong secret, on purpose: say so plainly here.
    setResult({ ok, body: r?.status === 404 && !json?.error?.toString().includes('No ') ? 'Not allowed: check the admin secret.' : json ?? 'No reply.' });
    return ok ? json : null;
  };

  const loadRefunds = async () => {
    const j = await run('list_refunds');
    if (j) setRefunds(j.refunds as Refund[]);
  };

  const saveSecret = (e: FormEvent) => {
    e.preventDefault();
    localStorage.setItem(KEY, secret.trim());
    setSecret(secret.trim());
    setSaved(true);
  };

  if (!saved)
    return (
      <Page>
        <form onSubmit={saveSecret} className="card-lift max-w-md space-y-3 rounded-[20px] p-6">
          <label htmlFor="secret" className="label block">Admin secret (ADMIN_SECRET from Vercel)</label>
          <input type="text" name="username" autoComplete="username" value="reelthetic-admin" readOnly hidden />
          <input id="secret" name="password" type="password" autoComplete="current-password" value={secret} onChange={(e) => setSecret(e.target.value)} className="field h-10" />
          {secret.trim().length > 0 && secret.trim().length < 32 && (
            <p role="alert" className="text-[13px] text-amber-200">
              This is {secret.trim().length} characters, but the admin secret is at least 32. You may have pasted something else,
              such as an email code. Paste the password you saved, the same one you put in Vercel.
            </p>
          )}
          <button type="submit" disabled={secret.trim().length < 32} className="btn-primary h-10 px-5 !text-[14px]">Continue</button>
          <p className="text-[12.5px] text-muted">Paste it once: this browser remembers it, and Chrome can save it too. Use “Forget the secret” on a shared computer.</p>
        </form>
      </Page>
    );

  return (
    <Page>
      <div className="grid gap-4 lg:grid-cols-2">
        <Card title="Look up a user">
          <Form fields={[{ name: 'email', label: 'Email' }]} submit="Show" onSubmit={(v) => run('status', v)} />
        </Card>

        <Card title="Give credits">
          <Form
            fields={[
              { name: 'email', label: 'Email' },
              { name: 'amount', label: 'Credits', type: 'number' },
              { name: 'kind', label: 'Kind', options: [['topup', 'Top-up (12 months)'], ['monthly', 'This month only']] },
              { name: 'note', label: 'Note (shown in their history)', optional: true },
            ]}
            submit="Give"
            onSubmit={(v) => run('grant', { ...v, amount: Number(v.amount) })}
          />
        </Card>

        <Card title="Plan">
          <Form
            fields={[
              { name: 'email', label: 'Email' },
              { name: 'plan', label: 'Plan', options: [['free', 'Free'], ['creator', 'Creator'], ['pro', 'Pro']] },
            ]}
            submit="Set plan"
            onSubmit={(v) => run('set_plan', v)}
          />
          <Form fields={[{ name: 'email', label: 'Email' }]} submit="Add a ₹99 top-up (15 credits)" onSubmit={(v) => run('topup', v)} />
        </Card>

        <Card title="Unlock styles">
          <Form
            fields={[
              { name: 'email', label: 'Email' },
              { name: 'style_id', label: 'Style id (e.g. r7-poster-behind-head)' },
            ]}
            submit="Unlock this style"
            onSubmit={(v) => run('unlock_style', v)}
          />
          <Form fields={[{ name: 'email', label: 'Email' }]} submit="Unlock all premium styles" onSubmit={(v) => run('unlock_bundle', v)} />
        </Card>

        <Card title="Style level">
          <Form
            fields={[
              { name: 'style_id', label: 'Style id' },
              { name: 'level', label: 'Level', options: [['premium', 'Premium (needs an unlock)'], ['basic', 'Basic (free for everyone)']] },
            ]}
            submit="Save"
            onSubmit={(v) => run('set_style_level', v)}
          />
        </Card>

        <Card title="Refund requests">
          <button type="button" onClick={loadRefunds} className="btn-outline h-9 px-4 !text-[13px]">Load requests</button>
          {refunds && !refunds.length && <p className="text-[13.5px] text-secondary">No requests waiting.</p>}
          {refunds?.map((r) => (
            <div key={r.id} className="rounded-[14px] bg-raised p-3 text-[13px]">
              <p className="font-medium">{r.email}</p>
              <p className="text-secondary">
                {r.video_name || 'Video'} · {r.style_id} · {Math.round(Number(r.duration_s))} s · {r.credits} credit{r.credits === 1 ? '' : 's'}
              </p>
              <p className="mt-1 text-primary">“{r.failure_reason || 'No reason given'}”</p>
              <div className="mt-2 flex gap-2">
                <button type="button" onClick={async () => { if (await run('refund', { edit_id: r.id })) void loadRefunds(); }} className="btn-primary h-8 px-3 !text-[12.5px]">Refund</button>
                <button type="button" onClick={async () => { if (await run('deny_refund', { edit_id: r.id })) void loadRefunds(); }} className="btn-ghost h-8 px-3 !text-[12.5px]">Deny</button>
              </div>
            </div>
          ))}
        </Card>
      </div>

      {result && (
        <section aria-live="polite" className="card-lift mt-4 rounded-[20px] p-4">
          <p className={result.ok ? 'text-[13px] text-emerald-300' : 'text-[13px] text-red-300'}>{result.ok ? 'Done' : 'Not done'}</p>
          <pre className="mt-2 max-h-[420px] overflow-auto whitespace-pre-wrap break-words text-[12.5px] text-secondary">
            {typeof result.body === 'string' ? result.body : JSON.stringify(result.body, null, 2)}
          </pre>
        </section>
      )}

      <button type="button" onClick={() => { localStorage.removeItem(KEY); setSecret(''); setSaved(false); }} className="btn-ghost mt-6 h-9 px-3 !text-[13px]">
        Forget the secret
      </button>
    </Page>
  );
}

function Page({ children }: { children: ReactNode }) {
  return (
    <div className="h-[100dvh] overflow-y-auto bg-bg text-primary">
      <main className="mx-auto max-w-[1100px] px-4 pb-20 pt-8 md:px-6">
        <h1 className="mb-6 text-[28px] font-semibold tracking-tight">Admin</h1>
        {children}
      </main>
    </div>
  );
}

function Card({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="card-lift space-y-3 rounded-[20px] p-5">
      <h2 className="text-[16px] font-semibold">{title}</h2>
      {children}
    </section>
  );
}

interface Field {
  name: string;
  label: string;
  type?: 'text' | 'number';
  options?: [string, string][];
  optional?: boolean;
}

/** A small form: one input (or select) per field, sent as { name: value }. */
function Form({ fields, submit, onSubmit }: { fields: Field[]; submit: string; onSubmit: (values: Record<string, string>) => Promise<unknown> }) {
  const [values, setValues] = useState<Record<string, string>>(() => Object.fromEntries(fields.map((f) => [f.name, f.options?.[0][0] ?? ''])));
  const [busy, setBusy] = useState(false);
  const ready = fields.every((f) => f.optional || values[f.name].trim());
  return (
    <form
      onSubmit={async (e) => {
        e.preventDefault();
        setBusy(true);
        await onSubmit(Object.fromEntries(Object.entries(values).map(([k, v]) => [k, v.trim()])));
        setBusy(false);
      }}
      className="space-y-2"
    >
      {fields.map((f) => (
        <label key={f.name} className="block space-y-1">
          <span className="label">{f.label}</span>
          {f.options ? (
            <select value={values[f.name]} onChange={(e) => setValues({ ...values, [f.name]: e.target.value })} className="field h-9">
              {f.options.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
            </select>
          ) : (
            <input type={f.type ?? 'text'} value={values[f.name]} onChange={(e) => setValues({ ...values, [f.name]: e.target.value })} className="field h-9" />
          )}
        </label>
      ))}
      <button type="submit" disabled={busy || !ready} className="btn-primary h-9 px-4 !text-[13px]">{busy ? 'Working…' : submit}</button>
    </form>
  );
}
