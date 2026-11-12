import { redirect } from 'next/navigation';
import { getCurrentUser } from '@/lib/auth';
import { Clearance } from '@/lib/rbac';
import { loadKitRows, type KitRow } from '@/lib/kitList';
import { parseStatusFilter, statusFilterLabel } from '@/lib/kitFilters';
import { AREA_LABELS } from '@/lib/labels';
import ReportActions from '@/components/ReportActions';

export const dynamic = 'force-dynamic';

const fmt = (iso: string | Date) => new Intl.DateTimeFormat('he-IL', { dateStyle: 'short', timeStyle: 'short' }).format(new Date(iso));

function Section({ title, rows, faulty }: { title: string; rows: KitRow[]; faulty: boolean }) {
  return (
    <section className="report-section">
      <h2>
        {title} <span>({rows.length})</span>
      </h2>
      {rows.length === 0 ? (
        <p className="report-empty">אין קיטים בקטגוריה זו</p>
      ) : (
        <table className="report-table">
          <thead>
            <tr>
              <th>#</th>
              <th>מספר סידורי</th>
              <th>מק״ט</th>
              <th>אזור</th>
              <th>עמדה</th>
              <th>{faulty ? 'תאריך כניסה' : 'שמיש מאז'}</th>
              {faulty && <th>תיאור תקלה</th>}
            </tr>
          </thead>
          <tbody>
            {rows.map((r, i) => (
              <tr key={r.id}>
                <td>{i + 1}</td>
                <td dir="ltr">{r.serial}</td>
                <td dir="ltr">{r.sku}</td>
                <td>{AREA_LABELS[r.area] ?? r.area}</td>
                <td>
                  שורה {r.row} · עמדה {r.col}{' '}
                  <bdi dir="ltr">({r.slotCode})</bdi>
                </td>
                <td>{fmt(r.intakeDate)}</td>
                {faulty && <td>{r.faultDescription || '—'}</td>}
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </section>
  );
}

export default async function ReportPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const user = await getCurrentUser();
  if (!user) redirect('/login');
  if (user.clearance < Clearance.View) redirect('/');
  const params = await searchParams;
  const filter = parseStatusFilter(params.status);
  const rows = await loadKitRows(filter);
  const ok = rows.filter((r) => r.status === 'SERVICEABLE');
  const bad = rows.filter((r) => r.status === 'UNSERVICEABLE');
  const now = new Date();
  const stamp = now.toISOString().slice(0, 16).replace(/[:T]/g, '-');

  return (
    <div className="report">
      <ReportActions autoExport={params.export === '1'} fileName={`kits-report-${filter}-${stamp}.pdf`} />
      <header className="report-head">
        <img src="/logo.png" alt="" />
        <div>
          <h1>דוח מלאי קיטים – {statusFilterLabel(filter)}</h1>
          <p>
            הופק: {fmt(now)} · על ידי: {user.fullName}
          </p>
        </div>
      </header>

      <div className="report-summary">
        <div>
          <b>{rows.length}</b> סה״כ בדוח
        </div>
        {filter !== 'unserviceable' && (
          <div className="ok">
            <b>{ok.length}</b> שמישים
          </div>
        )}
        {filter !== 'serviceable' && (
          <div className="bad">
            <b>{bad.length}</b> לא שמישים
          </div>
        )}
      </div>

      {filter !== 'unserviceable' && <Section title="קיטים שמישים" rows={ok} faulty={false} />}
      {filter !== 'serviceable' && <Section title="קיטים לא שמישים – ממתינים לתיקון" rows={bad} faulty />}
    </div>
  );
}
