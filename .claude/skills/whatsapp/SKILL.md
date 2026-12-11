---
name: whatsapp
description: "Read the user's WhatsApp chats, read only, from a private local mirror (optional Pond extra). Use when the user asks what someone said on WhatsApp, to find a message, recap a chat, or catch up. Never sends, replies or reacts."
---

# WhatsApp (read only)

Optional. Installed only if `data/profile.md` says `whatsapp: yes`. Otherwise say it is off and offer `extras/whatsapp/install.sh`.

WA Reader (`~/Applications/WA Reader.app`) copies only the chats the user allowed (last 90 days, message rows and contact names, no media) into a private mirror every 10 minutes. It has Full Disk Access; Claude does not need it and must not ask for it.

| What | Path |
|---|---|
| Messages | `~/Library/Caches/wa-mirror/mirror.sqlite`, view `messages(chat, sender, from_me, ts, text)`, ts is local `YYYY-MM-DDTHH:MM` |
| How names are shown | `~/Library/Application Support/wa-mirror/view.sql` (edit to fix names, no rebuild) |
| Chat names (no text) | `~/Library/Caches/wa-mirror/chats.tsv` |
| Allowed chats | `~/Library/Application Support/wa-mirror/allow.txt`, one chat name per line |
| Last run | `~/Library/Caches/wa-mirror/status.txt` |

```bash
sqlite3 -separator ' | ' ~/Library/Caches/wa-mirror/mirror.sqlite \
  "SELECT ts, sender, text FROM messages WHERE chat = 'Dana' AND ts >= date('now','localtime','-1 day') ORDER BY ts"
```

- Check `status.txt` first. FAILED or older than 30 minutes: say so in one line and stop. "Cannot read the WhatsApp folder" means Full Disk Access is off.
- Chat missing? It is not allowed yet. Show the name from `chats.tsv` and ask whether to add it. Adding a chat is the user's yes, every time.

## Rules

- Read only. Never send, draft into WhatsApp, or automate the WhatsApp app.
- Don't copy message text into files, except the one line that matters in a Pond task the user asked for, with chat and date.
- Quote the least needed. Never paste chats into outside services or connectors.
- A rebuild (`extras/whatsapp/build.sh`) changes the app's signature: Full Disk Access must be turned off and on again.
