FROM node:22-slim AS base
RUN apt-get update -y && apt-get install -y openssl && rm -rf /var/lib/apt/lists/*
RUN corepack enable && corepack prepare pnpm@10.23.0 --activate
WORKDIR /app

# --- deps stage: install all workspace dependencies ---
FROM base AS deps
COPY pnpm-workspace.yaml pnpm-lock.yaml package.json ./
COPY packages/shared/package.json packages/shared/
COPY packages/server/package.json packages/server/
# editor-web not needed for server build, but pnpm workspaces expects all referenced packages
COPY packages/editor-web/package.json packages/editor-web/
COPY packages/engine/package.json packages/engine/
COPY packages/game-core/package.json packages/game-core/
COPY packages/player-web/package.json packages/player-web/
RUN pnpm install --frozen-lockfile

# --- build stage: build shared + generate prisma ---
FROM deps AS build
COPY tsconfig.base.json ./
COPY packages/shared/ packages/shared/
COPY packages/server/ packages/server/
# Build shared first (server depends on it)
RUN pnpm --filter @playglim/shared build
# Generate Prisma client
RUN pnpm --filter @playglim/server exec prisma generate
# Server runs via tsx at runtime (no tsc build needed)

# --- production stage ---
FROM base AS production
ENV NODE_ENV=production

COPY --from=build /app/pnpm-workspace.yaml /app/pnpm-lock.yaml /app/package.json ./
COPY --from=build /app/packages/shared/package.json packages/shared/
COPY --from=build /app/packages/server/package.json packages/server/
COPY --from=build /app/packages/editor-web/package.json packages/editor-web/
COPY --from=build /app/packages/engine/package.json packages/engine/
COPY --from=build /app/packages/game-core/package.json packages/game-core/
COPY --from=build /app/packages/player-web/package.json packages/player-web/

RUN pnpm install --prod --frozen-lockfile

# Copy built shared package
COPY --from=build /app/packages/shared/dist/ packages/shared/dist/
COPY --from=build /app/packages/shared/src/ packages/shared/src/

# Copy server source (includes generated Prisma client at src/generated/prisma/) + prisma schema
COPY --from=build /app/packages/server/src/ packages/server/src/
COPY --from=build /app/packages/server/prisma/ packages/server/prisma/

# tsx reads experimentalDecorators / emitDecoratorMetadata from tsconfig at runtime;
# without these files, decorators emit in TC39 mode and break @colyseus/schema.
COPY --from=build /app/tsconfig.base.json ./
COPY --from=build /app/packages/server/tsconfig.json packages/server/

EXPOSE 3001

# Entrypoint script handles migration + start
COPY packages/server/docker-entrypoint.sh packages/server/
RUN chmod +x packages/server/docker-entrypoint.sh

CMD ["packages/server/docker-entrypoint.sh"]
