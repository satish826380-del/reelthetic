import { AnimatePresence, motion } from 'framer-motion';
import { Check, Columns3, Columns4, Copy, Maximize2, Search, Volume2, VolumeX, X } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { PLAYABLE_STYLES, type StyleCard } from '../../data/styles';
import { MOTION_STYLES, type MotionStyle } from '../../lib/motionStyles';
import { cx } from '../../lib/utils';

export type Shelf = 'styles' | 'motion';
type Sort = 'Featured' | 'A–Z';

interface Item {
  id: string;
  name: string;
  group: string;
  /** The blue pill in the card's footer: what sets this one apart. */
  pill?: string;
}

const SHELVES: Record<Shelf, { label: string; one: string; items: Item[]; groups: string[]; note: string; more: string }> = {
  styles: {
    label: 'Styles',
    one: 'Style',
    items: PLAYABLE_STYLES.map((st) => ({ id: st.id, name: st.name, group: st.tag })),
    groups: [],
    note: 'Real edits in each style. Copy a style’s name and give it to Claude with your video.',
    more: 'Copy a style’s name and give it to Claude with your video.',
  },
  motion: {
    label: 'Motion templates',
    one: 'Motion template',
    items: (Object.keys(MOTION_STYLES) as MotionStyle[]).map((id) => ({ id, name: MOTION_STYLES[id], group: 'Motion', pill: 'Motion' })),
    groups: [],
    note: 'Drawn over your footage, keeping your cuts and captions. Videos can be up to 3 minutes long.',
    more: 'Pick one in Fine-tune, under Style. Remove takes it off again.',
  },
};

/** Every caption look and motion template in the editor, browsable like a component library. */
export function Library({ shelf, onShelf, onStart }: { shelf: Shelf; onShelf: (s: Shelf) => void; onStart: () => void }) {
  const [group, setGroup] = useState('All');
  const [query, setQuery] = useState('');
  const [sort, setSort] = useState<Sort>('Featured');
  const [open, setOpen] = useState(false);
  const [dense, setDense] = useState(false);
  const [zoom, setZoom] = useState<Item | null>(null);
  /** The one style video playing with sound; every other stays muted. */
  const [sound, setSound] = useState<string | null>(null);
  const { label, one, items, groups, note, more } = SHELVES[shelf];

  useEffect(() => {
    setGroup('All');
    setQuery('');
    setOpen(false);
  }, [shelf]);

  const q = query.trim().toLowerCase();
  const found = items.filter((i) => (group === 'All' || i.group === group) && (!q || `${i.name} ${i.group}`.toLowerCase().includes(q)));
  if (sort === 'A–Z') found.sort((a, b) => a.name.localeCompare(b.name));
  const fold = dense ? 8 : 6;
  const folded = shelf !== 'styles' && !open && group === 'All' && !q && found.length > fold;
  const shown = folded ? found.slice(0, fold) : found;

  return (
    <section id="library" aria-labelledby="library-title" className="mx-auto max-w-[1440px] scroll-mt-16 px-3 pt-8 md:px-6 md:pt-10">
      <h2 id="library-title" className="sr-only">
        Styles and motion templates
      </h2>
      <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-3">
        <div role="tablist" aria-label="Library" className="flex items-center gap-5">
          {/* Motion templates were an editor feature; with the editor gone only the styles shelf is shown. */}
          {(['styles'] as Shelf[]).map((s) => (
            <button
              key={s}
              type="button"
              role="tab"
              aria-selected={s === shelf}
              aria-controls="library-grid"
              onClick={() => onShelf(s)}
              className={cx('text-[16px] tracking-[-0.01em] transition-colors', s === shelf ? 'font-semibold text-primary' : 'text-white/45 hover:text-white/80')}
            >
              {SHELVES[s].label} <span className="tnum font-normal text-white/40">({SHELVES[s].items.length})</span>
            </button>
          ))}
        </div>
        <div className="flex items-center gap-2">
          <div role="radiogroup" aria-label="Order" className="flex items-center gap-0.5">
            {(['Featured', 'A–Z'] as const).map((o) => (
              <button
                key={o}
                type="button"
                role="radio"
                aria-checked={sort === o}
                onClick={() => setSort(o)}
                className={cx('h-7 rounded-full px-3 text-[13px] transition-colors', sort === o ? 'bg-white/[.1] text-primary shadow-rim' : 'text-white/55 hover:text-primary')}
              >
                {o}
              </button>
            ))}
          </div>
          <div className="hidden items-center gap-0.5 rounded-full bg-white/[.04] p-0.5 shadow-rim lg:flex" role="group" aria-label="Cards per row">
            {[false, true].map((d) => (
              <button
                key={String(d)}
                type="button"
                aria-pressed={dense === d}
                aria-label={d ? 'Four per row' : 'Three per row'}
                onClick={() => setDense(d)}
                className={cx('grid size-7 place-items-center rounded-full transition-colors', dense === d ? 'bg-white/[.14] text-primary' : 'text-white/45 hover:text-white/80')}
              >
                {d ? <Columns4 size={14} /> : <Columns3 size={14} />}
              </button>
            ))}
          </div>
        </div>
      </div>

      <div className="mt-4 flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
        <div role="radiogroup" aria-label="Filter by family" className="no-scrollbar -mx-3 flex gap-1.5 overflow-x-auto px-3 md:mx-0 md:flex-wrap md:px-0">
          {['All', ...groups].map((g) => {
            const on = g === group;
            const n = g === 'All' ? items.length : items.filter((i) => i.group === g).length;
            return (
              <button
                key={g}
                type="button"
                role="radio"
                aria-checked={on}
                onClick={() => setGroup(g)}
                className={cx(
                  'flex h-7 shrink-0 items-center gap-1.5 rounded-full px-3 text-[13px] transition-colors',
                  on ? 'bg-white/[.13] text-primary shadow-rim' : 'bg-white/[.045] text-white/70 hover:bg-white/[.08] hover:text-primary',
                )}
              >
                {g}
                <span className="tnum font-mono text-[10.5px] text-white/40">{n}</span>
              </button>
            );
          })}
        </div>
        <label className="flex h-8 w-full items-center gap-2 rounded-full bg-white/[.03] px-3 shadow-rim transition-shadow focus-within:shadow-[inset_0_0_0_1px_rgba(10,157,255,.9)] md:w-[260px]">
          <Search size={14} aria-hidden className="shrink-0 text-white/45" />
          <span className="sr-only">Search {label.toLowerCase()}</span>
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder={`Search ${label.toLowerCase()}`}
            className="h-full min-w-0 flex-1 bg-transparent text-[13px] !outline-none placeholder:text-white/40 [&::-webkit-search-cancel-button]:hidden"
          />
          {query && (
            <button type="button" aria-label="Clear search" onClick={() => setQuery('')} className="text-white/50 hover:text-primary">
              <X size={14} />
            </button>
          )}
        </label>
      </div>
      <p className="mt-3 text-[13px] text-white/45">{note}</p>

      <ul
        id="library-grid"
        role="tabpanel"
        aria-label={label}
        className={cx(
          'mt-4 grid gap-3 md:gap-4',
          shelf === 'styles' ? cx('grid-cols-2 sm:grid-cols-3 lg:grid-cols-4', dense && 'xl:grid-cols-5') : cx('grid-cols-1 sm:grid-cols-2 lg:grid-cols-3', dense && 'xl:grid-cols-4'),
          folded && 'fade-out',
        )}
      >
        {shown.map((item, i) => (
          <motion.li key={`${shelf}-${item.id}`} initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.4, delay: Math.min(i, 8) * 0.035, ease: [0.16, 1, 0.3, 1] }}>
            {shelf === 'styles'
              ? <StyleVideo style={PLAYABLE_STYLES.find((st) => st.id === item.id)!} loud={sound === item.id} onSound={(on) => setSound(on ? item.id : null)} />
              : <Card item={item} shelf={shelf} kind={one} onZoom={() => setZoom(item)} />}
          </motion.li>
        ))}
      </ul>
      {!found.length && <p className="py-16 text-center text-[14px] text-white/50">Nothing matches “{query}”.</p>}

      {folded && (
        <div className="relative z-10 -mt-16 flex flex-col items-center text-center md:-mt-24">
          <p className="text-[clamp(22px,2.2vw,28px)] font-semibold tracking-[-0.035em]">See all {found.length} {label.toLowerCase()}</p>
          <p className="mt-2 max-w-[38ch] text-[14.5px] text-white/60">{more}</p>
          <div className="mt-5 flex gap-2">
            <button type="button" onClick={() => setOpen(true)} className="btn-primary h-10 px-5 !text-[14px]">
              Show all {found.length}
            </button>
            <button type="button" onClick={onStart} className="btn-glass h-10 px-5 !text-[14px]">
              Get started
            </button>
          </div>
        </div>
      )}

      <AnimatePresence>{zoom && <Zoom item={zoom} shelf={shelf} kind={one} onClose={() => setZoom(null)} onStart={onStart} />}</AnimatePresence>
    </section>
  );
}

/** Plays on hover, or on keyboard focus; a tap toggles it on touch. */
function usePreview() {
  const [hover, setHover] = useState(false);
  const [tapped, setTapped] = useState(false);
  return {
    on: hover || tapped,
    bind: {
      onClick: () => setTapped((t) => !t),
      onPointerEnter: (e: React.PointerEvent) => e.pointerType === 'mouse' && setHover(true),
      onPointerLeave: () => setHover(false),
      onFocus: (e: React.FocusEvent<HTMLElement>) => e.currentTarget.matches(':focus-visible') && setHover(true),
      onBlur: () => setHover(false),
    },
  };
}

function Preview({ item, on }: { item: Item; shelf: Shelf; on: boolean }) {
  return (
    <>
      <img src={`/motion/${item.id}.jpg`} alt="" loading="lazy" className="size-full object-cover transition-transform duration-700 ease-out group-hover:scale-[1.03]" />
      {on && <video muted playsInline autoPlay loop aria-hidden src={`/motion/${item.id}.mp4`} poster={`/motion/${item.id}.jpg`} className="absolute inset-0 size-full object-cover" />}
    </>
  );
}

function Card({ item, shelf, kind, onZoom }: { item: Item; shelf: Shelf; kind: string; onZoom: () => void }) {
  const { on, bind } = usePreview();
  return (
    <div className="group relative rounded-[16px] bg-[#0D0D0D] p-1 shadow-[inset_0_2px_8px_rgba(255,255,255,.1),inset_0_1px_0_rgba(255,255,255,.2)] transition-transform duration-300 ease-out hover:-translate-y-1">
      <button type="button" aria-label={`${item.name}: ${on ? 'stop' : 'play'} the preview`} aria-pressed={on} {...bind} className="relative block aspect-[4/3] w-full overflow-hidden rounded-[12px] bg-black text-left">
        <Preview item={item} shelf={shelf} on={on} />
        <span aria-hidden className="absolute left-3.5 top-3 font-mono text-[9.5px] uppercase tracking-[0.08em] text-white/55">
          {item.group}
        </span>
      </button>
      <button
        type="button"
        aria-label={`Open ${item.name} larger`}
        onClick={onZoom}
        className="absolute right-3 top-3 grid size-8 place-items-center rounded-full bg-white/20 text-white opacity-80 backdrop-blur-md transition-[opacity,background-color,transform] hover:bg-white/30 hover:opacity-100 active:scale-90"
      >
        <Maximize2 size={14} />
      </button>
      <div className="flex items-center justify-between gap-3 px-3 pb-2.5 pt-3">
        <span className="flex min-w-0 items-center gap-2">
          <span className="truncate text-[15px] font-medium tracking-[-0.01em]">{item.name}</span>
          {item.pill && <Pill>{item.pill}</Pill>}
        </span>
        <span className="flex shrink-0 items-center gap-2 font-mono text-[11px] text-white/40">
          <span aria-hidden className={cx('size-1.5 rounded-full transition-colors', on ? 'bg-accent' : 'bg-white/15')} />
          {kind}
        </span>
      </div>
    </div>
  );
}

/** One style's example edit: plays muted while on screen, with its own sound button and its skill name to copy. */
function StyleVideo({ style, loud, onSound }: { style: StyleCard; loud: boolean; onSound: (on: boolean) => void }) {
  const video = useRef<HTMLVideoElement>(null);
  const [copied, setCopied] = useState(false);

  // Only the videos on screen play, so the page doesn't decode them all at once.
  useEffect(() => {
    const v = video.current;
    if (!v) return;
    const seen = new IntersectionObserver(([e]) => (e.isIntersecting ? void v.play().catch(() => {}) : v.pause()), { threshold: 0.25 });
    seen.observe(v);
    return () => seen.disconnect();
  }, []);

  // Unmuting starts from a user's click, so browsers allow the sound.
  useEffect(() => {
    const v = video.current;
    if (!v) return;
    v.muted = !loud;
    if (loud) void v.play().catch(() => {});
  }, [loud]);

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(style.id);
    } catch {
      const t = document.createElement('textarea');
      t.value = style.id;
      document.body.append(t);
      t.select();
      document.execCommand('copy');
      t.remove();
    }
    setCopied(true);
    setTimeout(() => setCopied(false), 1600);
  };

  return (
    <div className="group relative rounded-[16px] bg-[#0D0D0D] p-1 shadow-[inset_0_2px_8px_rgba(255,255,255,.1),inset_0_1px_0_rgba(255,255,255,.2)] transition-transform duration-300 ease-out hover:-translate-y-1">
      <div className="relative aspect-[9/16] overflow-hidden rounded-[12px] bg-black">
        <video ref={video} src={style.video!} poster={style.poster ?? undefined} muted loop playsInline preload="none" className="size-full object-cover" />
        <button
          type="button"
          aria-label={loud ? `Mute ${style.name}` : `Unmute ${style.name}`}
          aria-pressed={loud}
          onClick={() => onSound(!loud)}
          className="absolute bottom-2.5 right-2.5 grid size-9 place-items-center rounded-full bg-black/45 text-white backdrop-blur-md transition-[background-color,transform] hover:bg-black/65 active:scale-90"
        >
          {loud ? <Volume2 size={16} /> : <VolumeX size={16} />}
        </button>
      </div>
      <div className="space-y-2 px-2 pb-2 pt-2.5">
        <div className="flex items-baseline justify-between gap-2">
          <span className="truncate text-[15px] font-medium tracking-[-0.01em]">{style.name}</span>
          <span className="truncate text-[11px] text-white/40">{style.tag}</span>
        </div>
        <button
          type="button"
          onClick={copy}
          aria-label={`Copy the style name ${style.id}`}
          className="flex h-8 w-full items-center gap-2 rounded-full bg-white/[.05] pl-3 pr-1.5 text-left shadow-rim transition-colors hover:bg-white/[.09]"
        >
          <span className="min-w-0 flex-1 truncate font-mono text-[11px] text-white/70">{style.id}</span>
          <span className={cx('flex h-6 shrink-0 items-center gap-1 rounded-full px-2 text-[11px] font-medium', copied ? 'bg-emerald-400/20 text-emerald-200' : 'bg-white/[.1] text-primary')}>
            {copied ? <Check size={12} /> : <Copy size={12} />}
            {copied ? 'Copied' : 'Copy'}
          </span>
        </button>
      </div>
    </div>
  );
}

function Pill({ children }: { children: React.ReactNode }) {
  return (
    <span className="shrink-0 rounded-full bg-[linear-gradient(180deg,#00335B,#0A9DFF)] px-2 py-[2px] text-[11px] font-medium text-white shadow-[inset_0_1px_0_rgba(255,255,255,.45)]">
      {children}
    </span>
  );
}

/** A larger, playing preview of one card, with the way into the editor. */
function Zoom({ item, shelf, kind, onClose, onStart }: { item: Item; shelf: Shelf; kind: string; onClose: () => void; onStart: () => void }) {
  const close = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    const back = document.activeElement as HTMLElement | null;
    close.current?.focus();
    const key = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    addEventListener('keydown', key);
    return () => {
      removeEventListener('keydown', key);
      back?.focus();
    };
  }, [onClose]);
  return (
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      onClick={onClose}
      className="fixed inset-0 z-50 grid place-items-center bg-black/70 p-4 backdrop-blur-sm"
    >
      <motion.div
        role="dialog"
        aria-modal="true"
        aria-label={item.name}
        initial={{ scale: 0.94, y: 16 }}
        animate={{ scale: 1, y: 0 }}
        exit={{ scale: 0.96, y: 8 }}
        transition={{ type: 'spring', stiffness: 380, damping: 32 }}
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-[820px] rounded-[22px] bg-[#0D0D0D] p-1.5 shadow-[inset_0_1px_0_rgba(255,255,255,.2),0_40px_80px_-20px_rgba(0,0,0,.9)]"
      >
        <div className="relative aspect-[16/9] overflow-hidden rounded-[17px] bg-black">
          <Preview item={item} shelf={shelf} on />
        </div>
        <div className="flex flex-wrap items-center justify-between gap-3 px-3 py-3">
          <div className="flex items-center gap-2">
            <p className="text-[18px] font-medium tracking-[-0.02em]">{item.name}</p>
            {item.pill && <Pill>{item.pill}</Pill>}
            <span className="font-mono text-[11.5px] text-white/40">{kind}</span>
          </div>
          <div className="flex gap-2">
            <button ref={close} type="button" onClick={onClose} className="btn-glass h-9 px-4 !text-[13.5px]">
              Close
            </button>
            <button type="button" onClick={onStart} className="btn-primary h-9 px-4 !text-[13.5px]">
              Get started
            </button>
          </div>
        </div>
      </motion.div>
    </motion.div>
  );
}
