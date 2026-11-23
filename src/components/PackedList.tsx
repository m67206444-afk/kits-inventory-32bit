'use client';

import { useMemo, useState } from 'react';
import { formatDate } from '@/lib/client';
import { resolveKit, type Catalog } from '@/lib/catalog';
import type { PackedRow } from '@/lib/kits';
import KitIdentity from './KitIdentity';

/** Kits packed for evacuation ("נארז לפינוי"), newest first. */
export default function PackedList({ rows, catalog }: { rows: PackedRow[]; catalog: Catalog }) {
  const [query, setQuery] = useState('');
  const shown = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return rows;
    return rows.filter((r) => `${r.serial} ${r.sku} ${resolveKit(catalog, r.sku)?.name ?? ''} ${r.note ?? ''} ${r.fromSlot ?? ''}`.toLowerCase().includes(q));
  }, [rows, query, catalog]);

  return (
    <div className="kits-page">
      <div className="toolbar">
        <div>
          <h2 className="page-title">נארז לפינוי</h2>
          <p className="muted">{rows.length} קיטים נארזו לפינוי</p>
        </div>
      </div>

      <div className="list-controls">
        <input
          className="list-search"
          type="search"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="חיפוש לפי שם קיט, מסח״א, מספר סידורי או הערה"
        />
      </div>

      <div className="table-wrap">
        <table className="table">
          <thead>
            <tr>
              <th>#</th>
              <th>קיט</th>
              <th>מסח״א</th>
              <th>מספר סידורי</th>
              <th>תאריך אריזה</th>
              <th>נארז מעמדה</th>
              <th>הערה</th>
            </tr>
          </thead>
          <tbody>
            {shown.length === 0 && (
              <tr>
                <td colSpan={7} className="list-empty">
                  {rows.length === 0 ? 'עדיין לא נארזו קיטים לפינוי' : 'לא נמצאו קיטים תואמים לחיפוש'}
                </td>
              </tr>
            )}
            {shown.map((r, i) => (
              <tr key={r.id}>
                <td data-label="#">{i + 1}</td>
                <td data-label="קיט">
                  <KitIdentity catalog={catalog} sku={r.sku} unknownText="—" />
                </td>
                <td data-label="מסח״א" dir="ltr">
                  {r.sku}
                </td>
                <td data-label="מספר סידורי" dir="ltr">
                  <strong>{r.serial}</strong>
                </td>
                <td data-label="תאריך אריזה">{formatDate(r.packedAt)}</td>
                <td data-label="נארז מעמדה">
                  <bdi dir="ltr">{r.fromSlot ?? '—'}</bdi>
                </td>
                <td data-label="הערה">{r.note || '—'}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
