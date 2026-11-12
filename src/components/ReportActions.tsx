'use client';

import { useCallback, useEffect, useRef, useState } from 'react';

type DesktopBridge = { savePdf: (fileName: string) => Promise<{ ok: boolean; filePath?: string; error?: string }> };

declare global {
  interface Window {
    kitsDesktop?: DesktopBridge;
  }
}

/** In the desktop app the report is saved straight to a PDF file; in a browser it opens the print dialog ("Save as PDF"). */
export default function ReportActions({ autoExport, fileName }: { autoExport: boolean; fileName: string }) {
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState(false);
  const started = useRef(false);

  const exportPdf = useCallback(async () => {
    setBusy(true);
    setMessage('');
    try {
      await document.fonts?.ready;
      await Promise.all([...document.images].map((img) => (img.complete ? null : new Promise((r) => img.addEventListener('load', r, { once: true })))));
      if (window.kitsDesktop) {
        const res = await window.kitsDesktop.savePdf(fileName);
        if (res.ok) setMessage(`הקובץ נשמר: ${res.filePath}`);
        else if (res.error) setMessage(`השמירה נכשלה: ${res.error}`);
      } else {
        window.print();
      }
    } finally {
      setBusy(false);
    }
  }, [fileName]);

  useEffect(() => {
    if (autoExport && !started.current) {
      started.current = true;
      exportPdf();
    }
  }, [autoExport, exportPdf]);

  return (
    <div className="report-actions">
      <button className="btn primary" onClick={exportPdf} disabled={busy}>
        {busy ? 'מייצא…' : 'שמירה כ-PDF'}
      </button>
      <button className="btn" onClick={() => history.back()}>
        חזרה
      </button>
      {message && <span className="report-msg">{message}</span>}
    </div>
  );
}
