# Tasks

## Creating a task

Click **+ Add task** or run `Obsidian Setup: Quick Add Task` from the command palette. The default shortcut is `Cmd/Ctrl + Shift + A`; inside an active Tasks & Goals desktop view it opens the contextual floating composer, and outside Tasks & Goals it opens the global Quick Add modal for Inbox capture. On desktop, the sidebar Add Task button shows the current shortcut assignment when one exists.

The quick-add composer lets you set:

- Title
- Project
- Due date
- Priority
- Labels
- Description
- Attachments

You can also type `@label` or `#project` directly in the title field. Tasks & Goals parses these tokens and applies them automatically when you save.

---

## Editing a task

Click a task row to open its detail view. You can edit:

- Title (with wikilink support)
- Description (with wikilink support)
- Project
- Due date
- Deadline
- Priority
- Labels
- Attachments
- Repeat rule

Press **Enter** in the title or tap **Save** to save and close. When suggestions are open, Enter picks the highlighted suggestion first. In the description, Enter starts a new line.

---

## Wikilinks in tasks

You can use Obsidian wikilinks inside task titles and descriptions:

```
[[Note name]]
[[Note name|Alias]]
[[Note name#Heading]]
```

Clicking a wikilink opens the linked note in Obsidian.

---

## Completing a task

Click the circle on the left of any task row. Completed tasks move to the **Completed** view.

Tap **Undo** on the notice within seven seconds to reverse the latest task change. This also restores the date and history of a repeating task. If another edit has changed an affected file, Setup keeps that edit. You can reopen a completed task later from **Completed**.

---

## Recurring tasks

Recurring tasks reset after completion instead of marking as done. See [Recurring tasks](recurring-tasks.md).

---

## Deleting a task

Use **Delete task** in the task menu or swipe left on mobile. Swiping left on a single task offers **Undo**. A series, a task with completion history or a parent task asks for confirmation first.

If the task has direct sub-tasks, Tasks & Goals asks whether to delete only the parent task or delete the parent together with its sub-tasks. Deleting only the parent turns its direct sub-tasks into normal top-level tasks.

---

## Duplicating a task

Use **Duplicate task** from the task action menu to create an independent copy of a task. Tasks & Goals copies editable fields such as title, description, project, priority, due date, deadline, labels, and attachments.

Attachments are copied into the duplicated task's own attachment folder, so the original and duplicate do not share the same physical files. If the task has direct sub-tasks, Tasks & Goals asks whether to duplicate only the task or include its sub-tasks. Completion history and repeat rules are not copied.

---

## Task action menu

Right-click a task or press Shift+F10. On mobile, hold the task and release in place. You can edit, complete, schedule, label, move, duplicate or delete a task. Choose **Reschedule** to enter a date or open the calendar.

## Bulk overdue rescheduling

In Upcoming, the Overdue section can reschedule visible eligible overdue tasks in bulk. Options include Today, Tomorrow, Next Week, and a custom date.

Bulk rescheduling only changes due dates for visible eligible overdue tasks. It does not change completed tasks, hidden-range tasks, sub-tasks, calendar events, or unrelated metadata.

---

## Drag and drop

On desktop, you can drag a task onto a project or date group to update its project or due date. For example, dragging a task onto an Upcoming date group changes its due date to that date.

On mobile, hold a task briefly, then drag it to its new position.
