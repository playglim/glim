FROM node:22-slim AS base
RUN corepack enable && corepack prepare pnpm@10.23.0 --activate
WORKDIR /app

FROM base AS deps
COPY pnpm-workspace.yaml pnpm-lock.yaml package.json ./
COPY packages/shared/package.json packages/shared/
COPY packages/editor-web/package.json packages/editor-web/
COPY packages/server/package.json packages/server/
COPY packages/engine/package.json packages/engine/
COPY packages/game-core/package.json packages/game-core/
COPY packages/player-web/package.json packages/player-web/
RUN pnpm install --frozen-lockfile

FROM deps AS build
COPY tsconfig.base.json ./
COPY packages/shared/ packages/shared/
COPY packages/editor-web/ packages/editor-web/
RUN pnpm --filter @playglim/shared build
RUN pnpm --filter @playglim/editor-web build

FROM nginx:alpine AS production
COPY packages/editor-web/nginx.conf /etc/nginx/conf.d/default.conf
COPY --from=build /app/packages/editor-web/dist/ /usr/share/nginx/html/
EXPOSE 80
