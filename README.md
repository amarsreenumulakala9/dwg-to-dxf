# DWG to DXF converter

A free page that turns DWG drawings into DXF **inside your own browser**. Nothing is uploaded.
Built on [GNU LibreDWG](https://www.gnu.org/software/libredwg/). Licence: GPL-3.0-or-later.

- Drop one or more DWG files, then click **Download DXF**.
- Reads DWG from R13 to the 2018 format (newer AutoCAD versions still save in the 2018 format).
- Writes a DXF in the same version as the DWG.
- After each file, the page says how many drawing objects were in the DWG and how many reached the
  DXF, names any type that was not written, and counts add-on data it could not read. It never
  shows a file as complete when it is not.
- Saving back to DWG is not offered.

## How other apps use it

Another web app (for example V CAD on visvakarma.ai) opens this page in a new window:

```
https://<converter address>/?from=<that app's address>&app=V%20CAD
```

Only addresses listed in `config.js` are answered. The messages are:

| Direction | Message |
|---|---|
| converter → app | `{ type: 'dwg-to-dxf:ready' }` when the page is ready |
| app → converter | `{ type: 'dwg-to-dxf:convert', id, name, dwg: ArrayBuffer }` |
| converter → app | `{ type: 'dwg-to-dxf:result', id, name, dxf: ArrayBuffer, report }` or `{ type: 'dwg-to-dxf:error', id, name, error }` |

A DWG the user drops on the converter page itself is also sent back, with `id: null`.
Only the file is exchanged, so the converter and the calling app stay separate programs:
the calling app does not include or load any of this code.

`report` holds `version`, `versionCode`, `objectsInDwg`, `entitiesInDwg`, `entitiesInDxf`,
`byType`, `missing` (type → count not written), `unreadable` (type → count) and `seconds`.

## Build and test

```
npm ci
npm run build     # makes site/ (static files, ready to host)
npm test          # known answers: the same drawing in 7 DWG versions
npm run e2e       # the page in Chromium, Firefox and WebKit
```

GitHub Actions runs the tests on every pull request and publishes `site/` to GitHub Pages
from `main`.
