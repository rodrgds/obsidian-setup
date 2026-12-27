<img src="assets/brand/tasks-and-goals.svg" width="84" height="84" alt="">

# Tasks & Goals

[![Obsidian 1.6.6+](https://shieldcn.dev/badge/Obsidian-1.6.6%2B-7C3AED.svg?logo=obsidian)](https://obsidian.md)
[![Version 0.9.3](https://shieldcn.dev/badge/Version-0.9.3-202020.svg?variant=secondary)](manifest.json)
[![MIT license](https://shieldcn.dev/badge/License-MIT-222222.svg?variant=outline)](LICENSE)

Plan your day and track quarterly goals in Obsidian. Your tasks and goals live in Markdown, right in your vault.

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="assets/screenshots/upcoming-dark.png">
  <img src="assets/screenshots/upcoming-light.png" alt="Upcoming in Obsidian, with two calendar events, tasks grouped by day, and two of three quarterly goals complete">
</picture>

## Installation

1. [Download the plugin](https://github.com/rodrgds/obsidian-tasks-and-goals/archive/refs/heads/main.zip) and unzip it.
2. Copy [main.js](main.js), [manifest.json](manifest.json) and [styles.css](styles.css) into `.obsidian/plugins/belki-today/` inside your vault.
3. Restart Obsidian and enable **Tasks & Goals** in **Settings → Community plugins**. Choose **Open Tasks & Goals** on a new tab or run **Tasks & Goals: Open** from the command palette.

Already using this fork? Keep the existing `belki-today` folder and replace only those three files. The plugin ID stays the same to preserve your settings and shortcuts. Disable the original belki plugin before enabling this fork because they share a task format and view type.

## Using the planner

- **Upcoming** puts overdue tasks, today and future dates in one list. Calendar events appear above each day's tasks.
- **Quick Add** understands dates in English and Portuguese. Try `Call Ana tomorrow` or `Comprar pão daqui a 3 dias`. Add a label with `#home` or choose a project with `//"Photo journal"`.
- **Drag to plan.** Drop a task between two others to reorder it, or onto a day to reschedule. A strip with the next seven dates appears as you drag.
- **On mobile**, hold a task briefly, then drag to move it or release in place for the menu. On desktop, right-click or press Shift+F10.
- **Recurring tasks** can follow a fixed schedule or repeat from the day you finish. Each completion counts in Activity.

## Quarterly goals

Tap the progress button at the top right of **Upcoming**. Add goals, check them off or use the arrows to look ahead. Each quarter has its own note, such as `quarters/2026-Q4.md`. Checking a box in either place updates the other.

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="assets/screenshots/goals-dark.png">
  <img width="564" src="assets/screenshots/goals-light.png" alt="Quarterly goals with two finished goals and one still open">
</picture>

## Optional integrations

**Calendar.** Add a [read-only iCal subscription](docs/calendar-subscriptions.md) or [publish a shared Google Calendar snapshot](scripts/calendar/README.md) from one machine. The snapshot lets other devices read events offline without storing Google credentials. Direct feed URLs can contain secrets. Protect your plugin settings if you sync them.

**GitHub.** In **Settings → Tasks & Goals → GitHub issues**, enter a project and a public repository as `owner/repo`. See open issues from all authors, filter by title, number, label or author, and open an issue to edit or close it on GitHub. The list refreshes about every five minutes while visible. Each device caches the last successful refresh.

**Add private task** saves to the vault. **New GitHub issue** starts a blank draft. **Review on GitHub** sends that draft to your browser in a URL, which may appear in browser history. You decide whether to publish it on GitHub. The plugin never uploads private tasks.

**Radar.** Configure a feed in settings to show alerts in Upcoming. Radar reads a JSON array or an object with `generatedAt` and `items`. Each item has a title and can include an ID, severity, detail, URL and timestamp. The URL and optional bearer token stay on the device. Radar requires Obsidian 1.8.7 or later.

**Paper Planner.** To reuse a `.planner` shortcut, disable Paper Planner and set `settings.plannerShortcut` to `true` in the plugin’s `data.json` while Obsidian is closed. Existing daily notes and rules stay untouched.

## Storage and sync

Tasks live in monthly files under `_belki_files/Data/` by default. Attachments live in `_belki_files/Attachments/`. You can change the data folder in settings or exclude it from Obsidian search. Sync your vault to share tasks and goals. To share the plugin itself, include its hidden plugin folder and enabled-plugin list in your sync settings.

No account is required for local tasks. The plugin has no telemetry.

[Getting started](docs/getting-started.md) · [Markdown format](docs/markdown-storage.md) · [All guides](docs/README.md)

## Development

Run `pnpm install`, then `pnpm test` and `pnpm run build`. Use `pnpm run dev` to rebuild JavaScript as you edit.

Tasks & Goals is a fork of [belki](https://github.com/aribuga/obsidian-belki-tasks) by Yasin Aribuga. Released under the [MIT license](LICENSE).
