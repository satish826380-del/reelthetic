import Link from 'next/link';
import { ArrowLeft, Eye, EyeOff } from 'lucide-react';
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion';
import { useEffect, useId, useRef, useState, type InputHTMLAttributes, type ReactNode } from 'react';
import { IconButton } from '../components/ui/IconButton';
import { Wordmark } from '../components/Wordmark';
import { useLoopTime } from '../hooks/useLoopTime';
import { drawScene, type SceneId } from '../lib/scenes';
import { go, href } from '../lib/router';
import { cx } from '../lib/utils';
import { useSession } from '../store/session';
import { RevealText } from './home/Reveal';

const MIN_PASSWORD = 8;
type Mode = 'signin' | 'signup';
type FieldName = 'name' | 'email' | 'password';
type Errors = Partial<Record<FieldName, string>>;

/** What the reel beside the form says and shows as each field is filled in. */
const REEL: Record<FieldName, { scene: SceneId; say: string }> = {
  name: { scene: 'waves', say: 'What should we call you?' },
  email: { scene: 'road', say: 'Where do we find you?' },
  password: { scene: 'driver', say: 'We’re not looking' },
};
const OPENING: Record<Mode, { scene: SceneId; say: string }> = {
  signin: { scene: 'skyline', say: 'Good to see you again' },
  signup: { scene: 'tunnel', say: 'Let’s make something good' },
};

export function Auth({ mode }: { mode: Mode }) {
  const signup = mode === 'signup';
  const { signIn, signUp } = useSession.getState();
  const [busy, setBusy] = useState(false);
  /** A reply from Supabase: an error, or the note that a confirmation email is on its way. */
  const [notice, setNotice] = useState<{ error: boolean; text: string } | null>(null);
  const [errors, setErrors] = useState<Errors>({});
  const [show, setShow] = useState(false);
  const [field, setField] = useState<FieldName | null>(null);
  const [name, setName] = useState('');

  useEffect(() => {
    setErrors({});
    setField(null);
  }, [mode]);

  const reel = field ? REEL[field] : OPENING[mode];
  const say = field === 'name' && name.trim() ? `Nice to meet you, ${name.trim().split(/\s+/)[0]}` : reel.say;

  const submit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const form = e.currentTarget;
    const data = new FormData(form);
    const name = String(data.get('name') ?? '').trim();
    const email = String(data.get('email') ?? '').trim();
    const password = String(data.get('password') ?? '');

    const found: Errors = {};
    if (signup && !name) found.name = 'Enter your name.';
    if (!/^\S+@\S+\.\S+$/.test(email)) found.email = 'Enter a full email address, like you@example.com.';
    if (!password) found.password = 'Enter your password.';
    else if (signup && password.length < MIN_PASSWORD) found.password = `Use at least ${MIN_PASSWORD} characters.`;
    setErrors(found);

    const first = Object.keys(found)[0];
    if (first) return (form.elements.namedItem(first) as HTMLInputElement).focus();
    if (busy) return;
    setBusy(true);
    setNotice(null);
    let error: string | null;
    if (signup) {
      const r = await signUp(name, email, password);
      error = r.error;
      if (!error && r.confirm) {
        setBusy(false);
        return setNotice({ error: false, text: `We sent a link to ${email}. Open it to confirm your email, then sign in.` });
      }
    } else {
      error = await signIn(email, password);
    }
    setBusy(false);
    if (error) return setNotice({ error: true, text: error });
    // Signing in to connect Claude: go back to the consent page (only ever a path on this site).
    const next = new URLSearchParams(window.location.search).get('next');
    if (next?.startsWith('/oauth/')) window.location.replace(next);
  };

  const clear = (key: keyof Errors) => () => errors[key] && setErrors({ ...errors, [key]: undefined });

  return (
    <div className="flex h-[100dvh] flex-col overflow-y-auto bg-bg p-2 md:p-3 lg:grid lg:grid-cols-[minmax(440px,1fr)_minmax(0,1.15fr)] lg:gap-3">
      <AuthReel scene={reel.scene} say={say} />
      <main className="flex flex-1 flex-col px-4 py-3 md:px-8 lg:min-h-full">
        <Link href={href('home')} rel="home" className="btn-ghost -ml-3 h-10 self-start px-3">
          <ArrowLeft size={16} aria-hidden /> <Wordmark className="text-[22px] text-primary" />
        </Link>
        <div className="m-auto w-full max-w-[400px] py-6">
          <ModeSwitch mode={mode} />
          <h1 className="hero-title mt-9 text-[clamp(40px,4.4vw,60px)] leading-[1.02]">
            <RevealText key={mode} text={signup ? 'Make your first reel' : 'Welcome back'} />
          </h1>

          <form
            noValidate
            onSubmit={submit}
            onFocus={(e) => {
              const target = e.target as HTMLElement;
              if (target instanceof HTMLInputElement) setField(target.name as FieldName);
            }}
            onBlur={(e) => !e.currentTarget.contains(e.relatedTarget) && setField(null)}
            className="mt-8 space-y-4"
          >
            <AnimatePresence initial={false}>
              {signup && (
                <motion.div key="name" initial={{ height: 0, opacity: 0 }} animate={{ height: 'auto', opacity: 1 }} exit={{ height: 0, opacity: 0 }}>
                  <Field
                    label="Name"
                    name="name"
                    autoComplete="name"
                    error={errors.name}
                    onChange={(e) => {
                      setName(e.target.value);
                      clear('name')();
                    }}
                  />
                </motion.div>
              )}
            </AnimatePresence>
            <Field label="Email" name="email" type="email" inputMode="email" autoComplete="email" error={errors.email} onChange={clear('email')} />
            <Field
              label="Password"
              name="password"
              type={show ? 'text' : 'password'}
              autoComplete={signup ? 'new-password' : 'current-password'}
              hint={signup ? `At least ${MIN_PASSWORD} characters` : undefined}
              error={errors.password}
              onChange={clear('password')}
              action={<IconButton icon={show ? EyeOff : Eye} label={show ? 'Hide password' : 'Show password'} onClick={() => setShow(!show)} className="!text-white/55 hover:!bg-white/[.08] hover:!text-primary" />}
            />
            {notice && (
              <p role={notice.error ? 'alert' : 'status'} className={`!mt-6 rounded-2xl px-4 py-3 text-[14px] leading-relaxed ${notice.error ? 'bg-[#FF5A4E]/10 text-[#FF9A92]' : 'bg-accent/10 text-[#8FD0FF]'}`}>
                {notice.text}
              </p>
            )}
            <button type="submit" disabled={busy} aria-busy={busy} className="btn-primary !mt-7 h-[52px] w-full !text-[16px] disabled:opacity-70">
              {busy ? (signup ? 'Creating account…' : 'Signing in…') : signup ? 'Create account' : 'Sign in'}
            </button>
          </form>
        </div>
      </main>

    </div>
  );
}

function Scene({ id, time }: { id: SceneId; time: number }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const c = canvas.current?.getContext('2d');
    if (c) drawScene(c, id, time, 620, 760);
  }, [id, time]);
  return <canvas ref={canvas} width={620} height={760} className="block size-full object-cover" />;
}

/** A reel that answers the form: its shot and caption follow whichever field you're in. */
function AuthReel({ scene, say }: { scene: SceneId; say: string }) {
  const t = useLoopTime(!useReducedMotion(), 2);
  // Typing a name shouldn't replay the whole line, only change its last word.
  const line = say.replace(/, \S+$/, '');
  return (
    <aside aria-hidden className="relative h-[26dvh] min-h-[150px] shrink-0 overflow-hidden rounded-[24px] bg-black shadow-rim lg:order-last lg:h-full lg:rounded-[36px]">
      <AnimatePresence initial={false}>
        <motion.div key={scene} initial={{ opacity: 0, scale: 1.12 }} animate={{ opacity: 1, scale: 1 }} exit={{ opacity: 0 }} transition={{ duration: 0.7 }} className="absolute inset-0">
          <Scene id={scene} time={2 + t} />
        </motion.div>
      </AnimatePresence>
      <div className="absolute inset-0 bg-gradient-to-t from-black/75 via-black/10 to-black/20" />
      <AnimatePresence mode="wait" initial={false}>
        <motion.p
          key={line}
          initial="from"
          animate="to"
          exit={{ opacity: 0, transition: { duration: 0.12 } }}
          transition={{ staggerChildren: 0.06 }}
          className="serif-title absolute inset-x-5 bottom-5 max-w-[12ch] break-words text-[clamp(30px,5.2vw,84px)] leading-[0.98] text-white lg:inset-x-10 lg:bottom-10"
        >
          {say.split(' ').map((word, i) => (
            <motion.span key={i} variants={{ from: { opacity: 0, y: '0.5em', scale: 0.8 }, to: { opacity: 1, y: 0, scale: 1 } }} transition={{ type: 'spring', stiffness: 420, damping: 24 }} className="mr-[0.22em] inline-block">
              {word}
            </motion.span>
          ))}
        </motion.p>
      </AnimatePresence>
          </aside>
  );
}

interface FieldProps extends InputHTMLAttributes<HTMLInputElement> {
  label: string;
  error?: string;
  hint?: string;
  action?: ReactNode;
}

function Field({ label, error, hint, action, ...input }: FieldProps) {
  const id = useId();
  const note = error ?? hint;
  return (
    <div>
      <label htmlFor={id} className="mb-1.5 block text-[14.5px] font-semibold">{label}</label>
      <div className="relative">
        <input
          id={id}
          aria-invalid={!!error}
          aria-describedby={note ? `${id}-note` : undefined}
          className={cx('field h-[52px] !rounded-full !bg-white/[.04] !px-5 !text-[16px]', !!action && '!pr-14', error && '!border-[#FF6B5B]')}
          {...input}
        />
        {action && <span className="absolute right-2 top-1/2 -translate-y-1/2">{action}</span>}
      </div>
      {note && (
        <p id={`${id}-note`} role={error ? 'alert' : undefined} className={cx('mt-1.5 text-[13.5px]', error ? 'font-medium text-[#FF8A7D]' : 'text-white/50')}>
          {note}
        </p>
      )}
    </div>
  );
}

/** Sign in or sign up, as two halves of one control. */
function ModeSwitch({ mode }: { mode: Mode }) {
  return (
    <div role="radiogroup" aria-label="Account" className="grid grid-cols-2 rounded-full bg-white/[.04] p-1 shadow-rim">
      {(['signin', 'signup'] as const).map((m) => (
        <button
          key={m}
          type="button"
          role="radio"
          aria-checked={m === mode}
          onClick={() => go(m, true)}
          className="relative h-10 rounded-full text-[15px] font-medium transition-colors"
        >
          {m === mode && <motion.span layoutId="auth-mode" className="absolute inset-0 rounded-full bg-[linear-gradient(180deg,#2A2A2D,#3A3A3E)] shadow-[inset_0_1px_0_rgba(255,255,255,.22),0_1px_3px_rgba(0,0,0,.5)]" transition={{ type: 'spring', stiffness: 420, damping: 34 }} />}
          <span className={cx('relative', m === mode ? 'text-primary' : 'text-white/50')}>{m === 'signin' ? 'Sign in' : 'Sign up'}</span>
        </button>
      ))}
    </div>
  );
}
