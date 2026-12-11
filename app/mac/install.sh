#!/bin/zsh
# Mac extras for Pond. Usage: mac/install.sh [login] [capture] [app]
#   login    run Pond at login (LaunchAgent com.pond), so it is always on http://127.0.0.1:4800
#   capture  the "Pond Inbox" Quick Action, for a global shortcut like ⌃⌥P
#   app      Pond.app in ~/Applications (a Dock icon, needs Xcode command line tools)
set -e
MAC="${0:A:h}"; APP="${MAC:h}"
BUN="$(command -v bun || echo "$HOME/.bun/bin/bun")"
for what in "$@"; do case $what in
  login)
    dst="$HOME/Library/LaunchAgents/com.pond.plist"
    mkdir -p "${dst:h}" "$HOME/Library/Logs"
    sed -e "s#__BUN__#$BUN#" -e "s#__BUN_DIR__#${BUN:h}#" -e "s#__POND_APP__#$APP#" -e "s#__HOME__#$HOME#g" "$MAC/com.pond.plist" > "$dst"
    launchctl bootout "gui/$(id -u)/com.pond" 2>/dev/null || true
    launchctl bootstrap "gui/$(id -u)" "$dst"
    echo "Pond runs at login: http://127.0.0.1:4800" ;;
  capture)
    dst="$HOME/Library/Services/Pond Inbox.workflow"
    rm -rf "$dst"; cp -R "$MAC/Pond Inbox.workflow" "$dst"
    sed -i '' "s#__POND_APP__#$APP#" "$dst/Contents/document.wflow"
    chmod +x "$APP/bin/capture.sh"
    echo "Quick Action installed. Give it a key in System Settings > Keyboard > Keyboard Shortcuts > Services > General > Pond Inbox." ;;
  app)
    "$MAC/build-app.sh" ;;
  *) echo "unknown: $what (use login, capture, app)"; exit 1 ;;
esac; done
