# components/

One component per file, props in, JSX out. No fetching inside components.

| File | Responsibility |
|---|---|
| `TopBar.tsx` | Header: brand + LLM-mode badge |
| `ScanInput.tsx` | Demo presets, repo URL form, paste-files form, error box |
| `KpiGrid.tsx` | Summary KPI cards for a completed run |
| `ChainList.tsx` | Cross-file risk chains + diff/audit download links |
| `BlastRadiusGraph.tsx` | React Flow rendering of graph nodes/edges |
| `FindingsList.tsx` | Findings list with status/severity/rule/line |
| `DiffPanel.tsx` | Verified unified diff + audit trail list |
| `statusClass.ts` | Shared status → CSS badge class mapping |

New views (History, detail drawer) get their own files here — `App.tsx` must stay a thin shell.
