import { AnimatePresence, motion } from 'framer-motion';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { clamp } from '../../lib/utils';

interface TriggerProps {
  ref: React.RefObject<HTMLButtonElement>;
  onClick: () => void;
  'aria-expanded': boolean;
  'aria-haspopup': 'menu' | 'dialog';
}

interface Props {
  trigger: (props: TriggerProps) => ReactNode;
  children: (close: () => void) => ReactNode;
  label: string;
  width: number;
  role?: 'menu' | 'dialog';
}

/** Right-aligned popover in a portal, so scroll containers never clip it. */
export function Popover({ trigger, children, label, width, role = 'menu' }: Props) {
  const button = useRef<HTMLButtonElement>(null);
  const panel = useRef<HTMLDivElement>(null);
  const [pos, setPos] = useState<{ left: number; top?: number; bottom?: number } | null>(null);
  const open = pos !== null;
  const close = () => setPos(null);

  const toggle = () => {
    if (open) return close();
    const r = button.current!.getBoundingClientRect();
    const left = clamp(r.right - width, 8, window.innerWidth - width - 8);
    const below = r.bottom + 240 < window.innerHeight;
    setPos(below ? { left, top: r.bottom + 6 } : { left, bottom: window.innerHeight - r.top + 6 });
  };

  useEffect(() => {
    if (!open) return;
    const items = () => [...(panel.current?.querySelectorAll<HTMLElement>('button, input, [tabindex="0"]') ?? [])];
    items()[0]?.focus({ preventScroll: true });
    const onDown = (e: PointerEvent) => {
      const t = e.target as Node;
      if (!panel.current?.contains(t) && !button.current?.contains(t)) close();
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.stopPropagation();
        close();
        button.current?.focus();
      } else if (e.key === 'Tab') {
        const list = items();
        const edge = e.shiftKey ? list[0] : list[list.length - 1];
        if (document.activeElement === edge) close();
      } else if (role === 'menu' && (e.key === 'ArrowDown' || e.key === 'ArrowUp')) {
        e.preventDefault();
        e.stopPropagation();
        const list = items();
        const i = list.indexOf(document.activeElement as HTMLElement);
        list[(i + (e.key === 'ArrowDown' ? 1 : -1) + list.length) % list.length]?.focus();
      }
    };
    document.addEventListener('pointerdown', onDown, true);
    document.addEventListener('keydown', onKey, true);
    window.addEventListener('resize', close);
    return () => {
      document.removeEventListener('pointerdown', onDown, true);
      document.removeEventListener('keydown', onKey, true);
      window.removeEventListener('resize', close);
    };
  }, [open, role]);

  return (
    <>
      {trigger({ ref: button as React.RefObject<HTMLButtonElement>, onClick: toggle, 'aria-expanded': open, 'aria-haspopup': role })}
      {createPortal(
        <AnimatePresence>
          {pos && (
            <motion.div
              ref={panel}
              role={role}
              aria-label={label}
              style={{ ...pos, width }}
              initial={{ opacity: 0, scale: 0.97 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.97 }}
              transition={{ duration: 0.12 }}
              className="glass-strong !fixed z-[60] rounded-[20px] p-1.5"
            >
              {children(close)}
            </motion.div>
          )}
        </AnimatePresence>,
        document.body,
      )}
    </>
  );
}
