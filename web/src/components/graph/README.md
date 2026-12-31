# components/graph/

Interactive React Flow Blast-Radius Graph correlating files, findings, and cross-file chains.

| File | Responsibility |
|---|---|
| `BlastRadiusGraph.tsx` | Main graph viewport with `ResizeObserver` auto-fit, zoom controls, and `F`/`Esc` shortcuts |
| `BlastGraphNodes.tsx` | Custom React Flow node renderers (file, finding, chain) and status filter helpers |
| `BlastGraphPanels.tsx` | Toolbar filters/search and right-hand node inspector drawer |
| `blastGraphLayout.ts` | Pure banded layout engine (files → findings → chains) and selection dimming |
| `graph.css` | Main graph canvas and toolbar styles |
| `graphInspector.css` | Inspector drawer styles |
| `graphNodes.css` | Custom node card styles |
