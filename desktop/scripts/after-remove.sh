#!/usr/bin/env sh
# Remove /usr/local/bin/gateloom symlink on .deb / .rpm uninstall
if [ -L /usr/local/bin/gateloom ]; then
  rm -f /usr/local/bin/gateloom
fi
