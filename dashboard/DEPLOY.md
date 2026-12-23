# Activity Command Center - standalone app

The installed/web app for the activity dashboard. Its source project lives at
`/workspace/acx-app` in the build sandbox (App.tsx, style.css, kit/, build.mjs).

To refresh it:

1. Export the live File data (File id `file-01M90MBE3181TVHDK4VW2AE4XV`, link
   https://files.instinct.com/buymzf5nr99m):
   `tools file read --file-id file-01M90MBE3181TVHDK4VW2AE4XV --data --json > /tmp/acx-data.json`
   then `tools workspace put --path /tmp/acx-data.json`.
2. `cd /workspace/acx-app && node build.mjs`
3. Copy `dist/*` into this folder, commit and push.

The app is read-only by design: it shows the log, it does not write to it.
`data.json` carries the snapshot time that the UI prints, so it never claims to be fresher than it is.
