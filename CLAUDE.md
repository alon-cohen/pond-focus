# Pond

Pond is a local focus app for your whole life. You (Claude) are its agent: the `/pond` skill runs the rituals, and the app shows the result.

**First session:** if `data/profile.md` does not exist, Pond is not installed. Before anything else, follow `INSTALL.md` end to end.

After that:
- `data/profile.md` says who the user is and how they work. Follow it.
- Every task lives in `data/tasks/`. Anything the user wants to remember or do goes there, through the `/pond` skill.
- Talk short and plain. Lead with the answer. One question at a time, as a picker when you can.
- Messages to other people: draft only. The user sends.
- App code is in `app/` (Bun + React, `bun test`). `data/` is the user's and is never committed.
