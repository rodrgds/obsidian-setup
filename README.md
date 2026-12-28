<img src="assets/brand/tasks-and-goals.svg" width="72" height="72" alt="">

# Obsidian Setup

[![Obsidian 1.14+](https://shieldcn.dev/badge/Obsidian-1.14.0%2B-7C3AED.svg?logo=obsidian)](https://obsidian.md)
[![Version 1.3.0](https://shieldcn.dev/badge/Version-1.3.0-202020.svg?variant=secondary)](manifest.json)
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
- **[Sync](docs/setup.md#sync)** keeps my vault and plugin files on my devices through CouchDB on my NAS. It’s optional.
- **Theme** bundles Minimal, Flexoki, Geist Serif and a little motion. Both the theme and animations can be switched off.

<details>
<summary>Inside the test vault · tasks, daily notes and goals</summary>

### From a quick idea to a daily note

I type a date and a project in the task name. When I open the day, the task is a Markdown checkbox I can edit there too.

<p>
  <img src="assets/screenshots/quick-add.png" width="57%" alt="Quick add picks up tomorrow and the Studio project from the task name">
  <img src="assets/screenshots/daily-note.png" width="40%" alt="Daily note with task checkboxes, a link to Winter walks and tags">
</p>

### Task details

I can give the task a deadline, break it into steps and attach files. Enter saves a title edit.

![Editing a photo selection task with two subtasks, a project, priority and a label](assets/screenshots/task-detail.png)

### Projects and quarterly goals

<p>
  <img src="assets/screenshots/projects-overview.png" width="50%" alt="Tasks grouped by project with dates and labels">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="assets/screenshots/goals-dark.png">
    <img src="assets/screenshots/goals-light.png" width="47%" alt="Two of four quarterly goals checked off, with controls to change quarter or open the note">
  </picture>
</p>

</details>

<details>
<summary>Writing for the website · live preview</summary>

I write on the left and check the page on the right. This sample post uses the same renderer as my site.

![A draft called Low tide in Obsidian beside its rendered website preview](assets/screenshots/site-preview.png)

</details>

## Installation

1. [Download the repo](https://github.com/rodrgds/obsidian-setup/archive/refs/heads/main.zip) and unzip it.
2. Copy [main.js](main.js), [styles.css](styles.css) and [manifest.json](manifest.json) into `.obsidian/plugins/belki-today/` in your vault.
3. Restart Obsidian and enable **Obsidian Setup** under **Settings → Community plugins**. Choose **Open Tasks & Goals** in a new tab.

The original plugin ID keeps shortcuts and settings working. Coming from the standalone plugins? [Migrate your settings](docs/setup.md#migration) before enabling Setup.

## Credits

- **Tasks** build on [belki](https://github.com/aribuga/obsidian-belki-tasks) by [Yasin Aribuga](https://github.com/aribuga).
- **Navigation** adapts [Sectioned Sidebar](https://github.com/blank247d/sectioned-sidebar) by [blank247d](https://github.com/blank247d).
- **Sync** bundles [Self-hosted LiveSync](https://github.com/vrtmrz/obsidian-livesync) by [vrtmrz](https://github.com/vrtmrz).
- **Appearance** pairs [Minimal](https://github.com/kepano/obsidian-minimal) and [Flexoki](https://stephango.com/flexoki) by Steph Ango with [Geist Serif](https://vercel.com/blog/introducing-geist-serif) by Evil Rabbit, Andrés Briganti and Mark Davis.

[Setup guide](docs/setup.md) · [Recurring tasks](docs/recurring-tasks.md) · [Mobile](docs/mobile.md) · [Development and licenses](docs/setup.md#development)
