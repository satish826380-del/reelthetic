import { useEditor } from '../store/editor';
import { useJobs } from '../store/jobs';
import type { CaptionStyle, Clip, Transcript, Word } from '../types';
import { captionClip } from './autoEdit';
import { reelTranscript, spokenSources, wordsToCues } from './captionTiming';
import { fileFor } from './upload';
import { hasSpeechServer, requestTranscript, TranscriptError, type Ask, type TranscriptStage } from './transcript';
import { syncTranscript } from '../store/serverRender';

let active: AbortController | null = null;

export const LANGUAGES: [string, string][] = [
  ['auto', 'Auto-detect'], ['english', 'English'], ['hinglish', 'Hinglish (Hindi in English letters)'], ['hindi', 'Hindi'], ['tamil', 'Tamil'], ['telugu', 'Telugu'], ['kannada', 'Kannada'], ['malayalam', 'Malayalam'],
  ['marathi', 'Marathi'], ['bengali', 'Bengali'], ['gujarati', 'Gujarati'], ['punjabi', 'Punjabi'], ['urdu', 'Urdu'], ['spanish', 'Spanish'],
  ['portuguese', 'Portuguese'], ['french', 'French'], ['german', 'German'], ['italian', 'Italian'], ['arabic', 'Arabic'], ['indonesian', 'Indonesian'],
  ['turkish', 'Turkish'], ['russian', 'Russian'],
];

export function cancelTranscribe() {
  active?.abort();
  active = null;
  useJobs.setState({ captions: { state: 'idle' } });
}

const STAGES: Record<TranscriptStage, string> = { extracting: 'Taking out the audio', uploading: 'Sending the audio', transcribing: 'Transcribing' };

// Cache only successful requests for the same File and recognition settings.
const results = new WeakMap<File, { language: string; accuracy: Ask['accuracy']; transcript: Transcript }>();

async function viaServer(ask: Ask, signal: AbortSignal, stage: (name: string, progress: number | null) => void) {
  const { clips, media } = useEditor.getState();
  const got: Record<string, Transcript> = {};
  for (const track of ['video', 'audio'] as const) {
    const items = spokenSources(clips, media, track);
    for (const [i, m] of items.entries()) {
      signal.throwIfAborted();
      const file = fileFor((m.videoUrl ?? m.audioUrl)!);
      if (!file) throw new TranscriptError('Reimport the missing file and try again.', 'missing');
      const cached = results.get(file);
      if (cached?.language === ask.language && cached.accuracy === ask.accuracy) {
        got[m.id] = cached.transcript;
        continue;
      }
      const of = items.length > 1 ? ` (${i + 1} of ${items.length})` : '';
      try {
        const transcript = await requestTranscript(file, ask, (s, p) => stage(STAGES[s] + of, p), signal);
        got[m.id] = transcript;
        if (transcript.words.length && !transcript.incomplete) results.set(file, { ...ask, transcript });
        // So Claude's connector sees this video and its words too.
        void syncTranscript(file, transcript, ask.language);
      } catch (error) {
        // A silent shot must not prevent the other recordings from being captioned.
        if (!(error instanceof TranscriptError && error.code === 'no-audio')) throw error;
      }
    }
    if (items.length && reelTranscript(clips, media, got).words.length) break;
  }
  return got;
}

/** Replace captions only after recognition succeeds on the same edit. */
export async function transcribe(style?: CaptionStyle, color?: string, like?: Clip) {
  const { captions, language, accuracy } = useJobs.getState();
  if (captions.state === 'running') return;
  const { clips, tracks } = useEditor.getState();
  const fail = (message: string) => useJobs.setState({ captions: { state: 'failed', message } });
  if (tracks.some((t) => t.id === 'text' && t.locked)) return fail('Unlock the text track to add captions.');
  const own = clips.filter((c) => c.videoUrl || c.audioUrl);
  if (!own.length) return fail('Import a video or voiceover with speech first.');
  const controller = new AbortController();
  const { signal } = controller;
  active = controller;
  const stage = (name: string, progress: number | null) => {
    if (!signal.aborted) useJobs.setState({ captions: { state: 'running', stage: name, progress } });
  };
  stage('Getting the audio', null);
  try {
    if (!(await hasSpeechServer())) return fail('Transcription isn’t available: the server has no Groq key or can’t be reached. Try again in a moment.');
    signal.throwIfAborted();
    const got = await viaServer({ language, accuracy }, signal, stage);
    const reel = reelTranscript(clips, useEditor.getState().media, got);
    const total = reel.duration;
    const words: Word[] = reel.words.map((w) => ({ text: w.word, start: w.start, end: w.end }));
    signal.throwIfAborted();
    const state = useEditor.getState();
    if (state.clips !== clips) return fail('The timeline changed. Try again to caption the current edit.');
    if (state.tracks.some((t) => t.id === 'text' && t.locked)) return fail('Unlock the text track and try again.');
    const cues = wordsToCues(words, total);
    if (!cues.length) return fail('No speech found. Check the audio and spoken language or try Better accuracy.');
    const was = like ?? clips.find((c) => c.track === 'text');
    const look = style ?? was?.captionStyle ?? 'subtitle';
    state.setCaptions(cues.map((q) => {
      const clip = captionClip(q.text, look, q.start, q.end - q.start);
      return { ...clip, words: q.words, color: color ?? was?.color, layer: was?.layer, transform: { ...clip.transform, y: was?.transform.y ?? 0 } };
    }));
    state.set({ transcripts: { ...state.transcripts, ...got } });
    if (Object.values(got).some((t) => t.incomplete)) {
      return fail('Some captions were added, but speech may be missing. Retry to fill the gaps.');
    }
    useJobs.setState({ captions: { state: 'idle' } });
    state.notify(`Added ${cues.length} caption${cues.length === 1 ? '' : 's'}`);
  } catch (e) {
    if (signal.aborted) return;
    if (e instanceof TranscriptError) return fail(e.message);
    const message = e instanceof Error ? e.message : String(e);
    fail(/fetch|network/i.test(message) ? 'Connection interrupted. Check your network and try again.' : `Transcription failed: ${message}`);
  } finally {
    if (active === controller) active = null;
  }
}
