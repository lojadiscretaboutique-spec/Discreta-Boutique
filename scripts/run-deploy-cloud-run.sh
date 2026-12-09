#!/bin/bash
# Cloud SDK Debian images can ship a bundled interpreter without python3 on PATH.
set -euo pipefail

# Discover the SDK root with the CLI itself (local command, no API mutation).
sdk_root="$(gcloud info --format='value(installation.sdk_root)')"
if [[ -z "$sdk_root" || "$sdk_root" != /* ]]; then
  echo 'HOTFIX CLOUD RUN: não foi possível localizar a instalação do SDK.' >&2
  exit 1
fi
python_bin=''
for candidate in "$sdk_root/platform/bundledpythonunix/bin/python3" "$sdk_root/platform/bundledpythonunixmusl/bin/python3"; do
  if [[ -x "$candidate" ]]; then
    python_bin="$candidate"
    break
  fi
done
if [[ -z "$python_bin" ]]; then
  python_bin="$(command -v python3 || true)"
fi
if [[ -z "$python_bin" || ! -x "$python_bin" ]]; then
  echo 'HOTFIX CLOUD RUN: interpretador Python não encontrado; nenhuma configuração alterada.' >&2
  exit 1
fi
export CLOUDSDK_PYTHON="$python_bin"
echo 'HOTFIX CLOUD RUN: interpretador Python localizado.'
"$python_bin" --version
exec "$python_bin" -I -S scripts/deploy-cloud-run.py "$@"
