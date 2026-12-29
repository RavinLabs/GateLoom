import { useEffect, useState } from 'react';
import { toArrayBuffer, type PreviewFileData } from './previewUtils.ts';

interface SheetData {
  name: string;
  rows: string[][];
}

const MAX_DISPLAY_ROWS = 500;

export function SpreadsheetView({ file }: { file: PreviewFileData }) {
  const [sheets, setSheets] = useState<SheetData[]>([]);
  const [activeIdx, setActiveIdx] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    setError(null);

    async function load() {
      try {
        const XLSX = await import('xlsx');
        const wb = file.encoding === 'base64'
          ? XLSX.read(toArrayBuffer(file), { type: 'array' })
          : XLSX.read(file.content, { type: 'string' });
        const parsed: SheetData[] = wb.SheetNames.map((name) => {
          const sheet = wb.Sheets[name];
          const raw = XLSX.utils.sheet_to_json<unknown[]>(sheet, { header: 1, defval: '' });
          const rows = raw.slice(0, MAX_DISPLAY_ROWS + 1).map((r) => (Array.isArray(r) ? r.map((c) => String(c ?? '')) : []));
          return { name, rows };
        });
        if (!cancelled) {
          setSheets(parsed);
          setActiveIdx(0);
          setLoading(false);
        }
      } catch (err) {
        if (!cancelled) {
          setError(err instanceof Error ? err.message : 'Failed to parse spreadsheet.');
          setLoading(false);
        }
      }
    }

    void load();
    return () => {
      cancelled = true;
    };
  }, [file]);

  if (loading) return <div className="pv-loading">Parsing spreadsheet…</div>;
  if (error) return <div className="pv-mermaid-err">{error}</div>;
  if (sheets.length === 0) return <div className="pv-loading">Workbook is empty.</div>;

  const active = sheets[activeIdx] ?? sheets[0];
  const header = active.rows[0] ?? [];
  const body = active.rows.slice(1);
  const colCount = Math.max(header.length, ...body.slice(0, 50).map((r) => r.length), 1);

  return (
    <div className="pv-sheet-wrap">
      <div className="pv-sheet-tabs" role="tablist" aria-label="Workbook sheets">
        {sheets.map((s, idx) => (
          <button
            key={s.name}
            type="button"
            role="tab"
            aria-selected={idx === activeIdx}
            className={`pv-sheet-tab ${idx === activeIdx ? 'active' : ''}`}
            onClick={() => setActiveIdx(idx)}
          >
            {s.name}
          </button>
        ))}
        <span className="pv-meta" style={{ marginLeft: 'auto', marginRight: 0 }}>
          {body.length}{body.length >= MAX_DISPLAY_ROWS ? '+' : ''} row{body.length === 1 ? '' : 's'}
        </span>
      </div>
      <div className="pv-sheet-scroll">
        <table className="pv-sheet-table">
          <thead>
            <tr>
              <th className="pv-sheet-rownum">#</th>
              {Array.from({ length: colCount }).map((_, cIdx) => (
                <th key={cIdx}>{header[cIdx] || `Col ${cIdx + 1}`}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {body.map((row, rIdx) => (
              <tr key={rIdx}>
                <td className="pv-sheet-rownum">{rIdx + 1}</td>
                {Array.from({ length: colCount }).map((_, cIdx) => (
                  <td key={cIdx} title={row[cIdx] ?? ''}>{row[cIdx] ?? ''}</td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
