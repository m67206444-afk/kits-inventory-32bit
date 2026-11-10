#!/bin/sh
set -e

npx prisma migrate deploy
node prisma/seed.mjs

exec node server.js
