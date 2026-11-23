#!/usr/bin/env bash
# Builds the portable Windows desktop app as ONE folder:
#   release/KitsInventory-Portable/Kits Inventory/
# Copy that folder as-is to a USB drive (Disk-on-Key) and run "Kits Inventory.exe" on any Windows PC; no install,
# no internet, and every byte of data stays inside the folder (data/).
set -euo pipefail
cd "$(dirname "$0")/.."
ROOT="$(pwd)"
OUT="$ROOT/desktop/server"
SCHEMA=prisma/schema.local.prisma
PORTABLE="$ROOT/release/KitsInventory-Portable/Kits Inventory"

export LOCAL_DATABASE_URL="file:$ROOT/desktop/build.db"
export NEXT_TELEMETRY_DISABLED=1

npx prisma generate --schema "$SCHEMA"
npx prisma migrate diff --from-empty --to-schema-datamodel "$SCHEMA" --script > desktop/schema.sql
npx next build

if [ -d "$OUT" ]; then find "$OUT" -mindepth 1 -delete; fi
mkdir -p "$OUT"
cp -r .next/standalone/. "$OUT/"
find "$OUT" -maxdepth 1 -name '.env*' -delete
# The standalone output may copy the source "data" and "tests" folders; the catalog ships separately.
rm -rf "$OUT/data" "$OUT/tests" "$OUT/release" "$OUT/desktop"
mkdir -p "$OUT/.next" "$OUT/prisma" "$OUT/node_modules/.prisma"
cp -r .next/static "$OUT/.next/static"
cp -r public "$OUT/public"
cp -r node_modules/.prisma/client "$OUT/node_modules/.prisma/"
cp prisma/seed.mjs desktop/init-db.mjs desktop/schema.sql desktop/upgrade-*.sql "$OUT/prisma/"

# The kit catalog travels as a resource too, so a missing data/kits-catalog/catalog.json is restored on start.
rm -rf desktop/kits-catalog && mkdir -p desktop/kits-catalog
cp data/kits-catalog/catalog.json desktop/kits-catalog/

cd desktop
npm install --no-audit --no-fund

# Optional: a Linux build of the same app for automated testing (needs the Linux engine, so before trimming).
if [ "${WITH_LINUX_TEST_BUILD:-0}" = "1" ]; then npx electron-builder --linux dir; fi

# Drop Linux-only binaries from the Windows package.
find server/node_modules/.prisma/client -name 'libquery_engine-*.so.node' -delete
find server/node_modules -maxdepth 1 \( -name '@img' -o -name 'sharp' \) -exec rm -rf {} +

# Code signing: uses .signing/key.pem + cert.pem when present (see desktop/sign.js); otherwise the build is unsigned.
if [ -f "$ROOT/.signing/key.pem" ] && [ -f "$ROOT/.signing/cert.pem" ]; then
  export KITS_SIGN_KEY="$ROOT/.signing/key.pem" KITS_SIGN_CERT="$ROOT/.signing/cert.pem"
  find server -name '*.node' -exec node sign.js {} +
fi

rm -rf dist/win-unpacked
npx electron-builder --win dir "$@"

# Assemble the single portable folder.
rm -rf "$ROOT/release/KitsInventory-Portable"
mkdir -p "$PORTABLE"
cp -r dist/win-unpacked/. "$PORTABLE/"
mkdir -p "$PORTABLE/data/db" "$PORTABLE/data/kits-catalog" "$PORTABLE/data/reports"
cp "$ROOT/data/kits-catalog/catalog.json" "$PORTABLE/data/kits-catalog/"
cp "$ROOT/desktop/portable-readme.txt" "$PORTABLE/קרא אותי - דיסק און קי.txt"

cd "$PORTABLE"
sha256sum "Kits Inventory.exe" > "$ROOT/release/KitsInventory-Portable/SHA256SUMS.txt"
cat "$ROOT/release/KitsInventory-Portable/SHA256SUMS.txt"
echo "Portable folder ready: $PORTABLE"
