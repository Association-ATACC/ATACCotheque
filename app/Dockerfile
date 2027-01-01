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

# Compresses the PDFs
RUN apt-get update \
  && apt-get install --yes --no-install-recommends qpdf \
  && rm -rf /var/lib/apt/lists/*

COPY server/package.json server/bun.lock server/prisma.config.ts ./
COPY server/prisma ./prisma
# Used by the seed, which runs from its source
COPY server/lib ./lib
COPY server/config ./config

RUN bun install --frozen-lockfile --production \
  && DATABASE_URL="postgresql://dummy:dummy@localhost:5432/dummy" bunx prisma generate

COPY --from=server /build/dist ./dist
COPY --from=client /build/dist ./client

EXPOSE 3000

CMD ["sh", "-c", "bunx prisma migrate deploy && bunx prisma db seed && bun run start"]
