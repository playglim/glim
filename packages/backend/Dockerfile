FROM node:22-slim AS base
RUN apt-get update -y && apt-get install -y openssl && rm -rf /var/lib/apt/lists/*
WORKDIR /app

# --- deps stage: install all workspace dependencies ---
FROM base AS deps
COPY package.json package-lock.json ./
COPY packages/shared/package.json packages/shared/
COPY packages/backend/package.json packages/backend/
# frontend not needed for backend build, but npm workspaces expects it
COPY packages/frontend/package.json packages/frontend/
RUN npm ci

# --- build stage: build shared + generate prisma + build backend ---
FROM deps AS build
COPY tsconfig.base.json ./
COPY packages/shared/ packages/shared/
COPY packages/backend/ packages/backend/
# Build shared first (backend depends on it)
RUN npm run build --workspace=@embers/shared
# Generate Prisma client
RUN npx --workspace=@embers/backend prisma generate
# Backend runs via tsx at runtime (no tsc build needed)

# --- production stage ---
FROM base AS production
ENV NODE_ENV=production

COPY --from=build /app/package.json /app/package-lock.json ./
COPY --from=build /app/packages/shared/package.json packages/shared/
COPY --from=build /app/packages/backend/package.json packages/backend/
COPY --from=build /app/packages/frontend/package.json packages/frontend/

RUN npm ci --omit=dev

# Copy built shared package
COPY --from=build /app/packages/shared/dist/ packages/shared/dist/
COPY --from=build /app/packages/shared/src/ packages/shared/src/

# Copy backend source + generated Prisma client + prisma schema
COPY --from=build /app/packages/backend/src/ packages/backend/src/
COPY --from=build /app/packages/backend/prisma/ packages/backend/prisma/

# Re-generate Prisma client in production node_modules
RUN npx --workspace=@embers/backend prisma generate

EXPOSE 3001

# Entrypoint script handles migration + start
COPY packages/backend/docker-entrypoint.sh packages/backend/
RUN chmod +x packages/backend/docker-entrypoint.sh

CMD ["packages/backend/docker-entrypoint.sh"]
