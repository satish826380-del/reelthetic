import { Ellipsis, Pencil, Pin, PinOff, Trash2, type LucideIcon } from 'lucide-react';
import { useState } from 'react';
import { cx, shortTime } from '../lib/utils';
import { useEditor } from '../store/editor';
import type { Reference } from '../types';
import { ReferenceLoop } from './ReferenceLoop';
import { IconButton } from './ui/IconButton';
import { Popover } from './ui/Popover';

export function ReferenceCard({ reference, onOpen }: { reference: Reference; onOpen: () => void }) {
  const active = useEditor((s) => s.activeRefId === reference.id);
  const { applyReference, pinReference, removeReference, renameReference } = useEditor.getState();
  const [hover, setHover] = useState(false);
  const [renaming, setRenaming] = useState(false);

  return (
    <article
      aria-label={reference.title}
      onPointerEnter={() => setHover(true)}
      onPointerLeave={() => setHover(false)}
      className={cx(
        'rounded-card border bg-raised p-2.5 shadow-inset transition-[transform,border-color] hover:scale-[1.02]',
        active ? 'border-primary' : 'border-line',
      )}
    >
      <div className="flex gap-3">
        <button type="button" aria-label={`Open ${reference.title}`} onClick={onOpen} className="relative aspect-[9/16] w-[88px] shrink-0 self-start overflow-hidden rounded-[10px] bg-bg">
          <ReferenceLoop reference={reference} playing={hover} />
        </button>

        <div className="flex min-w-0 flex-1 flex-col gap-2">
          <div>
            {renaming ? (
              <input
                autoFocus
                aria-label="Reference title"
                defaultValue={reference.title}
                onFocus={(e) => e.target.select()}
                onBlur={(e) => {
                  if (e.target.value.trim()) renameReference(reference.id, e.target.value.trim());
                  setRenaming(false);
                }}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') e.currentTarget.blur();
                  if (e.key === 'Escape') {
                    e.currentTarget.value = reference.title;
                    e.currentTarget.blur();
                  }
                }}
                className="field h-7 text-body"
              />
            ) : (
              <h3 className="truncate text-body font-semibold tracking-heading">{reference.title}</h3>
            )}
            <p className="tnum truncate text-2xs text-secondary">
              {reference.handle}, {shortTime(reference.duration)}
            </p>
          </div>
          {active && (
            <span className="inline-flex items-center gap-1 self-start rounded-full bg-primary px-2 text-2xs font-medium text-bg">
              <Pin size={10} aria-hidden /> Active reference
            </span>
          )}
          <ul className="flex flex-wrap gap-1">
            {reference.tags.map((tag) => (
              <li key={tag} className="rounded-full bg-hover px-2 text-2xs text-secondary">{tag}</li>
            ))}
          </ul>
          <div className="mt-auto space-y-2">
            <Pace value={reference.pace} />
            <div role="img" aria-label="Tonal mood" className="flex h-1.5 overflow-hidden rounded-full">
              {reference.mood.map((m, i) => (
                <span key={i} className="flex-1" style={{ background: m }} />
              ))}
            </div>
          </div>
        </div>
      </div>

      <div className="mt-2.5 flex items-center gap-1.5">
        <button type="button" className="btn-primary flex-1" onClick={() => applyReference(reference.id)}>
          Apply style
        </button>
        <button type="button" className="btn-outline" onClick={onOpen}>
          Open
        </button>
        <Popover
          label={`Actions for ${reference.title}`}
          width={160}
          trigger={(p) => <IconButton icon={Ellipsis} label={`More actions for ${reference.title}`} className="hover:!bg-hover" {...p} />}
        >
          {(close) => {
            const run = (fn: () => void) => () => {
              close();
              fn();
            };
            return (
              <>
                <MenuItem icon={active ? PinOff : Pin} onClick={run(() => pinReference(reference.id))}>{active ? 'Unpin' : 'Pin'}</MenuItem>
                <MenuItem icon={Pencil} onClick={run(() => setRenaming(true))}>Rename</MenuItem>
                <MenuItem icon={Trash2} onClick={run(() => removeReference(reference.id))}>Remove</MenuItem>
              </>
            );
          }}
        </Popover>
      </div>
    </article>
  );
}

/** Ten seconds of the reel as a line, with one tick per cut. */
function Pace({ value }: { value: number }) {
  return (
    <div className="space-y-1">
      <p className="tnum text-2xs text-secondary">
        <span className="text-primary">{value}</span> cuts per 10s
      </p>
      <div aria-hidden className="flex h-2 items-end justify-between border-b border-muted/60">
        {Array.from({ length: value + 1 }, (_, i) => (
          <span key={i} className="h-full w-px bg-secondary" />
        ))}
      </div>
    </div>
  );
}

function MenuItem({ icon: Icon, children, onClick }: { icon: LucideIcon; children: string; onClick: () => void }) {
  return (
    <button type="button" role="menuitem" onClick={onClick} className="flex h-8 w-full items-center gap-2.5 rounded-button px-2.5 text-ui text-secondary transition-colors hover:bg-hover hover:text-primary focus-visible:bg-hover focus-visible:text-primary focus-visible:outline-none">
      <Icon size={14} strokeWidth={1.75} aria-hidden />
      {children}
    </button>
  );
}
