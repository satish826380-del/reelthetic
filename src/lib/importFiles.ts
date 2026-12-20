import { useEditor } from '../store/editor';
import type { MediaItem } from '../types';
import { syncInBackground } from '../store/serverRender';
import { proxiesIdle } from './proxy';
import { fileFor, isMedia, readMedia } from './upload';

/** Reads the user's own files and puts them in the library and on the timeline. */
export async function importFiles(files: File[]) {
  const { notify, importMedia } = useEditor.getState();
  const usable = files.filter(isMedia);
  if (!usable.length) return files.length ? notify('Import a video or audio file') : undefined;
  useEditor.setState({ playing: false });
  notify(usable.length === 1 ? 'Reading your file…' : `Reading ${usable.length} files…`);
  const items: MediaItem[] = [];
  const problems: string[] = [];
  for (const file of usable) await readMedia(file).then((m) => items.push(m), (e: Error) => problems.push(e.message));
  if (items.length) importMedia(items);
  // Into the server project too, so Claude's connector can see the videos and their transcripts.
  // Only once the preview copies are made: reading and uploading the same file while it's being
  // re-encoded is what made phones stutter right after an import. (Transcribing still syncs at once.)
  const stored = items.map((m) => fileFor((m.videoUrl ?? m.audioUrl)!)).filter((f): f is File => !!f);
  void proxiesIdle().then(() => stored.forEach(syncInBackground));
  notify(problems[0] ?? (items.length === 1 ? `Imported “${items[0].name}”` : `Imported ${items.length} files`));
}
