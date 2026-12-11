#!/bin/zsh
# Builds ~/Applications/Pond.app from PondApp.swift + Pond.icns.
set -e
cd "${0:A:h}"
APP="$HOME/Applications/Pond.app"
rm -rf "$APP.tmp" && mkdir -p "$APP.tmp/Contents/MacOS" "$APP.tmp/Contents/Resources"
swiftc -O -o "$APP.tmp/Contents/MacOS/Pond" PondApp.swift -framework Cocoa -framework WebKit
cp Pond.icns "$APP.tmp/Contents/Resources/Pond.icns"
cat > "$APP.tmp/Contents/Info.plist" <<'PL'
<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0"><dict>
  <key>CFBundleName</key><string>Pond</string>
  <key>CFBundleDisplayName</key><string>Pond</string>
  <key>CFBundleIdentifier</key><string>com.pond.app</string>
  <key>CFBundleExecutable</key><string>Pond</string>
  <key>CFBundleIconFile</key><string>Pond</string>
  <key>CFBundlePackageType</key><string>APPL</string>
  <key>CFBundleShortVersionString</key><string>0.1</string>
  <key>CFBundleVersion</key><string>1</string>
  <key>LSMinimumSystemVersion</key><string>14.0</string>
  <key>NSHighResolutionCapable</key><true/>
  <key>NSAppTransportSecurity</key><dict><key>NSAllowsLocalNetworking</key><true/></dict>
  <key>CFBundleURLTypes</key><array><dict>
    <key>CFBundleURLName</key><string>Pond</string>
    <key>CFBundleURLSchemes</key><array><string>pond</string></array>
  </dict></array>
</dict></plist>
PL
codesign --force --sign - "$APP.tmp" >/dev/null 2>&1 || true
[[ -d "$APP" ]] && mv "$APP" "$HOME/.Trash/Pond-old-$(date +%s).app"
mv "$APP.tmp" "$APP"
/System/Library/Frameworks/CoreServices.framework/Frameworks/LaunchServices.framework/Support/lsregister -f "$APP"
echo "built $APP"
