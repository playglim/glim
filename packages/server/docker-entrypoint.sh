#!/bin/sh
set -e

echo "Running Prisma migrations..."
cd packages/backend
npx prisma migrate deploy
cd /app

echo "Starting backend server..."
exec npx --workspace=@embers/backend tsx src/server.ts
