import { Plus } from 'lucide-react';
import { useEditor, useSelectedClip } from '../../store/editor';
import { TranscriptionPanel } from '../SpeechOptions';
import { CaptionControls } from '../CaptionStyles';

export function TextTab() {
  const { addCaption } = useEditor.getState();
  const clip = useSelectedClip();
  const captions = useEditor((s) => s.clips).filter((c) => c.track === 'text');
  const selected = clip?.track === 'text' ? clip : null;
  const style = (selected ?? captions[0])?.captionStyle ?? 'sandwich';

  return (
    <>
      <TranscriptionPanel />
      <section className="space-y-3">
        <div className="flex items-center justify-between">
          <h3 className="text-ui font-medium">Caption styles</h3>
          <button type="button" onClick={() => addCaption(style)} className="flex items-center gap-1 rounded-full px-2 py-1 text-ui text-secondary transition-colors hover:bg-raised hover:text-primary">
            <Plus size={14} aria-hidden /> Add caption
          </button>
        </div>
        <CaptionControls selected={selected} onAdd={addCaption} />
      </section>
    </>
  );
}
