import { ExternalLink, X } from 'lucide-react';
import { useEffect, useRef } from 'react';
import { shortTime } from '../lib/utils';
import { useEditor } from '../store/editor';
import type { Reference } from '../types';
import { ReferenceLoop } from './ReferenceLoop';
import { IconButton } from './ui/IconButton';

/** Large preview of a reference, in a native modal dialog. */
export function ReferenceViewer({ reference, onClose }: { reference: Reference | null; onClose: () => void }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const apply = useEditor((s) => s.applyReference);

  useEffect(() => {
    if (reference) dialog.current?.showModal();
    else dialog.current?.close();
  }, [reference]);

  return (
    <dialog
      ref={dialog}
      aria-label={reference?.title}
      onClose={onClose}
      onClick={(e) => e.target === e.currentTarget && onClose()}
      className="m-auto rounded-panel bg-transparent p-0 text-primary"
    >
      {reference && (
        <div className="glass-strong w-[min(320px,92vw)] space-y-4 rounded-panel p-4">
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0">
              <h2 className="truncate text-[15px] font-semibold tracking-heading">{reference.title}</h2>
              <p className="tnum text-ui text-secondary">
                {reference.handle}, {shortTime(reference.duration)}, {reference.pace} cuts per 10s
              </p>
            </div>
            <IconButton icon={X} label="Close" onClick={onClose} />
          </div>
          <div className="mx-auto aspect-[9/16] max-h-[60vh] overflow-hidden rounded-card bg-black">
            <ReferenceLoop reference={reference} playing />
          </div>
          <div className="flex gap-2">
            <button
              type="button"
              className="btn-primary flex-1"
              onClick={() => {
                apply(reference.id);
                onClose();
              }}
            >
              Apply style
            </button>
            {reference.url && (
              <a href={reference.url} target="_blank" rel="noreferrer" className="btn-outline">
                <ExternalLink size={14} aria-hidden /> Original
              </a>
            )}
          </div>
        </div>
      )}
    </dialog>
  );
}
