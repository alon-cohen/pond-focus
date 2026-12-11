# Pond app

Bun + React, local only on 127.0.0.1. Reads and writes `../data` (inbox in `../data/inbox`).

    bun install
    bun run start   # http://127.0.0.1:4800
    bun test        # data layer tests, on a copy of fixtures/
    bun run demo    # starter data plus 10 weeks of history in ~/Library/Caches/pond-demo, on :4801

Env: `POND_DATA`, `POND_INBOX`, `POND_PORT`, `POND_NOW` (pins the clock).

Mac extras: `mac/install.sh login capture app` (LaunchAgent `com.pond`, the Pond Inbox Quick Action, `~/Applications/Pond.app`).
Restart after code changes: `launchctl kickstart -k gui/$(id -u)/com.pond`. Log: `~/Library/Logs/pond.log`.
