# Pond Now: an iPhone widget for your frogs

One glance answers two questions: **what do I do now**, and **what's next on the clock**.

- Left: your next open frog, big, with the other open frogs one line each. Done frogs turn into blooms in the header.
- Right: today's date and your next 2 events.
- All frogs done: "Pond is clear" and this week's day pads.

It only reads your Pond files. It never writes, so Pond on your Mac stays the one place you change things.

The widget is ready-made in [`widget/`](../widget): `widget.js` (the code) and `widget.json` (its settings). You only fill in a few setup values. Claude does that with you.

## What you need

- Pond, installed and used for a few days.
- Your Pond `data/` folder in Google Drive.
- The Claude app on your iPhone, with the Google Drive connector on.

## Set it up

In your `pond-focus` folder, open Claude Code and say: **"Set up the Pond Now widget."** Claude follows the steps below and asks you only what it can't find out.

### 1. Data in Drive

The widget reads Drive, not your Mac. Keep your `pond-focus` folder inside Google Drive for desktop, so every change syncs up.

Check: on drive.google.com, `pond-focus/data/days/` has a file for today (like `2026-12-19.md`) once you've run `/pond start`.

Drive sync can lag or stall with no error. If the widget looks old, check the files in Drive first.

### 2. Find your folder IDs

The widget needs the IDs of three folders in `data/`: `days`, `weeks` and `tasks`.

If Claude has a Google Drive connector, it finds them itself. If not, for each folder:
1. Open it on drive.google.com.
2. The address ends in `/folders/` and a long code.
3. That code is the folder ID.

```
https://drive.google.com/drive/folders/1AbCdEfGhIjKlMnOpQrStUvWxYz012345
                                       └───────── folder ID ─────────┘
```

### 3. Your choices

Claude asks these, then writes them into the setup block at the top of `widget.js`:

| Setting | Question | Options |
|---|---|---|
| `WEEK_START` | Your work week? | Sunday to Thursday / Monday to Friday |
| `PLAN_AT` | When is your day usually planned? | 09:00, or your time |
| `CALENDAR` | What should a tap on an event or the date open? | Google Calendar / Nothing (it opens Claude) |

The widget's events come from the `## Calendar` section that `/pond start` writes each morning, from any calendar connector you have. A widget can use only one connector, so it can't read your live calendar.

### 4. Install

Claude publishes the widget from `widget/widget.js` and `widget/widget.json` with its iPhone widget skill, then gives you a link. Open it on your iPhone in the Claude app and add the widget to your Home Screen. Medium is the size it was designed for.

### 5. Check it

- It shows today's frogs in Pond's order.
- Tick a frog done in Pond. Within about 30 minutes its pad blooms.
- "Pond folders not found": a folder ID is wrong or a folder moved. Redo step 2.
- "Pond not loaded": Drive didn't answer. It tries again on the next refresh.

## For Claude: setup notes

- Ask the three choices in one picker. Don't ask for folder IDs you can find with a Drive connector (search for the `days`, `weeks` and `tasks` folders under `pond-focus/data`).
- Edit only the setup block in `widget.js`. Leave the rest of the code and the look as they are.
- `CALENDAR = "none"`: remove `calendar.google.com` and `www.google.com` from `hosts` in `widget.json`.
- Install with the iPhone widget skill as a new widget. Don't commit the filled-in `widget.js`: the folder IDs are the user's. Keep it outside the repo or restore the template after publishing.
- The amber "Waiting" line is optional. It shows only when the day file has a `## Waiting` section with lines `- who · what · today`. Pond doesn't write one by default.
