#!/usr/bin/env sh
# Uploads dist/ to doyen.onlinenow-eg.com. Needs an SSH host named "doyen-site" in ~/.ssh/config,
# signing in with a key (see website/README.md). Run `npm run build` first.
set -eu
cd "$(dirname "$0")/.."
DOCROOT="${DOCROOT:-domains/doyen.onlinenow-eg.com/public_html}"
test -f dist/index.html || { echo "dist/ is missing: run npm run build first" >&2; exit 1; }
tar -C dist -czf - . | ssh doyen-site "mkdir -p '$DOCROOT' && tar -xzf - -C '$DOCROOT'"
echo "uploaded dist/ to ~/$DOCROOT"
