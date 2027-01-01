# PlantMitra Standalone Node.js + WebSocket Backend (Google Cloud Run)
# Builds server.ts -> dist-server/server.js and runs on 0.0.0.0:${PORT:-8080}

FROM node:22-slim AS builder
WORKDIR /app

COPY package.json package-lock.json* ./
RUN if [ -f package-lock.json ]; then npm ci --no-audit --no-fund; else npm install --no-audit --no-fund; fi

COPY server.ts tsconfig.json ./
RUN npm run build:backend

FROM node:22-slim AS runner
WORKDIR /app

ENV NODE_ENV=production \
    BACKEND_ONLY=true \
    PORT=8080

COPY package.json package-lock.json* ./
RUN if [ -f package-lock.json ]; then npm ci --omit=dev --no-audit --no-fund; else npm install --omit=dev --no-audit --no-fund; fi \
    && npm cache clean --force

COPY --from=builder /app/dist-server ./dist-server

USER node
EXPOSE 8080

HEALTHCHECK --interval=30s --timeout=5s --start-period=10s --retries=3 \
  CMD node -e "fetch('http://127.0.0.1:' + (process.env.PORT || 8080) + '/health').then(r => process.exit(r.ok ? 0 : 1)).catch(() => process.exit(1))"

CMD ["node", "dist-server/server.js"]
