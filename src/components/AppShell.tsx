'use client';

import Link from 'next/link';
import { usePathname, useSearchParams } from 'next/navigation';
import { useEffect, useState } from 'react';
import { STATUS_FILTERS } from '@/lib/kitFilters';

type Group = 'kits' | 'export';

export default function AppShell({ children }: { children: React.ReactNode }) {
  const [open, setOpen] = useState(false);
  const [expanded, setExpanded] = useState<Group | null>(null);
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const currentStatus = searchParams.get('status') ?? 'all';

  useEffect(() => setOpen(false), [pathname, searchParams]);
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && setOpen(false);
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  const toggle = (g: Group) => setExpanded((cur) => (cur === g ? null : g));
  const isOpen = (g: Group, active: boolean) => expanded === g || (expanded === null && active);
  const tab = open ? 0 : -1;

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

      <div className={`scrim${open ? ' open' : ''}`} onClick={() => setOpen(false)} aria-hidden />

      <aside id="sidebar" className={`sidebar${open ? ' open' : ''}`} aria-hidden={!open}>
        <div className="sidebar-brand">
          <img src="/logo.png" alt="" />
          <strong>ניהול מלאי קיטים</strong>
        </div>

        <nav className="nav" aria-label="ניווט ראשי">
          <Link href="/" className={pathname === '/' ? 'active' : ''} tabIndex={tab}>
            מסך ראשי
          </Link>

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

          <Link href="/kits/packed" className={pathname === '/kits/packed' ? 'active' : ''} tabIndex={tab}>
            נארז לפינוי
          </Link>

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
        </nav>
      </aside>

      <main className="content">{children}</main>
    </div>
  );
}
