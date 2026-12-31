# components/overview/

Overview dashboard visualizations, empty-state repo launcher, and summary cards.

| File | Responsibility |
|---|---|
| `OverviewPanel.tsx` | Main Overview workspace combining KPIs, charts, and side cards |
| `OverviewEmptyDashboard.tsx` | Zero-scan dashboard listing connected GitHub App repos with one-click Scan buttons |
| `OverviewCharts.tsx` | Pure SVG donut, trend, and severity distribution cards |
| `OverviewSideCards.tsx` | Artifacts/storage, monthly usage, and recent-scans summary row |
| `overviewUtils.ts` | Formatting helpers (relative time, bytes, month range, heatmap palette) |
| `scanCategories.ts` | Metadata and labels for the 8 universal scan categories |
| `overviewCharts.css`, `overviewEmpty.css`, `overviewPanel.css` | Co-located Overview styles |
