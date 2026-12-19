import { motion, useDragControls } from 'framer-motion';
import { X } from 'lucide-react';
import { useEffect, useRef, type ReactNode } from 'react';
import { createPortal } from 'react-dom';

interface Props {
  open: boolean;
  label: string;
  onClose: () => void;
  children: ReactNode;
}

const panels = new Set<HTMLDivElement>();

/** Glass bottom sheet for phones. The close button, dragging the handle down, tapping outside or Escape closes it. */
export function Sheet({ open, label, onClose, children }: Props) {
  const drag = useDragControls();
  const panel = useRef<HTMLDivElement>(null);
  const close = useRef(onClose);
  close.current = onClose;

  useEffect(() => {
    if (!open) return;
    // Phones fit the video into the space above the sheet (see index.css).
    const root = document.documentElement;
    const current = panel.current!;
    panels.add(current);
    root.dataset.sheet = 'open';
    const before = document.activeElement as HTMLElement | null;
    panel.current?.focus({ preventScroll: true });
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && [...panels].at(-1) === current) close.current();
    };
    document.addEventListener('keydown', onKey);
    return () => {
      panels.delete(current);
      if (!panels.size) delete root.dataset.sheet;
      document.removeEventListener('keydown', onKey);
      before?.focus?.({ preventScroll: true });
    };
  }, [open]);

  // A closing dialog must release pointer input even when animations are suspended.
  if (!open) return null;
  return createPortal(
    <>
      <div className="fixed inset-0 z-40 bg-black/15" onClick={onClose} />
      <motion.div
        ref={panel}
        role="dialog"
        aria-modal="true"
        aria-label={label}
        tabIndex={-1}
        drag="y"
        dragListener={false}
        dragControls={drag}
        dragConstraints={{ top: 0, bottom: 0 }}
        dragElastic={{ top: 0, bottom: 0.9 }}
        onDragEnd={(_, i) => (i.offset.y > 90 || i.velocity.y > 500) && onClose()}
        initial={{ y: '100%' }}
        animate={{ y: 0 }}
        transition={{ type: 'spring', stiffness: 420, damping: 40 }}
        className="editor-sheet glass-strong !fixed inset-x-2 bottom-2 z-50 mx-auto flex max-w-[520px] flex-col overflow-hidden rounded-[30px] pb-[env(safe-area-inset-bottom)] outline-none"
      >
        <div className="relative h-14 shrink-0">
          <div onPointerDown={(e) => drag.start(e)} className="flex h-full cursor-grab touch-none flex-col items-center gap-2 pt-2">
            <span className="h-1 w-9 rounded-full bg-white/35" />
            <h2 className="text-body font-semibold">{label}</h2>
          </div>
          <button
            type="button"
            aria-label={`Close ${label}`}
            onClick={onClose}
            className="absolute right-3 top-2 grid size-10 place-items-center rounded-full bg-white/10 text-secondary transition-colors hover:bg-white/20 hover:text-primary"
          >
            <X size={16} aria-hidden />
          </button>
        </div>
        <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain">{children}</div>
      </motion.div>
    </>,
    document.body,
  );
}
