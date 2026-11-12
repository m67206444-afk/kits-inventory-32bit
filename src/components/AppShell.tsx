'use client';

import Link from 'next/link';
import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import { useEffect, useState } from 'react';
import { api } from '@/lib/client';
import { CLEARANCE_LABELS, Clearance } from '@/lib/rbac';
import { STATUS_FILTERS } from '@/lib/kitFilters';

type Props = {
  user: { fullName: string; roleTitle: string; clearance: number };
  children: React.ReactNode;
};

type Group = 'kits' | 'export' | 'settings';

// How often an open screen re-checks the signed-in user, so clearance changes made by an admin apply without re-login.
const SESSION_CHECK_MS = 15000;

export default function AppShell({ user, children }: Props) {
  const [open, setOpen] = useState(false);
  const [expanded, setExpanded] = useState<Group | null>(null);
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const router = useRouter();
  const isAdmin = user.clearance >= Clearance.Admin;
  const canView = user.clearance >= Clearance.View;
  const currentStatus = searchParams.get('status') ?? 'all';

  useEffect(() => setOpen(false), [pathname, searchParams]);
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && setOpen(false);
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  useEffect(() => {
    let stopped = false;
    const check = async () => {
      if (stopped || document.visibilityState !== 'visible') return;
      try {
        const me = await api<{ clearance: number; fullName: string; roleTitle: string }>('/api/auth/me');
        if (me.clearance !== user.clearance || me.fullName !== user.fullName || me.roleTitle !== user.roleTitle) router.refresh();
      } catch {
        /* a 401 already redirects to the login screen; other errors retry on the next tick */
      }
    };
    const id = setInterval(check, SESSION_CHECK_MS);
    window.addEventListener('focus', check);
    return () => {
      stopped = true;
      clearInterval(id);
      window.removeEventListener('focus', check);
    };
  }, [router, user.clearance, user.fullName, user.roleTitle]);

  const toggle = (g: Group) => setExpanded((cur) => (cur === g ? null : g));
  const isOpen = (g: Group, active: boolean) => expanded === g || (expanded === null && active);
  const tab = open ? 0 : -1;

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
            {user.roleTitle && <span>{user.roleTitle}</span>}
            <span className="badge">{CLEARANCE_LABELS[user.clearance]}</span>
          </div>
        </div>

        <nav className="nav" aria-label="ניווט ראשי">
          <Link href="/" className={pathname === '/' ? 'active' : ''} tabIndex={tab}>
            מסך ראשי
          </Link>

          {canView && (
            <>
              <button
                className={`nav-toggle${pathname === '/kits' ? ' active' : ''}`}
                onClick={() => toggle('kits')}
                aria-expanded={isOpen('kits', pathname === '/kits')}
                tabIndex={tab}
              >
                רשימת קיטים
                <span className="chev" aria-hidden>
                  ▾
                </span>
              </button>
              {isOpen('kits', pathname === '/kits') &&
                STATUS_FILTERS.map((f) => (
                  <Link
                    key={f.value}
                    href={`/kits?status=${f.value}`}
                    className={`sub${pathname === '/kits' && currentStatus === f.value ? ' active' : ''}`}
                    tabIndex={tab}
                  >
                    {f.label}
                  </Link>
                ))}

              <button
                className={`nav-toggle${pathname === '/kits/report' ? ' active' : ''}`}
                onClick={() => toggle('export')}
                aria-expanded={isOpen('export', false)}
                tabIndex={tab}
              >
                ייצוא ל-PDF
                <span className="chev" aria-hidden>
                  ▾
                </span>
              </button>
              {isOpen('export', false) &&
                STATUS_FILTERS.map((f) => (
                  <Link key={f.value} href={`/kits/report?status=${f.value}&export=1`} className="sub" tabIndex={tab}>
                    {f.label}
                  </Link>
                ))}
            </>
          )}

          {isAdmin && (
            <>
              <button
                className={`nav-toggle${pathname.startsWith('/settings') ? ' active' : ''}`}
                onClick={() => toggle('settings')}
                aria-expanded={isOpen('settings', pathname.startsWith('/settings'))}
                tabIndex={tab}
              >
                הגדרות
                <span className="chev" aria-hidden>
                  ▾
                </span>
              </button>
              {isOpen('settings', pathname.startsWith('/settings')) && (
                <Link href="/settings/admin" className={`sub${pathname === '/settings/admin' ? ' active' : ''}`} tabIndex={tab}>
                  ניהול משתמשים
                </Link>
              )}
            </>
          )}
        </nav>

        <button className="logout" onClick={logout} tabIndex={tab}>
          התנתקות
        </button>
      </aside>

      <main className="content">{children}</main>
    </div>
  );
}
