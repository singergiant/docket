#!/usr/bin/env bash
# Cut a Docket release: bump the version, tag it, and push. Pushing the tag is what
# publishes — GitHub Actions moves the Docker :latest image and publishes to npm.
#   scripts/release.sh 1.0.1
set -euo pipefail

v="${1:-}"
[[ "$v" =~ ^[0-9]+\.[0-9]+\.[0-9]+$ ]] || { echo "usage: scripts/release.sh <version, e.g. 1.0.1>"; exit 1; }
cd "$(git rev-parse --show-toplevel)"

[[ "$(git branch --show-current)" == "main" ]] || { echo "Switch to main first."; exit 1; }
[[ -z "$(git status --porcelain)" ]] || { echo "Commit or stash your changes first."; exit 1; }
git fetch -q origin main --tags
[[ "$(git rev-parse HEAD)" == "$(git rev-parse origin/main)" ]] || { echo "main differs from origin/main; push or pull first."; exit 1; }
git rev-parse -q --verify "refs/tags/v$v" >/dev/null && { echo "Tag v$v already exists."; exit 1; }

current="$(sed -n 's/^  "version": "\(.*\)",$/\1/p' package.json)"
echo "Releasing v$v (current: $current). Changes since the last release:"
last="$(git describe --tags --abbrev=0 2>/dev/null || true)"
git --no-pager log --oneline ${last:+"$last"..HEAD}
read -r -p "Continue? [y/N] " ok
[[ "$ok" == [yY] ]] || exit 1

sed -i "s/^  \"version\": \".*\",$/  \"version\": \"$v\",/" package.json
git commit -q -am "Release v$v"
git tag -a "v$v" -m "Docket v$v"
git push -q origin main "v$v"

echo
echo "Pushed v$v. GitHub Actions is now publishing it:"
echo "  https://github.com/singergiant/docket/actions"
echo "When the npm job finishes, approve the staged version on npmjs.com (2FA) to make it live."
