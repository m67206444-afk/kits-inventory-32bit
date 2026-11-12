// Code signing hook for electron-builder (win.signtoolOptions.sign) and a CLI for signing single files.
// Uses osslsigncode with a PEM key/certificate given by KITS_SIGN_KEY and KITS_SIGN_CERT.
// Without them signing is skipped, so unsigned development builds still work.
const { execFileSync } = require('node:child_process');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

const DESCRIPTION = 'ניהול מלאי קיטים';

// Files that already carry a signature (e.g. Microsoft's d3dcompiler_47.dll) keep it.
function alreadySigned(file) {
  const tmp = path.join(os.tmpdir(), `sig-${process.pid}-${Date.now()}.der`);
  try {
    execFileSync('osslsigncode', ['extract-signature', '-in', file, '-out', tmp], { stdio: 'ignore' });
    return true;
  } catch {
    return false;
  } finally {
    fs.rmSync(tmp, { force: true });
  }
}

function signFile(file) {
  if (alreadySigned(file)) {
    console.log(`  • already signed, kept: ${file}`);
    return;
  }
  const key = process.env.KITS_SIGN_KEY;
  const cert = process.env.KITS_SIGN_CERT;
  if (!key || !cert) {
    console.log(`  • signing skipped (KITS_SIGN_KEY/KITS_SIGN_CERT not set): ${file}`);
    return;
  }
  const out = `${file}.signed`;
  execFileSync('osslsigncode', ['sign', '-certs', cert, '-key', key, '-h', 'sha256', '-n', DESCRIPTION, '-in', file, '-out', out], {
    stdio: ['ignore', 'ignore', 'inherit'],
  });
  fs.renameSync(out, file);
  console.log(`  • signed ${file}`);
}

exports.default = async (configuration) => signFile(configuration.path);

if (require.main === module) process.argv.slice(2).forEach(signFile);
