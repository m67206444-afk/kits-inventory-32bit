'use client';

import { FormEvent, useState } from 'react';
import { api, formatDate } from '@/lib/client';
import { CLEARANCE_LABELS, CLEARANCE_LEVELS } from '@/lib/rbac';
import type { UserDTO } from '@/lib/types';
import Modal from './Modal';
import { useSubmit } from './useSubmit';

type Props = { initialUsers: UserDTO[]; currentUserId: string };

type Draft = {
  username: string;
  password: string;
  fullName: string;
  roleTitle: string;
  clearance: number;
  active: boolean;
};

const emptyDraft: Draft = { username: '', password: '', fullName: '', roleTitle: '', clearance: 2, active: true };

function UserForm({
  editing,
  isSelf,
  onClose,
  onSaved,
}: {
  editing: UserDTO | null;
  isSelf: boolean;
  onClose: () => void;
  onSaved: (msg: string) => void;
}) {
  const [draft, setDraft] = useState<Draft>(
    editing ? { ...emptyDraft, ...editing, password: '' } : emptyDraft,
  );
  const { busy, error, run } = useSubmit();
  const set = <K extends keyof Draft>(key: K, value: Draft[K]) => setDraft((d) => ({ ...d, [key]: value }));

  function submit(e: FormEvent) {
    e.preventDefault();
    run(async () => {
      if (editing) {
        await api(`/api/users/${editing.id}`, {
          method: 'PATCH',
          body: {
            fullName: draft.fullName,
            roleTitle: draft.roleTitle,
            clearance: draft.clearance,
            active: draft.active,
            ...(draft.password ? { password: draft.password } : {}),
          },
        });
        onSaved('המשתמש עודכן');
      } else {
        await api('/api/users', {
          body: {
            username: draft.username,
            password: draft.password,
            fullName: draft.fullName,
            roleTitle: draft.roleTitle,
            clearance: draft.clearance,
          },
        });
        onSaved('המשתמש נוצר');
      }
    });
  }

  return (
    <Modal title={editing ? `עריכת משתמש – ${editing.username}` : 'משתמש חדש'} onClose={onClose}>
      <form onSubmit={submit} className="form">
        {!editing && (
          <label className="field">
            <span>שם משתמש</span>
            <input value={draft.username} onChange={(e) => set('username', e.target.value)} dir="ltr" required autoFocus />
          </label>
        )}
        <label className="field">
          <span>שם מלא</span>
          <input value={draft.fullName} onChange={(e) => set('fullName', e.target.value)} maxLength={100} required />
        </label>
        <label className="field">
          <span>תפקיד</span>
          <input value={draft.roleTitle} onChange={(e) => set('roleTitle', e.target.value)} maxLength={100} />
        </label>
        <label className="field">
          <span>רמת סיווג</span>
          <select
            value={draft.clearance}
            onChange={(e) => set('clearance', Number(e.target.value))}
            disabled={isSelf}
          >
            {CLEARANCE_LEVELS.map((l) => (
              <option key={l} value={l}>
                {CLEARANCE_LABELS[l]}
              </option>
            ))}
          </select>
        </label>
        <label className="field">
          <span>{editing ? 'סיסמה חדשה (להשאיר ריק ללא שינוי)' : 'סיסמה'}</span>
          <input
            type="password"
            value={draft.password}
            onChange={(e) => set('password', e.target.value)}
            minLength={8}
            autoComplete="new-password"
            dir="ltr"
            required={!editing}
          />
        </label>
        {editing && (
          <label className="check">
            <input
              type="checkbox"
              checked={draft.active}
              onChange={(e) => set('active', e.target.checked)}
              disabled={isSelf}
            />
            <span>משתמש פעיל</span>
          </label>
        )}
        {isSelf && <p className="hint">לא ניתן לשנות הרשאה או להשבית את המשתמש המחובר.</p>}
        {error && (
          <p className="form-error" role="alert">
            {error}
          </p>
        )}
        <footer className="modal-actions">
          <button type="button" className="btn" onClick={onClose}>
            ביטול
          </button>
          <button className="btn primary" disabled={busy}>
            {busy ? 'שומר…' : 'שמירה'}
          </button>
        </footer>
      </form>
    </Modal>
  );
}

export default function UserAdmin({ initialUsers, currentUserId }: Props) {
  const [users, setUsers] = useState(initialUsers);
  const [form, setForm] = useState<null | { editing: UserDTO | null }>(null);
  const [toast, setToast] = useState('');

  const [backingUp, setBackingUp] = useState(false);

  function flash(msg: string, ms = 3500) {
    setToast(msg);
    setTimeout(() => setToast(''), ms);
  }

  async function backup() {
    setBackingUp(true);
    try {
      const { path } = await api<{ path: string }>('/api/backup', { method: 'POST' });
      flash(`הגיבוי נשמר: ${path}`, 8000);
    } catch (err) {
      flash(err instanceof Error ? err.message : 'הגיבוי נכשל', 6000);
    } finally {
      setBackingUp(false);
    }
  }

  async function saved(msg: string) {
    setForm(null);
    flash(msg);
    const data = await api<{ users: UserDTO[] }>('/api/users');
    setUsers(data.users);
  }

  return (
    <div className="admin-page">
      <div className="toolbar">
        <div>
          <h2 className="page-title">ניהול משתמשים</h2>
          <p className="muted">הוספה, עריכה והשבתה של משתמשים והרשאותיהם</p>
        </div>
        <div className="toolbar-actions">
          <button className="btn" onClick={backup} disabled={backingUp}>
            {backingUp ? 'מגבה…' : 'גיבוי נתונים'}
          </button>
          <button className="btn primary" onClick={() => setForm({ editing: null })}>
            משתמש חדש
          </button>
        </div>
      </div>

      <div className="table-wrap">
        <table className="table">
          <thead>
            <tr>
              <th>שם מלא</th>
              <th>שם משתמש</th>
              <th>תפקיד</th>
              <th>סיווג</th>
              <th>סטטוס</th>
              <th>נוצר</th>
              <th />
            </tr>
          </thead>
          <tbody>
            {users.map((u) => (
              <tr key={u.id} className={u.active ? '' : 'inactive'}>
                <td data-label="שם מלא">
                  {u.fullName}
                  {u.id === currentUserId && <span className="badge me">אני</span>}
                </td>
                <td data-label="שם משתמש" dir="ltr">
                  {u.username}
                </td>
                <td data-label="תפקיד">{u.roleTitle || '—'}</td>
                <td data-label="סיווג">
                  <span className={`badge lvl-${u.clearance}`}>{CLEARANCE_LABELS[u.clearance]}</span>
                </td>
                <td data-label="סטטוס">{u.active ? 'פעיל' : 'מושבת'}</td>
                <td data-label="נוצר">{formatDate(u.createdAt)}</td>
                <td className="actions">
                  <button className="btn small" onClick={() => setForm({ editing: u })}>
                    עריכה
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {form && (
        <UserForm
          editing={form.editing}
          isSelf={form.editing?.id === currentUserId}
          onClose={() => setForm(null)}
          onSaved={saved}
        />
      )}
      {toast && (
        <div className="toast" role="status">
          {toast}
        </div>
      )}
    </div>
  );
}
