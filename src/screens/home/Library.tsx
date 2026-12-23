import { motion } from 'framer-motion';
import { Check, Columns3, Columns4, Copy, Search, Volume2, VolumeX, X } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { PLAYABLE_STYLES, type StyleCard } from '../../data/styles';
import { cx } from '../../lib/utils';

type Sort = 'Featured' | 'A–Z';

/** Every style with an example edit, browsable like a component library. */
export function Library() {
  const [query, setQuery] = useState('');
  const [sort, setSort] = useState<Sort>('Featured');
  const [dense, setDense] = useState(false);
  /** The one style video playing with sound; every other stays muted. */
  const [sound, setSound] = useState<string | null>(null);

  const q = query.trim().toLowerCase();
  const found = PLAYABLE_STYLES.filter((s) => !q || `${s.name} ${s.tag}`.toLowerCase().includes(q));
  if (sort === 'A–Z') found.sort((a, b) => a.name.localeCompare(b.name));

  return (
    <section id="library" aria-labelledby="library-title" className="mx-auto max-w-[1440px] scroll-mt-16 px-3 pt-8 md:px-6 md:pt-10">
      <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-3">
        <h2 id="library-title" className="text-[16px] font-semibold tracking-[-0.01em]">
          Styles <span className="tnum font-normal text-white/40">({PLAYABLE_STYLES.length})</span>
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
        <p className="text-[13px] text-white/45">Real edits in each style. Copy a style’s name and give it to Claude with your video.</p>
        <label className="tap flex h-8 w-full items-center gap-2 rounded-full bg-white/[.03] px-3 shadow-rim transition-shadow focus-within:shadow-[inset_0_0_0_1px_rgba(10,157,255,.9)] md:w-[260px]">
          <Search size={14} aria-hidden className="shrink-0 text-white/45" />
          <span className="sr-only">Search styles</span>
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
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
        {found.map((style, i) => (
          <motion.li key={style.id} initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.4, delay: Math.min(i, 8) * 0.035, ease: [0.16, 1, 0.3, 1] }}>
            <StyleVideo style={style} loud={sound === style.id} onSound={(on) => setSound(on ? style.id : null)} />
          </motion.li>
        ))}
      </ul>
      {!found.length && <p className="py-16 text-center text-[14px] text-white/50">Nothing matches “{query}”.</p>}

    </section>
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
          className="absolute bottom-2.5 right-2.5 grid size-10 place-items-center rounded-full bg-black/45 lg:size-9 text-white backdrop-blur-md transition-[background-color,transform] hover:bg-black/65 active:scale-90"
        >
          {loud ? <Volume2 size={16} /> : <VolumeX size={16} />}
        </button>
      </div>
      <div className="space-y-2 px-2 pb-2 pt-2.5">
        <div className="flex flex-col justify-between gap-x-2 sm:flex-row sm:items-baseline">
          <span className="truncate text-[15px] font-medium tracking-[-0.01em]">{style.name}</span>
          <span className="truncate text-[11px] text-white/40">{style.tag}</span>
        </div>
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
      </div>
    </div>
  );
}
