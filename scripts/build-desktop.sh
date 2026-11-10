#!/usr/bin/env bash
# Builds the Windows desktop installer (desktop/dist/KitsInventory-Setup-*.exe).
set -euo pipefail
cd "$(dirname "$0")/.."
ROOT="$(pwd)"
OUT="$ROOT/desktop/server"
SCHEMA=prisma/schema.local.prisma

export LOCAL_DATABASE_URL="file:$ROOT/desktop/build.db"
export SESSION_SECRET="build-time-placeholder-build-time-placeholder"

npx prisma generate --schema "$SCHEMA"
npx prisma migrate diff --from-empty --to-schema-datamodel "$SCHEMA" --script > desktop/schema.sql
npx next build

if [ -d "$OUT" ]; then find "$OUT" -mindepth 1 -delete; fi
mkdir -p "$OUT"
cp -r .next/standalone/. "$OUT/"
find "$OUT" -maxdepth 1 -name '.env*' -delete
mkdir -p "$OUT/.next" "$OUT/prisma" "$OUT/node_modules/.prisma"
cp -r .next/static "$OUT/.next/static"
cp -r public "$OUT/public"
cp -r node_modules/.prisma/client "$OUT/node_modules/.prisma/"
cp -r node_modules/bcryptjs "$OUT/node_modules/"
cp prisma/seed.mjs desktop/init-db.mjs desktop/schema.sql "$OUT/prisma/"

# Restore the default (Postgres) client for the regular web build.
npx prisma generate

cd desktop
npm install --no-audit --no-fund

# Optional: a Linux build of the same app for automated testing (needs the Linux engine, so before trimming).
if [ "${WITH_LINUX_TEST_BUILD:-0}" = "1" ]; then npx electron-builder --linux dir; fi

# Drop Linux-only binaries from the Windows package.
find server/node_modules/.prisma/client -name 'libquery_engine-*.so.node' -delete
find server/node_modules -maxdepth 1 \( -name '@img' -o -name 'sharp' \) -exec find {} -delete \;

npx electron-builder --win "$@"

cd dist
sha256sum KitsInventory-Setup-*.exe KitsInventory-Portable-*.exe > SHA256SUMS.txt
cat SHA256SUMS.txt
