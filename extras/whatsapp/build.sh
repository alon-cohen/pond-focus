#!/bin/zsh
# Builds WA Reader.app into ~/Applications. Rebuilding changes its signature: give it Full Disk Access again after.
set -euo pipefail
cd "${0:A:h}"
B=$(mktemp -d)/WA\ Reader.app
mkdir -p "$B/Contents/MacOS" "$B/Contents/Resources"
cp WAReader.icns "$B/Contents/Resources/"
swiftc -O main.swift -o "$B/Contents/MacOS/wa-reader"
cat > "$B/Contents/Info.plist" <<PL
<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0"><dict>
<key>CFBundleIdentifier</key><string>com.pond.wareader</string>
<key>CFBundleName</key><string>WA Reader</string>
<key>CFBundleExecutable</key><string>wa-reader</string>
<key>CFBundleIconFile</key><string>WAReader</string>
<key>CFBundlePackageType</key><string>APPL</string>
<key>CFBundleShortVersionString</key><string>1.0</string>
<key>LSBackgroundOnly</key><true/>
</dict></plist>
PL
codesign --force --sign - --identifier com.pond.wareader "$B"
if [[ -e ~/Applications/WA\ Reader.app ]]; then mv ~/Applications/WA\ Reader.app ~/.Trash/"WA Reader $(date +%s).app"; fi
mv "$B" ~/Applications/
echo "Built ~/Applications/WA Reader.app"
