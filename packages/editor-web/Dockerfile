FROM node:22-slim AS base
WORKDIR /app

# --- deps stage ---
FROM base AS deps
COPY package.json package-lock.json ./
COPY packages/shared/package.json packages/shared/
COPY packages/editor-web/package.json packages/editor-web/
COPY packages/server/package.json packages/server/
RUN npm ci

# --- build stage ---
FROM deps AS build
COPY tsconfig.base.json ./
COPY packages/shared/ packages/shared/
COPY packages/editor-web/ packages/editor-web/
# Build shared first
RUN npm run build --workspace=@playglim/shared
# Build editor-web (vite build)
RUN npm run build --workspace=@playglim/editor-web

# --- serve stage: nginx for static files ---
FROM nginx:alpine AS production

COPY packages/editor-web/nginx.conf /etc/nginx/conf.d/default.conf
COPY --from=build /app/packages/editor-web/dist/ /usr/share/nginx/html/

EXPOSE 80
