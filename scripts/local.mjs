// Runs the system on this machine without Docker or Postgres (SQLite file at prisma/local.db).
import { spawn, spawnSync } from 'node:child_process';
import { randomBytes } from 'node:crypto';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import net from 'node:net';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
process.chdir(root);
const isWin = process.platform === 'win32';
const SCHEMA = 'prisma/schema.local.prisma';

function run(cmd, args) {
  console.log(`\n> ${cmd} ${args.join(' ')}`);
  const res = spawnSync(cmd, args, { stdio: 'inherit', shell: isWin });
  if (res.status !== 0) {
    console.error(`\nFailed: ${cmd} ${args.join(' ')}`);
    process.exit(res.status ?? 1);
  }
}

function ensureEnv() {
  if (existsSync('.env')) return;
  const template = readFileSync('.env.example', 'utf8');
  const secret = randomBytes(48).toString('base64url');
  writeFileSync('.env', template.replace(/^SESSION_SECRET=.*$/m, `SESSION_SECRET=${secret}`));
  console.log('Created .env from .env.example');
}

function readEnv() {
  const env = {};
  for (const line of readFileSync('.env', 'utf8').split(/\r?\n/)) {
    const m = line.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*)\s*$/);
    if (m) env[m[1]] = m[2].replace(/^"(.*)"$/, '$1').replace(/^'(.*)'$/, '$1');
  }
  return env;
}

function portFree(port) {
  return new Promise((resolve) => {
    const srv = net.createServer().once('error', () => resolve(false));
    srv.once('listening', () => srv.close(() => resolve(true)));
    srv.listen(port, '0.0.0.0');
  });
}

function freePort3000() {
  if (!isWin) return;
  console.log('\nPort 3000 is in use - stopping the process that holds it...');
  spawnSync(
    'powershell',
    [
      '-NoProfile',
      '-Command',
      'Get-NetTCPConnection -LocalPort 3000 -State Listen -ErrorAction SilentlyContinue | ' +
        'ForEach-Object { Stop-Process -Id $_.OwningProcess -Force -ErrorAction SilentlyContinue }',
    ],
    { stdio: 'inherit' },
  );
}

async function choosePort() {
  if (await portFree(3000)) return 3000;
  freePort3000();
  await new Promise((r) => setTimeout(r, 2000));
  if (await portFree(3000)) return 3000;
  for (let p = 3001; p <= 3010; p++) if (await portFree(p)) return p;
  console.error('No free port between 3000 and 3010.');
  process.exit(1);
}

function openBrowser(url) {
  if (isWin) {
    // Edge in app mode: a standalone program window without tabs or an address bar.
    const edge = spawn('cmd', ['/c', 'start', '', 'msedge', `--app=${url}`, '--window-size=1360,900'], { stdio: 'ignore', detached: true });
    edge.on('exit', (code) => code && spawn('cmd', ['/c', 'start', '', url], { stdio: 'ignore', detached: true }).unref());
    edge.on('error', () => {});
    edge.unref();
    return;
  }
  const opener = process.platform === 'darwin' ? ['open', [url]] : ['xdg-open', [url]];
  spawn(opener[0], opener[1], { stdio: 'ignore', detached: true }).on('error', () => {}).unref();
}

async function waitAndOpen(url) {
  for (let i = 0; i < 120; i++) {
    try {
      const res = await fetch(`${url}/login`);
      if (res.ok) {
        console.log(`\nThe system is running: ${url}`);
        openBrowser(url);
        return;
      }
    } catch {
      /* server still starting */
    }
    await new Promise((r) => setTimeout(r, 1000));
  }
}

ensureEnv();
const env = readEnv();
Object.assign(process.env, env);
process.env.LOCAL_DATABASE_URL ??= `file:${path.join(root, 'prisma', 'local.db').replace(/\\/g, '/')}`;

run('npx', ['prisma', 'generate', '--schema', SCHEMA]);
run('npx', ['prisma', 'db', 'push', '--schema', SCHEMA, '--skip-generate']);
run('node', ['prisma/seed.mjs']);
if (process.argv.includes('--rebuild') || !existsSync('.next/BUILD_ID') || !existsSync('.next/.local-build')) {
  run('npx', ['next', 'build']);
  writeFileSync('.next/.local-build', '');
}

const port = await choosePort();
const url = `http://localhost:${port}`;
const server = spawn('npx', ['next', 'start', '-p', String(port)], { stdio: 'inherit', shell: isWin });
server.on('exit', (code) => process.exit(code ?? 0));
waitAndOpen(url);
