// Pages that may send a DWG to this converter and receive the DXF back (window messages).
// Only these web addresses are answered; any other page is ignored.
// The exchange is only the file itself, so the apps stay separate programs.
export const ALLOWED_ORIGINS = [
  'https://visvakarma.ai',
  'https://www.visvakarma.ai',
];
// Local test servers (any port) are allowed so the hand-off can be tested before release.
export const ALLOW_LOCALHOST = true;

// Where the source code is published (GPL: everyone who gets the program can get the source).
export const SOURCE_URL = 'https://github.com/amarsreenumulakala9/dwg-to-dxf';
export const LIBREDWG_WEB_SOURCE = 'https://github.com/mlightcad/libredwg-web';
export const LIBREDWG_SOURCE = 'https://www.gnu.org/software/libredwg/';

// "Open in V CAD": the converter opens V CAD in a new window and, once V CAD says it is ready,
// hands it the DXF. V CAD only accepts it from addresses it lists itself.
export const VCAD_URL = 'https://visvakarma.ai/?app=vcad';
