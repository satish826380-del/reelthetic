/**
 * "How to connect to Claude": a button that opens the connection details: a walkthrough video (laptop or phone),
 * the connector address, the website to allow in Claude's settings, and what to send with a video.
 * The walkthroughs are made by scripts/connect-guide/render.mjs; allowed-website.mp4 is a real recording of Claude's
 * settings. All of them live in public/guide.
 */
import { Check, Copy, ExternalLink, Laptop, Plug, Smartphone, X } from 'lucide-react';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { SOUND_PACK } from '../lib/site';
import { cx } from '../lib/utils';

type Device = 'laptop' | 'phone';

const VIDEO: Record<Device, { src: string; poster: string; width: number; height: number; label: string }> = {
  laptop: { src: '/guide/connect-laptop.mp4', poster: '/guide/connect-laptop.jpg', width: 1280, height: 800, label: 'Connecting Reelthetic to Claude on a laptop' },
  phone: { src: '/guide/connect-phone.mp4', poster: '/guide/connect-phone.jpg', width: 600, height: 1290, label: 'Connecting Reelthetic to Claude on a phone' },
};

/** The website typed in the allowed-website recording. */
const RECORDED_SITE = 'reelthetic.com';

const host = (url?: string) => {
  try {
    return url ? new URL(url).host : undefined;
  } catch {
    return undefined;
  }
};

export function ConnectGuide({ url }: { url?: string }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [open, setOpen] = useState(false);
  const [device, setDevice] = useState<Device>('laptop');

  const show = () => {
    setDevice(window.matchMedia('(max-width: 767px)').matches ? 'phone' : 'laptop');
    setOpen(true);
    dialog.current?.showModal();
  };

  return (
    <>
      <button type="button" onClick={show} aria-haspopup="dialog" className="btn-primary h-11 px-5 !text-[15px] max-sm:w-full">
        <Plug size={17} aria-hidden /> How to connect to Claude
      </button>

      <dialog
        ref={dialog}
        aria-labelledby="connect-h"
        onClose={() => setOpen(false)}
        // A click on the dimmed area lands on the dialog element itself.
        onClick={(e) => e.target === e.currentTarget && dialog.current?.close()}
        className="m-auto max-h-[calc(100dvh-24px)] w-[calc(100vw-24px)] max-w-[1040px] overflow-hidden rounded-[24px] bg-[#141415] p-0 text-primary shadow-float"
      >
        {open && (
          <div className="flex max-h-[calc(100dvh-24px)] flex-col">
            <div className="flex shrink-0 items-center justify-between gap-3 border-b border-line py-2.5 pl-5 pr-2.5 sm:pl-6">
              <h2 id="connect-h" className="text-[18px] font-semibold leading-tight">How to connect to Claude</h2>
              <button type="button" aria-label="Close" onClick={() => dialog.current?.close()} className="grid size-11 shrink-0 place-items-center rounded-full text-secondary transition-colors hover:bg-raised hover:text-primary">
                <X size={20} aria-hidden />
              </button>
            </div>

            <div className="grid min-h-0 grid-cols-1 gap-6 overflow-y-auto overscroll-contain p-5 sm:p-6 lg:grid-cols-[minmax(0,1.25fr)_minmax(0,1fr)]">
              <div className="min-w-0">
                <div role="radiogroup" aria-label="Show the steps on" className="grid grid-cols-2 gap-1 rounded-full bg-white/[.05] p-1">
                  {(['laptop', 'phone'] as const).map((d) => (
                    <button
                      key={d}
                      type="button"
                      role="radio"
                      aria-checked={d === device}
                      onClick={() => setDevice(d)}
                      className={cx('tap flex h-10 items-center justify-center gap-2 rounded-full text-[14px] font-medium transition-colors', d === device ? 'bg-white/[.14] text-primary shadow-rim' : 'text-secondary hover:text-primary')}
                    >
                      {d === 'laptop' ? <Laptop size={16} aria-hidden /> : <Smartphone size={16} aria-hidden />}
                      {d === 'laptop' ? 'Laptop' : 'Phone'}
                    </button>
                  ))}
                </div>
                <Walkthrough key={device} device={device} />
                <p className="mt-2 text-[12.5px] leading-snug text-muted">A recreated walkthrough. Claude’s own screens may look a little different.</p>
              </div>

              <ol className="min-w-0 space-y-5 text-[14px] leading-relaxed text-secondary">
                <Step n={1} title="Copy this address">
                  <CopyLine text={url} label="Copy the connector address" />
                </Step>
                <Step n={2} title="Add it in Claude">
                  {device === 'phone' && <>Use your phone’s browser, not the Claude app. </>}
                  Open <B>Customize</B>, then <B>Connectors</B>. Press <B>+ Add</B>, then <B>Add custom connector</B>. Paste the address, press{' '}
                  <B>Continue</B>, then <B>Add</B>.
                  <a href="https://claude.ai/customize/connectors" target="_blank" rel="noreferrer" className="btn-outline mt-2.5 !flex h-10 w-fit px-4 !text-[13.5px]">
                    Open Claude’s connectors <ExternalLink size={14} aria-hidden />
                  </a>
                </Step>
                <Step n={3} title="Connect and allow">
                  Press <B>Connect</B> next to Reelthetic, sign in with your Reelthetic account, then press <B>Allow</B>.
                </Step>
                <Step n={4} title="Add Reelthetic to allowed websites">
                  This lets Claude download the sound effects. In Claude, open <B>Settings</B>, then <B>Capabilities</B>. Turn on{' '}
                  <B>Create and edit files</B> and <B>Use the internet while making files</B>. Next to <B>Allowed websites</B>, press{' '}
                  <B>Manage</B>, paste this website and press <B>Add</B>.
                  <CopyLine text={host(url)} label="Copy the website to allow" />
                  <p className="mt-2">
                    <B>On Claude’s Free plan</B> there is no Allowed websites. Skip this: Claude gives you a link to upload the video’s sound, and you{' '}
                    <a href={`/${SOUND_PACK}`} download className="text-accent-hover underline underline-offset-2">download the sound effects</a> and attach the zip in the chat.
                  </p>
                  <video
                    src="/guide/allowed-website.mp4"
                    poster="/guide/allowed-website.jpg"
                    width={1258}
                    height={700}
                    aria-label="Screen recording: adding an allowed website in Claude’s settings"
                    controls
                    muted
                    playsInline
                    preload="none"
                    className="mt-3 h-auto w-full rounded-[12px] bg-black shadow-rim"
                  />
                  {url && host(url) !== RECORDED_SITE && (
                    <p className="mt-2 text-[12.5px] leading-snug text-amber-200">
                      The recording types {RECORDED_SITE}. Add <span className="font-medium">{host(url)}</span> instead, as shown above.
                    </p>
                  )}
                </Step>
                <Step n={5} title="Send your video">
                  In a new chat, attach a raw video of up to 3 minutes and name a style, like “Edit this in Reelthetic style r1”. Claude tells you the cost in credits and waits for your yes.
                  {device === 'phone' && <> The Claude app works for this part.</>} Changes to the same video are free for 48 hours.
                </Step>
              </ol>
            </div>
          </div>
        )}
      </dialog>
    </>
  );
}

/** Starts by itself (it has no sound), unless the person asked their device for less motion. */
function Walkthrough({ device }: { device: Device }) {
  const v = VIDEO[device];
  const ref = useRef<HTMLVideoElement>(null);
  useEffect(() => {
    if (!window.matchMedia('(prefers-reduced-motion: reduce)').matches) void ref.current?.play().catch(() => {});
  }, []);
  return (
    <video
      ref={ref}
      src={v.src}
      poster={v.poster}
      width={v.width}
      height={v.height}
      aria-label={v.label}
      controls
      muted
      loop
      playsInline
      preload="none"
      className={cx('mt-3 rounded-[16px] bg-black', device === 'laptop' ? 'h-auto w-full' : 'mx-auto h-[min(62dvh,600px)] w-auto max-w-full')}
    />
  );
}

function Step({ n, title, children }: { n: number; title: string; children: ReactNode }) {
  return (
    <li className="flex gap-3">
      <span aria-hidden className="tnum grid size-7 shrink-0 place-items-center rounded-full bg-accent/20 text-[13px] font-semibold text-[#8FD0FF]">{n}</span>
      <div className="min-w-0 flex-1">
        <h3 className="text-[15px] font-medium leading-7 text-primary">{title}</h3>
        {children}
      </div>
    </li>
  );
}

const B = ({ children }: { children: ReactNode }) => <span className="font-medium text-primary">{children}</span>;

/** One line of text with a Copy button. */
function CopyLine({ text, label }: { text?: string; label: string }) {
  const [copied, setCopied] = useState(false);
  const copy = () => {
    if (!text) return;
    void navigator.clipboard.writeText(text).then(() => {
      setCopied(true);
      setTimeout(() => setCopied(false), 1500);
    });
  };
  return (
    <div className="mt-1.5 flex items-center gap-2">
      <code className="min-w-0 flex-1 break-all rounded-[10px] bg-well px-3 py-2 text-[13px] leading-snug text-primary">{text ?? '…'}</code>
      <button type="button" onClick={copy} disabled={!text} aria-label={label} className="btn-outline h-10 shrink-0 px-3 !text-[13px]">
        {copied ? <Check size={14} aria-hidden /> : <Copy size={14} aria-hidden />} <span aria-live="polite">{copied ? 'Copied' : 'Copy'}</span>
      </button>
    </div>
  );
}
