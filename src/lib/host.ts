/**
 * DNS-rebinding protection. The app has no user accounts, so a web page on another site must never be able to
 * talk to it, not even by pointing its own domain at 127.0.0.1. Only requests addressed to a local hostname
 * (or a hostname configured for a server deployment in ALLOWED_HOSTS, comma-separated, or "*") are served.
 */
const LOCAL_HOSTS = new Set(['127.0.0.1', 'localhost', '[::1]']);

function hostname(host: string): string {
  const h = host.trim().toLowerCase();
  if (h.startsWith('[')) return h.slice(0, h.indexOf(']') + 1);
  const colon = h.lastIndexOf(':');
  return colon === -1 ? h : h.slice(0, colon);
}

export function isAllowedHost(host: string | null | undefined, allowed: string | undefined): boolean {
  if (!host) return false;
  const name = hostname(host);
  if (LOCAL_HOSTS.has(name)) return true;
  const extra = (allowed ?? '')
    .split(',')
    .map((s) => s.trim().toLowerCase())
    .filter(Boolean);
  return extra.includes('*') || extra.includes(name);
}

/** Shown (with HTTP 421) when the app is opened through a hostname it was not told about. */
export const MISDIRECTED_MESSAGE =
  'הבקשה נחסמה: התוכנה עונה רק לכתובת המקומית (127.0.0.1 / localhost).\n' +
  'בהתקנת שרת (Docker) יש להוסיף את שם השרת או כתובת ה-IP שבהם משתמשים למשתנה ALLOWED_HOSTS (מופרד בפסיקים).\n\n' +
  'Blocked: this app only answers to its local address. On a server install, add the hostname/IP to ALLOWED_HOSTS.';
