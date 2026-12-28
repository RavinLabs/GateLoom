#!/usr/bin/env sh
# Create /usr/local/bin/gateloom symlink on .deb / .rpm install
set -e
TARGET=""
for candidate in \
  "/opt/GateLoom/resources/bin/gateloom" \
  "/usr/lib/gateloom/resources/bin/gateloom"; do
  if [ -f "$candidate" ]; then
    TARGET="$candidate"
    break
  fi
done
if [ -n "$TARGET" ]; then
  chmod +x "$TARGET" || true
  mkdir -p /usr/local/bin
  ln -sf "$TARGET" /usr/local/bin/gateloom
fi
