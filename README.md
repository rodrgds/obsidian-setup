<img src="assets/brand/tasks-and-goals.svg" width="72" height="72" alt="">

# Obsidian Setup

[![Obsidian 1.14+](https://shieldcn.dev/badge/Obsidian-1.14.0%2B-7C3AED.svg?logo=obsidian)](https://obsidian.md)
[![Version 1.2.0](https://shieldcn.dev/badge/Version-1.2.0-202020.svg?variant=secondary)](manifest.json)
[![MIT license](https://shieldcn.dev/badge/License-MIT-222222.svg?variant=outline)](LICENSE)

My Obsidian setup in one plugin. I use it to find notes, plan the next few days, keep an eye on quarterly goals and write for [rgo.pt](https://rgo.pt).

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="assets/screenshots/upcoming-dark.png">
  <img src="assets/screenshots/upcoming-light.png" alt="The sidebar calendar below pinned notes, with calendar events and tasks grouped by day in Upcoming">
</picture>

## How I use it

- **Navigation** keeps shortcuts and folders above a two-week calendar. Dots mark daily notes. Tap the month to expand it or the quarter to open its goals.
- **[Daily notes](docs/markdown-storage.md)** hold the actual checkboxes. Type `[[` to link a note. In task inputs, `#` suggests projects and `@` suggests labels. Labels become tags in your notes.
- **Upcoming** puts tasks, read-only [calendar events](docs/calendar-subscriptions.md) and optional Radar alerts together. Type `Climb every mon, wed, fri #Personal @gym`. On [mobile](docs/mobile.md), drag the task button onto a day or hold a task to move it.
- **Projects** can show public GitHub issues alongside private tasks. New issues open as drafts on GitHub for review. Private tasks stay in the vault.
- **Website** adds previews, media tools, checks and publishing snapshots for my [site workflow](docs/setup.md#website).
- **Theme** bundles Minimal, Flexoki, Geist Serif and a little motion. Both the theme and animations can be switched off.

## Installation

1. [Download the repo](https://github.com/rodrgds/obsidian-setup/archive/refs/heads/main.zip) and unzip it.
2. Copy [main.js](main.js), [styles.css](styles.css) and [manifest.json](manifest.json) into `.obsidian/plugins/belki-today/` in your vault.
3. Restart Obsidian and enable **Obsidian Setup** under **Settings → Community plugins**. Choose **Open Tasks & Goals** in a new tab.

The original plugin ID keeps shortcuts and settings working. Coming from the standalone plugins? [Migrate your settings](docs/setup.md#migration) before enabling Setup. I use LiveSync separately.

## Credits

- **Tasks** build on [belki](https://github.com/aribuga/obsidian-belki-tasks) by [Yasin Aribuga](https://github.com/aribuga).
- **Navigation** adapts [Sectioned Sidebar](https://github.com/blank247d/sectioned-sidebar) by [blank247d](https://github.com/blank247d).
- **Appearance** pairs [Minimal](https://github.com/kepano/obsidian-minimal) and [Flexoki](https://stephango.com/flexoki) by Steph Ango with [Geist Serif](https://vercel.com/blog/introducing-geist-serif) by Evil Rabbit, Andrés Briganti and Mark Davis.

[Setup guide](docs/setup.md) · [Recurring tasks](docs/recurring-tasks.md) · [Mobile](docs/mobile.md) · [Development and licenses](docs/setup.md#development)
