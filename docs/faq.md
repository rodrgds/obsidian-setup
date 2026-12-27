# FAQ

## Is Tasks & Goals a Todoist integration?

No. Tasks & Goals is a Todoist-**inspired** task manager. It does not connect to Todoist, does not sync with Todoist, and does not require a Todoist account.

---

## Where are my tasks stored?

Inside your Obsidian vault, in the Tasks & Goals data folder (`_belki_files/` by default). See [Markdown storage](markdown-storage.md).

---

## Can I edit task files directly?

Yes. Task files are plain Markdown. Tasks & Goals reads and writes them using the Obsidian Vault API. If you edit the files directly, Tasks & Goals will reload them automatically.

Be careful not to break the metadata format. Unknown fields are preserved but malformed lines may be ignored.

---

## Does Tasks & Goals work with Obsidian Sync?

Yes. Because task data is plain Markdown in your vault, any file-based sync method works — including Obsidian Sync, iCloud, Dropbox, or git. Tasks & Goals itself does not handle sync.

---

## Will Tasks & Goals task files appear in Obsidian search?

Yes, because they are real vault files. If you do not want them to appear in search or the graph, add the data folder to Obsidian's excluded files list.

---

## Can I use Tasks & Goals alongside other task plugins?

The plugin stores tasks in its configured data folder and goals in `quarters/`. It does not scan your entire vault. It should coexist with other plugins as long as they do not use the same file paths.

---

## Does Tasks & Goals work on mobile?

Yes. Tasks & Goals is designed to work on both desktop and mobile. See [Mobile](mobile.md).

---

## Does Tasks & Goals track productivity or send analytics?

No. The Activity view is calculated locally from completed tasks in your configured Tasks & Goals data folder. Tasks & Goals does not send analytics or telemetry.

---

## Does Tasks & Goals sync tasks with Google Calendar or Apple Calendar?

No. Calendar subscriptions are read-only. Tasks & Goals can display events from iCal feeds inside Upcoming, but it does not create calendar events, edit events, export tasks as ICS, use CalDAV, or perform two-way synchronization.

---

## Are private calendar URLs stored in my task files?

No. Calendar feed URLs are stored locally in plugin settings and masked in the settings UI. Calendar events are not written into Tasks & Goals task Markdown files.

---

## What happens to sub-tasks if I delete a parent task?

Tasks & Goals asks what to do. You can delete only the parent task, which turns its direct sub-tasks into normal top-level tasks, or delete the parent together with its direct sub-tasks.

---

## Can I import tasks from Todoist or another app?

Not yet. Vault-wide import and external app import are planned improvements, not current features.

---

## Can I have tasks without a project?

Yes. Tasks with no project assigned appear in **Inbox**. This is the intended behavior.

---

## Does Tasks & Goals support natural language date input?

Yes. End the title with a date like `tomorrow`, `next Friday` or `amanhã`, then check the suggestion before saving.
