# ניהול מלאי קיטים

Next.js 15 · Prisma · SQLite (desktop) / PostgreSQL (server) · Electron.
No user accounts: the app opens straight into the main screen.

## Portable desktop app (USB / Disk-on-Key) – recommended
```bash
bash scripts/build-desktop.sh
```
Output: `release/KitsInventory-Portable/Kits Inventory/` – copy that one folder to a USB drive and run
`Kits Inventory.exe`. It runs fully offline; all data lives inside the folder:

| Path | Content |
| --- | --- |
| `data/db/kits.db` (+ `backups/`) | database and automatic backups |
| `data/kits-catalog/catalog.json` | kit catalog: part number (מסח"א) → kit name, group, color |
| `data/reports/` | saved PDF reports |
| `data/logs/app.log` | log |

Nothing is written to `%APPDATA%`. A database from an earlier version (`KitsData\kits.db` next to the program, or the
old per-user install) is copied in once on first start; the old file is left untouched.

## Local run on Windows without Docker
Double-click `start-local.bat` (or `npm install` then `npm run local`). SQLite file at `prisma/local.db`. Requires Node.js 20+.

## With Postgres / Docker
```bash
cp .env.example .env        # set DATABASE_URL / POSTGRES_PASSWORD
docker compose up --build   # http://localhost:3000
```
The server only answers to `localhost`/`127.0.0.1` (DNS-rebinding protection, since there are no user accounts).
To open it from other PCs, set `ALLOWED_HOSTS` to the server's hostname/IP, e.g. `ALLOWED_HOSTS=kits-server,10.0.0.5`.

## Tests
```bash
npm test                    # unit tests (vitest): catalog, kit actions, DB upgrade, zones, drag rules
python tests/e2e/smoke.py http://127.0.0.1:3000 <screenshots-dir>
python tests/e2e/features.py http://127.0.0.1:3000 <screenshots-dir>   # needs a fresh, seeded database
```
