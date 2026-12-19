import { MotionConfig } from 'framer-motion';
import { AskBar, AskPanel } from './components/auto/Ask';
import { BriefPanel } from './components/auto/BriefPanel';
import { AutoDock, EditDock } from './components/Dock';
import { Inspector } from './components/Inspector';
import { PreviewPlayer } from './components/PreviewPlayer';
import { Sidebar } from './components/sidebar/Sidebar';
import { Timeline } from './components/timeline/Timeline';
import { CaptionStatus } from './components/SpeechOptions';
import { TopBar } from './components/TopBar';
import { Tour } from './components/Tour';
import { Toast } from './components/ui/Toast';
import { useMediaQuery } from './hooks/useMediaQuery';
import { usePlayback } from './hooks/usePlayback';
import { useShortcuts } from './hooks/useShortcuts';
import { useEffect } from 'react';
import { importFiles } from './lib/importFiles';
import { startProxies } from './lib/proxy';
import { useEditor } from './store/editor';

export default function App() {
  const phone = useMediaQuery('(max-width: 767px)');
  const narrow = useMediaQuery('(max-width: 1023px)');
  const compact = useMediaQuery('(max-width: 1279px)');
  const auto = useEditor((s) => s.mode === 'auto');
  useShortcuts();
  usePlayback();
  // Small, quick-to-seek copies of uploaded videos for the preview.
  useEffect(() => startProxies(), []);

  return (
    <MotionConfig reducedMotion="user" transition={{ duration: 0.2, ease: [0.2, 0, 0, 1] }}>
      {/* Files dropped anywhere are imported, rather than opened by the browser. */}
      <div
        onDragOver={(e) => e.dataTransfer.types.includes('Files') && e.preventDefault()}
        onDrop={(e) => {
          if (e.defaultPrevented || !e.dataTransfer.files.length) return;
          e.preventDefault();
          void importFiles([...e.dataTransfer.files]);
        }}
        data-squeeze
        className="relative isolate flex h-[100dvh] flex-col gap-2 px-2 pb-[max(8px,env(safe-area-inset-bottom))] pt-[max(8px,env(safe-area-inset-top))] md:gap-3 md:px-3 md:pb-3 md:pt-3">
        <TopBar mobile={phone} />
        <main className="stage-dots relative z-10 flex min-h-0 flex-1 gap-3 rounded-[20px]">
          {auto
            ? !narrow && (
                <aside aria-label="Brief" data-tour="brief" className="glass w-sidebar shrink-0 overflow-hidden rounded-panel">
                  <BriefPanel />
                </aside>
              )
            : !phone && <Sidebar compact={compact} />}
          <PreviewPlayer />
          {/* Balances the icon rail, so the video stays on the window's centre line. */}
          {!auto && compact && !phone && <div aria-hidden className="w-rail shrink-0" />}
          {auto ? !compact && <AskPanel /> : phone ? null : <Inspector compact={compact} />}
        </main>
        <CaptionStatus />
        <div data-under-sheet className="contents">
          {auto ? (
            <>
              {compact && <AskBar fieldless={narrow && !phone} />}
              {narrow && <AutoDock inline={!phone} />}
            </>
          ) : phone ? (
            <EditDock />
          ) : <Timeline />}
        </div>
        <Toast />
        <Tour />
      </div>
    </MotionConfig>
  );
}
