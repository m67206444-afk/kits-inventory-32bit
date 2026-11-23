import { NOTE_MAX } from '@/lib/validation';

/** Optional free-text status note shown in every square dialog. */
export default function NoteField({ value, onChange, autoFocus }: { value: string; onChange: (v: string) => void; autoFocus?: boolean }) {
  return (
    <label className="field">
      <span>
        הערה על מצב הקיט <small className="muted">(לא חובה)</small>
      </span>
      <textarea
        value={value}
        onChange={(e) => onChange(e.target.value)}
        rows={2}
        maxLength={NOTE_MAX}
        placeholder="לדוגמה: חסר מכסה, נבדק חלקית…"
        autoFocus={autoFocus}
      />
      {value.length > NOTE_MAX - 60 && (
        <small className="muted">
          {value.length}/{NOTE_MAX}
        </small>
      )}
    </label>
  );
}
