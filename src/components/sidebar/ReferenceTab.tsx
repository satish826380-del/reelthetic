import { Link2, Plus, Upload } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { BAD_LINK, NEW_REFERENCE, referenceFromLink } from '../../lib/reference';
import { baseName, readVideo } from '../../lib/upload';
import { uid } from '../../lib/utils';
import { useEditor } from '../../store/editor';
import { Dropzone } from '../ui/Dropzone';

export function AddReference() {
  const [open, setOpen] = useState(false);
  const [link, setLink] = useState('');
  const [error, setError] = useState('');
  const field = useRef<HTMLInputElement>(null);
  const { addReference, notify } = useEditor.getState();

  useEffect(() => {
    if (open) field.current?.focus();
  }, [open]);

  const addLink = (raw: string) => {
    const ref = referenceFromLink(raw);
    if (!ref) return setError(BAD_LINK);
    addReference(ref);
    setLink('');
    setError('');
    setOpen(false);
  };

  const addFiles = (files: File[]) =>
    files.forEach((file) =>
      readVideo(file)
        .then((v) => {
          addReference({ ...NEW_REFERENCE, id: uid('ref'), title: baseName(file), handle: 'Uploaded', scenes: [], ...v });
          setOpen(false);
        })
        .catch((err: Error) => notify(err.message)),
    );

  return (
    <Dropzone onFiles={addFiles} onText={addLink}>
      {(browse) =>
        !open ? (
          <button type="button" onClick={() => setOpen(true)} className="flex w-full flex-col items-center gap-0.5 rounded-card py-4 transition-colors hover:bg-raised">
            <span className="flex items-center gap-1.5 text-ui font-medium">
              <Plus size={14} aria-hidden /> Add reference
            </span>
            <span className="text-2xs text-secondary">Paste a link or drop an MP4</span>
          </button>
        ) : (
          <form
            noValidate
            className="space-y-2 p-3"
            onSubmit={(e) => {
              e.preventDefault();
              addLink(link);
            }}
            onKeyDown={(e) => e.key === 'Escape' && setOpen(false)}
          >
            <div className="flex gap-2">
              <span className="relative flex-1">
                <Link2 size={14} aria-hidden className="absolute left-2.5 top-1/2 -translate-y-1/2 text-secondary" />
                <input
                  ref={field}
                  type="url"
                  aria-label="Reel link"
                  aria-invalid={!!error}
                  placeholder="Paste a reel link"
                  value={link}
                  onChange={(e) => {
                    setLink(e.target.value);
                    setError('');
                  }}
                  className="field h-8 pl-8 placeholder:text-secondary"
                />
              </span>
              <button type="submit" className="btn-primary" disabled={!link.trim()}>
                Add
              </button>
            </div>
            {error && <p role="alert" className="text-2xs text-primary">{error}</p>}
            <div className="flex justify-between">
              <button type="button" className="btn-ghost -ml-1 px-2" onClick={browse}>
                <Upload size={14} aria-hidden /> Upload MP4
              </button>
              <button type="button" className="btn-ghost -mr-1 px-2" onClick={() => setOpen(false)}>
                Cancel
              </button>
            </div>
          </form>
        )
      }
    </Dropzone>
  );
}
