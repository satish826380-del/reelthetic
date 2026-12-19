import { ArrowUp, Link2 } from 'lucide-react';
import { useState } from 'react';
import { Footage } from '../../components/Footage';
import { references, tracks } from '../../data/mock';
import { BAD_LINK, referenceFromLink } from '../../lib/reference';
import { cx } from '../../lib/utils';
import { useEditor } from '../../store/editor';
import { trackColors } from '../../theme/tokens';

/** Track lengths for the little timeline in the third card, as shares of its width. */
const LANES: Record<string, number[]> = { text: [0.18, 0.22, 0.16, 0.2], video: [0.26, 0.14, 0.3, 0.22], audio: [0.94], fx: [0.06, 0.05, 0.07] };

/** The three ways into a reel, each card showing the actual control it describes. */
export function ThreeWays({ onStart, onJump }: { onStart: () => void; onJump: (id: string) => void }) {
  return (
    <section aria-labelledby="ways-title" className="mx-auto max-w-[1180px] px-3 pt-24 md:px-6 md:pt-32">
      <h2 id="ways-title" className="serif-title text-center text-[clamp(34px,3.6vw,48px)] leading-[1.05]">
        Three ways to make a reel
      </h2>
      <p className="mt-3 text-center text-[15px] text-white/60">Use whichever suits how you edit. They all work on the same project.</p>

      <ul className="mt-10 grid grid-cols-1 gap-3 md:grid-cols-3 md:gap-4">
        <Way title="Paste a link" body="Show us a reel you love. We read its pace, captions and transitions.">
          <LinkField onStart={onStart} />
          <Stage>
            <div className="flex h-full items-end justify-center gap-2.5 pt-6">
              {references.slice(0, 3).map((r, i) => (
                <div key={r.id} className={cx('w-[30%] overflow-hidden rounded-[12px] bg-black shadow-[0_14px_28px_-10px_rgba(20,30,80,.6)]', i === 1 ? 'aspect-[9/14]' : 'aspect-[9/12]')}>
                  <Footage scene={r.scenes[0]} time={4 + i} width={120} height={186} />
                </div>
              ))}
            </div>
          </Stage>
        </Way>

        <Way title="Ask in plain words" body="Tell it what to change: pace, length, captions, zooms, music, the opening or the shot order.">
          <div className="space-y-2">
            <p className="ml-auto w-fit max-w-[85%] rounded-[14px] rounded-br-[4px] bg-accent px-3 py-2 text-[13.5px] text-white">Make it faster</p>
            <p className="w-fit max-w-[92%] rounded-[14px] rounded-bl-[4px] bg-white/[.07] px-3 py-2 text-[13.5px]">Done. It went from 18s to 13.5s, and everything still lines up.</p>
          </div>
          <Stage>
            <button type="button" onClick={() => onJump('ask')} className="group flex h-full w-full flex-col items-center justify-center gap-3 text-ink">
              <span className="flex h-11 w-[86%] items-center justify-between rounded-full bg-white pl-4 pr-1.5 text-left text-[13px] text-ink/50 shadow-[0_10px_24px_-10px_rgba(20,30,80,.5)]">
                Make the captions bolder
                <span className="grid size-8 place-items-center rounded-full bg-ink text-white transition-transform group-hover:-translate-y-0.5">
                  <ArrowUp size={14} />
                </span>
              </span>
              <span className="text-[13px] font-medium text-ink/70 underline-offset-4 group-hover:underline">Try it on the sample reel</span>
            </button>
          </Stage>
        </Way>

        <Way title="Fine-tune it yourself" body="Open the timeline and move anything: video, captions, music and sound effects each have a track.">
          <div className="space-y-1.5 rounded-[12px] bg-black/40 p-2.5 shadow-rim">
            {tracks.map((t) => (
              <div key={t.id} className="flex items-center gap-2">
                <span className="w-[58px] shrink-0 text-[11px] text-white/50">{t.name}</span>
                <span className="flex flex-1 gap-[3px]">
                  {LANES[t.id].map((w, i) => (
                    <span key={i} className="h-3.5 rounded-[4px]" style={{ width: `${w * 100}%`, background: trackColors[t.id as keyof typeof trackColors] }} />
                  ))}
                </span>
              </div>
            ))}
          </div>
          <Stage>
            <button type="button" onClick={() => onJump('fine-tune')} className="group relative flex h-full w-full items-end justify-center pt-5">
              <span className="relative aspect-[9/13] w-[42%] overflow-hidden rounded-t-[16px] bg-black shadow-[0_14px_28px_-10px_rgba(20,30,80,.6)]">
                <Footage scene={references[3].scenes[0]} time={5} width={150} height={216} />
                <span className="absolute inset-x-0 bottom-0 h-[3px] bg-accent" />
              </span>
              <span className="absolute bottom-3 left-1/2 -translate-x-1/2 rounded-full bg-white px-3 py-1 text-[12.5px] font-medium text-ink shadow-md transition-transform group-hover:-translate-y-0.5">
                See the editor
              </span>
            </button>
          </Stage>
        </Way>
      </ul>

      <div className="mt-6 flex flex-col gap-4 px-1 md:flex-row md:items-center md:justify-between">
        <p className="text-[14px] text-white/60">
          <b className="font-semibold text-primary">Preview version.</b> Any email signs you in on this browser, and your password isn’t saved or sent.
        </p>
        <div className="flex gap-2">
          <button type="button" onClick={onStart} className="btn-primary h-10 px-5 !text-[14px]">
            Make a reel
          </button>
          <button type="button" onClick={() => onJump('how')} className="btn-glass h-10 px-5 !text-[14px]">
            How it works
          </button>
        </div>
      </div>
    </section>
  );
}

function Way({ title, body, children }: { title: string; body: string; children: React.ReactNode }) {
  return (
    <li className="flex min-w-0 flex-col gap-5 rounded-[24px] bg-[#0B0B0C] p-4 shadow-[inset_0_0_0_1px_rgba(255,255,255,.08),inset_0_1px_0_rgba(255,255,255,.12),0_24px_48px_-28px_rgba(0,0,0,.9)] md:p-5">
      <div>
        <h3 className="serif-title text-[24px] leading-tight">{title}</h3>
        <p className="mt-1.5 text-[14px] leading-relaxed text-white/60">{body}</p>
      </div>
      {children}
    </li>
  );
}

/** The light panel at the foot of each card, like a page preview. */
function Stage({ children }: { children: React.ReactNode }) {
  return <div className="mt-auto aspect-[4/3] overflow-hidden rounded-[16px] bg-[linear-gradient(180deg,#F1F3FF_0%,#DCE2FF_55%,#BCC8FF_100%)] px-4">{children}</div>;
}

/** The real link field: a valid link becomes the reference for the new project. */
function LinkField({ onStart }: { onStart: () => void }) {
  const [link, setLink] = useState('');
  const [error, setError] = useState('');
  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    if (link.trim()) {
      const ref = referenceFromLink(link);
      if (!ref) return setError(BAD_LINK);
      const { addReference, set } = useEditor.getState();
      addReference(ref);
      set({ activeRefId: ref.id });
    }
    onStart();
  };
  return (
    <form noValidate onSubmit={submit}>
      <div className="flex h-11 items-center gap-2 rounded-full bg-white/[.05] pl-3.5 pr-1 shadow-rim focus-within:shadow-[inset_0_0_0_1px_rgba(10,157,255,.9)]">
        <Link2 size={15} aria-hidden className="shrink-0 text-white/45" />
        <label htmlFor="ways-link" className="sr-only">
          Link to a reel you love
        </label>
        <input
          id="ways-link"
          type="url"
          value={link}
          aria-invalid={!!error}
          aria-describedby={error ? 'ways-link-error' : undefined}
          onChange={(e) => {
            setLink(e.target.value);
            setError('');
          }}
          placeholder="Paste a reel link"
          className="h-full min-w-0 flex-1 bg-transparent text-[14px] !outline-none placeholder:text-white/40"
        />
        <button type="submit" className="btn-primary h-9 px-4 !text-[13px]">
          {link.trim() ? 'Match' : 'Start'}
        </button>
      </div>
      {error && (
        <p id="ways-link-error" role="alert" className="mt-2 px-1 text-[13px] text-[#FF8A7D]">
          {error}
        </p>
      )}
    </form>
  );
}
