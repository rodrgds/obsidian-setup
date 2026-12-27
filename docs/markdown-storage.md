# Tasks in Markdown

The date comes from the daily note’s filename. Setup uses the Daily Notes folder (normally `daily/`) and `YYYY-MM-DD.md` filenames. Undated tasks go to `inbox/Tasks.md`.

```markdown
## Tasks
- [ ] Review [[Launch plan]] #work
- [x] Buy climbing tape #gym
```

Top-level checkboxes anywhere in the note appear in the task list. Setup continues checklist-only notes. Otherwise it adds new tasks under **Tasks** and creates the note if necessary. Fenced examples, nested lists and ordinary prose stay out of the list. Tap a checkbox in either place. Changing a due date moves the task line, leaving the rest of the note alone.

In a task input, type `[[` to search notes and aliases. Type `#` inside a link for headings. In a task title, type # to pick a project and @ to pick a label. For example, `Run #Personal @health` adds a task to Personal with the searchable Obsidian tag `#health`.

## Supporting files

Live Preview hides the generated block ID at the end of each task. Leave it in place in Source mode. It connects the checkbox to its project, priority, description, repeat rule, history, subtask relationships and attachments. A recurring completion leaves a checked entry and schedules the next open one.

Sync the daily notes, Inbox and `_setup/` together. The folder contains `tasks.json`, `Attachments/` and the optional `Calendar/events.json`. These are private vault files. Exclude them from publishing.

## Upgrading from monthly storage

Back up your vault, update one device first, then let it sync before opening the others. On first load Setup imports the old monthly data, reuses matching Paper Planner checkboxes and moves the original default folder to `_setup/legacy/` for recovery. Existing calendar publishers should write to `_setup/Calendar/`. Keep the plugin ID `belki-today` for existing settings and shortcuts.
