import Link from 'next/link';
import { ArrowLeft } from 'lucide-react';
import { useReducedMotion } from 'framer-motion';
import { useEffect, useRef, useState } from 'react';
import { Logo } from '../components/Logo';
import { Wordmark } from '../components/Wordmark';
import { useLoopTime } from '../hooks/useLoopTime';
import { drawScene, type SceneId } from '../lib/scenes';
import { href } from '../lib/router';
import { useSession } from '../store/session';
import { RevealText } from './home/Reveal';

type Mode = 'signin' | 'signup';

/** What the page and the reel beside it say. The button does the same on both: Google knows who has an account. */
const OPENING: Record<Mode, { scene: SceneId; say: string; title: string }> = {
  signin: { scene: 'night', say: 'Good to see you again', title: 'Welcome back' },
  signup: { scene: 'dawn', say: 'Let’s make something good', title: 'Make your first reel' },
};

export function Auth({ mode }: { mode: Mode }) {
  const { signInWithGoogle } = useSession.getState();
  const confirmed = useSession((s) => s.confirmed);
  const user = useSession((s) => s.user);
  /** Leaving for Google, or just back from it while the session is being made. */
  const [google, setGoogle] = useState(false);
  const cameBack = useRef(false);
  const [error, setError] = useState<string | null>(null);

  // Back from Google: ?code=… when it worked, ?error=… when it was cancelled or refused.
  useEffect(() => {
    const back = new URLSearchParams(window.location.search);
    if (back.has('error')) {
      setError(back.get('error') === 'access_denied' ? 'Google sign-in was cancelled. You can try again.' : 'Google sign-in didn’t work. Try again in a moment.');
      for (const k of ['error', 'error_code', 'error_description']) back.delete(k);
      const rest = back.toString();
      window.history.replaceState(null, '', window.location.pathname + (rest ? `?${rest}` : ''));
    } else if (back.has('code')) {
      cameBack.current = true;
      setGoogle(true);
    }
    // The browser's Back button can bring this page back as it was left, still waiting for Google.
    const shown = (e: PageTransitionEvent) => e.persisted && setGoogle(false);
    addEventListener('pageshow', shown);
    return () => removeEventListener('pageshow', shown);
  }, []);
  useEffect(() => {
    if (!confirmed || !cameBack.current || user) return;
    cameBack.current = false;
    setGoogle(false);
    setError('Google sign-in didn’t finish. Try again.');
  }, [confirmed, user]);

  const withGoogle = async () => {
    setGoogle(true);
    setError(null);
    const failed = await signInWithGoogle();
    if (!failed) return; // On the way to Google.
    setGoogle(false);
    setError(failed);
  };

  const { scene, say, title } = OPENING[mode];

  return (
    <div className="flex h-[100dvh] flex-col overflow-y-auto bg-bg p-2 md:p-3 lg:grid lg:grid-cols-[minmax(440px,1fr)_minmax(0,1.15fr)] lg:gap-3">
      <AuthReel scene={scene} say={say} />
      <main className="flex flex-1 flex-col px-4 py-3 md:px-8 lg:min-h-full">
        <Link href={href('home')} rel="home" className="btn-ghost -ml-3 h-10 self-start px-3">
          <ArrowLeft size={16} aria-hidden /> <Logo /> <Wordmark className="text-[22px] text-primary" />
        </Link>
        <div className="m-auto w-full max-w-[400px] py-6">
          <h1 className="hero-title text-[clamp(40px,4.4vw,60px)] leading-[1.02]">
            <RevealText key={mode} text={title} />
          </h1>

          <button
            type="button"
            onClick={withGoogle}
            disabled={google}
            aria-busy={google}
            className="btn mt-8 h-[52px] w-full gap-3 bg-white !text-[16px] text-[#1F1F1F] hover:bg-white/90 disabled:opacity-70"
          >
            <GoogleMark /> {google ? 'Opening Google…' : 'Continue with Google'}
          </button>
          {error && <p role="alert" className="mt-4 rounded-2xl bg-[#FF5A4E]/10 px-4 py-3 text-[14px] leading-relaxed text-[#FF9A92]">{error}</p>}
          {mode === 'signin' && <p className="mt-5 text-center text-[14px] text-white/70">New here? The same button makes your account.</p>}
          <p className="mt-5 text-center text-[13px] leading-relaxed text-white/50">
            By continuing you agree to the <Link href="/terms" className="text-white/80 underline underline-offset-2">Terms</Link> and{' '}
            <Link href="/privacy" className="text-white/80 underline underline-offset-2">Privacy Policy</Link>.
          </p>
        </div>
      </main>
    </div>
  );
}

/** Google's own mark, in its own colours, as its sign-in rules ask. */
function GoogleMark() {
  return (
    <svg aria-hidden viewBox="0 0 48 48" className="size-5 shrink-0">
      <path fill="#EA4335" d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z" />
      <path fill="#4285F4" d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z" />
      <path fill="#FBBC05" d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z" />
      <path fill="#34A853" d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z" />
    </svg>
  );
}

/** Draws the scene in the panel's own shape, so nothing is stretched or cropped. */
function Scene({ id, time }: { id: SceneId; time: number }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const [size, setSize] = useState({ w: 620, h: 760 });
  useEffect(() => {
    const el = canvas.current;
    if (!el) return;
    const fit = () => {
      const { width, height } = el.getBoundingClientRect();
      if (!width || !height) return;
      // Sharp on most screens without painting more than about a million pixels each time.
      const k = Math.min(devicePixelRatio || 1, 1.5, Math.sqrt(1_000_000 / (width * height)));
      setSize({ w: Math.round(width * k), h: Math.round(height * k) });
    };
    const watch = new ResizeObserver(fit);
    watch.observe(el);
    return () => watch.disconnect();
  }, []);
  useEffect(() => {
    const c = canvas.current?.getContext('2d');
    if (c) drawScene(c, id, time, size.w, size.h);
  }, [id, time, size]);
  return <canvas ref={canvas} width={size.w} height={size.h} className="block size-full object-cover" />;
}

/** A reel playing beside the button. */
function AuthReel({ scene, say }: { scene: SceneId; say: string }) {
  const t = useLoopTime(!useReducedMotion(), 2);
  return (
    <aside aria-hidden className="relative h-[26dvh] min-h-[150px] shrink-0 overflow-hidden rounded-[24px] bg-black shadow-rim lg:order-last lg:h-full lg:rounded-[36px]">
      <div className="absolute inset-0"><Scene id={scene} time={2 + t} /></div>
      <div className="absolute inset-0 bg-gradient-to-t from-black/60 via-transparent to-transparent" />
      <p className="serif-title absolute inset-x-5 bottom-5 max-w-[12ch] break-words text-[clamp(30px,5.2vw,84px)] leading-[0.98] text-white lg:inset-x-10 lg:bottom-10">{say}</p>
    </aside>
  );
}
