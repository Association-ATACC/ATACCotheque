# --- Frontend ---
FROM oven/bun:1 AS client
WORKDIR /build

COPY client/package.json client/bun.lock ./
RUN bun install --frozen-lockfile

COPY client .
RUN bun run build

# --- Backend ---
FROM oven/bun:1 AS server
WORKDIR /build

# "prisma generate" loads prisma.config.ts, which requires a URL but does not connect
ENV DATABASE_URL="postgresql://dummy:dummy@localhost:5432/dummy"

COPY server/package.json server/bun.lock ./
RUN bun install --frozen-lockfile

COPY server .
RUN bunx prisma generate && bun run build

# --- Final image: the backend also serves the frontend ---
FROM oven/bun:1 AS release
WORKDIR /app

COPY server/package.json server/bun.lock server/prisma.config.ts ./
COPY server/prisma ./prisma
COPY server/lib ./lib

RUN bun install --frozen-lockfile --production \
  && DATABASE_URL="postgresql://dummy:dummy@localhost:5432/dummy" bunx prisma generate

COPY --from=server /build/dist ./dist
COPY --from=client /build/dist ./client

ENV NODE_ENV=production \
    API_PREFIX=/api \
    FILES_DIR=/app/files \
    EXPORT_DIR=/app/export \
    CLIENT_DIR=/app/client

EXPOSE 3000

CMD ["sh", "-c", "bunx prisma migrate deploy && bunx prisma db seed && bun run start"]
