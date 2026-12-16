# Stage 1: Build React + Vite + Tailwind frontend
FROM node:22-bookworm-slim AS web-builder
WORKDIR /build/web
COPY web/package.json ./
RUN npm install --no-audit --no-fund
COPY web/ ./
RUN npm run build

# Stage 2: Minimal runtime image using Node 22 built-in SQLite (zero native deps)
FROM node:22-bookworm-slim
WORKDIR /app

COPY server/ /app/server/
COPY --from=web-builder /build/web/dist /app/web/dist

ENV NODE_ENV=production \
    HOST=0.0.0.0 \
    PORT=8440 \
    DATA_DIR=/data \
    STATIC_DIR=/app/web/dist

# Runs as uid/gid 1000; make sure the mounted data directory is writable by it
USER 1000:1000
EXPOSE 8440

HEALTHCHECK --interval=30s --timeout=5s --start-period=10s --retries=3 \
  CMD node -e "fetch('http://127.0.0.1:8440/api/health').then(r => process.exit(r.ok ? 0 : 1)).catch(() => process.exit(1))"

CMD ["node", "--no-warnings", "/app/server/index.js"]
