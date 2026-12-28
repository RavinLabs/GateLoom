# assets/

Brand and documentation artwork (SVG, version-controlled; keep them valid XML).

| File | Used for |
|---|---|
| `logo.svg` | Product logo (also shipped in `web/public/logo.svg` for the running app) |
| `banner.svg` | Repository/social banner |
| `architecture-3d.svg` | Architecture illustration embedded in the root README |

Rules: prefer optimized hand-authored SVG; after editing, validate XML parses
(`python3 -c "import xml.etree.ElementTree as ET; ET.parse('assets/logo.svg')"`).
Desktop app icons live separately in `../desktop/assets/` (PNG/ICO for packaging).
