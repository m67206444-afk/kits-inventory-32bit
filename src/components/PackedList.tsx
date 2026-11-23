'use client';

import { useMemo, useState } from 'react';
import { api, formatDate } from '@/lib/client';
import { resolveKit, type Catalog } from '@/lib/catalog';
import type { PackedRow } from '@/lib/kits';
import KitIdentity from './KitIdentity';
import Modal from './Modal';

/** Kits packed for evacuation ("נארז לפינוי"), newest first. */
export default function PackedList({ rows: initialRows, catalog }: { rows: PackedRow[]; catalog: Catalog }) {
  const [rows, setRows] = useState(initialRows);
  const [query, setQuery] = useState('');
  const [pending, setPending] = useState<PackedRow | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const closeConfirm = () => {
    if (busy) return;
    setPending(null);
    setError('');
  };

  async function confirmDelete() {
    if (!pending) return;
    setBusy(true);
    setError('');
    try {
      await api(`/api/kits/${pending.id}`, { method: 'DELETE', body: {} });
      setRows((cur) => cur.filter((r) => r.id !== pending.id));
      setPending(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'המחיקה נכשלה');
    } finally {
      setBusy(false);
    }
  }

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
              <th>
                <span className="visually-hidden">מחיקה</span>
              </th>
            </tr>
          </thead>
          <tbody>
            {shown.length === 0 && (
              <tr>
                <td colSpan={8} className="list-empty">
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
                <td className="actions">
                  <button
                    type="button"
                    className="btn small ghost-danger icon-btn"
                    onClick={() => setPending(r)}
                    aria-label={`מחיקת הקיט ${r.serial} מהרשימה`}
                    title="מחיקה מהרשימה"
                  >
                    <TrashIcon />
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {pending && (
        <Modal title="מחיקה מרשימת נארז לפינוי" onClose={closeConfirm}>
          <div className="confirm-box">
            <p>
              למחוק לצמיתות את הקיט <bdi dir="ltr">{pending.serial}</bdi> מרשימת &quot;נארז לפינוי&quot;? הרשומה וההיסטוריה שלה יימחקו
              ולא ניתן לשחזר אותן.
            </p>
            {error && (
              <div className="form-error" role="alert">
                {error}
              </div>
            )}
            <div className="action-row">
              <button className="btn danger" onClick={confirmDelete} disabled={busy} autoFocus>
                {busy ? 'מוחק…' : 'כן, מחק'}
              </button>
              <button className="btn" onClick={closeConfirm} disabled={busy}>
                ביטול
              </button>
            </div>
          </div>
        </Modal>
      )}
    </div>
  );
}

function TrashIcon() {
  return (
    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
      <path d="M3 6h18" />
      <path d="M8 6V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2" />
      <path d="M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6" />
      <path d="M10 11v6M14 11v6" />
    </svg>
  );
}
