# reelthetic

Reelthetic lets people edit raw talking-head videos into reels from a Claude chat. They connect the Reelthetic connector to Claude, attach a video and name a style. Claude edits it in its own sandbox and sends the finished video back in the chat. This repo is the website, the accounts and credits, and the connector (a remote MCP server). Built with Next.js 16 (App Router), React 19, TypeScript, Tailwind, Supabase (sign-in and Postgres) and Groq Whisper (transcripts).

    npm install
    npm run dev      # http://localhost:5173
    npm test
    npm run build && npm start

Copy `.env.example` to `.env.local` and fill it in first.

## Where things are

| Where | What |
| --- | --- |
| `src/app/` | Routes. Pages: `/`, `/signin`, `/signup`, `/app` (the dashboard), `/pricing`, `/editing-styles` (one page per style, words in `src/data/stylePages.ts`), `/admin`, `/transcribe/[token]` (upload page Claude can send people to), `/oauth/authorize` (the connector's consent page). The rest are API routes |
| `src/Root.tsx` | Picks the page and sends signed-out people from `/app` to sign-in. Each page loads only its own code |
| `src/screens/` | Home, sign-in and sign-up, dashboard, connect guide |
| `src/store/session.ts` | Who is signed in, in the browser |
| `src/theme/tokens.ts` | Colours and corner sizes, read by `tailwind.config.ts` |
| `server/auth.ts` | Who is making a request, and the shared error handling for API routes |
| `server/ratelimit.ts` | The request limits |
| `server/oauth.ts`, `server/mcp/server.ts` | The connector's sign-in and its tools |
| `server/credits.ts`, `server/styles.ts` | Credits, style unlocks and the private style presets |
| `server/transcribe.ts`, `server/audioTranscripts.ts` | Groq transcription and the one-time upload links |
| `server/db/` | Postgres access and the migrations |
| `render-py*` | Separate Python packages for the editing sandbox |

## Database

Postgres on Supabase in Tokyo, schema `reelthetic`. `vercel.json` runs the server in Tokyo too (`hnd1`), so the two are close; if the database moves, change both. Migrations 001 to 004 are from an older SQLite version and are history only. Run 005 and later by hand, in order. Every table has row level security on with no access for the public key: only the server reads and writes them.

`008_rate_limits.sql` adds the table that lets all copies of the server share one count. Until it is run, the site still limits requests, but each copy counts on its own.

## Security

- **Sign-in** is Google only, through Supabase Auth. The browser goes to Google and comes back to `/signin`; a first sign-in makes the account. The Email provider must stay off in Supabase (Authentication → Sign In / Providers): its address can be called with the public key, whatever this site shows.
- **Older accounts** made with an email and password still exist. When their owner comes in through Google with the same address they keep the account, and `server/auth.ts` cuts off anything connected to it before.
- **Transcription** needs a waiting one-time link, so nobody can spend the Groq key without one.
- **Connector**: OAuth 2.1 with PKCE, 1 hour access tokens and rotating refresh tokens. 120 calls a minute per user, with hourly limits on costly tools.
- **Headers** (content security policy, no framing, and so on) are set in `next.config.ts`.
- **Style presets are private.** Keep new ones out of git (see `.gitignore`).

## Connector (MCP)

The address is `<your domain>/api/mcp`. In Claude: Settings → Connectors → Add custom connector, paste the address, leave the OAuth fields empty, then Connect and sign in.

Tools: `start_transcription`, `get_transcript`, `list_styles`, `get_credits`, `start_edit`, `get_style_preset`, `list_sfx`, `report_failed_edit`.

To test locally:

    npx @modelcontextprotocol/inspector            # connect to http://localhost:5173/api/mcp
    cloudflared tunnel --url http://localhost:5173 # a public address for Claude; set it as APP_PUBLIC_URL

## Scripts

    npm run import:sfx -- "C:/path/to/sound pack"   # sounds; needs ffmpeg
    npm run import:presets                          # presets/<id>/preset.json
    npm run credits:grant -- someone@example.com 15 topup "Reason"

Import sounds before presets, because presets point at them. `scripts/connect-guide/render.mjs` makes the videos in the "How to connect to Claude" guide.
