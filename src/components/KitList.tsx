'use client';

import Link from 'next/link';
import { useMemo, useState } from 'react';
import { formatDate } from '@/lib/client';
import { AREA_LABELS } from '@/lib/labels';
import { STATUS_FILTERS, type StatusFilter } from '@/lib/kitFilters';
import type { KitRow } from '@/lib/kitList';

type Props = { rows: KitRow[]; filter: StatusFilter };

export default function KitList({ rows, filter }: Props) {
  const [query, setQuery] = useState('');
  const shown = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return rows;
    return rows.filter((r) => `${r.serial} ${r.sku} ${r.slotCode} ${r.faultDescription ?? ''}`.toLowerCase().includes(q));
  }, [rows, query]);
  const serviceable = rows.filter((r) => r.status === 'SERVICEABLE').length;

  return (
    <div className="kits-page">
      <div className="toolbar">
        <div>
          <h2 className="page-title">רשימת קיטים</h2>
          <p className="muted">
            {rows.length} קיטים · {serviceable} שמישים · {rows.length - serviceable} לא שמישים
          </p>
        </div>
        <Link className="btn primary" href={`/kits/report?status=${filter}&export=1`}>
          ייצוא ל-PDF
        </Link>
      </div>

      <div className="list-controls">
        <div className="seg" role="tablist" aria-label="סינון לפי סטטוס">
          {STATUS_FILTERS.map((f) => (
            <Link key={f.value} href={`/kits?status=${f.value}`} role="tab" aria-selected={f.value === filter} className={f.value === filter ? 'on' : ''}>
              {f.label}
            </Link>
          ))}
        </div>
        <input
          className="list-search"
          type="search"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="חיפוש לפי מספר סידורי, מק״ט, עמדה או תקלה"
        />
      </div>

      <div className="table-wrap">
        <table className="table">
          <thead>
            <tr>
              <th>#</th>
              <th>מספר סידורי</th>
              <th>מק״ט</th>
              <th>סטטוס</th>
              <th>אזור</th>
              <th>עמדה</th>
              <th>תאריך כניסה</th>
              <th>תיאור תקלה</th>
            </tr>
          </thead>
          <tbody>
            {shown.length === 0 && (
              <tr>
                <td colSpan={8} className="list-empty">
                  {rows.length === 0 ? 'אין קיטים בקטגוריה זו' : 'לא נמצאו קיטים תואמים לחיפוש'}
                </td>
              </tr>
            )}
            {shown.map((r, i) => (
              <tr key={r.id}>
                <td data-label="#">{i + 1}</td>
                <td data-label="מספר סידורי" dir="ltr">
                  <strong>{r.serial}</strong>
                </td>
                <td data-label="מק״ט" dir="ltr">
                  {r.sku}
                </td>
                <td data-label="סטטוס">
                  <span className={`status-pill ${r.status === 'SERVICEABLE' ? 'ok' : 'bad'}`}>
                    {r.status === 'SERVICEABLE' ? 'שמיש' : 'לא שמיש'}
                  </span>
                </td>
                <td data-label="אזור">{AREA_LABELS[r.area] ?? r.area}</td>
                <td data-label="עמדה">
                  שורה {r.row} · עמדה {r.col}{' '}
                  <bdi className="muted" dir="ltr">
                    ({r.slotCode})
                  </bdi>
                </td>
                <td data-label="תאריך כניסה">{formatDate(r.intakeDate)}</td>
                <td data-label="תיאור תקלה">{r.faultDescription || '—'}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
