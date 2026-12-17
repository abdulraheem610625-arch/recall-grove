#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")"
build="$(pwd)/build-ios"
mkdir -p "$build"/{Source,Payload}
cp NativeRecallGrove.swift "$build/Source/"
python3 - "$build/Source/vocabulary.json" <<'PY'
import csv, hashlib, html, json, re, sys
from pathlib import Path
def plain(s):
    return html.unescape(re.sub(r'<[^>]*>', '', s)).strip()
def sections(s, tag):
    return [plain(x) for x in re.findall(fr'<{tag}\b[^>]*>(.*?)</{tag}>',s,re.I|re.S)]
cards = []
with open('known-vocabulary.csv', encoding='utf-8-sig', newline='') as f:
    for row in csv.DictReader(f):
        term, = sections(row['Front'], 'h1')
        meaning = '\n\n'.join(sections(row['Back'], 'p'))
        note = re.search(r'<div title="RG Vocabulary Note">(.*?)</div>', row['Back'], re.I|re.S)
        note = plain(re.sub(r'<small\b[^>]*>.*?</small>', '', note.group(1))) if note else ''
        assert term and meaning, row['Front']
        card_id = hashlib.sha256(('\0'.join([row['Deck'], term, meaning])).encode()).hexdigest()
        cards.append(dict(id=card_id, term=term, meaning=meaning, examples=sections(row['Back'], 'li'), note=note,
                          deck=row['Deck'], due=-978307200, interval=0, reviews=0))
assert len(cards) == 94 and len({c['id'] for c in cards}) == 94
assert any(c['term'] == 'Obligated' for c in cards)
Path(sys.argv[1]).write_text(json.dumps(dict(format='recall-grove-ios',version=1,cards=cards),ensure_ascii=False),encoding='utf-8')
PY
if [[ "${1:-}" == "--check-data" ]]; then exit 0; fi
assets="$build/Source/Assets.xcassets/AppIcon.appiconset"
mkdir -p "$assets"
sips -z 1024 1024 icon-512.png --out "$assets/AppIcon.png" >/dev/null
printf '%s\n' '{"images":[{"filename":"AppIcon.png","idiom":"universal","platform":"ios","size":"1024x1024"}],"info":{"author":"xcode","version":1}}' > "$assets/Contents.json"
printf '%s\n' '{"info":{"author":"xcode","version":1}}' > "$build/Source/Assets.xcassets/Contents.json"
cat > "$build/project.yml" <<'YAML'
name: RecallGrove
options:
  deploymentTarget:
    iOS: "17.0"
targets:
  RecallGrove:
    type: application
    platform: iOS
    sources:
      - path: Source
    settings:
      base:
        PRODUCT_BUNDLE_IDENTIFIER: io.github.abdulraheem610625arch.recallgrove.native
        PRODUCT_NAME: RecallGrove
        GENERATE_INFOPLIST_FILE: YES
        INFOPLIST_KEY_CFBundleDisplayName: Recall Grove
        INFOPLIST_KEY_UILaunchScreen_Generation: YES
        INFOPLIST_KEY_UIApplicationSceneManifest_Generation: YES
        ASSETCATALOG_COMPILER_APPICON_NAME: AppIcon
        TARGETED_DEVICE_FAMILY: "1"
        SWIFT_VERSION: "5.0"
        MARKETING_VERSION: "0.1.0"
        CURRENT_PROJECT_VERSION: "1"
YAML
cd "$build"
xcodegen generate
xcodebuild -project RecallGrove.xcodeproj -scheme RecallGrove -configuration Release \
    -sdk iphoneos -destination 'generic/platform=iOS' -derivedDataPath DerivedData \
    CODE_SIGNING_ALLOWED=NO ARCHS=arm64 build
app=DerivedData/Build/Products/Release-iphoneos/RecallGrove.app
test -x "$app/RecallGrove"
test -f "$app/vocabulary.json"
xcrun vtool -show-build "$app/RecallGrove" | grep -Eq 'platform[[:space:]]+IOS([[:space:]]|$)'
rm -rf Payload/RecallGrove.app RecallGrove.ipa
ditto "$app" Payload/RecallGrove.app
/usr/bin/zip -qry RecallGrove.ipa Payload
/usr/bin/unzip -tq RecallGrove.ipa
