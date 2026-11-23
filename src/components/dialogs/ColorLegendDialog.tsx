'use client';

import type { CSSProperties } from 'react';
import type { Catalog } from '@/lib/catalog';
import Modal from '../Modal';

/** Explains how to read the square colors on the map: catalog groups plus the fixed status colors. */
export default function ColorLegendDialog({ catalog, onClose }: { catalog: Catalog; onClose: () => void }) {
  return (
    <Modal title="מקרא צבעים – איך לקרוא את המפה" onClose={onClose} wide>
      <p className="legend-intro">
        קיט <b>ממתין לתיקון</b> נצבע לפי המסח״א (מק״ט) שלו: כל קבוצת קיטים מקבלת צבע קבוע. הצבע נקבע אוטומטית בקליטה לפי קטלוג הקיטים.
      </p>

      <div className="legend-groups">
        {catalog.groups.map((g) => (
          <section key={g.id} className="legend-group" style={{ '--g-fill': g.fill, '--g-ink': g.ink } as CSSProperties}>
            <header>
              <span className="legend-key" aria-hidden>
                <span>{g.label}</span>
              </span>
              <div>
                <h3>
                  {g.colorLabel} = {g.label}
                </h3>
                <small className="muted">{g.kits.length} סוגי קיטים</small>
              </div>
            </header>
            <table className="legend-table">
              <thead>
                <tr>
                  <th>שם הקיט</th>
                  <th>מסח״א</th>
                </tr>
              </thead>
              <tbody>
                {g.kits.map((k) => (
                  <tr key={k.partNumber}>
                    <td dir="ltr">{k.name}</td>
                    <td dir="ltr" className="mono">
                      {k.partNumber}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </section>
        ))}
      </div>

      <h3 className="section-title">צבעים קבועים</h3>
      <ul className="legend-fixed">
        <li>
          <i className="sw ok" /> ירוק – קיט שמיש
        </li>
        <li>
          <i className="sw bad" /> אדום – ממתין לתיקון, מסח״א שאינו בקטלוג
        </li>
        <li>
          <i className="sw empty" /> אפור – עמדה פנויה
        </li>
        <li>
          <i className="sw note" /> נקודה בפינה – יש הערה לקיט
        </li>
      </ul>
      <p className="hint">את הקטלוג אפשר לעדכן בקובץ data/kits-catalog/catalog.json שבתיקיית התוכנה.</p>
    </Modal>
  );
}
