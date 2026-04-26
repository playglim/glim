#!/bin/sh
set -e

echo "Running Prisma migrations..."
cd packages/server
npx prisma migrate deploy
cd /app

echo "Starting backend server..."
exec npx --workspace=@playglim/server tsx src/server.ts
