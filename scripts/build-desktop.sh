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
cp prisma/seed.mjs desktop/init-db.mjs desktop/schema.sql desktop/upgrade-*.sql "$OUT/prisma/"

# Restore the default (Postgres) client for the regular web build.
npx prisma generate

cd desktop
npm install --no-audit --no-fund

# Optional: a Linux build of the same app for automated testing (needs the Linux engine, so before trimming).
if [ "${WITH_LINUX_TEST_BUILD:-0}" = "1" ]; then npx electron-builder --linux dir; fi

# Drop Linux-only binaries from the Windows package.
find server/node_modules/.prisma/client -name 'libquery_engine-*.so.node' -delete
find server/node_modules -maxdepth 1 \( -name '@img' -o -name 'sharp' \) -exec find {} -delete \;

# Code signing: uses .signing/key.pem + cert.pem when present (see desktop/sign.js).
if [ -f "$ROOT/.signing/key.pem" ] && [ -f "$ROOT/.signing/cert.pem" ]; then
  export KITS_SIGN_KEY="$ROOT/.signing/key.pem" KITS_SIGN_CERT="$ROOT/.signing/cert.pem"
  find server -name '*.node' -exec node sign.js {} +
fi

npx electron-builder --win "$@"

# Every Windows binary in the package must carry a signature when signing is configured.
if [ -n "${KITS_SIGN_KEY:-}" ]; then
  unsigned=0
  while IFS= read -r -d '' f; do
    sig="$(mktemp -u)"
    if ! osslsigncode extract-signature -in "$f" -out "$sig" >/dev/null 2>&1; then
      echo "UNSIGNED: $f"; unsigned=1
    fi
    rm -f "$sig"
  done < <(find dist/win-unpacked \( -name '*.exe' -o -name '*.dll' -o -name '*.node' \) -print0; find dist -maxdepth 1 -name '*.exe' -print0)
  [ "$unsigned" = 0 ] && echo "All Windows binaries are signed."
fi

cd dist
sha256sum KitsInventory-Setup-*.exe KitsInventory-Portable-*.exe > SHA256SUMS.txt
cat SHA256SUMS.txt
