# Getting started

Follow the [installation steps](../README.md#installation) for Obsidian Setup. Open a new tab and choose **Open Tasks & Goals**, click the checkmark in the ribbon or run `Obsidian Setup: Open Tasks & Goals` in the command palette.

## Create your first task

1. Click **+ Add task** in a view where task creation is available.
2. Type a task title.
3. Optionally set a project, due date, priority, or labels from the composer.
4. Press Enter or click **Add task**.

You can also run `Obsidian Setup: Quick Add Task` from the command palette or press `Cmd/Ctrl + Shift + A`. When Tasks & Goals is the active desktop view, the shortcut opens the contextual `+ Add task` composer with the current view defaults. Everywhere else, it opens the global Quick Add modal and adds the task to Inbox. Custom Obsidian hotkeys override this default shortcut.

On desktop, the sidebar **Add Task** button shows the currently assigned shortcut when one exists. If you remove the hotkey in Obsidian settings, the hint is hidden.

**Quick-add shortcuts in the title field:**

| Type | Effect |
|---|---|
| `#label` | Adds a label to the task |
| `//project` | Assigns the task to a project |

For example, `Write report #work //"Client Work" tomorrow` adds a task to Client Work with the work label and a suggested date.

---

## Understand the views

| View | Shows |
|---|---|
| **Inbox** | Tasks with no project |
| **Upcoming** | Overdue tasks, today, future tasks and read-only calendar events grouped by date |
| **Projects** | All projects or a single project |
| **Filters & Labels** | Browse by priority, date, or label |
| **Activity** | Completed task stats and history |
| **Completed** | Done tasks grouped by completion date |

---

## Where are my tasks stored?

Tasks & Goals stores tasks as Markdown files inside your vault. The default location is `_belki_files/`. You can change this in Settings.

See [Markdown storage](markdown-storage.md) for details.
