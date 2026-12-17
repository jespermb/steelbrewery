#!/usr/bin/env bash
# Cloudflare Pages build command: bash tools/cloudflare-build.sh   (output directory: _site)
#
# 1. On the production branch, applies new Supabase migrations when SUPABASE_DB_URL is set.
#    Preview branches never touch the database.
# 2. Copies the site files into _site, so tools/, supabase/ and the README aren't published.
set -euo pipefail
cd "$(dirname "$0")/.."

PROD_BRANCH="${PRODUCTION_BRANCH:-main}"
if [ -z "${SUPABASE_DB_URL:-}" ]; then
  echo "SUPABASE_DB_URL is not set, skipping migrations."
elif [ "${CF_PAGES_BRANCH:-}" != "$PROD_BRANCH" ]; then
  echo "Branch '${CF_PAGES_BRANCH:-unknown}' is not $PROD_BRANCH, skipping migrations."
else
  echo "Applying Supabase migrations..."
  npx -y supabase@3.5.0 db push --remote "$SUPABASE_DB_URL" --yes
fi

rm -rf _site
mkdir _site
cp -R index.html reference.html assets css js srd vendor _site/
echo "Site files copied to _site."
