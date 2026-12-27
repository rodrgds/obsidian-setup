<p align="center">
  <img src="assets/brand/belki-logo.png" width="96" alt="belki logo">
</p>

<h1 align="center">TaskNib</h1>

<p align="center">
  A calm Todoist-like task manager for Obsidian.<br>
  Tasks stay inside your vault as local Markdown files.
</p>

<p align="center">
  <a href="https://github.com/aribuga/obsidian-belki-tasks">Original belki</a>
  ·
  <a href="https://github.com/rodrgds/obsidian-belki-tasks#installation">Install this fork</a>
  ·
  <a href="docs/README.md">Docs</a>
</p>

---

TaskNib is a fork of [belki](https://github.com/aribuga/obsidian-belki-tasks) by Yasin Aribuga. Choose **Open TaskNib** on a new tab to see **Upcoming**, with overdue tasks, today and future dates in one list.

- On desktop, right-click a task or press Shift+F10 for actions. Drag by the title to move it. On mobile, hold a task for 300 ms, then drag to move it or release in place for actions. Drop it above or below another task to set the order, or on a day to reschedule. A strip with the next seven dates appears while dragging, including empty days.
- End a title with a date like `Call Ana tomorrow` or `Comprar pão daqui a 3 dias`. Check the suggested date before saving. Click the due date on a task to reschedule it. Type a date like `next Friday` or `amanhã` in the date picker.
- Add `#home` or `//"House projects"` in the title. Remove a label with its ×, or open Labels to pick several. Press Tab to accept a suggestion.
- **GitHub issues** can appear alongside private tasks in one project. In Settings → TaskNib → GitHub issues, enter a project name and a public repository as `owner/repo`. Open **Projects** to see open issues from all authors, filter by title, number, author or label, and open an issue on GitHub. TaskNib checks for updates about every five minutes while visible. Each device caches the last successful list. No GitHub token is required.
- **Add private task** saves to the vault. **New GitHub issue** starts a separate, blank draft. **Review on GitHub** opens the draft in your browser, where you can edit it and submit it publicly. Draft text is sent in the URL and may appear in browser history. TaskNib never copies private tasks to GitHub. Edit or close public issues directly on GitHub.
- **Calendar** shows read-only events in small rows above tasks. Tap a synced event to see the full title and source. [Run calendar sync on one machine](scripts/calendar/README.md) to share the schedule through your vault.
- **Quarterly goals** shows progress from the Markdown checkboxes in `quarters/YYYY-QN.md`, for example `quarters/2027-Q1.md`. Tap to switch quarters, add or check off goals, or open the note. Looking ahead never creates an empty note.
- **Radar** appears once you configure a feed in Settings → TaskNib. It accepts a JSON array or an object with `generatedAt` and `items`. Each item has a title and can include an ID (`id`), severity (`info`, `warning`, `critical`), detail, URL (`url`) and `since` timestamp. The feed refreshes every five minutes while visible. You can snooze items until tomorrow. Feed settings including the optional bearer token stay in local Obsidian storage on each device. Use HTTPS or a literal Tailscale IP on a connected tailnet. Radar requires Obsidian 1.8.7 or later.
- **Repeat rules** live with each task. Scheduled repeats skip missed dates and keep their original cadence. Completion-based repeats count from the day you finish. Activity includes individual completions.

The screenshots and linked guides below refer to upstream belki. Use the installation steps on this page for the fork.

---

## Screenshots

<p align="center">
  <img src="assets/screenshots/today.png" alt="belki Today view" width="49%">
  <img src="assets/screenshots/upcoming.png" alt="belki Upcoming view with read-only calendar events" width="49%">
</p>

<p align="center">
  <img src="assets/screenshots/task-detail.png" alt="belki task detail with project, date, priority, labels, sub-tasks, and attachments" width="72%">
</p>

<p align="center">
  <img src="assets/screenshots/project-view.png" alt="belki Project view" width="49%">
  <img src="assets/screenshots/projects-overview.png" alt="belki Projects overview" width="49%">
</p>

<p align="center">
  <img src="assets/screenshots/filters-labels.png" alt="belki Filters and Labels view" width="49%">
  <img src="assets/screenshots/activity.png" alt="belki Activity view with completion heatmap" width="49%">
</p>

<p align="center">
  <img src="assets/screenshots/completed.png" alt="belki Completed view" width="49%">
  <img src="assets/screenshots/upcoming-compact.png" alt="belki compact sidebar Upcoming view" width="49%">
</p>

---

## Features

### Views

- **Inbox** — tasks without a project.
- **Upcoming** includes overdue, current and future tasks grouped by date, plus optional calendar-only dates.
- **Projects** — all projects or one focused project.
- **Filters & Labels** — browse by priority, date, label, or saved smart filters.
- **Activity** — completed-task stats and a 26-week activity heatmap.
- **Completed** — completed tasks grouped by completion date.
- **Search** — quick overlay search across task title, description, project, and labels.
- **Daily Notes** — show completed tasks for a daily note in a TaskNib panel or `belki-completed` code block, with optional auto-insert.

### Task Management

- Add tasks from the board, the desktop floating composer, the mobile full-screen composer, or the command palette with `TaskNib: Quick Add Task`.
- Use the default `Cmd/Ctrl + Shift + A` shortcut for Quick Add. In an active desktop TaskNib view it opens the contextual composer; outside TaskNib and on mobile it opens the global Quick Add modal.
- The desktop sidebar Add Task button shows the current Obsidian shortcut assignment when one exists.
- Edit title, description, project, priority, due date, deadline, labels, repeat rule, and attachments.
- Complete, uncomplete, reschedule, move, duplicate, and delete tasks.
- Reschedule visible overdue tasks in bulk from the Overdue section.
- Deletion asks for confirmation, including a parent-task warning when direct sub-tasks are involved.
- Use `#label` and `//project` in the title field while adding a task.
- Use wikilinks such as `[[Project brief]]` in task titles and descriptions.
- Sort by Smart, Due date, Priority, Deadline, Created date, Project, or Alphabetical.

### Sub-tasks

- Add sub-tasks from the parent task detail view.
- Parent task rows show a sub-task completion counter.
- Click the counter to expand an inline sub-task preview in the main task list.
- Complete sub-tasks directly from the preview.
- Reorder sub-tasks in the task detail view on desktop.
- Sub-tasks stay hidden from top-level views to avoid duplication.

### Recurring Tasks

- Daily, weekly, monthly, yearly, and custom repeat rules.
- Calendar-based or completion-based repeats.
- Weekly repeats can target multiple weekdays.
- Recurring tasks advance to the next occurrence when completed.
- Use **Complete permanently** to finish a recurring task.

### Projects, Labels, and Priority

- Create, rename, archive, delete, and color projects.
- Choose a project color while creating a project, or use Auto.
- Rename or delete labels without deleting tasks.
- Customize project and label colors in settings.
- Priority levels use a Todoist-like model: Priority 1, Priority 2, Priority 3, and default Priority 4.
- Priority is shown subtly on the completion circle.

### Attachments

- Attach files to tasks.
- Image attachments show inline previews and a lightbox.
- Other files show as compact file rows.
- Attachments are stored inside your vault.
- Duplicating a task copies attachments into the duplicate task's own attachment folder instead of sharing the original files.

### Mobile

- Responsive single-column mobile layout.
- Full-screen mobile task composer.
- Mobile task detail screen with back navigation.
- Mobile-friendly date picker and repeat controls.
- The task menu includes editing, completion, dates, priority, labels, project moves, duplication and confirmed deletion.
- Mobile keeps the global Quick Add flow rather than using the desktop floating composer.

### Optional Integrations

- Multiple iCal calendar subscription events can appear read-only inline in Upcoming.
- Google Calendar, Apple/iCloud Calendar, and other HTTPS or `webcal://` iCal feeds are supported when they expose a valid iCal feed URL.
- No Calendar page or sidebar item is added.
- Calendar events are not stored as TaskNib tasks and are not written to task Markdown files.
- Calendar subscriptions are read-only. TaskNib does not create, edit, delete, import, export, or two-way sync calendar events.
- See [Calendar Subscriptions](docs/calendar-subscriptions.md) for setup and security details.

---

## How It Stores Tasks

TaskNib creates a data folder in your vault. The default location is:

```text
_belki_files/
├─ Data/
│  └─ YYYY-MM.md
└─ Attachments/
   └─ <task-id>/
```

Each task is a Markdown list item with metadata:

```markdown
- [ ] Write portfolio case study draft
  id:: task-example
  created:: 2026-07-05
  due:: 2026-07-08
  deadline:: 2026-07-10
  project:: Client Work
  priority:: P2
  description:: Keep it short and visual.
  labels:: writing, portfolio
```

Tasks without a real project simply omit `project::` and appear in Inbox. Completed tasks use `[x]` and include a `completed::` date. The data folder path is configurable in settings.

See [Markdown storage](docs/markdown-storage.md) for full details.

---

## Obsidian Search and Excluded Files

TaskNib stores task data as local Markdown files in the configurable data folder, `_belki_files/` by default. Since these are real vault files, users who do not want TaskNib task data to appear in Obsidian search, graph, or unlinked mentions should add `_belki_files/` to:

> Obsidian Settings → Files and links → Excluded files

TaskNib reads tasks from its configured data folder. Quarterly goals live separately in `quarters/YYYY-QN.md`. Tap the goals button at the top right of **Upcoming** to review them.

---

## Installation

Already using Belki Today? Update the existing `belki-today` folder. TaskNib keeps the same plugin ID, data paths, commands and shortcuts.

1. Disable the original belki plugin if you have it enabled. Both use the same task files and view type.
2. Copy [manifest.json](manifest.json), [main.js](main.js) and [styles.css](styles.css) into `.obsidian/plugins/belki-today/` inside your vault.
3. Restart Obsidian, enable **TaskNib** in Community plugins and run **TaskNib: Open**.

To reuse Paper Planner shortcuts, disable Paper Planner and set `settings.plannerShortcut` to `true` in the plugin’s `data.json` while Obsidian is closed. Existing daily notes and Paper Planner rules stay untouched.

---

## Quick Start

1. Install and enable TaskNib.
2. Choose **Open TaskNib** in a new tab or run `TaskNib: Open` from the command palette.
3. Click **+ Add task** or run `TaskNib: Quick Add Task`.
4. Add a title, date, project, label, priority, or repeat rule.
5. Tasks with no project land in **Inbox**.

See [Getting started](docs/getting-started.md) for a walkthrough.

---

## Documentation

| Page | Description |
|---|---|
| [Getting started](docs/getting-started.md) | Install and take your first steps |
| [Tasks](docs/tasks.md) | Creating, editing, and completing tasks |
| [Projects and Inbox](docs/projects-and-inbox.md) | How projects and Inbox work |
| [Sub-tasks](docs/subtasks.md) | Adding and managing sub-tasks |
| [Recurring tasks](docs/recurring-tasks.md) | Repeat rules and behavior |
| [Labels and priorities](docs/labels-and-priorities.md) | Labeling tasks and setting priority |
| [Sorting and filtering](docs/sorting-and-filtering.md) | Sorting, grouping, and filtering |
| [Attachments](docs/attachments.md) | Adding files and images to tasks |
| [Activity](docs/activity.md) | Completed task history and stats |
| [Daily Notes](docs/daily-notes.md) | Show completed tasks for a daily note date |
| [Mobile](docs/mobile.md) | Using TaskNib on mobile |
| [Settings](docs/settings.md) | Configuration options |
| [Markdown storage](docs/markdown-storage.md) | How TaskNib stores task data |
| [FAQ](docs/faq.md) | Common questions |

---

## Development

```bash
pnpm install
pnpm run build
```

During development:

```bash
pnpm run dev
```

Build output is written to:

- `main.js`
- `styles.css`
- `manifest.json`

---

## Release Checklist

- Update `manifest.json`, `package.json`, and `versions.json`.
- Run `pnpm install --frozen-lockfile`.
- Run `pnpm run typecheck`, `pnpm test`, and `pnpm run build`.
- Confirm `manifest.json`, `main.js`, and `styles.css` are present.
- Create a GitHub release whose tag exactly matches the manifest version.
- Upload `manifest.json`, `main.js`, and `styles.css` as release assets.

See [RELEASE.md](RELEASE.md) for the full process.

---

## Privacy and Network Usage

TaskNib has no telemetry. Tasks and goals live in your vault. If you connect a public repository, TaskNib reads its issues from GitHub and caches them on each device. Radar uses the feed you configure.

If you enable optional calendar subscriptions, TaskNib fetches only the iCal feed URLs you configure. Those feed URLs are stored locally in plugin settings, masked in the settings UI, and should be treated as private secrets when they contain calendar access tokens.

---

## Planned Improvements

These are directions being explored, not commitments:

- Natural language date parsing (`tomorrow`, `next Friday`, `in 3 days`).
- Standalone recurring task refinements.
- Vault-wide checklist import that respects Obsidian excluded files and folders.
- Better lightweight GTD-style workflows such as Inbox, Next Actions, Waiting, Someday/Maybe, and Projects.
- Minimal, understandable settings with clear defaults and optional advanced workflows.

---

## Contributing and Feedback

Report bugs and suggest features on [GitHub](https://github.com/rodrgds/obsidian-belki-tasks/issues).

---

## Author

Created by Yasin Aribuga.

---

## License

MIT. See [LICENSE](LICENSE).
