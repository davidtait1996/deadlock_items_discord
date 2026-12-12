# --- Build: compile TypeScript to dist/ -------------------------------------------
FROM node:24-bookworm-slim AS build
WORKDIR /app
# Chromium comes from Debian in the runtime image, so skip puppeteer's own download.
ENV PUPPETEER_SKIP_DOWNLOAD=true
COPY package.json package-lock.json ./
RUN npm ci
COPY tsconfig.json ./
COPY src ./src
RUN npm run build

# --- Runtime ----------------------------------------------------------------------
FROM node:24-bookworm-slim
WORKDIR /app
# Chromium draws the PNG cards; the fonts cover card text and emoji.
RUN apt-get update \
 && apt-get install -y --no-install-recommends chromium fonts-liberation fonts-dejavu-core fonts-noto-color-emoji ca-certificates \
 && rm -rf /var/lib/apt/lists/*
ENV NODE_ENV=production \
    PUPPETEER_SKIP_DOWNLOAD=true \
    PUPPETEER_EXECUTABLE_PATH=/usr/bin/chromium
COPY package.json package-lock.json ./
RUN npm ci --omit=dev && npm cache clean --force
COPY --from=build /app/dist ./dist
USER node
CMD ["node", "dist/index.js"]
