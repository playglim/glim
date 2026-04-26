#!/bin/sh
set -e

echo "Running Prisma migrations..."
cd packages/server
pnpm exec prisma migrate deploy
cd /app

echo "Starting backend server..."
exec pnpm --filter @playglim/server exec tsx src/server.ts
