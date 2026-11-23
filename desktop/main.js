const { app, BrowserWindow, Menu, dialog, ipcMain, session } = require('electron');
const { spawn } = require('node:child_process');
const fs = require('node:fs');
const http = require('node:http');
const net = require('node:net');
const path = require('node:path');

const WINDOW_TITLE = 'ניהול מלאי קיטים';
const WINDOW_BG = '#14203a';

// Offline by design: stop Chromium background networking (component updates, dictionary downloads, etc.).
app.commandLine.appendSwitch('disable-background-networking');
app.commandLine.appendSwitch('disable-component-update');
app.commandLine.appendSwitch('disable-domain-reliability');
app.commandLine.appendSwitch('disable-breakpad');
app.commandLine.appendSwitch('no-pings');

const serverDir = app.isPackaged ? path.join(process.resourcesPath, 'server') : path.join(__dirname, 'server');
const bundledCatalog = app.isPackaged ? path.join(process.resourcesPath, 'kits-catalog', 'catalog.json') : path.join(__dirname, '..', 'data', 'kits-catalog', 'catalog.json');

/*
 * Portable, always: the program folder holds everything, so it can be copied to a USB drive and run on any PC.
 *   <program folder>/Kits Inventory.exe
 *   <program folder>/data/db/kits.db            database (+ db/backups)
 *   <program folder>/data/kits-catalog/catalog.json
 *   <program folder>/data/reports               saved PDF reports
 *   <program folder>/data/logs/app.log
 *   <program folder>/data/app                    the embedded browser's own files
 * Nothing is written to %APPDATA% or any other fixed path. These paths are set before the app is ready,
 * so Chromium never creates its profile anywhere else.
 */
const ROOT = app.isPackaged ? path.dirname(process.execPath) : path.join(__dirname, 'dev-portable');
const DATA = path.join(ROOT, 'data');
const DIRS = {
  db: path.join(DATA, 'db'),
  catalog: path.join(DATA, 'kits-catalog'),
  reports: path.join(DATA, 'reports'),
  logs: path.join(DATA, 'logs'),
  app: path.join(DATA, 'app'),
};
const DB_FILE = path.join(DIRS.db, 'kits.db');
const CATALOG_FILE = path.join(DIRS.catalog, 'catalog.json');

let startupError = null;
try {
  for (const dir of Object.values(DIRS)) fs.mkdirSync(dir, { recursive: true });
  const probe = path.join(DATA, '.write-test');
  fs.writeFileSync(probe, 'ok');
  fs.rmSync(probe);
  app.setPath('userData', DIRS.app);
  app.setPath('sessionData', path.join(DIRS.app, 'browser'));
  app.setPath('crashDumps', path.join(DIRS.app, 'crashes'));
  app.setPath('logs', DIRS.logs);
  app.setPath('temp', path.join(DIRS.app, 'tmp'));
  fs.mkdirSync(path.join(DIRS.app, 'tmp'), { recursive: true });
} catch (err) {
  startupError = err;
}

let serverProcess = null;
let mainWindow = null;
let logStream = null;
let allowedOrigin = null;

function log(line) {
  logStream?.write(`[${new Date().toISOString()}] ${line}\n`);
}

/**
 * One-time move to the portable layout: when this folder has no database yet, copy (never move or delete)
 * the database of an earlier version — from the old "KitsData" folder next to the program, or from the
 * old per-user install location. The old file is only read.
 */
function importLegacyDatabase() {
  if (fs.existsSync(DB_FILE)) return;
  const candidates = [path.join(ROOT, 'KitsData', 'kits.db')];
  if (process.env.APPDATA) candidates.push(path.join(process.env.APPDATA, 'Kits Inventory', 'kits.db'));
  const source = candidates.find((f) => fs.existsSync(f));
  if (!source) return;
  fs.copyFileSync(source, DB_FILE);
  log(`Imported the database of an earlier version from ${source}`);
}

/** The catalog lives next to the program so it can be edited; restore the shipped copy if it is missing. */
function ensureCatalog() {
  if (!fs.existsSync(CATALOG_FILE) && fs.existsSync(bundledCatalog)) fs.copyFileSync(bundledCatalog, CATALOG_FILE);
}

function freePort(start) {
  return new Promise((resolve, reject) => {
    const tryPort = (port) => {
      if (port > start + 50) return reject(new Error('No free local port found'));
      const srv = net.createServer();
      srv.once('error', () => tryPort(port + 1));
      srv.once('listening', () => srv.close(() => resolve(port)));
      srv.listen(port, '127.0.0.1');
    };
    tryPort(start);
  });
}

function runNode(script, env, { keepAlive = false } = {}) {
  const child = spawn(process.execPath, [script], {
    cwd: serverDir,
    // Temporary files of the internal server also stay inside the program folder.
    env: { ...process.env, ...env, TEMP: path.join(DIRS.app, 'tmp'), TMP: path.join(DIRS.app, 'tmp'), ELECTRON_RUN_AS_NODE: '1' },
    stdio: ['ignore', 'pipe', 'pipe'],
    windowsHide: true,
  });
  child.stdout.on('data', (d) => log(String(d).trimEnd()));
  child.stderr.on('data', (d) => log(String(d).trimEnd()));
  if (keepAlive) return child;
  return new Promise((resolve, reject) => {
    child.on('error', reject);
    child.on('exit', (code) => (code === 0 ? resolve() : reject(new Error(`${path.basename(script)} exited with code ${code}`))));
  });
}

function waitForServer(url, timeoutMs = 60000) {
  const deadline = Date.now() + timeoutMs;
  return new Promise((resolve, reject) => {
    const attempt = () => {
      const req = http.get(`${url}/api/health`, (res) => {
        res.resume();
        if (res.statusCode === 200) return resolve();
        retry();
      });
      req.on('error', retry);
      req.setTimeout(2000, () => req.destroy());
    };
    const retry = () => (Date.now() > deadline ? reject(new Error('The internal server did not start in time')) : setTimeout(attempt, 300));
    attempt();
  });
}

function createWindow() {
  mainWindow = new BrowserWindow({
    width: 1360,
    height: 900,
    minWidth: 380,
    minHeight: 600,
    title: WINDOW_TITLE,
    backgroundColor: WINDOW_BG,
    autoHideMenuBar: true,
    show: false,
    webPreferences: {
      contextIsolation: true,
      sandbox: true,
      nodeIntegration: false,
      spellcheck: false,
      devTools: !app.isPackaged,
      preload: path.join(__dirname, 'preload.js'),
    },
  });
  mainWindow.on('page-title-updated', (e) => e.preventDefault());
  mainWindow.once('ready-to-show', () => mainWindow.show());
  mainWindow.loadFile(path.join(__dirname, 'splash.html'));
}

// Offline by design: the window may only reach the bundled local server and its own files,
// and no web permission (camera, location, notifications, …) is ever granted.
function lockDownSession() {
  const ses = session.defaultSession;
  ses.setSpellCheckerEnabled(false);
  ses.setSpellCheckerDictionaryDownloadURL('http://127.0.0.1:9/');
  ses.setPermissionRequestHandler((_wc, _permission, callback) => callback(false));
  ses.setPermissionCheckHandler(() => false);
  ses.webRequest.onBeforeRequest((details, callback) => {
    const { url } = details;
    const local = url.startsWith('file:') || url.startsWith('data:') || url.startsWith('devtools:') || (allowedOrigin && url.startsWith(`${allowedOrigin}/`));
    if (!local) log(`Blocked request: ${url}`);
    callback({ cancel: !local });
  });
}

const PDF_FOOTER =
  '<div style="width:100%;font-family:Arial,sans-serif;font-size:9px;color:#555;text-align:center;direction:rtl">' +
  'עמוד <span class="pageNumber"></span> מתוך <span class="totalPages"></span></div>';

// Saves the current report page as a PDF. Only the bundled local server's pages may ask for it.
function registerPdfExport() {
  ipcMain.handle('save-pdf', async (event, { fileName } = {}) => {
    try {
      if (!allowedOrigin || !event.senderFrame?.url.startsWith(`${allowedOrigin}/`)) return { ok: false, error: 'not allowed' };
      const safeName = String(fileName || 'kits-report.pdf').replace(/[\\/:*?"<>|]/g, '_');
      const win = BrowserWindow.fromWebContents(event.sender);
      const { canceled, filePath } = await dialog.showSaveDialog(win, {
        title: 'שמירת דוח PDF',
        defaultPath: path.join(DIRS.reports, safeName),
        filters: [{ name: 'PDF', extensions: ['pdf'] }],
      });
      if (canceled || !filePath) return { ok: false };
      // The page margins show the window's own (dark) background, so print on white.
      win.setBackgroundColor('#ffffff');
      let pdf;
      try {
        pdf = await event.sender.printToPDF({
          pageSize: 'A4',
          printBackground: true,
          displayHeaderFooter: true,
          headerTemplate: '<div></div>',
          footerTemplate: PDF_FOOTER,
          margins: { top: 0.5, bottom: 0.6, left: 0.45, right: 0.45 },
        });
      } finally {
        win.setBackgroundColor(WINDOW_BG);
      }
      fs.writeFileSync(filePath, pdf);
      log(`PDF saved: ${filePath}`);
      return { ok: true, filePath };
    } catch (err) {
      log(`PDF export failed: ${err.stack || err}`);
      return { ok: false, error: err.message };
    }
  });
}

function lockNavigation(origin) {
  const contents = mainWindow.webContents;
  contents.setWindowOpenHandler(() => ({ action: 'deny' }));
  contents.on('will-navigate', (e, url) => {
    if (!url.startsWith(origin)) e.preventDefault();
  });
}

async function start() {
  logStream = fs.createWriteStream(path.join(DIRS.logs, 'app.log'), { flags: 'a' });
  log(`Starting ${app.getVersion()} - portable folder ${ROOT}`);
  importLegacyDatabase();
  ensureCatalog();

  const env = {
    NODE_ENV: 'production',
    NEXT_TELEMETRY_DISABLED: '1',
    LOCAL_DATABASE_URL: `file:${DB_FILE.replace(/\\/g, '/')}`,
    KITS_CATALOG_PATH: CATALOG_FILE,
  };

  createWindow();
  await runNode(path.join(serverDir, 'prisma', 'init-db.mjs'), env);

  const port = await freePort(47321);
  const origin = `http://127.0.0.1:${port}`;
  serverProcess = runNode(path.join(serverDir, 'server.js'), { ...env, PORT: String(port), HOSTNAME: '127.0.0.1' }, { keepAlive: true });
  serverProcess.on('exit', (code) => {
    log(`Server exited with code ${code}`);
    if (!app.isQuitting) {
      dialog.showErrorBox(WINDOW_TITLE, `השרת הפנימי נעצר באופן לא צפוי.\nפרטים בקובץ:\n${path.join(DIRS.logs, 'app.log')}`);
      app.quit();
    }
  });

  await waitForServer(origin);
  allowedOrigin = origin;
  lockNavigation(origin);
  await mainWindow.loadURL(origin);
}

if (startupError) {
  // The program folder is read-only (e.g. a locked drive): say so and exit before Chromium starts, so nothing is
  // written anywhere else (showErrorBox works before the app is ready).
  dialog.showErrorBox(
    WINDOW_TITLE,
    `לא ניתן לכתוב לתיקיית התוכנה:\n${DATA}\n\nהתוכנה שומרת את כל הנתונים בתוך התיקייה שלה. העתק את התיקייה לכונן שמאפשר כתיבה (למשל דיסק און קי שאינו נעול) והפעל שוב.\n\n${startupError.message}`,
  );
  app.exit(1);
} else if (!app.requestSingleInstanceLock()) {
  app.quit();
} else {
  app.on('second-instance', () => {
    if (!mainWindow) return;
    if (mainWindow.isMinimized()) mainWindow.restore();
    mainWindow.focus();
  });

  app.whenReady().then(() => {
    Menu.setApplicationMenu(null);
    lockDownSession();
    registerPdfExport();
    start().catch((err) => {
      log(`Startup failed: ${err.stack || err}`);
      dialog.showErrorBox(WINDOW_TITLE, `לא ניתן להפעיל את התוכנה.\n${err.message}\n\nפרטים בקובץ:\n${path.join(DIRS.logs, 'app.log')}`);
      app.quit();
    });
  });

  app.on('before-quit', () => {
    app.isQuitting = true;
    serverProcess?.kill();
  });
  app.on('window-all-closed', () => app.quit());
}
