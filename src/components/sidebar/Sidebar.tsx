import { AnimatePresence, motion } from 'framer-motion';
import { AudioLines, Clapperboard, Film, Type, WandSparkles, type LucideIcon } from 'lucide-react';
import { useState, type ComponentType } from 'react';
import { cx } from '../../lib/utils';
import { useEditor } from '../../store/editor';
import type { SidebarTab } from '../../types';
import { IconButton } from '../ui/IconButton';
import { AudioTab } from './AudioTab';
import { EffectsTab } from './EffectsTab';
import { MediaTab } from './MediaTab';
import { StyleTab } from './StyleTab';
import { TextTab } from './TextTab';

export const TABS: { id: SidebarTab; name: string; icon: LucideIcon; panel: ComponentType }[] = [
  { id: 'media', name: 'Media', icon: Film, panel: MediaTab },
  { id: 'reference', name: 'Style', icon: Clapperboard, panel: StyleTab },
  { id: 'text', name: 'Text', icon: Type, panel: TextTab },
  { id: 'audio', name: 'Audio', icon: AudioLines, panel: AudioTab },
  { id: 'effects', name: 'Effects', icon: WandSparkles, panel: EffectsTab },
];

export function Sidebar({ compact }: { compact: boolean }) {
  const tab = useEditor((s) => s.tab);
  const set = useEditor((s) => s.set);
  const [flyout, setFlyout] = useState(false);

  if (compact)
    return (
      <aside aria-label="Library" className="glass z-30 flex w-rail shrink-0 flex-col items-center gap-1 rounded-panel py-3">
        <div className="no-scrollbar flex min-h-0 flex-col gap-1 overflow-y-auto">
          {TABS.map((t) => (
            <IconButton
              key={t.id}
              icon={t.icon}
              label={t.name}
              active={flyout && tab === t.id}
              onClick={() => {
                setFlyout(!(flyout && tab === t.id));
                set({ tab: t.id });
              }}
            />
          ))}
        </div>
        <AnimatePresence>
          {flyout && (
            <motion.div
              initial={{ opacity: 0, x: -12 }}
              animate={{ opacity: 1, x: 0 }}
              exit={{ opacity: 0, x: -12 }}
              className="glass-strong !absolute bottom-0 left-full top-0 ml-2 w-sidebar overflow-hidden rounded-panel"
            >
              <div className="h-full overflow-y-auto">
                <Panel tab={tab} />
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      </aside>
    );

  const onKeyDown = (e: React.KeyboardEvent) => {
    const dir = e.key === 'ArrowRight' ? 1 : e.key === 'ArrowLeft' ? -1 : 0;
    if (!dir) return;
    const i = (TABS.findIndex((t) => t.id === tab) + dir + TABS.length) % TABS.length;
    set({ tab: TABS[i].id });
    (e.currentTarget.children[i] as HTMLElement).focus();
  };

  return (
    <aside aria-label="Library" className="glass flex w-sidebar shrink-0 flex-col rounded-panel">
      <div role="tablist" aria-label="Library" onKeyDown={onKeyDown} className="flex h-12 shrink-0 justify-between border-b border-line px-3">
        {TABS.map((t) => (
          <button
            key={t.id}
            type="button"
            role="tab"
            id={`tab-${t.id}`}
            aria-selected={tab === t.id}
            aria-controls="library-panel"
            tabIndex={tab === t.id ? 0 : -1}
            onClick={() => set({ tab: t.id })}
            className={cx(
              'relative rounded-button px-2 text-ui font-medium transition-colors focus-visible:-outline-offset-2',
              tab === t.id ? 'text-primary' : 'text-secondary hover:text-primary',
            )}
          >
            {t.name}
            {tab === t.id && <motion.span layoutId="tab-line" className="absolute inset-x-2 -bottom-px h-px bg-primary" />}
          </button>
        ))}
      </div>
      <div id="library-panel" role="tabpanel" aria-labelledby={`tab-${tab}`} className="min-h-0 flex-1 overflow-y-auto overflow-x-hidden">
        <Panel tab={tab} />
      </div>
    </aside>
  );
}

export function Panel({ tab }: { tab: SidebarTab }) {
  const Current = TABS.find((t) => t.id === tab)!.panel;
  return (
    <AnimatePresence mode="wait" initial={false}>
      <motion.div key={tab} initial={{ opacity: 0, y: 4 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} transition={{ duration: 0.12 }} className="space-y-4 p-4">
        <Current />
      </motion.div>
    </AnimatePresence>
  );
}
