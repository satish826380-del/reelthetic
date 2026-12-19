import { env, pipeline, StoppingCriteria, type AutomaticSpeechRecognitionPipeline } from '@huggingface/transformers';
import type { Word } from '../types';
import { pieces, spread, voiced } from './align';

/** Whisper, off the main thread. The audio never leaves this device. */
const MODELS = {
  fast: 'onnx-community/whisper-base_timestamped',
  better: 'onnx-community/whisper-small_timestamped',
  // Oriserve's Whisper trained to write Hindi and Hinglish speech in English letters. Ordinary
  // Whisper either writes Devanagari or, on mixed speech, quietly translates into English.
  hinglish: 'Hirecentive-D3l/Whisper-Hindi2Hinglish-Swift-ONNX',
};
/** Spoken language that picks the Hinglish model, whatever the accuracy. */
export const HINGLISH = 'hinglish';
const RATE = 16000;

export interface Request {
  audio: Float32Array<ArrayBuffer>;
  language: string;
  accuracy: 'fast' | 'better';
}
export type Reply =
  | { type: 'loading'; progress: number }
  | { type: 'listening'; stage?: string; progress?: number }
  | { type: 'done'; words: Word[] }
  | { type: 'failed'; message: string };

const scope = self as unknown as { postMessage: (m: Reply) => void; onmessage: (e: MessageEvent<Request>) => void };

// Every core, when the page is allowed threads (it needs cross-origin isolation).
const wasm = env.backends.onnx.wasm;
if (wasm && self.crossOriginIsolated) wasm.numThreads = Math.min(8, navigator.hardwareConcurrency || 4);

/** Whether this device has a graphics chip the models can run on. */
const gpu: Promise<boolean> = (async () => {
  try {
    const nav = navigator as Navigator & { gpu?: { requestAdapter(): Promise<unknown> } };
    return !!(await nav.gpu?.requestAdapter());
  } catch {
    return false;
  }
})();

/** Models stay loaded once used; Hinglish needs two. */
const loaded = new Map<string, Promise<AutomaticSpeechRecognitionPipeline>>();
const files = new Map<string, { loaded: number; total: number }>();

function load(name: string, onGpu: boolean) {
  return pipeline<'automatic-speech-recognition'>('automatic-speech-recognition', name, {
    // On the graphics chip, half-size numbers; on the processor, the 8-bit build.
    dtype: onGpu ? { encoder_model: 'fp16', decoder_model_merged: 'q4f16' } : 'q8',
    device: onGpu ? 'webgpu' : 'wasm',
    progress_callback: (p) => {
      if (p.status !== 'progress') return;
      files.set(`${name}/${p.file}`, { loaded: p.loaded, total: p.total });
      const sum = (k: 'loaded' | 'total') => [...files.values()].reduce((n, f) => n + f[k], 0);
      // Small config files arrive first and would read as 100%.
      if (sum('total') > 5e6) scope.postMessage({ type: 'loading', progress: sum('loaded') / sum('total') });
    },
  });
}

/** Only the timing models have graphics-chip builds; anything that fails there falls back. */
function model(name: string) {
  let m = loaded.get(name);
  if (!m) {
    const tryGpu = name !== MODELS.hinglish;
    m = gpu.then((has) => (has && tryGpu ? load(name, true).catch(() => load(name, false)) : load(name, false)));
    loaded.set(name, m);
    m.catch(() => loaded.delete(name));
  }
  return m;
}

/**
 * Stops the model once it's stuck saying the same few tokens over and over. Whisper does this on
 * mixed-language speech and would otherwise keep going until its limit, which is most of the wait.
 */
class Stuck extends StoppingCriteria {
  _call(ids: number[][]) {
    return ids.map((row) => {
      for (let p = 1; p <= 8; p++) {
        if (row.length < p * 4) break;
        const tail = row.slice(-p * 4).map(Number);
        if (tail.every((t, k) => t === tail[k % p])) return true;
      }
      return false;
    });
  }
}

type Chunk = { text: string; timestamp: [number, number | null] };

/** Hinglish is heard this many seconds at most at a time, cut at a pause, so each piece pins its words in time. */
const PIECE = 8;

type Run = Awaited<ReturnType<typeof model>>;
const read = (out: unknown, at: number) =>
  (((Array.isArray(out) ? out[0] : out) as { chunks?: Chunk[] }).chunks ?? []).map((c) => ({
    text: c.text.trim(),
    start: at + c.timestamp[0],
    end: at + (c.timestamp[1] ?? c.timestamp[0] + 0.4),
  }));

/** Words with their own timing, from a model exported to give it. */
async function timedWords(run: Run, audio: Float32Array, language: string): Promise<Word[]> {
  const options = { language: language === 'auto' ? undefined : language, task: 'transcribe', return_timestamps: 'word' as const, stopping_criteria: [new Stuck()] };
  return read(await run(audio, { ...options, chunk_length_s: 30, stride_length_s: 5 }), 0);
}

scope.onmessage = async ({ data }) => {
  try {
    let words: Word[];
    const total = data.audio.length / RATE;
    if (data.language === HINGLISH) {
      // The Hinglish model gets the words right but can't time them. Ordinary Whisper could, but
      // on Hindi it's slow and gets stuck, so the speech is heard in short pieces cut at pauses,
      // and each piece's words are laid over the moments a voice is heard in it.
      const hinglish = await model(MODELS.hinglish);
      const voice = voiced(data.audio, RATE);
      const parts = pieces(voice, total, PIECE);
      words = [];
      for (const [i, p] of parts.entries()) {
        scope.postMessage({ type: 'listening', progress: i / parts.length });
        const piece = data.audio.subarray(Math.floor(p.start * RATE), Math.ceil(p.end * RATE));
        const out = await hinglish(piece, { language: 'hindi', task: 'transcribe', stopping_criteria: [new Stuck()] });
        const text = ((Array.isArray(out) ? out[0] : out) as { text?: string }).text ?? '';
        words.push(...spread(text.split(/\s+/).filter(Boolean), p, voice));
      }
    } else {
      const run = await model(MODELS[data.accuracy]);
      scope.postMessage({ type: 'listening' });
      words = await timedWords(run, data.audio, data.language);
    }
    // Drops [Music], (applause), ♪ and stray punctuation.
    words = words.filter((w) => /[\p{L}\p{N}]/u.test(w.text) && !/^[[(♪*]|[\])♪]$/.test(w.text) && Number.isFinite(w.start));
    scope.postMessage({ type: 'done', words });
  } catch (e) {
    scope.postMessage({ type: 'failed', message: e instanceof Error ? e.message : String(e) });
  }
};
