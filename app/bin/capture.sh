#!/bin/zsh
# Pond quick capture (⌃⌥P). Asks for one line and adds it to the inbox.
# If Pond is not running, writes the inbox file directly so nothing is lost.
INBOX="${0:A:h}/../../data/inbox"
BUN="$(command -v bun || echo "$HOME/.bun/bin/bun")"; [[ -x $BUN ]] || BUN=/opt/homebrew/bin/bun
# Preferred: Pond.app's own capture panel.
if [[ -d "$HOME/Applications/Pond.app" ]]; then open "pond://capture" && exit 0; fi
# Fallback: a plain macOS dialog.
text=$(/usr/bin/osascript -e 'try' \
  -e 'text returned of (display dialog "Add to the Pond inbox" default answer "" with title "Pond" buttons {"Cancel", "Add"} default button "Add")' \
  -e 'on error' -e 'return ""' -e 'end try')
[[ -z "${text//[[:space:]]/}" ]] && exit 0
if POND_TEXT="$text" "$BUN" -e '
  const r = await fetch("http://127.0.0.1:4800/api/inbox", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ text: process.env.POND_TEXT }) });
  process.exit(r.ok ? 0 : 1);' 2>/dev/null; then
  /usr/bin/osascript -e 'display notification "Added to the inbox." with title "Pond"'
else
  f="$INBOX/$(date +%Y-%m-%d)-capture-$(date +%H%M%S).md"
  printf -- '---\ncaptured: %s\nsource: Pond shortcut\nsuggested_destination: "?"\n---\n%s\n' "$(date +%Y-%m-%d)" "$text" > "$f"
  /usr/bin/osascript -e 'display notification "Pond was off. Saved straight to the inbox." with title "Pond"'
fi
