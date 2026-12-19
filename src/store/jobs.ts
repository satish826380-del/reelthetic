import { create } from 'zustand';

/** Long-running work, kept out of the editor store so it never lands in undo. */
interface Jobs {
  exporting:
    | { state: 'idle' }
    | { state: 'running'; progress: number; stage: string }
    | { state: 'done'; url: string; name: string; size: number }
    | { state: 'failed'; message: string };
  captions: { state: 'idle' } | { state: 'running'; progress: number | null; stage: string } | { state: 'failed'; message: string };
  language: string;
  accuracy: 'fast' | 'better';
  /** Whether caption look changes go to every caption or just the selected one. */
  captionScope: 'one' | 'all';
}

export const useJobs = create<Jobs>()(() => ({
  exporting: { state: 'idle' },
  captions: { state: 'idle' },
  language: 'auto',
  accuracy: 'fast',
  captionScope: 'all',
}));
