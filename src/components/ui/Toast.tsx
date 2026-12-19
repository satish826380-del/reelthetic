import { AnimatePresence, motion } from 'framer-motion';
import { useEffect } from 'react';
import { useEditor } from '../../store/editor';

export function Toast() {
  const toast = useEditor((s) => s.toast);
  const set = useEditor((s) => s.set);

  useEffect(() => {
    if (!toast) return;
    const id = setTimeout(() => set({ toast: null }), 3200);
    return () => clearTimeout(id);
  }, [toast, set]);

  return (
    <div role="status" aria-live="polite" className="pointer-events-none fixed inset-x-0 top-[76px] z-50 flex justify-center">
      <AnimatePresence mode="wait">
        {toast && (
          <motion.div
            key={toast.id}
            initial={{ opacity: 0, y: -8 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -8 }}
            className="glass-strong mx-4 rounded-full px-4 py-2 text-center text-ui text-primary"
          >
            {toast.text}
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
