FROM node:22-slim AS base
WORKDIR /app

# --- deps stage ---
FROM base AS deps
COPY package.json package-lock.json ./
COPY packages/shared/package.json packages/shared/
COPY packages/frontend/package.json packages/frontend/
COPY packages/backend/package.json packages/backend/
RUN npm ci

# --- build stage ---
FROM deps AS build
COPY tsconfig.base.json ./
COPY packages/shared/ packages/shared/
COPY packages/frontend/ packages/frontend/
# Build shared first
RUN npm run build --workspace=@embers/shared
# Build frontend (vite build)
RUN npm run build --workspace=@embers/frontend

# --- serve stage: nginx for static files ---
FROM nginx:alpine AS production

COPY packages/frontend/nginx.conf /etc/nginx/conf.d/default.conf
COPY --from=build /app/packages/frontend/dist/ /usr/share/nginx/html/

EXPOSE 80
