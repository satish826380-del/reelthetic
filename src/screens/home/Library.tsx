import { motion } from 'framer-motion';
import { ArrowLeft, ArrowRight, Check, Columns3, Columns4, Copy, Search, Volume2, VolumeX, X } from 'lucide-react';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import Link from 'next/link';
import { stylePath } from '../../data/stylePages';
import { COLLECTIONS, PLAYABLE_STYLES, type Collection, type StyleCard } from '../../data/styles';
import { cx } from '../../lib/utils';
import { BuyStyle } from './BuyStyle';

type Sort = 'Featured' | 'A–Z';

/** A card in the grid: one example edit, or a collection showing its first one. */
interface Item {
  name: string;
  style: StyleCard;
  collection?: Collection;
}

const single = (style: StyleCard): Item => ({ name: style.name, style });
const front = (c: Collection): Item => ({ name: c.name, style: c.examples[0], collection: c });
const matches = (q: string, ...text: string[]) => text.join(' ').toLowerCase().includes(q);

/** Every style, with the styles of a collection folded into one card where the first of them stood. */
const FOLDED: Item[] = PLAYABLE_STYLES.flatMap((s) => {
  const c = COLLECTIONS.find((x) => x.examples.some((e) => e.id === s.id));
  if (!c) return [single(s)];
  const first = PLAYABLE_STYLES.find((p) => c.examples.some((e) => e.id === p.id));
  return first === s ? [front(c)] : [];
});

/** A search looks inside collections too, so a style folded into one can still be found by its name. */
function search(q: string): Item[] {
  const inside = COLLECTIONS.flatMap((c) => c.examples);
  return [
    ...COLLECTIONS.filter((c) => matches(q, c.name, c.tag)).map(front),
    ...[...PLAYABLE_STYLES.filter((s) => !inside.some((e) => e.id === s.id)), ...inside].filter((s) => matches(q, s.name, s.tag, s.id)).map(single),
  ];
}

/** Every style with an example edit, browsable like a component library. */
export function Library() {
  const [query, setQuery] = useState('');
  const [sort, setSort] = useState<Sort>('Featured');
  const [dense, setDense] = useState(false);
  /** The collection whose videos are shown instead of every style. */
  const [open, setOpen] = useState<Collection | null>(null);
  const section = useRef<HTMLElement>(null);
  /** The one video playing with sound (its file); every other stays muted. */
  const [sound, setSound] = useState<string | null>(null);
  /** The style whose price card is open. */
  const [buying, setBuying] = useState<string | null>(null);

  const q = query.trim().toLowerCase();
  const found = q ? search(q) : open ? open.examples.map(single) : [...FOLDED];

  const show = (c: Collection | null) => {
    setOpen(c);
    setQuery('');
    setSound(null);
    section.current?.scrollIntoView({ block: 'start' });
  };
  if (sort === 'A–Z') found.sort((a, b) => a.name.localeCompare(b.name));

  return (
    <section ref={section} id="library" aria-labelledby="library-title" className="mx-auto max-w-[1440px] scroll-mt-16 px-3 pt-8 md:px-6 md:pt-10">
      <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-3">
        <h2 id="library-title" className="text-[16px] font-semibold tracking-[-0.01em]">
          {open ? open.name : 'Styles'} <span className="tnum font-normal text-white/40">({open ? open.examples.length : PLAYABLE_STYLES.length})</span>
        </h2>
        <div className="flex items-center gap-2">
          <div role="radiogroup" aria-label="Order" className="flex items-center gap-0.5">
            {(['Featured', 'A–Z'] as const).map((o) => (
              <button
                key={o}
                type="button"
                role="radio"
                aria-checked={sort === o}
                onClick={() => setSort(o)}
                className={cx('tap h-7 rounded-full px-3 text-[13px] transition-colors', sort === o ? 'bg-white/[.1] text-primary shadow-rim' : 'text-white/55 hover:text-primary')}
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
        <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
          {open && (
            <button type="button" onClick={() => show(null)} className="tap flex h-8 items-center gap-1.5 rounded-full bg-white/[.05] pl-2.5 pr-3 text-[13px] shadow-rim transition-colors hover:bg-white/[.09]">
              <ArrowLeft size={14} aria-hidden /> All styles
            </button>
          )}
          <p className="text-[13px] text-white/45">Real edits in each style. Copy a style’s name and give it to Claude with your video.</p>
        </div>
        <label className="tap flex h-8 w-full items-center gap-2 rounded-full bg-white/[.03] px-3 shadow-rim transition-shadow focus-within:shadow-[inset_0_0_0_1px_rgba(10,157,255,.9)] md:w-[260px]">
          <Search size={14} aria-hidden className="shrink-0 text-white/45" />
          <span className="sr-only">Search styles</span>
          <input
            type="search"
            value={query}
            onChange={(e) => {
              setQuery(e.target.value);
              setOpen(null); // a search covers every style
            }}
            placeholder="Search styles"
            className="h-full min-w-0 flex-1 bg-transparent text-[13px] !outline-none placeholder:text-white/40 [&::-webkit-search-cancel-button]:hidden"
          />
          {query && (
            <button type="button" aria-label="Clear search" onClick={() => setQuery('')} className="-mr-2 grid size-9 shrink-0 place-items-center text-white/50 hover:text-primary md:mr-0 md:size-5">
              <X size={14} />
            </button>
          )}
        </label>
      </div>

      <ul aria-label="Styles" className={cx('mt-4 grid grid-cols-2 gap-3 sm:grid-cols-3 md:gap-4 lg:grid-cols-4', dense && 'xl:grid-cols-5')}>
        {found.map(({ name, style, collection }, i) => (
          <motion.li key={collection?.id ?? style.video} initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.4, delay: Math.min(i, 8) * 0.035, ease: [0.16, 1, 0.3, 1] }}>
            <StyleVideo style={style} name={name} tag={collection?.tag ?? style.tag} loud={sound === style.video} onSound={(on) => setSound(on ? style.video : null)} onBuy={() => setBuying(style.id)}>
              {collection && (
                <>
                  {/* Stands where other cards have the style name to copy, so every card is the same height. */}
                  <p className="tap flex h-8 items-center rounded-full bg-white/[.05] px-3 text-[12px] text-white/70 shadow-rim">
                    <span className="truncate">{new Set(collection.examples.map((e) => e.id)).size} styles to pick from</span>
                  </p>
                  <button
                    type="button"
                    onClick={() => show(collection)}
                    aria-label={`View more ${collection.name} videos`}
                    className="btn-primary group/more h-8 w-full gap-1.5 !text-[13px] font-semibold"
                  >
                    View more
                    <span className="tnum rounded-full bg-white/25 px-1.5 text-[11px] leading-[18px]">{collection.examples.length}</span>
                    <ArrowRight size={14} aria-hidden className="transition-transform group-hover/more:translate-x-1" />
                  </button>
                </>
              )}
            </StyleVideo>
          </motion.li>
        ))}
      </ul>
      {!found.length && <p className="py-16 text-center text-[14px] text-white/50">Nothing matches “{query}”.</p>}

      {buying && <BuyStyle styleId={buying} onClose={() => setBuying(null)} />}
    </section>
  );
}

/** One example edit: plays muted while on screen, with its own sound button, and its skill name to copy and a buy button (or `children` in its place). */
function StyleVideo({ style, name, tag, loud, onSound, onBuy, children }: { style: StyleCard; name: string; tag: string; loud: boolean; onSound: (on: boolean) => void; onBuy: () => void; children?: ReactNode }) {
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
          aria-label={loud ? `Mute ${name}` : `Unmute ${name}`}
          aria-pressed={loud}
          onClick={() => onSound(!loud)}
          className="absolute bottom-2.5 right-2.5 grid size-10 place-items-center rounded-full bg-black/45 lg:size-9 text-white backdrop-blur-md transition-[background-color,transform] hover:bg-black/65 active:scale-90"
        >
          {loud ? <Volume2 size={16} /> : <VolumeX size={16} />}
        </button>
      </div>
      <div className="space-y-2 px-2 pb-2 pt-2.5">
        <div className="flex flex-col justify-between gap-x-2 sm:flex-row sm:items-baseline">
          {children ? (
            <span className="truncate text-[15px] font-medium tracking-[-0.01em]">{name}</span>
          ) : (
            <Link href={stylePath(style.id)} className="truncate text-[15px] font-medium tracking-[-0.01em] underline-offset-2 hover:underline">{name}</Link>
          )}
          <span className="truncate text-[11px] text-white/40">{tag}</span>
        </div>
        {children ?? (
          <>
            <button
              type="button"
              onClick={copy}
              aria-label={`Copy the style name ${style.id}`}
              className="tap flex h-8 w-full items-center gap-2 rounded-full bg-white/[.05] pl-3 pr-1.5 text-left shadow-rim transition-colors hover:bg-white/[.09]"
            >
              <span className="min-w-0 flex-1 truncate font-mono text-[11px] text-white/70">{style.id}</span>
              <span className={cx('flex h-6 shrink-0 items-center gap-1 rounded-full px-2 text-[11px] font-medium', copied ? 'bg-emerald-400/20 text-emerald-200' : 'bg-white/[.1] text-primary')}>
                {copied ? <Check size={12} /> : <Copy size={12} />}
                {copied ? 'Copied' : 'Copy'}
              </span>
            </button>
            <button type="button" onClick={onBuy} aria-haspopup="dialog" aria-label={`Buy ${name} for lifetime`} className="btn-primary h-8 w-full !text-[13px] font-semibold">
              Buy for lifetime
            </button>
          </>
        )}
      </div>
    </div>
  );
}
