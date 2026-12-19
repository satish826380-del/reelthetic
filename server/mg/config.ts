/**
 * Settings for template-based motion graphics. Every value can be overridden in .env.
 */
import { join } from 'node:path';

const num = (v: string | undefined, d: number) => (v && Number.isFinite(Number(v)) ? Number(v) : d);
const planner = process.env.EDIT_PLAN_PROVIDER;

export const MG_CONFIG = {
  /** Longest upload accepted, in seconds. */
  maxSeconds: num(process.env.MG_MAX_SECONDS, 180),
  /** Accepted upload types. */
  extensions: ['.mp4', '.mov', '.webm'] as string[],
  /** Where uploads, transcripts, plans and renders are kept, one folder per job. */
  dataDir: process.env.MG_DATA_DIR ?? join(process.cwd(), '.cache', 'mg-jobs'),
  /** Audio above this many bytes is split before it goes to Groq (the free tier takes 25 MB). */
  maxAudioBytes: num(process.env.MG_MAX_AUDIO_BYTES, 24 * 1024 * 1024),
  /** Length of each audio piece when splitting, in seconds. */
  audioChunkSeconds: 600,
  /** Transcripts longer than this go to the planner in sections of this length. */
  planSectionSeconds: 300,
  fps: 30,
  width: 1080,
  height: 1920,
  groqModel: process.env.GROQ_WHISPER_MODEL || 'whisper-large-v3-turbo',
  deepgramModel: process.env.DEEPGRAM_MODEL || 'nova-2',
  planProvider: planner === 'jev' || planner === 'anthropic' || planner === 'openrouter'
    ? planner : process.env.ANTHROPIC_API_KEY ? 'anthropic' : 'openrouter',
  jevModel: 'jev-latest',
  claudeModel: process.env.CLAUDE_MODEL || 'claude-haiku-5-5',
  openrouterModel: process.env.OPENROUTER_MODEL || 'z-ai/glm-5.3:free',
} as const;
