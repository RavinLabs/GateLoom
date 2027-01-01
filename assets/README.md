# `assets/`

Brand vectors, launch videos, hackathon submission media, and royalty-free background music beds for **GateLoom**.

## Directory Map

```text
assets/
├── logo.svg                # Primary GateLoom brand mark (kept at root for README, CI, desktop icons)
├── banner.svg              # Repository hero banner (kept at root for README, CI)
├── architecture-3d.svg     # Verification pipeline illustration (kept at root for README, CI)
├── README.md               # This file
├── videos/                 # Final launch & technical walkthrough videos (MP4 gitignored) + SRT captions
├── devpost/                # Hackathon submission thumbnail, gallery screenshots & archive (MP4 gitignored)
├── youtube/                # Evergreen RavinLabs YouTube banner (2560×1440), avatar & transparent watermark
└── music-samples/          # Local royalty-free 48 kHz background music beds (gitignored)
```

> **Note:** Keep `logo.svg`, `banner.svg`, and `architecture-3d.svg` at the root of `assets/` — they are referenced by `README.md`, `THIRD_PARTY_NOTICES.md`, `desktop/README.md`, and `.github/workflows/ci.yml` (`glob.glob("assets/*.svg")`).
> Large `.mp4` and `.wav` files are intentionally excluded via `.gitignore` and `.dockerignore` so repository clones and Docker images stay fast and lightweight.

Desktop packaging icons (`icon.png`, `icon.ico`, NSIS BMPs) live separately in `../desktop/assets/`.

## Quick SVG Validation

```bash
python3 -c "import xml.etree.ElementTree as ET; [ET.parse(p) for p in ('assets/logo.svg','assets/banner.svg','assets/architecture-3d.svg')]"
```
