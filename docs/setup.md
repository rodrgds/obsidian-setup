# Setup guide

**Settings → Obsidian Setup** brings together Tasks, Navigation, Theme and Motion. Search the command palette for **Obsidian Setup** to find the website tools and shortcuts.

## Migration

If you already use Tasks & Goals, keep the folder named `belki-today`. Replacing the three runtime files leaves your data intact. Disable any other copy of belki and Paper Planner before opening the task board.

To move from the standalone plugins, back up your vault, quit Obsidian and run the following from the unpacked repository with Node.js installed.

```sh
node scripts/install.mjs "/path/to/vault"
```

This installs the plugin and imports the previous Sectioned Sidebar, Minimal Theme Settings and Enchanted Animations preferences. Existing Setup preferences take precedence. It disables those plugins, Paper Planner, rgo-site, the separate Minimal theme and the rgo snippet. It leaves their files on disk and preserves unrelated plugins. Switch to the default Obsidian theme when using the bundled one.

## Navigation

Run **Open navigation**. Drag folders and notes into sections. Right-click the background or use the pane menu for section controls. The calendar follows the core Daily Notes folder and date format. Selecting an empty date asks before creating a note. **Today** returns to the current fortnight. On mobile, swipe right and select **Navigation** from the sidebar view picker.

## Tasks and goals

Dated tasks live in [daily notes](markdown-storage.md). Undated tasks go to `inbox/Tasks.md`. Sync `_setup/` for metadata, attachments and calendar events. Quarterly checklists live at `quarters/YYYY-Qn.md`. Open a quarter from the calendar or use the progress button in Upcoming. Right-click a task for actions. On touchscreens, hold and release for actions or hold and move to drag. See [mobile gestures](mobile.md) for quick add, swipe actions and sidebar settings.

- Add an [iCal subscription](calendar-subscriptions.md) or generate a [shared read-only snapshot](../scripts/calendar/README.md) on one machine.
- Under **Tasks → GitHub issues**, choose a project and public `owner/repo`. Open issues include all authors. Only the explicit GitHub draft action puts its text into a browser URL, which may remain in history.
- Configure **Radar** with a JSON feed for alerts. Its endpoint and optional bearer token stay on the device.

## Website

These tools follow the content conventions of [rgo.pt](https://rgo.pt). They work with notes under `site/` and include gallery and logo editing, note validation, preview and publication status. **Configure site preview** sets the renderer URL. Only configure a trusted renderer, since previews send draft content to it.

Publishing records a checked snapshot in the vault. My separate export service picks up published snapshots for the site. Installing the plugin alone does not deploy a website. The renderer, deployment credentials and my notes are outside this repository.

## Sync

Pins, section order and project preferences sync with the plugin settings. Each device remembers which folders and sections are open and whether the task sidebar is collapsed. Expanding a folder on your phone leaves your desktop layout alone.

Use your own sync tool. To sync Setup itself, include `.obsidian/plugins/belki-today/`, `.obsidian/community-plugins.json`, appearance and daily-note settings. Restart Obsidian after the first sync or plugin updates. Direct calendar URLs and website configuration can be private. Keep plugin data out of public repositories.

## Development

Use Node.js, pnpm 10 and Bun. Run `pnpm install --frozen-lockfile`, `pnpm test`, `pnpm run test:site` and `pnpm run build`. The plugin has one entry point and ships the three files listed in the [README](../README.md).

The task board builds on [belki](https://github.com/aribuga/obsidian-belki-tasks) by Yasin Aribuga. Navigation adapts [Sectioned Sidebar](https://github.com/blank247d/sectioned-sidebar) by blank247d ([license](../licenses/sectioned-sidebar.md)). The theme includes [Minimal](https://github.com/kepano/obsidian-minimal) 9.1.4 and settings adapted from [Minimal Theme Settings](../licenses/minimal-settings.md). The motion effects use native controls and CSS. Geist Serif is distributed under the [SIL Open Font License](../licenses/geist.txt). See the [MIT license](../LICENSE) and [third-party notices](../licenses/).
