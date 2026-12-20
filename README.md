# reelthetic

Auto-editor for short-form reels. Pick clips and a reference, get a cut, and ask for changes. Fine-tune (Edit on phones) has the full timeline. Built with Next.js 16 (App Router), React 19, TypeScript, Tailwind and Zustand.

    npm install
    npm run dev      # http://localhost:5173
    npm run build && npm start

| Where | What |
| --- | --- |
| `src/app/` | Next.js routes: `/`, `/signin`, `/signup`, `/app` (the editor) and `/api/transcribe`. Pages render in the browser only (`ClientPage`), since the stores read localStorage and IndexedDB as they load |
| `src/Root.tsx` | Restores the saved project, then shows the page; sends `/app` to sign-in when signed out |
| `src/theme/tokens.ts` | Colours, radii and sizes. Read by `tailwind.config.ts` |
| `src/data/mock.ts` | Seed clips, media, references, caption styles, transitions |
| `src/store/editor.ts` | All editor state and actions, with undo history |
| `src/lib/autoEdit.ts` | The auto-editor: turns a brief into a cut. Replace with an API call later |
| `src/lib/commands.ts` | Turns typed requests into edits |
| `src/lib/clips.ts` | Pure timeline logic: split, pack, snap-to-gap, keyframes, transitions |
| `src/lib/scenes.ts` | Canvas-drawn mock footage |
| `src/components/` | TopBar, PreviewPlayer, Inspector, ReferenceCard |
| `src/components/auto/` | Auto mode: brief, requests, progress |
| `src/components/sidebar/` | Sidebar and its five tabs |
| `src/components/timeline/` | Timeline, Track, Clip, Playhead, Ruler |
| `src/components/ui/` | Buttons, sliders, popover, dropzone |

Screens: `src/screens/` (Home, HowItWorks, Auth). Old hash links like `/#/app` are sent to their real pages. `scripts/copy-assets.mjs` copies MediaPipe's wasm into `public/mediapipe` before `dev` and `build`. `src/store/session.ts` is a stand-in for real accounts.

## Transcription (Groq Whisper)

Captions and the word-level transcript come from Groq's hosted Whisper. Calls happen only on the server side, in the Next.js route `src/app/api/transcribe/route.ts` (Node runtime), so the key never reaches the browser.

1. Get a key at [console.groq.com](https://console.groq.com/keys).
2. Copy `.env.example` to `.env` and set `GROQ_API_KEY`. Optionally set `GROQ_WHISPER_MODEL=whisper-large-v3` (better on Hindi-heavy audio; the default is `whisper-large-v3-turbo`). In the app, Accuracy "Better" picks `whisper-large-v3` too.
3. Optional: install ffmpeg (`winget install Gyan.FFmpeg`, `brew install ffmpeg`). With it the server caches transcripts and re-asks Groq about stretches Whisper skipped; without it (Vercel) the audio goes to Groq as it is.
4. Run `npm run dev`, import your footage and choose **Make my reel** in Auto mode. For an existing edit, open **Fine-tune → Text → Generate captions** (on phones, **Edit → Text**). **Regenerate captions** replaces the current text track in one undoable step.

| Where | What |
| --- | --- |
| `server/transcribe.ts` | `transcribeVideo(path, { language, model, prompt })`: ffmpeg audio extraction, 10-minute chunks over 24 MB, request queue (15/min), 429 retries, cache in `.cache/transcripts` |
| `src/app/api/transcribe/route.ts` | `POST /api/transcribe`: raw file body, `?language=auto\|hi\|en&model=&prompt=`, replies with progress lines then the transcript |
| `src/lib/transcript.ts` | Calls the route and reads streamed progress and results |
| `src/lib/captionTiming.ts` | Maps source timestamps to the edited reel and groups words into timed captions |

The browser takes the sound out of each video itself (`src/lib/speechAudio.ts`: mono Opus, or 16 kHz WAV where Opus can't be encoded) and sends only that, in parts under Vercel's 4.5 MB request limit. The video never leaves the device for transcription and no speech model is downloaded. If the server has no `GROQ_API_KEY`, the editor says so instead.

Signed in, each imported video is also registered with the editor's server project (`/api/projects/:id/media/register`) and its transcript saved (`PUT /api/media/:id/transcript`), so Claude's connector sees the video, its words and pauses in `get_project`. With `SUPABASE_SECRET_KEY` set, the file itself goes straight from the browser to Supabase Storage through a signed upload link (never through the app server); the render worker needs that.

Tests: `npm test`. The Groq test uses `tests/fixtures/sample.mp3` and is skipped when `GROQ_API_KEY` isn't set.

## Motion graphics (Edit → Style)

Choose a template and press **Apply**. The editor renders the imported source, applies the result to all its timeline shots and seeks to the first visible highlight. Use **Export** to include your cuts and captions. **Remove** restores the original footage.

To use Jev, set `EDIT_PLAN_PROVIDER=jev` and `TYPESAFE_API_KEY` in the server's ignored `.env.local` and restart Next.js. TypeSafe receives transcript excerpts for effect and keyword selection. Reelthetic builds the timed plan locally and uses transcript timing if the planner is unavailable.

The renderer accepts MP4, MOV and WebM videos up to `MG_MAX_SECONDS` (default 3 minutes). It extracts audio for speech recognition, validates template choices and composites the graphics over the video with ffmpeg.

| Where | What |
| --- | --- |
| `server/mg/templates/` | The template packs (`templates.js` first). Add a pack: drop its file here and list it in `PACK_FILES` in `registry.ts` |
| `server/mg/audio.ts` | ffmpeg audio extraction, 10-minute chunks over 24 MB, Groq with backoff, Deepgram fallback. `uploadAudio` refuses any file with a video stream |
| `server/mg/editPlan.ts` | System prompt (cached on Claude), 5-minute sections, validate, one retry with the errors, captions-only fallback |
| `server/mg/render.ts` | Playwright frames (only the ranges with effects) to VP9+alpha WebM, ffmpeg composite, speaker at 0.6 scale during `split_wave` |
| `server/mg/jobs.ts` | Background jobs. Each job's files (upload, `transcript.json` with word timestamps, `plan.json`, `output.mp4`) live in `.cache/mg-jobs/<id>`; costs are appended to `.cache/mg-jobs/cost.log` |
| `src/app/api/mg/jobs/` | `POST` upload, `GET :id` progress, `GET :id/video` preview and download |
| `src/store/motion.ts`, `src/components/sidebar/StyleTab.tsx` | Template gallery, render progress, timeline application and download |

Settings in `.env` (see `.env.example`): `ANTHROPIC_API_KEY` (Claude, `claude-haiku-5-5`), or `EDIT_PLAN_PROVIDER=openrouter` with `OPENROUTER_API_KEY` and `OPENROUTER_MODEL` for testing; `DEEPGRAM_API_KEY`; `MG_CHROMIUM_PATH` if Edge/Chrome isn't found. Tests: `tests/mg.test.ts`.

## Projects, timelines and the render worker

Projects, uploaded media, timeline versions and render jobs are stored on the server, in SQLite (Node's built-in `node:sqlite`, file `.data/reelthetic.db`) with files under `.data/storage`. Migrations in `server/db/migrations` run when the app first opens the database. Accounts are still the stand-in sign-in: the browser mirrors the name and email into a `reelthetic_user` cookie and the server keys every project to that email (`server/auth.ts`).

Long FFmpeg renders run in a separate **render worker** (`worker/`), not in the web app. It asks the app for work over HTTP with a shared `WORKER_TOKEN`, so it never needs the database.

    # .env.local: WORKER_TOKEN=<long random string>, STORAGE_SIGNING_SECRET=<another>
    npm run build && npm start        # the app, http://localhost:5173
    npm run worker                    # in a second terminal

In the editor: **Export → Render on server → Preview / Final**. The edit is uploaded and saved as a timeline version, the worker renders it and the panel shows progress, the video, a download and the report.

| Where | What |
| --- | --- |
| `src/lib/timeline/schema.ts` | The timeline JSON and its zod schema, used by the app, the worker and (later) the MCP tools |
| `src/lib/timeline/fromEditor.ts` | Editor clips → timeline (shots from the video track, captions from the text track) |
| `server/projects.ts` | Projects, media, timeline versions, render jobs; every call checks the project belongs to the user |
| `server/storage.ts` | Local file storage and signed `/api/files/...` links (swap for S3/R2 here) |
| `worker/graph.ts` | Timeline → ffmpeg graph: shots, zoom/pop/B&W, grade, transitions, text, voice chain, SFX ducking, two-pass loudnorm |
| `worker/report.ts` | Duration, resolution, fps, LUFS, true peak, cuts/min, median shot, luma, contrast, saturation, R-B warmth |

Output: 1080x1920 (or the timeline's format), 30 fps, H.264 CRF 18 (preview: CRF 23, faster preset), yuv420p, AAC 192k, `+faststart`. Audio: voice high-pass 80 Hz and compressor; SFX at `t + offset_ms`, ducked under the voice by a sidechain compressor; two-pass loudnorm to the timeline's target LUFS, true peak -1 dBTP.

API: `GET/POST /api/projects`, `GET/PATCH /api/projects/:id`, `POST /api/projects/:id/media?name=`, `GET/PUT /api/projects/:id/timeline`, `GET/POST /api/projects/:id/renders`, `GET /api/renders/:id`. Worker only: `POST /api/worker/claim`, `POST /api/worker/jobs/:id`, `PUT /api/worker/jobs/:id/output`. A job whose worker stops sending progress for 3 minutes goes back to the queue (up to 3 tries).

Deploying the worker later: `worker/Dockerfile` (FFmpeg, DejaVu and Noto fonts). Set `APP_URL` to the app's public URL and the same `WORKER_TOKEN`. Before the app moves to Vercel, the database must move to hosted Postgres and files to S3/R2; only `server/db` and `server/storage.ts` change.

### Media prep on upload (prepare jobs)

Every video uploaded to a server project gets a **prepare** job, run by the same worker, so nothing downstream (the editor, Claude, the renderer) needs the raw file again. Results are stored per video in `media_analysis` and the files under `.data/storage/prepared/<media id>/`.

| Step | Result |
| --- | --- |
| ffprobe | size, rotation, fps, duration, audio |
| Proxy | `proxy.mp4`: short side 540, H.264, at most 30 fps, a keyframe every second |
| Thumbnails | `thumbs/0001.jpg`…: one a second, 360 px wide |
| Pauses | `silencedetect` at -35 dB, at least 0.3 s |
| Transcript | Groq Whisper with word timestamps. `language=auto\|hi\|en\|hinglish` on upload (Hinglish = transcribed as Hindi, then written in Latin letters) |
| Face track | MediaPipe face detector every 0.1 s (with a second look around the head for wide shots), gaps up to 0.5 s bridged, smoothed over ±0.2 s; plus a summary (coverage, usual position and size, stretches without a face) |
| Person masks | `mask.mp4`: MediaPipe selfie segmenter on every frame (up to 30 fps), short side 288, white = person |

The face and person models run in headless Chrome (`worker/vision.ts` + `worker/vision-page.html`), the same models the editor uses for its live cutout. The worker needs Chrome or Edge locally (or `CHROME_PATH`) and `GROQ_API_KEY` for transcripts. A step that fails (no key, no browser) becomes a warning and the rest is still saved.

API: upload with `POST /api/projects/:id/media?name=&language=`; `GET /api/media/:id/analysis` (add `?summary=1` for status only); `POST /api/media/:id/prepare { language }` runs it again. In the editor, **Export → Render on server** shows the analysis status after the upload.

Workers tell the app which job types they run (`types` in `/api/worker/claim`), so an older worker left running during a deploy never takes a job it doesn't know.

### Sound library and style presets (Phase 4)

```
npm run import:sfx -- "C:/path/to/sound pack"     # keeps original names, measures length / loudest point / loudness
npm run import:presets                             # imports presets/<id>/preset.json (+ meta.json description)
```

Import sounds first: the preset import replaces every sound file name in `sfx.events[].file` with sfx ids
(`sfx_id`, an array for "A + B"; "(first N s)" becomes `trim_s`; the original text stays in `file_original`)
and lists any name it could not match. Preview images and videos come from `public/styles/<id>.jpg|mp4`.

API: `GET /api/sfx?tags=`, `POST /api/sfx?name=<file name>&tags=` (file as body), `GET /api/styles`,
`GET /api/styles/:id`, `PATCH /api/projects/:id {style_id}`.

In the editor (Export → Render on server): pick the project's style, **Load saved** puts the latest timeline on
the tracks (shots → video, elements → captions, sounds and transitions → SFX track) and **Save version** saves
your hand edits as a new version. Caption text edits fix words only; timing stays.

## Claude connector (MCP)

Reelthetic is a remote MCP server at **`<your domain>/api/mcp`** (Streamable HTTP, official MCP TypeScript SDK),
protected by OAuth 2.1 as the MCP authorization spec describes:

| | |
|---|---|
| Protected resource metadata | `/.well-known/oauth-protected-resource/api/mcp` |
| Authorization server metadata | `/.well-known/oauth-authorization-server` |
| Dynamic client registration | `POST /api/oauth/register` |
| Sign-in + consent | `/oauth/authorize` (code + PKCE S256 only) |
| Tokens | `POST /api/oauth/token` (1 h access, 30 day rotating refresh), `POST /api/oauth/revoke` |

Tools: `list_projects`, `get_project`, `list_styles`, `get_style_preset`, `list_sfx`, `list_assets`,
`validate_timeline`, `save_timeline`, `render`, `get_render_status`. Prompt: `edit_with_style`.
Every tool only sees the signed-in user's projects. Calls are rate-limited (120/min per user; 60 saves and
20 renders per hour) and logged in the `mcp_calls` table (user, client, tool, time, success, error).

### Add it to Claude

1. Claude → Settings → Connectors → **Add custom connector**.
2. Name: `Reelthetic`. URL: `https://<your domain>/api/mcp`. Leave OAuth client id/secret empty (Claude registers itself).
3. Click **Connect**, sign in to Reelthetic, then **Allow**.
4. In a chat, try: **“Edit my project Condo tour in its chosen style”**, or pick the `edit_with_style` prompt.

Claude reads the transcript, pauses, face summary and thumbnails (never the raw video), builds a timeline,
validates and saves it (marked "by Claude"), renders a preview, fixes anything the style's checks mark CHECK, and
tells you to open the project in Reelthetic.

### Testing locally

```
npx @modelcontextprotocol/inspector          # then connect to http://localhost:5173/api/mcp
cloudflared tunnel --url http://localhost:5173 # gives https://<random>.trycloudflare.com
```

For the tunnel, set `APP_PUBLIC_URL=https://<random>.trycloudflare.com` in `.env.local` and restart `npm run dev`,
then add `https://<random>.trycloudflare.com/api/mcp` as the connector URL.

Note: sign-in is still the stand-in (any email, no password check), so anyone who can reach the app can sign in
as any email. Put real auth in place before sharing a tunnel or deploying.
