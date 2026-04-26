FROM node:22-slim AS base
RUN apt-get update -y && apt-get install -y openssl && rm -rf /var/lib/apt/lists/*
WORKDIR /app

# --- deps stage: install all workspace dependencies ---
FROM base AS deps
COPY package.json package-lock.json ./
COPY packages/shared/package.json packages/shared/
COPY packages/server/package.json packages/server/
# editor-web not needed for server build, but npm workspaces expects it
COPY packages/editor-web/package.json packages/editor-web/
RUN npm ci

# --- build stage: build shared + generate prisma + build server ---
FROM deps AS build
COPY tsconfig.base.json ./
COPY packages/shared/ packages/shared/
COPY packages/server/ packages/server/
# Build shared first (server depends on it)
RUN npm run build --workspace=@playglim/shared
# Generate Prisma client
RUN npx --workspace=@playglim/server prisma generate
# Server runs via tsx at runtime (no tsc build needed)

# --- production stage ---
FROM base AS production
ENV NODE_ENV=production

COPY --from=build /app/package.json /app/package-lock.json ./
COPY --from=build /app/packages/shared/package.json packages/shared/
COPY --from=build /app/packages/server/package.json packages/server/
COPY --from=build /app/packages/editor-web/package.json packages/editor-web/

RUN npm ci --omit=dev

# Copy built shared package
COPY --from=build /app/packages/shared/dist/ packages/shared/dist/
COPY --from=build /app/packages/shared/src/ packages/shared/src/

# Copy server source + generated Prisma client + prisma schema
COPY --from=build /app/packages/server/src/ packages/server/src/
COPY --from=build /app/packages/server/prisma/ packages/server/prisma/

# Re-generate Prisma client in production node_modules
RUN npx --workspace=@playglim/server prisma generate

EXPOSE 3001

# Entrypoint script handles migration + start
COPY packages/server/docker-entrypoint.sh packages/server/
RUN chmod +x packages/server/docker-entrypoint.sh

CMD ["packages/server/docker-entrypoint.sh"]
