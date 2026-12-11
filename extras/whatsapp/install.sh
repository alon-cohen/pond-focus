#!/bin/zsh
# Optional: WA Reader, a read-only mirror of the WhatsApp chats you allow. macOS + the WhatsApp desktop app.
# Builds ~/Applications/WA Reader.app, runs it every 10 minutes, then needs two steps by hand (printed at the end).
set -e
D="${0:A:h}"
"$D/build.sh"
mkdir -p "$HOME/Library/Application Support/wa-mirror" "$HOME/Library/LaunchAgents" "$HOME/Library/Logs"
cp "$D/view.sql" "$HOME/Library/Application Support/wa-mirror/view.sql"
dst="$HOME/Library/LaunchAgents/com.pond.wareader.plist"
sed "s#__HOME__#$HOME#g" "$D/com.pond.wareader.plist" > "$dst"
launchctl bootout "gui/$(id -u)/com.pond.wareader" 2>/dev/null || true
launchctl bootstrap "gui/$(id -u)" "$dst"
open "x-apple.systempreferences:com.apple.preference.security?Privacy_AllFiles"
cat <<MSG
WA Reader is built. Two steps by hand:
1. Full Disk Access (the window just opened): + , add ~/Applications/WA Reader.app, turn it on.
2. Pick chats: names appear in ~/Library/Caches/wa-mirror/chats.tsv within 10 minutes.
   Put the ones to read, one per line, in ~/Library/Application Support/wa-mirror/allow.txt (or ask Claude to).
MSG
