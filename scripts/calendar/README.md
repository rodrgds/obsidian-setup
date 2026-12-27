# Google Calendar sync

One machine running Docker reads private Google iCal feeds every ten minutes. Tasks & Goals on any device with the same synced vault displays the resulting schedule in Upcoming, even offline. It does not need Google credentials.

## Set up the publisher

1. From the repository root, install the locked dependencies and run `npm run build:calendar`. Put `sync.cjs` and `compose.yaml` from this directory together on the host.
2. Create a dedicated directory called `Calendar` inside the synced Tasks & Goals data folder. The default path is `_setup/Calendar`. Give the vault sync user read and write access. Only mount that directory as output.
3. Create an external Docker volume called `belki-calendar-config`. Put one plain text file per calendar in it. The filename supplies the calendar name, for example `Personal.url`. Paste only the **Secret address in iCal format** from Google Calendar settings under Integrate calendar. Restrict the directory to the sync user and set each file to mode 0600. Keep credentials outside the vault, Git, Compose environment and shell history.
4. In the Compose directory set `SYNC_USER` to the numeric uid:gid of the vault sync user, `CALENDAR_DIR` to the absolute output directory and `TZ` to the local time zone. Run `docker compose up -d`. Check `docker compose logs --tail 10 sync` for occurrence counts and verify that `events.json` reaches another device.

## Behavior

- The file contains event titles, start and end times, all-day flags and calendar names. It includes Google event references and recognized Google Meet, Zoom and Teams join links. Anyone with vault access can read the calendar identifiers and use meeting links, including embedded passcodes. Descriptions, guest lists and feed credentials stay on the publisher.
- Tap **Join** to open a call. Tap the event title to open Google Calendar and move or edit it there, subject to your permissions. Events without a Google reference open their calendar day. The next sync picks up edits.
- The worker expands recurring events and merges duplicate invitations with the same UID and start time. It keeps a one-day margin around the 60-day view for time zones. Timed entries use the viewing device’s time zone. Google can omit contact birthdays from private iCal feeds.
- Changes replace the snapshot atomically. Unchanged data is written once a day to indicate freshness. If a feed request fails, the previous schedule stays in place. Upcoming warns when the last successful snapshot is older than yesterday.
- Google remains the source of truth. Events do not create Markdown tasks. Avoid subscribing to the same calendar directly in Tasks & Goals as well.
- To disconnect, stop the worker and remove its synced `events.json`. To revoke an exposed address, reset it at Google and replace the corresponding private file.
