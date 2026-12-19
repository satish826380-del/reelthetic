# Render worker image (Render / Railway / Fly.io). Build from the repo root:
#   docker build -f worker/Dockerfile -t reelthetic-worker .
# Runtime env: APP_URL, WORKER_TOKEN, GROQ_API_KEY (transcripts). See .env.example.
FROM node:22-bookworm-slim
# ffmpeg for renders and analysis; Chromium for the face/person models (MediaPipe runs in a headless page);
# DejaVu and Noto for text in renders (Latin and Devanagari).
RUN apt-get update && apt-get install -y --no-install-recommends \
    ffmpeg chromium fonts-dejavu-core fonts-noto-core ca-certificates \
  && rm -rf /var/lib/apt/lists/*
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci --omit=dev --ignore-scripts
COPY . .
ENV NODE_ENV=production \
    CHROME_PATH=/usr/bin/chromium \
    FONT_FILE=/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf \
    FONT_FILE_DEVANAGARI=/usr/share/fonts/truetype/noto/NotoSansDevanagari-Bold.ttf
CMD ["node", "--experimental-strip-types", "--no-warnings", "worker/index.ts"]
