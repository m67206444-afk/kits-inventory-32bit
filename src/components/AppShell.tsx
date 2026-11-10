'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useEffect, useState } from 'react';
import { api } from '@/lib/client';
import { CLEARANCE_LABELS, Clearance } from '@/lib/rbac';

type Props = {
  user: { fullName: string; roleTitle: string; clearance: number };
  children: React.ReactNode;
};

export default function AppShell({ user, children }: Props) {
  const [open, setOpen] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const pathname = usePathname();
  const isAdmin = user.clearance >= Clearance.Admin;

  useEffect(() => setOpen(false), [pathname]);
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && setOpen(false);
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  async function logout() {
    await api('/api/auth/logout', { method: 'POST' });
    window.location.href = '/login';
  }

  return (
    <div className="shell">
      <header className="topbar">
        <button
          className="hamburger"
          aria-label={open ? 'סגירת תפריט' : 'פתיחת תפריט'}
          aria-expanded={open}
          aria-controls="sidebar"
          onClick={() => setOpen((v) => !v)}
        >
          <span />
          <span />
          <span />
        </button>
        <img className="topbar-logo" src="/logo.png" alt="" />
        <h1 className="topbar-title">ניהול מלאי קיטים</h1>
      </header>

      {open && <div className="scrim" onClick={() => setOpen(false)} aria-hidden />}

      <aside id="sidebar" className={`sidebar${open ? ' open' : ''}`} aria-hidden={!open}>
        <div className="profile">
          <div className="avatar" aria-hidden>
            {user.fullName.trim().charAt(0)}
          </div>
          <div className="profile-text">
            <strong>{user.fullName}</strong>
            <span>{user.roleTitle || CLEARANCE_LABELS[user.clearance]}</span>
            <span className="badge">{CLEARANCE_LABELS[user.clearance]}</span>
          </div>
        </div>

        <nav className="nav" aria-label="ניווט ראשי">
          <Link href="/" className={pathname === '/' ? 'active' : ''} tabIndex={open ? 0 : -1}>
            מסך ראשי
          </Link>
          {isAdmin && (
            <>
              <button
                className={`nav-toggle${pathname.startsWith('/settings') ? ' active' : ''}`}
                onClick={() => setSettingsOpen((v) => !v)}
                aria-expanded={settingsOpen || pathname.startsWith('/settings')}
                tabIndex={open ? 0 : -1}
              >
                הגדרות
                <span className="chev" aria-hidden>
                  ▾
                </span>
              </button>
              {(settingsOpen || pathname.startsWith('/settings')) && (
                <Link
                  href="/settings/admin"
                  className={`sub${pathname === '/settings/admin' ? ' active' : ''}`}
                  tabIndex={open ? 0 : -1}
                >
                  ניהול משתמשים
                </Link>
              )}
            </>
          )}
        </nav>

        <button className="logout" onClick={logout} tabIndex={open ? 0 : -1}>
          התנתקות
        </button>
      </aside>

      <main className="content">{children}</main>
    </div>
  );
}
