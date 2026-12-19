import { useRef, useState, type ReactNode } from 'react';
import { isMedia } from '../../lib/upload';
import { cx } from '../../lib/utils';

interface Props {
  onFiles: (files: File[]) => void;
  onText?: (text: string) => void;
  /** File types, as for an input. Defaults to video. */
  accept?: string;
  children: (browse: () => void) => ReactNode;
  className?: string;
}

/** Accepts dropped video files (and, optionally, dropped links). */
export function Dropzone({ onFiles, onText, accept, children, className }: Props) {
  const input = useRef<HTMLInputElement>(null);
  const [over, setOver] = useState(false);
  return (
    <div
      onDragOver={(e) => {
        const types = [...e.dataTransfer.types];
        if (!types.includes('Files') && !(onText && types.includes('text/uri-list'))) return;
        e.preventDefault();
        setOver(true);
      }}
      onDragLeave={() => setOver(false)}
      onDrop={(e) => {
        e.preventDefault();
        setOver(false);
        const files = [...e.dataTransfer.files].filter((f) => (accept ? isMedia(f) : f.type.startsWith('video/')));
        if (files.length) onFiles(files);
        else if (onText && e.dataTransfer.getData('text/uri-list')) onText(e.dataTransfer.getData('text/uri-list'));
      }}
      className={cx('rounded-card border border-dashed transition-colors', over ? 'border-primary bg-raised' : 'border-muted/50', className)}
    >
      <input
        ref={input}
        type="file"
        accept={accept ?? 'video/mp4,video/*'}
        multiple
        hidden
        onChange={(e) => {
          onFiles([...(e.target.files ?? [])]);
          e.target.value = '';
        }}
      />
      {children(() => input.current?.click())}
    </div>
  );
}
