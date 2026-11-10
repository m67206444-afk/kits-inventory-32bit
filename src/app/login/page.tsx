'use client';

import { FormEvent, useEffect, useState } from 'react';
import { api } from '@/lib/client';
import MissileIntro from '@/components/MissileIntro';

const INTRO_KEY = 'intro-played';

type Mode = 'login' | 'register';

export default function LoginPage() {
  const [mode, setMode] = useState<Mode>('login');
  const [intro, setIntro] = useState<'pending' | 'play' | 'done'>('pending');
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [fullName, setFullName] = useState('');
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    let played = false;
    try {
      played = sessionStorage.getItem(INTRO_KEY) === '1';
    } catch {
      /* storage unavailable: play the intro */
    }
    setIntro(played ? 'done' : 'play');
  }, []);

  function introDone() {
    try {
      sessionStorage.setItem(INTRO_KEY, '1');
    } catch {
      /* ignore */
    }
    setIntro('done');
  }

  function switchMode(next: Mode) {
    setMode(next);
    setError('');
    setNotice('');
    setPassword('');
    setConfirm('');
  }

  async function submit(e: FormEvent) {
    e.preventDefault();
    setError('');
    setNotice('');
    if (mode === 'register' && password !== confirm) {
      setError('הסיסמאות אינן תואמות');
      return;
    }
    setBusy(true);
    try {
      if (mode === 'login') {
        await api('/api/auth/login', { body: { username, password } });
        window.location.href = '/';
        return;
      }
      await api('/api/auth/register', { body: { username, password, fullName } });
      setNotice('החשבון נוצר. הפרטים הוזנו בטופס, לחץ "התחבר". הרשאות גישה לנתונים יוענקו על ידי מנהל המערכת.');
      setMode('login');
      setConfirm('');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'הפעולה נכשלה');
    }
    setBusy(false);
  }

  const isRegister = mode === 'register';

  return (
    <main className="login-page">
      {intro === 'play' && <MissileIntro onDone={introDone} />}
      <form className={`login-card${intro === 'done' ? ' enter' : ' waiting'}`} onSubmit={submit}>
        <img className="login-logo" src="/logo.png" alt="סמל מחלקת נש״ם אוטונומי" />
        <h1>ניהול מלאי קיטים</h1>
        <div className="tabs" role="tablist">
          <button type="button" role="tab" aria-selected={!isRegister} className={!isRegister ? 'on' : ''} onClick={() => switchMode('login')}>
            התחברות
          </button>
          <button type="button" role="tab" aria-selected={isRegister} className={isRegister ? 'on' : ''} onClick={() => switchMode('register')}>
            משתמש חדש
          </button>
        </div>

        {isRegister && (
          <label className="field">
            <span>שם מלא</span>
            <input value={fullName} onChange={(e) => setFullName(e.target.value)} maxLength={100} required autoFocus />
          </label>
        )}
        <label className="field">
          <span>שם משתמש</span>
          <input
            value={username}
            onChange={(e) => setUsername(e.target.value)}
            autoComplete="username"
            autoFocus={!isRegister}
            dir="ltr"
            required
          />
        </label>
        <label className="field">
          <span>סיסמה{isRegister ? ' (לפחות 8 תווים)' : ''}</span>
          <input
            type="password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            autoComplete={isRegister ? 'new-password' : 'current-password'}
            minLength={isRegister ? 8 : undefined}
            dir="ltr"
            required
          />
        </label>
        {isRegister && (
          <label className="field">
            <span>אימות סיסמה</span>
            <input
              type="password"
              value={confirm}
              onChange={(e) => setConfirm(e.target.value)}
              autoComplete="new-password"
              dir="ltr"
              required
            />
          </label>
        )}

        {notice && <p className="form-notice">{notice}</p>}
        {error && (
          <p className="form-error" role="alert">
            {error}
          </p>
        )}
        <button className="btn primary block" disabled={busy}>
          {busy ? 'רגע…' : isRegister ? 'יצירת משתמש' : 'התחבר'}
        </button>
      </form>
    </main>
  );
}
