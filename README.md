# Pond

<img src="docs/hero.jpg" alt="Pond: today's frogs, this week's Rocks and the calendar, in light and dark">

A calm focus app for your whole life (work, home, money) that Claude fills for you.
Each day you get **up to 3 frogs**: the things that make today a win, each with its next step already prepared.

Stored on your Mac. Your tasks are plain Markdown files there, and the app talks to no server.
Claude reads them when you ask it to, so that part goes through Anthropic like any Claude chat. With the WhatsApp extra, so do the chats you allow.

## Install

You need a Mac and [Claude Code](https://claude.com/claude-code).

```bash
git clone https://github.com/alon-cohen/pond-focus.git && cd pond-focus && claude
```

Say hi. Claude installs everything, asks a few quick questions and opens Pond at http://127.0.0.1:4800.

## How it works

| Layer | What | Who picks |
|---|---|---|
| Inbox | Anything you captured, not sorted yet | You: ⌃⌥P from any app, ⌘K in Pond, or just tell Claude |
| Tasks | Every open task, each in one area (Work, Life, Finance...) | Claude sorts the inbox into them |
| Rocks | 3 to 5 short outcomes for this week. Tick one when it's done | You, with Claude, in `/pond weekly` |
| Frogs | Up to 3 for today, mostly serving the Rocks | You, with Claude, in `/pond start` |

<img src="docs/all.jpg" alt="The All page: tasks grouped by area, with the frog days grid">

## Frog days: a streak that forgives

A day counts when at least one frog is done. Not all three. One.

<img src="docs/frog-row.png" width="360" alt="This week's frog row: a lily on each day with a frog done, and the streak under it">

The row at the top of Today shows this week. Each day with a frog done gets a lily. Under it, your streak: frog days in a row.
Closing a frog gets a small burst of petals. The first frog of the day wins the day, and the last one rains petals over the screen.
On the All page, **Frog days** shows the last weeks, GitHub style: one frog makes a day count, more frogs make it deeper green.

<img src="docs/grid-card.png" width="420" alt="The frog days grid">

Days off and time away stay grey. They never break the chain, and Pond never nags you about a missed day. The point is to come back tomorrow, not to feel bad about yesterday.

## The All page sorts itself

Each area shows three bands, so you rarely need to drag:
- **Soon**: due in the next 7 days, or late. Sorted by date.
- **Undated**: your own drag order. New tasks land on top with a green dot until you place them.
- **Later**: due after that. Sorted by date, and each task moves up to Soon by itself as its day comes close.

Drag a dated task and it stays where you put it (📌). Give it a new date and it goes back to its automatic spot.
Done tasks fold into one small "✓ done" line per area.
Links in tasks, notes and Rocks are clickable: web links open in your browser, `file://` links open the document on your Mac.

## Capture anything, from anywhere

Press **⌃⌥P** in any app: a small box pops up, type one line, Enter. It lands in Pond's inbox. "call Dana tom" even gets tomorrow's date.
Inside Pond it's **⌘K**. Both are set up for you at install.

### Type the date, skip the date picker

Write the date the way you'd say it, anywhere in a title: when capturing, in the inbox, or when you edit a task. Pond spots it, highlights it and turns it into a due date.

<img src="docs/typed-date-capture.png" width="480" alt="Typing 'Call Dana about the Q1 plan tom' highlights 'tom' and shows a Tomorrow chip">

It stays with the item, so `/pond dump` keeps the date when it makes the task:

<img src="docs/typed-date-inbox.png" width="560" alt="The inbox shows the item with a Tomorrow chip">

Words it knows: `tod` `tom` · `mon` to `sun` · `next week` `weekend` `end of week` · `end of month` `next month` · `in 3 days` `in 2 weeks` · `25 dec` `dec 25` · `in january`.
Meant the word, not a date? Click the highlight to keep it as text. The × on the chip removes the date.

## Find any task

Press **⌘F**. Type a few words: Pond searches every task, open or done, including the notes and the prepared drafts. Enter opens it.

<img src="docs/search.png" width="560" alt="Search: typing 'dana' finds 'Send the Q1 plan draft to Dana'">

## Two ways to use it

**Chat first.** Talk to Claude. "Remind me to call Dana tomorrow", "I finished the deck", a full brain dump. Claude puts it in Pond, and Pond shows the plan.

**App first.** Live in Pond. Capture with ⌃⌥P from any app on your Mac (or ⌘K inside Pond), tick frogs, drag tasks. Run `/pond dump` at the end of the day to empty your head and the inbox.

Most people end up doing both.

## The three commands

- `/pond start`: every morning, under 5 minutes. Picks your frogs, prepares each one (a draft, the steps), and warns you about anything that may slip.
- `/pond dump`: a brain dump. After a meeting, at the end of the day, whenever your head is full: type or dictate everything, messy and unsorted. Claude turns it into tasks in the right areas, catches promises and deadlines, and sorts whatever waits in the inbox too.
- `/pond weekly`: once a week. Keep or drop old tasks, pick this week's Rocks.

Pond starts with sample tasks. Today's 3 frogs are a short tutorial. Drop the samples in your first `/pond weekly`.

## Extras (asked at install)

- Run Pond at login, ⌃⌥P capture from any app, Pond in the Dock: `app/mac/install.sh`
- WhatsApp reader (read only): offers tasks from what people ask you. `extras/whatsapp/install.sh`
- Calendar: if Claude has a calendar connector, `/pond start` uses it.
- iPhone widget: today's frogs and your next events on your Home Screen. Needs your data in Google Drive. [Set it up](docs/widget.md)
