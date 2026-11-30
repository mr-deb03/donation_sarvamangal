#!/usr/bin/env bash
# Deploys the staging donation app on the VPS — run it from anywhere inside the project folder:
#
#   bash deploy/vps/deploy-staging.sh
#
# Pulls the latest code, installs packages and builds with .env.staging (test API, Easebuzz
# test mode). Apache serves dist/ directly (deploy/vps/apache/…conf), so there's nothing to
# restart. First-time setup: deploy/vps/STAGING.md in the Sarvamangal repo.
set -euo pipefail
cd "$(dirname "$0")/../.."

# Node 24 if nvm is installed (it doesn't change the Node other apps on this server use).
if [ -s "$HOME/.nvm/nvm.sh" ]; then
  # shellcheck disable=SC1091
  . "$HOME/.nvm/nvm.sh"
  nvm use 24 >/dev/null 2>&1 || nvm install 24
fi

echo "▸ Pulling the latest code"
git pull --ff-only

echo "▸ Installing packages"
npm ci

echo "▸ Building for staging"
npm run build:staging

echo "✓ Staging donation app deployed — https://staging.donation.sarvamangaleducationtrust.org"
