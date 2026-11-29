#!/usr/bin/env bash
set -euo pipefail

repo_root="$(cd "$(dirname -- "${BASH_SOURCE[0]}")/.." && pwd)"
cd "$repo_root"

if [[ "$(uname -s)" != Linux || "$(uname -m)" != x86_64 ]]; then
  echo "This workaround currently supports Linux x86_64 only." >&2
  exit 2
fi
command -v apt-get >/dev/null
command -v dpkg-deb >/dev/null

apt_root="$repo_root/.local/apt/webkit"
archive_dir="$apt_root/cache/archives"
source_file="$apt_root/sources.list"
apt_config="$apt_root/apt.conf"
browser_root="${PLAYWRIGHT_BROWSERS_PATH:-$repo_root/.local/cloud/cache/ms-playwright}"
dependency_root="$repo_root/.local/cloud/cache/webkit-deps"

mkdir -p "$apt_root/state" "$apt_root/lists/partial" "$archive_dir/partial" "$dependency_root"
cat > "$source_file" <<'EOF'
deb https://deb.debian.org/debian trixie main
EOF
cat > "$apt_config" <<'EOF'
#clear APT::Update::Post-Invoke;
#clear APT::Update::Post-Invoke-Success;
EOF

apt_options=(
  -o "Dir::State=$apt_root/state"
  -o Dir::State::status=/var/lib/dpkg/status
  -o "Dir::State::lists=$apt_root/lists"
  -o "Dir::Cache=$apt_root/cache"
  -o "Dir::Cache::archives=$archive_dir"
  -o "Dir::Cache::archives::partial=$archive_dir/partial"
  -o "Dir::Etc::sourcelist=$source_file"
  -o Dir::Etc::sourceparts=-
  -o Dir::Etc::main=/dev/null
  -o Dir::Etc::parts=-
  -o Debug::NoLocking=1
)

# Download only. No system packages are installed and no root access is needed.
apt-get -c "$apt_config" update -qq "${apt_options[@]}"
apt-get -c "$apt_config" install --download-only --no-install-recommends -y "${apt_options[@]}" \
  libgtk-4-1 libgraphene-1.0-0 libharfbuzz-icu0 libmanette-0.2-0 \
  libhyphen0 libgles2 libwoff1 gstreamer1.0-libav

for package in "$archive_dir"/*.deb; do
  [[ -f "$package" ]] || continue
  dpkg-deb -x "$package" "$dependency_root"
done

shopt -s nullglob
browser_dirs=("$browser_root"/webkit-*)
if ((${#browser_dirs[@]} == 0)); then
  echo "No pinned Playwright WebKit bundle found under $browser_root; run cloud-maintenance first." >&2
  exit 2
fi

library_source="$dependency_root/usr/lib/x86_64-linux-gnu"
for browser_dir in "${browser_dirs[@]}"; do
  for engine in gtk wpe; do
    bundle_lib="$browser_dir/minibrowser-$engine/lib"
    [[ -d "$bundle_lib" ]] || continue
    cp -an "$library_source"/. "$bundle_lib"/
  done
done

printf 'Extracted WebKit libraries into %s\n' "$dependency_root"
printf 'Run the focused smoke with PLAYWRIGHT_SKIP_VALIDATE_HOST_REQUIREMENTS=1 and PLAYWRIGHT_BROWSERS_PATH=%s\n' "$browser_root"
