# Installing Pond (for Claude)

Claude runs this, start to end, the first time Pond is opened. The user should feel almost nothing: few words, few questions, pickers instead of typing.

**Style:** one short line before each step at most. Ask with the AskUserQuestion picker (several questions in one call). Never a wall of text. Never ask what you can find out yourself. If a step fails, fix it or skip it and say so in one line at the end.

## 1. Get it running (no questions)

1. `bun --version`. Missing: one picker, "Pond needs Bun (a small JavaScript runtime). Install it?" On yes: `curl -fsSL https://bun.sh/install | bash`, then use `~/.bun/bin/bun`.
2. In `app/`: `bun install`, then `bun test` (quiet: only report failures).
3. `bun app/bin/starter.ts`: writes `data/` with starter areas, Rocks, tutorial and sample tasks.
4. Start Pond in the background (`cd app && bun run start`) and open http://127.0.0.1:4800. Say: "Pond is open. Have a look while I ask a few quick things."

## 2. Four quick things (one picker call, 4 questions)

- **Areas** (multi-select): Work, Life, Finance, Health, all ticked as the recommendation. "Other" adds their own.
- **Work week**: Sunday to Thursday / Monday to Friday.
- **Best focus time**: Morning / Afternoon / Evening / Late night.
- **How you'll use it**: Chat first (talk to Claude, Pond shows the plan) / App first (Pond, Claude sorts once a day) / Both.

## 3. What you already have (one picker call, 3 questions)

- **Tasks somewhere else?** (multi-select): None / Todoist / Apple Reminders / Notion or a doc. "Other" for the rest.
- **A folder or repo about your life or work I should read for context?** No / Yes (they type the path in "Other").
- **Extras** (multi-select, Mac only): Run Pond at login (recommended) / ⌃⌥P capture from any app (recommended) / Pond in the Dock / WhatsApp reader.

## 4. Do it (no questions unless needed)

**Areas.** Unticked areas: set `status: archived` in `data/areas.md` and drop their sample tasks. Added areas: new rows, pick an emoji and a colour that means something (money green, health red, a company in its brand colour).

**Migration**, for each task app picked:
- Use a connector if one is there (for example a Todoist connector). Else ask in one line for an export or a paste (Reminders: offer to read them with `osascript`).
- Read only open tasks. Map each to an area, keep due dates and notes, `source: <app>`. Titles as outcomes when it is a small fix.
- One picker: "Found N open tasks (X work, Y life...). Import?" Import all / Only ones with a date / Let me pick / Skip. "Let me pick" is a multi-select picker in batches.
- Never change or delete anything in the old app.

**Context folder:** read it (README, CLAUDE.md, top-level notes; not every file). Write 3 to 8 plain lines in `data/profile.md` under `## Context`: what they are working on, who matters, what is in flight. No private numbers. If it shows open loops, offer up to 5 as tasks in one multi-select picker.

**Extras:** `app/mac/install.sh login capture app` with the ones picked (login also replaces the background server from step 1). WhatsApp: `extras/whatsapp/install.sh`, then give its 2 manual steps in 2 lines. Shortcut: the script sets ⌃⌥P itself. Say "Try ⌃⌥P now, from any app." If it does nothing, the user may need to log out and in once.

**Profile:** write `data/profile.md`:
```markdown
# Profile
name: (from `git config user.name` or the Mac account; never ask)
work days: Sunday to Thursday
deep work: 21:00-00:00
calendar: (a calendar connector if one is connected, else none)
whatsapp: yes | no
style: chat first | app first | both
other tools: Todoist (imported 2026-12-11)
context: ~/path/to/folder

## Context
(3 to 8 lines, or empty)
```

## 5. Finish (one short message)

```
Pond is ready: http://127.0.0.1:4800
Start with today's 3 frogs. They teach you the app.
Every morning: /pond start · Brain dump: /pond dump · Once a week: /pond weekly
```
Then one line on their usage style from step 2: chat first ("tell me anything, I'll put it in Pond") or app first ("capture with ⌃⌥P from anywhere or ⌘K in Pond, empty your head with /pond dump at the end of the day").
