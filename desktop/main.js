const { app, BrowserWindow, Menu, dialog, ipcMain, session } = require('electron');
const { spawn } = require('node:child_process');
const crypto = require('node:crypto');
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
app.commandLine.appendSwitch('no-pings');
const serverDir = app.isPackaged ? path.join(process.resourcesPath, 'server') : path.join(__dirname, 'server');

// Portable mode (e.g. a USB drive): a "KitsData" folder next to the program, or the single-file portable build,
// keeps the database, settings, log and the embedded browser's own data next to the program instead of in %APPDATA%.
// Must run before the app is ready so Chromium never creates its profile elsewhere.
const programDir = process.env.PORTABLE_EXECUTABLE_DIR || path.dirname(process.execPath);
const portableDataDir = path.join(programDir, 'KitsData');
const isPortable = app.isPackaged && (Boolean(process.env.PORTABLE_EXECUTABLE_DIR) || fs.existsSync(portableDataDir));
if (isPortable) {
  fs.mkdirSync(portableDataDir, { recursive: true });
  app.setPath('userData', portableDataDir);
  app.setPath('sessionData', path.join(portableDataDir, 'browser'));
  app.setPath('crashDumps', path.join(portableDataDir, 'crashes'));
  app.setPath('logs', portableDataDir);
}

let serverProcess = null;
let mainWindow = null;
let logStream = null;
let allowedOrigin = null;

function log(line) {
  logStream?.write(`[${new Date().toISOString()}] ${line}\n`);
}

function loadConfig(dataDir) {
  const file = path.join(dataDir, 'config.json');
  try {
    const cfg = JSON.parse(fs.readFileSync(file, 'utf8'));
    if (typeof cfg.sessionSecret === 'string' && cfg.sessionSecret.length >= 32) return cfg;
  } catch {
    /* first run */
  }
  const cfg = { sessionSecret: crypto.randomBytes(48).toString('base64url') };
  fs.writeFileSync(file, JSON.stringify(cfg, null, 2));
  return cfg;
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
    env: { ...process.env, ...env, ELECTRON_RUN_AS_NODE: '1' },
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
      const req = http.get(`${url}/login`, (res) => {
        res.resume();
        if (res.statusCode === 200) return resolve();
        retry();
      });
      req.on('error', retry);
      req.setTimeout(2000, () => req.destroy());
    };
    const retry = () => (Date.now() > deadline ? reject(new Error('The internal server did not start in time')) : setTimeout(attempt, 400));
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

// Offline by design: the window may only reach the bundled local server and its own files.
function blockExternalRequests() {
  session.defaultSession.setSpellCheckerEnabled(false);
  session.defaultSession.setSpellCheckerDictionaryDownloadURL('http://127.0.0.1:9/');
  session.defaultSession.webRequest.onBeforeRequest((details, callback) => {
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
      const dir = isPortable ? path.join(portableDataDir, 'reports') : app.getPath('documents');
      fs.mkdirSync(dir, { recursive: true });
      const win = BrowserWindow.fromWebContents(event.sender);
      const { canceled, filePath } = await dialog.showSaveDialog(win, {
        title: 'שמירת דוח PDF',
        defaultPath: path.join(dir, safeName),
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
  const dataDir = app.getPath('userData');
  fs.mkdirSync(dataDir, { recursive: true });
  logStream = fs.createWriteStream(path.join(dataDir, 'app.log'), { flags: 'a' });
  log(`Starting ${app.getVersion()} - data dir ${dataDir}${isPortable ? " (portable)" : ""}`);

  const cfg = loadConfig(dataDir);
  const env = {
    NODE_ENV: 'production',
    NEXT_TELEMETRY_DISABLED: '1',
    LOCAL_DATABASE_URL: `file:${path.join(dataDir, 'kits.db').replace(/\\/g, '/')}`,
    SESSION_SECRET: cfg.sessionSecret,
    COOKIE_SECURE: 'false',
    SEED_ADMIN_USERNAME: 'יעקב אביגל',
    SEED_ADMIN_PASSWORD: '123456',
    SEED_ADMIN_FULLNAME: 'יעקב אביגל',
  };

  createWindow();
  await runNode(path.join(serverDir, 'prisma', 'init-db.mjs'), env);

  const port = await freePort(47321);
  const origin = `http://127.0.0.1:${port}`;
  serverProcess = runNode(path.join(serverDir, 'server.js'), { ...env, PORT: String(port), HOSTNAME: '127.0.0.1' }, { keepAlive: true });
  serverProcess.on('exit', (code) => {
    log(`Server exited with code ${code}`);
    if (!app.isQuitting) {
      dialog.showErrorBox(WINDOW_TITLE, `השרת הפנימי נעצר באופן לא צפוי.\nפרטים בקובץ:\n${path.join(dataDir, 'app.log')}`);
      app.quit();
    }
  });

  await waitForServer(origin);
  allowedOrigin = origin;
  lockNavigation(origin);
  await mainWindow.loadURL(origin);
}

if (!app.requestSingleInstanceLock()) {
  app.quit();
} else {
  app.on('second-instance', () => {
    if (!mainWindow) return;
    if (mainWindow.isMinimized()) mainWindow.restore();
    mainWindow.focus();
  });

  app.whenReady().then(() => {
    Menu.setApplicationMenu(null);
    blockExternalRequests();
    registerPdfExport();
    start().catch((err) => {
      log(`Startup failed: ${err.stack || err}`);
      dialog.showErrorBox(WINDOW_TITLE, `לא ניתן להפעיל את התוכנה.\n${err.message}\n\nפרטים בקובץ:\n${path.join(app.getPath('userData'), 'app.log')}`);
      app.quit();
    });
  });

  app.on('before-quit', () => {
    app.isQuitting = true;
    serverProcess?.kill();
  });
  app.on('window-all-closed', () => app.quit());
}
