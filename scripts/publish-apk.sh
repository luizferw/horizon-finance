#!/usr/bin/env bash
# Signs the release APK with the stable upload key and publishes it to
# https://apps.luizwitt.dev/horizon/ (R2 bucket allot-releases, path horizon/, Luiz's personal Cloudflare),
# where Obtainium on the phone picks it up.
#
# Run after `npm run apk`, through op-run (run_with_secrets) with:
#   HORIZON_KEYSTORE_B64   = "Horizon · upload key".keystore_base64
#   HORIZON_KEY_PASSWORD   = "Horizon · upload key".password
#   CLOUDFLARE_API_TOKEN = CLOUDFLARE_PERSONAL_API_TOKEN  (never the Carbon Free one)
# Bump expo.version and expo.android.versionCode in app.json before every native release.
set -euo pipefail
: "${HORIZON_KEYSTORE_B64:?missing}" "${HORIZON_KEY_PASSWORD:?missing}" "${CLOUDFLARE_API_TOKEN:?missing}"
export CLOUDFLARE_ACCOUNT_ID=8ce3f88630348692a0e2c1606704bac3
BUCKET=allot-releases   # bucket shared by apps.luizwitt.dev; each app lives under its own path
BASE=https://apps.luizwitt.dev/horizon
T="$HOME/.local/share/allot-toolchain"
export JAVA_HOME="$T/jdk" PATH="$T/jdk/bin:$PATH"
APKSIGNER=$(ls -d "$T"/sdk/build-tools/*/ | sort -V | tail -1)apksigner
cd "$(dirname "$0")/.."

VERSION=$(node -p "require('./app.json').expo.version")
VC=$(node -p "require('./app.json').expo.android.versionCode")
NAME="horizon-$VERSION-vc$VC.apk"
IN=android/app/build/outputs/apk/release/app-release.apk
[ -f "$IN" ] || { echo "no APK, run npm run apk first"; exit 1; }

WORK=$(mktemp -d)
trap 'rm -rf "$WORK"' EXIT
echo "$HORIZON_KEYSTORE_B64" | base64 -d > "$WORK/upload.p12"
mkdir -p dist-apk
"$APKSIGNER" sign --ks "$WORK/upload.p12" --ks-type PKCS12 --ks-key-alias upload \
  --ks-pass env:HORIZON_KEY_PASSWORD --key-pass env:HORIZON_KEY_PASSWORD --out "dist-apk/$NAME" "$IN"
"$APKSIGNER" verify "dist-apk/$NAME"

# Version list kept in the bucket, newest first. Only the last KEEP versions stay; older APKs are deleted.
KEEP=3
curl -sf "$BASE/releases.json?nocache=$(date +%s)" -o "$WORK/releases.json" || echo '[]' > "$WORK/releases.json"
KEEP=$KEEP node -e '
const fs = require("fs");
const [file, name, version, vc] = process.argv.slice(1);
const list = JSON.parse(fs.readFileSync(file, "utf8")).filter((r) => r.versionCode !== Number(vc));
list.unshift({ version, versionCode: Number(vc), file: name, date: new Date().toISOString() });
list.sort((a, b) => b.versionCode - a.versionCode);
const keep = Number(process.env.KEEP);
fs.writeFileSync(file.replace("releases.json", "drop.txt"), list.slice(keep).map((r) => r.file).join("\n"));
list.splice(keep);
fs.writeFileSync(file, JSON.stringify(list, null, 2));
const rows = [...list].reverse().map((r) => `<li><a href="https://apps.luizwitt.dev/horizon/${r.file}">${r.file}</a> <small>${r.date.slice(0, 10)}</small></li>`).join("\n");
fs.writeFileSync(file.replace("releases.json", "index.html"), `<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>Horizon releases</title>
<style>body{font:16px system-ui;background:#000;color:#f5f5f7;padding:24px}a{color:#f5f5f7}small{color:#8e8e93}li{margin:10px 0}</style>
<h1>Horizon</h1><p>Newest version is the last link. Stable link: latest.apk</p><ul>\n${rows}\n</ul>`);
' "$WORK/releases.json" "$NAME" "$VERSION" "$VC"

put() { npx -y wrangler@4 r2 object put "$BUCKET/horizon/$1" --file "$2" --content-type "$3" --cache-control "$4" --remote >/dev/null; }
put "$NAME" "dist-apk/$NAME" application/vnd.android.package-archive "public, max-age=31536000, immutable"
put latest.apk "dist-apk/$NAME" application/vnd.android.package-archive "no-cache"
put releases.json "$WORK/releases.json" application/json "no-cache"
put index.html "$WORK/index.html" "text/html; charset=utf-8" "no-cache"
# R2 has no directory index: serve the page at /horizon/ and /horizon too.
npx -y wrangler@4 r2 object put "$BUCKET/horizon/" --file "$WORK/index.html" --content-type "text/html; charset=utf-8" --cache-control no-cache --remote >/dev/null
npx -y wrangler@4 r2 object put "$BUCKET/horizon" --file "$WORK/index.html" --content-type "text/html; charset=utf-8" --cache-control no-cache --remote >/dev/null
# Delete the versions that fell out of the list.
while read -r OLD; do
  [ -n "$OLD" ] && npx -y wrangler@4 r2 object delete "$BUCKET/horizon/$OLD" --remote >/dev/null && echo "Deleted $OLD"
done < "$WORK/drop.txt"
echo "Published $BASE/$NAME"
ls -t dist-apk/*.apk 2>/dev/null | tail -n +4 | xargs -r rm -f
