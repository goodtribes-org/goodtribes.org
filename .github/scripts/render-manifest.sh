#!/usr/bin/env bash
# Renders the chart into one manifest, and refuses to hand over a broken one.
# On 2026-12-26 and 12-27 helm was missing, `>` had already emptied
# goodtribes.yaml, and the empty file was committed to the deploy repo with a
# green job (ops#15). So: render to a temporary file, check it, and only then
# move it into place. Any failure leaves the old file untouched.
#
# Usage: IMAGE_TAG=<sha> GHCR_PULL_SECRET=<base64> render-manifest.sh <output>
set -euo pipefail

out="${1:?usage: render-manifest.sh <output>}"
: "${IMAGE_TAG:?IMAGE_TAG is not set}"
: "${GHCR_PULL_SECRET:?GHCR_PULL_SECRET is not set}"
chart="$(cd "$(dirname "$0")/../.." && pwd)/chart"

fail() { echo "::error::$1 Nothing was written to $out."; exit 1; }

mkdir -p "$(dirname "$out")"
tmp="$(mktemp "$out.XXXXXX")"
trap 'rm -f "$tmp"' EXIT

command -v helm >/dev/null || fail "helm is not installed on this machine."
helm template "$chart" \
  --set "frontend.image.tag=$IMAGE_TAG" \
  --set-string "ghcrPullSecretData=$GHCR_PULL_SECRET" \
  > "$tmp" || fail "helm template failed."

[ -s "$tmp" ] || fail "The manifest is empty."

# The parts production can't be without: losing one of them here could make
# ArgoCD remove it from the cluster, data volumes included.
resources="$(awk '/^---/ {kind=""} /^kind: / {kind=$2} /^  name: / && kind {print kind "/" $2; kind=""}' "$tmp" | tr -d '"')"
for need in \
  Namespace/goodtribes \
  Deployment/goodtribes-{frontend,postgres,redis,meilisearch,minio} \
  Service/goodtribes-{frontend,postgres,redis,meilisearch,minio} \
  PersistentVolumeClaim/goodtribes-{postgres,meilisearch,minio} \
  Secret/ghcr-pull-secret \
  Ingress/goodtribes-ingress; do
  grep -qxF -- "$need" <<< "$resources" || fail "$need is missing from the manifest."
done
grep -qE "image: \"?[^\" ]+/frontend:$IMAGE_TAG\"?\$" "$tmp" || fail "The frontend image isn't $IMAGE_TAG."

chmod 644 "$tmp"
mv "$tmp" "$out"
echo "Manifest OK: $(wc -l < "$out") lines, $(wc -l <<< "$resources") resources, frontend $IMAGE_TAG"
