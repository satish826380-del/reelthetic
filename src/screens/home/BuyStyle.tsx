/**
 * The price card a style's "Buy for lifetime" button opens: this style, or every Premium style, paid once.
 * There is no payment gateway yet, so Buy now only says that payments aren't open. Gold is for Premium, as on /pricing.
 */
import { Check, X } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { PRICING } from '../../data/pricing';
import { STYLE_CARDS } from '../../data/styles';
import { cx } from '../../lib/utils';

const inr = (n: number) => `₹${n.toLocaleString('en-IN')}`;

export function BuyStyle({ styleId, onClose }: { styleId: string; onClose: () => void }) {
  const dialog = useRef<HTMLDialogElement>(null);
  /** Buy now was pressed: say that payments aren't open yet. */
  const [asked, setAsked] = useState(false);
  const style = STYLE_CARDS.find((s) => s.id === styleId)!;
  const { single_inr, bundle_inr } = PRICING.unlock;

  useEffect(() => {
    const d = dialog.current;
    if (d && !d.open) d.showModal();
  }, []);

  return (
    <dialog
      ref={dialog}
      aria-labelledby="buy-h"
      onClose={onClose}
      // A click on the dimmed area lands on the dialog element itself.
      onClick={(e) => e.target === e.currentTarget && dialog.current?.close()}
      className="m-auto max-h-[calc(100dvh-24px)] w-[calc(100vw-24px)] max-w-[720px] overflow-y-auto rounded-[24px] bg-[#141415] p-0 text-primary shadow-float"
    >
      <div className="p-5 sm:p-6">
        <div className="flex items-center justify-between gap-3">
          <h2 id="buy-h" className="text-[20px] font-semibold leading-tight">Buy once, keep for life</h2>
          <button type="button" aria-label="Close" onClick={() => dialog.current?.close()} className="-mr-2 grid size-11 shrink-0 place-items-center rounded-full text-secondary transition-colors hover:bg-raised hover:text-primary">
            <X size={20} aria-hidden />
          </button>
        </div>
        <p className="mt-1 text-[14px] text-secondary">Payments open soon. Edits use credits as normal.</p>

        <div className="mt-5 grid gap-4 sm:grid-cols-2">
          <section aria-labelledby="buy-one-h" className="flex flex-col rounded-[20px] bg-[linear-gradient(180deg,#2A2110_0%,#141312_100%)] p-5 shadow-[inset_0_0_0_1px_rgba(245,196,81,.4),inset_0_1px_0_rgba(255,255,255,.08)]">
            <h3 id="buy-one-h" className="text-[16px] font-semibold">{style.name}</h3>
            <Price amount={inr(single_inr)} per="once" className="text-gold" />
            <Ticks tick="bg-gold/20 text-gold">{['This style', 'Yours forever']}</Ticks>
            <BuyNow label={`Buy now: ${style.name}`} onClick={() => setAsked(true)} className="bg-gold text-ink hover:brightness-110" />
          </section>

          <section aria-labelledby="buy-all-h" className="flex flex-col rounded-[20px] bg-[linear-gradient(165deg,#FFE08A_0%,#F5C451_45%,#D9962B_100%)] p-5 text-ink shadow-[inset_0_1px_0_rgba(255,255,255,.7)]">
            <h3 id="buy-all-h" className="text-[16px] font-semibold">All Premium styles</h3>
            <Price amount={inr(bundle_inr)} per="once" />
            <Ticks tick="bg-ink/15 text-ink">{['Every Premium style, now and in the future', 'Yours forever']}</Ticks>
            <BuyNow label="Buy now: all Premium styles" onClick={() => setAsked(true)} className="bg-ink text-white hover:bg-black" />
          </section>
        </div>
        <p role="status" className={cx('text-[14px] text-primary', asked && 'mt-4 rounded-[14px] bg-accent/10 px-4 py-3')}>
          {asked && 'Payments aren’t open yet, so nothing was charged. Please check back soon.'}
        </p>
      </div>
    </dialog>
  );
}

function Price({ amount, per, className }: { amount: string; per?: string; className?: string }) {
  return (
    <p className={cx('tnum mt-4 text-[40px] font-semibold leading-none tracking-[-0.04em]', className)}>
      {amount} {per && <span className="text-[14px] font-normal tracking-normal opacity-80">{per}</span>}
    </p>
  );
}

function Ticks({ tick, children }: { tick: string; children: string[] }) {
  return (
    <ul className="mb-6 mt-5 space-y-2.5 text-[14px]">
      {children.map((c) => (
        <li key={c} className="flex items-start gap-2.5">
          <span aria-hidden className={cx('mt-px grid size-[18px] shrink-0 place-items-center rounded-full', tick)}>
            <Check size={11} strokeWidth={3} />
          </span>
          <span>{c}</span>
        </li>
      ))}
    </ul>
  );
}

function BuyNow({ label, onClick, className }: { label: string; onClick: () => void; className: string }) {
  return (
    <button type="button" onClick={onClick} aria-label={label} className={cx('btn mt-auto h-11 w-full !text-[14px] font-semibold', className)}>
      Buy now
    </button>
  );
}
