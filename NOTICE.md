# Notices

**DWG to DXF converter** — Copyright © 2026 Creative Technology Design Consultancy Private Limited.
Free software: you can redistribute it and/or modify it under the terms of the GNU General Public
License as published by the Free Software Foundation, either version 3 of the License, or (at your
option) any later version. It comes with NO WARRANTY. See [LICENSE](LICENSE).

The names "visvakarma.ai" and the V logo are trademarks of Creative Technology Design Consultancy
Private Limited and are not licensed under the GPL.

## Parts made by others

| Part | Version | Licence | Source code |
|---|---|---|---|
| GNU LibreDWG (reads DWG, writes DXF) | as built into libredwg-web below | GPL-3.0-or-later | https://www.gnu.org/software/libredwg/ · https://github.com/LibreDWG/libredwg |
| @mlightcad/libredwg-web (LibreDWG compiled to WebAssembly, with a JavaScript wrapper) | see `version.json` on the site, and `package.json` | GPL-3.0 | https://github.com/mlightcad/libredwg-web (tag of the same version), npm `@mlightcad/libredwg-web` |

The WebAssembly file is shipped unchanged from the npm package of the version named in
`package.json`. Its complete source code, including build scripts, is in the libredwg-web
repository at that version.

## Test drawings

`tests/fixtures/example_*.dwg` are the example drawings from the GNU LibreDWG test data
(`test/test-data/`), GPL-3.0-or-later, used only for tests.

DWG is the native file format of Autodesk AutoCAD. This project is not made by, endorsed by or
connected with Autodesk.
