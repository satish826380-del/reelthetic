'use client';

import { CheckCircle2, Download, FileVideo, LoaderCircle, TriangleAlert } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { SOUND_PACK } from '../../../lib/site';

type Slot = { name: string; language: string; prompt: string; expires_in_s: number };
type State =
  | { phase: 'loading' }
  | { phase: 'gone'; message: string }
  | { phase: 'ready'; slot: Slot; error?: string }
  | { phase: 'working'; slot: Slot; stage: string; progress: number | null }
  | { phase: 'done'; words: number };

const STAGES = { extracting: 'Taking out the sound', uploading: 'Sending the sound', transcribing: 'Writing down the words' } as const;

export function Upload({ token }: { token: string }) {
  const [state, setState] = useState<State>({ phase: 'loading' });
  const input = useRef<HTMLInputElement>(null);
  const [over, setOver] = useState(false);

  useEffect(() => {
    fetch(`/api/audio-transcripts/${token}`, { cache: 'no-store' })
      .then(async (r) => {
        const body = await r.json().catch(() => ({}));
        setState(r.ok ? { phase: 'ready', slot: body as Slot } : { phase: 'gone', message: body.error ?? 'This link doesn’t work any more. Ask Claude for a new one.' });
      })
      .catch(() => setState({ phase: 'gone', message: 'Couldn’t reach Reelthetic. Check your connection and reload.' }));
  }, [token]);

  async function send(file: File) {
    if (state.phase !== 'ready') return;
    const slot = state.slot;
    const stage = (s: keyof typeof STAGES, progress: number | null) => setState({ phase: 'working', slot, stage: STAGES[s], progress });
    stage('extracting', 0);
    try {
      // Loaded only here: it reads the video with the browser's own decoders.
      const { requestTranscript } = await import('../../../lib/transcript');
      const transcript = await requestTranscript(file, { language: slot.language || 'auto', accuracy: 'fast', prompt: slot.prompt || undefined, token }, stage, new AbortController().signal);
      const r = await fetch(`/api/audio-transcripts/${token}`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ transcript }) });
      const body = await r.json().catch(() => ({}));
      if (!r.ok) throw new Error(body.error ?? `Saving the words failed (${r.status}).`);
      setState({ phase: 'done', words: body.words });
    } catch (e) {
      setState({ phase: 'ready', slot, error: e instanceof Error ? e.message : String(e) });
    }
  }

  const pick = (files: FileList | null | undefined) => {
    const file = files?.[0];
    if (file) void send(file);
  };

  return (
    <main className="grid h-dvh place-items-center overflow-y-auto bg-bg p-5 text-primary">
      <div className="glass w-full max-w-md space-y-5 rounded-panel p-6">
        <div className="space-y-1.5">
          <p className="text-xs font-semibold uppercase tracking-wider text-secondary">Reelthetic</p>
          <h1 className="text-xl font-semibold tracking-heading">Send your video’s words to Claude</h1>
          <p className="text-ui leading-relaxed text-secondary">
            Claude couldn’t send the sound from its chat, so it can be done from here. Pick the same video you gave Claude.
            Only its sound is sent for transcription; the video stays on this device.
          </p>
        </div>

        {state.phase === 'loading' && <p className="flex items-center gap-2 text-ui text-secondary"><LoaderCircle size={16} className="animate-spin" /> Checking the link…</p>}

        {state.phase === 'gone' && <p role="alert" className="flex items-start gap-2 text-ui text-amber-200"><TriangleAlert size={18} className="mt-0.5 shrink-0" /> {state.message}</p>}

        {state.phase === 'ready' && (
          <>
            <div
              onDragOver={(e) => { e.preventDefault(); setOver(true); }}
              onDragLeave={() => setOver(false)}
              onDrop={(e) => { e.preventDefault(); setOver(false); pick(e.dataTransfer.files); }}
              className={`rounded-card border border-dashed p-5 text-center transition-colors ${over ? 'border-primary bg-raised' : 'border-muted/50'}`}
            >
              <input ref={input} type="file" hidden accept="video/*,audio/*,.mp4,.mov,.webm,.mkv,.mp3,.wav,.m4a" onChange={(e) => { pick(e.target.files); e.target.value = ''; }} />
              <FileVideo size={28} className="mx-auto mb-2 text-secondary" aria-hidden />
              {state.slot.name && <p className="mb-3 truncate text-ui">Claude is waiting for <span className="font-semibold">{state.slot.name}</span></p>}
              <button type="button" className="btn-primary h-11 w-full" onClick={() => input.current?.click()}>Choose the video</button>
              <p className="mt-2 text-xs text-secondary">or drop it here</p>
            </div>
            {state.error && <p role="alert" className="text-ui text-amber-200">{state.error}</p>}
          </>
        )}

        {state.phase === 'working' && (
          <div className="space-y-2" aria-live="polite">
            <p className="flex items-center gap-2 text-ui"><LoaderCircle size={16} className="animate-spin" /> {state.stage}{state.progress !== null && ` · ${Math.round(state.progress * 100)}%`}</p>
            <div className="h-1.5 overflow-hidden rounded-full bg-white/15">
              <div className={state.progress === null ? 'h-full w-1/3 animate-pulse bg-primary' : 'h-full bg-primary'} style={state.progress === null ? undefined : { width: `${state.progress * 100}%` }} />
            </div>
            <p className="text-xs text-secondary">Keep this tab open.</p>
          </div>
        )}

        {state.phase === 'done' && (
          <div className="space-y-2" role="status">
            <p className="flex items-center gap-2 text-body font-semibold"><CheckCircle2 size={20} className="text-emerald-300" /> Sent {state.words} words to Claude</p>
            <p className="text-ui text-secondary">For sound effects, download the sounds too and attach the zip in your Claude chat.</p>
            <a href={`/${SOUND_PACK}`} download className="btn-outline h-11 w-full"><Download size={16} aria-hidden /> Download the sounds (1 MB)</a>
            <p className="text-ui text-secondary">Then go back to Claude and tell it you’re done. You can close this tab.</p>
          </div>
        )}
      </div>
    </main>
  );
}
