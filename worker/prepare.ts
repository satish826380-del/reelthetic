/**
 * The prepare job, run once per uploaded video so that nothing downstream (the editor, Claude, the
 * renderer) needs the raw file again:
 *   1. ffprobe info (size, rotation, fps, duration, audio)
 *   2. a 540p H.264 proxy with a keyframe every second, for the editor preview
 *   3. one thumbnail a second, 360 px wide
 *   4. pauses (silencedetect)
 *   5. a word-level transcript (Groq Whisper; auto, Hindi, Hinglish or English)
 *   6. a face box every 0.1 s, smoothed, and a person-mask video, in headless Chrome
 * Steps 3–6 that fail are reported as warnings; the rest is still saved.
 */
import { mkdir, readdir, rm } from 'node:fs/promises';
import { join } from 'node:path';
import { FFMPEG, probe, run, type ProbeInfo } from '../server/media/ffmpeg.ts';
import { transcribeVideo } from '../server/transcribe.ts';
import { romanize } from '../src/lib/romanize.ts';
import type { Transcript } from '../src/types';
import { faceSummary, parseSilences } from './analysis.ts';
import { ID, WORK, fetchTo, log, post, putFile, type Progress } from './client.ts';
import { analyseVision } from './vision.ts';

export interface PrepareClaim {
  job: { id: string; project_id: string; type: 'prepare'; media_id: string };
  options: { language?: 'auto' | 'hi' | 'en' | 'hinglish' };
  source: { url: string; name: string; info: Partial<ProbeInfo> };
}

const PROXY_SHORT = 540;

/** Hinglish is Hindi speech written in Latin letters: transcribe as Hindi, then romanize. */
export function toHinglish(t: Transcript): Transcript {
  return {
    ...t,
    text: romanize(t.text),
    words: t.words.map((w) => ({ ...w, word: romanize(w.word) })),
    segments: t.segments.map((s) => ({ ...s, text: romanize(s.text) })),
  };
}

export async function prepare(claim: PrepareClaim, progress: Progress) {
  const { job } = claim;
  const dir = join(WORK, job.id);
  const thumbs = join(dir, 'thumbs');
  await mkdir(thumbs, { recursive: true });
  const warnings: string[] = [];
  const upload = (name: string, file: string, type: string) =>
    putFile(`/api/worker/jobs/${job.id}/files?worker_id=${encodeURIComponent(ID)}&name=${encodeURIComponent(name)}`, file, type);

  try {
    await progress(2, 'Downloading the video', true);
    const src = await fetchTo(claim.source.url, `media-${job.media_id}`);
    const info = await probe(src);
    if (!info.video) throw new Error('The file has no video stream.');
    const duration = info.duration;
    const fps = Math.min(30, Math.max(1, Math.round(info.video.fps || 30)));

    // 2. Proxy: short side 540, at most 30 fps, a keyframe every second. ffmpeg applies the rotation.
    await progress(5, 'Making the preview copy', true);
    const proxy = join(dir, 'proxy.mp4');
    const landscape = info.video.display_width >= info.video.display_height;
    await run(FFMPEG, ['-hide_banner', '-nostats', '-y', '-i', src,
      '-vf', `scale=${landscape ? `-2:${PROXY_SHORT}` : `${PROXY_SHORT}:-2`},fps=${fps},setsar=1`,
      '-c:v', 'libx264', '-preset', 'veryfast', '-crf', '27', '-maxrate', '1500k', '-bufsize', '3000k', '-pix_fmt', 'yuv420p',
      '-force_key_frames', 'expr:gte(t,n_forced*1)', '-sc_threshold', '0',
      ...(info.audio ? ['-c:a', 'aac', '-b:a', '96k'] : ['-an']), '-movflags', '+faststart', '-progress', 'pipe:1', proxy], {
      onLine: (l) => {
        const m = l.match(/^out_time_us=(\d+)/);
        if (m) void progress(5 + Math.min(1, Number(m[1]) / 1e6 / duration) * 15, 'Making the preview copy');
      },
    });
    await upload('proxy.mp4', proxy, 'video/mp4');
    const proxyInfo = await probe(proxy);

    // 3. Thumbnails: the frame at each whole second, 360 px wide.
    await progress(22, 'Thumbnails', true);
    let thumbCount = 0;
    try {
      await run(FFMPEG, ['-hide_banner', '-v', 'error', '-y', '-i', proxy, '-vf', "fps=1:round=down,scale=360:-2", '-q:v', '5', join(thumbs, '%04d.jpg')]);
      const files = (await readdir(thumbs)).filter((f) => f.endsWith('.jpg')).sort();
      for (const f of files) await upload(`thumbs/${f}`, join(thumbs, f), 'image/jpeg');
      thumbCount = files.length;
    } catch (e) {
      warnings.push(`Thumbnails failed: ${(e as Error).message.slice(0, 200)}`);
    }

    // 4. Pauses: quieter than -35 dB for at least 0.3 s.
    await progress(28, 'Finding pauses', true);
    let pauses = null;
    if (info.audio) {
      try {
        const { stderr } = await run(FFMPEG, ['-hide_banner', '-nostats', '-i', src, '-vn', '-af', 'silencedetect=noise=-35dB:d=0.3', '-f', 'null', '-']);
        pauses = parseSilences(stderr, duration);
      } catch (e) {
        warnings.push(`Pause detection failed: ${(e as Error).message.slice(0, 200)}`);
      }
    } else warnings.push('The video has no sound: no transcript or pauses.');

    // 5. Transcript, word by word.
    await progress(32, 'Transcribing', true);
    const language = claim.options.language ?? 'auto';
    let transcript: (Transcript & { requested: string; script: 'native' | 'latin' }) | null = null;
    if (info.audio) {
      try {
        const t = await transcribeVideo(src, {
          language: language === 'hinglish' ? 'hi' : language,
          cacheDir: join(WORK, 'transcripts'),
          onStage: (_s, p) => void progress(32 + (p ?? 0) * 18, 'Transcribing'),
        });
        transcript = language === 'hinglish' ? { ...toHinglish(t), requested: language, script: 'latin' } : { ...t, requested: language, script: 'native' };
      } catch (e) {
        warnings.push(`Transcript failed: ${(e as Error).message.slice(0, 300)}`);
      }
    }

    // 6. Face track and person masks.
    await progress(52, 'Finding the face and the person', true);
    let vision = null;
    const maskFile = join(dir, 'mask.mp4');
    try {
      vision = await analyseVision(proxy, { width: proxyInfo.video!.width, height: proxyInfo.video!.height }, fps, maskFile,
        (f) => void progress(52 + f * 40, 'Finding the face and the person'));
      await upload('mask.mp4', maskFile, 'video/mp4');
      if (vision.maxFaces > 1) warnings.push(`Up to ${vision.maxFaces} faces are in shot at once; the track follows the most confident one.`);
    } catch (e) {
      warnings.push(`Face and person analysis failed: ${(e as Error).message.slice(0, 400)}`);
    }

    await progress(96, 'Saving', true);
    const report = {
      info: {
        duration, size_bytes: info.size_bytes, format: info.format,
        width: info.video.width, height: info.video.height, rotation: info.video.rotation,
        display_width: info.video.display_width, display_height: info.video.display_height,
        fps: info.video.fps, video_codec: info.video.codec,
        audio: info.audio, proxy: { width: proxyInfo.video?.width, height: proxyInfo.video?.height, fps },
      },
      transcript,
      pauses,
      face_track: vision?.face ?? null,
      face_summary: vision ? { ...faceSummary(vision.face.boxes, vision.face.every), max_faces: vision.maxFaces } : null,
      mask: vision?.mask ?? null,
      thumbs: thumbCount ? { every: 1, width: 360, count: thumbCount } : null,
      proxy: true,
      warnings,
    };
    await post(`/api/worker/jobs/${job.id}`, { worker_id: ID, done: true, report });
    log(`prepare ${job.id} done: ${transcript?.words.length ?? 0} words, ${pauses?.length ?? 0} pauses, faces ${report.face_summary?.coverage ?? '-'}, ${thumbCount} thumbs, ${warnings.length} warnings`);
  } finally {
    await rm(dir, { recursive: true, force: true }).catch(() => {});
  }
}
