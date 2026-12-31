# The Renderer container: headless Chromium draws the film page frame by frame, ffmpeg makes the mp4 (server.mjs).
# Built and pushed by `wrangler deploy` (containers in ../wrangler.jsonc). To try it here:
#   docker build -t akeomepost-render . && docker run --rm -p 8192:8080 --cpus=2 --memory=6g akeomepost-render
FROM node:22-bookworm-slim

# The page brings its own type; Noto is for characters it lacks (names, emoji).
RUN apt-get update \
 && apt-get install -y --no-install-recommends chromium ffmpeg fonts-liberation fonts-noto-cjk fonts-noto-color-emoji \
 && rm -rf /var/lib/apt/lists/*

WORKDIR /app
COPY package.json *.mjs ./

ENV PORT=8080 CHROME=chromium ONE_JOB=1 NODE_ENV=production
EXPOSE 8080
CMD ["node", "server.mjs"]
