#!/usr/bin/env bash
set -euo pipefail

version=8.30.0
archive="gitleaks_${version}_linux_x64.tar.gz"
checksum=79a3ab579b53f71efd634f3aaf7e04a0fa0cf206b7ed434638d1547a2470a66e
download_dir=$(mktemp -d)
trap 'rm -rf "$download_dir"' EXIT
curl --fail --silent --show-error --location --retry 3 \
  "https://github.com/gitleaks/gitleaks/releases/download/v${version}/${archive}" \
  --output "$download_dir/$archive"
printf '%s  %s\n' "$checksum" "$download_dir/$archive" | sha256sum --check --status
mkdir -p .cache/bin
tar --no-same-owner -xzf "$download_dir/$archive" -C .cache/bin gitleaks
