import { useEffect } from 'react';
import { useEditor } from '../store/editor';

export function useShortcuts() {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const el = e.target as HTMLElement;
      if (document.querySelector('dialog[open], [aria-modal="true"], [data-tour-open]')) return;
      const isRange = el instanceof HTMLInputElement && el.type === 'range';
      if (!isRange && el.closest('input, textarea, select, [contenteditable]')) return;

      const s = useEditor.getState();
      const mod = e.metaKey || e.ctrlKey;
      const run = (fn: () => void) => {
        e.preventDefault();
        fn();
      };

      if (mod) {
        if (e.code === 'KeyZ') run(e.shiftKey ? s.redo : s.undo);
        else if (e.code === 'KeyY') run(s.redo);
        return;
      }
      if (e.altKey) return;

      switch (e.key) {
        case ' ':
          // Keyboard users still activate a focused control with Space.
          if (el.closest('button, [role=menuitem]') && el.matches(':focus-visible')) return;
          if (e.repeat) return e.preventDefault();
          if (el instanceof HTMLButtonElement) el.blur();
          return run(s.togglePlay);
        case 's': case 'S': return run(s.splitAtPlayhead);
        case 'v': case 'V': return run(() => s.set({ tool: 'select' }));
        case 'c': case 'C': return run(() => s.set({ tool: 'razor' }));
        case 'Delete': case 'Backspace':
          return s.selectedId ? run(() => s.removeClip(s.selectedId!)) : undefined;
        case '+': case '=': return run(() => s.setZoom(s.zoom * 1.25));
        case '-': case '_': return run(() => s.setZoom(s.zoom / 1.25));
        case 'ArrowLeft': case 'ArrowRight': {
          if (isRange || el.closest('[role=slider], [role=tab], [role=radio], [role=separator]')) return;
          const dir = e.key === 'ArrowLeft' ? -1 : 1;
          return run(() => s.step(dir * (e.shiftKey ? 10 : 1)));
        }
        case 'Home': return isRange ? undefined : run(() => s.seek(0));
        case 'End': return isRange ? undefined : run(() => s.seek(Infinity));
        case 'Escape': return s.set({ selectedId: null, tool: 'select' });
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);
}
