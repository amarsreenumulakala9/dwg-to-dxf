// Core DWG -> DXF conversion with an honest report.
// Shared by the browser worker and the Node tests, so both check the same thing.
// Uses LibreDWG (GPL-3.0-or-later) through @mlightcad/libredwg-web.

// Object types that are drawing entities and should appear in the DXF.
// Anything LibreDWG reads but cannot write shows up as a shortfall in the report.
const SKIP_OBJECT_NAMES = new Set(['UNKNOWN_ENT', 'UNKNOWN_OBJ', 'PROXY_ENTITY', 'PROXY_OBJECT']);
const ENTITY_SUPERTYPE = 0; // DWG_SUPERTYPE_ENTITY in LibreDWG

// Block start / end markers are structure, not drawing content; the DXF writes them as
// BLOCK / ENDBLK / SEQEND around their contents, so they are not counted on either side.
const STRUCTURE_NAMES = new Set(['BLOCK', 'ENDBLK', 'SEQEND']);

/** LibreDWG keeps sub-kinds apart (DIMENSION_LINEAR, VERTEX_3D...); DXF writes one name. */
export function dxfNameOf(dwgName) {
  if (dwgName.startsWith('DIMENSION_')) return 'DIMENSION';
  if (dwgName.startsWith('POLYLINE_')) return 'POLYLINE';
  if (dwgName.startsWith('VERTEX_')) return 'VERTEX';
  return dwgName;
}

const VERSION_NAMES = {
  AC1012: 'R13', AC1014: 'R14', AC1015: 'AutoCAD 2000', AC1018: 'AutoCAD 2004',
  AC1021: 'AutoCAD 2007', AC1024: 'AutoCAD 2010', AC1027: 'AutoCAD 2013', AC1032: 'AutoCAD 2018',
};

/** Reads the DWG once to count what is inside it, by type. */
export function inspectDwg(lib, buffer, DwgFileType) {
  const data = lib.dwg_read_data(buffer, DwgFileType.DWG);
  if (!data) return null;
  try {
    const raw = lib.wasmInstance;
    const n = raw.dwg_get_num_objects(data);
    const entities = {};
    const unreadable = {};
    for (let i = 0; i < n; i++) {
      const obj = raw.dwg_get_object(data, i);
      if (!obj) continue;
      const name = raw.dwg_object_get_dxfname(obj) || 'UNNAMED';
      if (SKIP_OBJECT_NAMES.has(name)) { unreadable[name] = (unreadable[name] || 0) + 1; continue; }
      if (raw.dwg_object_get_supertype(obj) !== ENTITY_SUPERTYPE || STRUCTURE_NAMES.has(name)) continue;
      const dxfName = dxfNameOf(name);
      entities[dxfName] = (entities[dxfName] || 0) + 1;
    }
    let version = '';
    try { version = lib.dwg_get_version_type(data)?.name || ''; } catch { /* older builds */ }
    return { objects: n, entities, unreadable, version };
  } finally {
    lib.dwg_free(data);
  }
}

/** Counts entities by type in the DXF text (ENTITIES and BLOCKS sections). */
export function countDxfEntities(text) {
  const lines = text.split(/\r?\n/);
  const counts = {};
  let section = '';
  for (let i = 0; i + 1 < lines.length; i += 2) {
    const code = lines[i].trim();
    const value = lines[i + 1].trim();
    if (code !== '0') {
      if (code === '2' && lines[i - 1]?.trim() === 'SECTION') section = value;
      continue;
    }
    if (value === 'SECTION' || value === 'ENDSEC' || value === 'EOF') { if (value !== 'SECTION') section = ''; continue; }
    if (section !== 'ENTITIES' && section !== 'BLOCKS') continue;
    if (STRUCTURE_NAMES.has(value)) continue;
    counts[value] = (counts[value] || 0) + 1;
  }
  return counts;
}

/**
 * Converts one DWG to DXF. Returns { dxf: Uint8Array, report } or { error }.
 * The report compares what the DWG holds with what the DXF got, so nothing is lost silently.
 */
export function convertDwg(lib, buffer, DwgFileType) {
  const head = new TextDecoder('latin1').decode(new Uint8Array(buffer, 0, Math.min(6, buffer.byteLength)));
  if (!/^AC10\d\d$/.test(head)) {
    return { error: 'This is not a DWG file (it does not start with a DWG version mark).' };
  }
  const versionCode = head;
  const before = inspectDwg(lib, buffer, DwgFileType);
  if (!before) return { error: `The converter could not read this DWG (${VERSION_NAMES[versionCode] || versionCode}). It may be damaged or a version not supported yet.` };
  const dxf = lib.dwg_write_dxf(buffer);
  if (!dxf || dxf.length === 0) return { error: 'The DWG opened, but it could not be converted to DXF. The file may be damaged or incomplete. Nothing was saved.' };
  const text = new TextDecoder('latin1').decode(dxf);
  const after = countDxfEntities(text);
  const outCode = (text.match(/\$ACADVER\r?\n\s*1\r?\n(AC\d{4})/) || [])[1] || '';
  const missing = {};
  for (const [type, n] of Object.entries(before.entities)) {
    const got = after[type] || 0;
    if (got < n) missing[type] = n - got;
  }
  const totalIn = Object.values(before.entities).reduce((a, b) => a + b, 0);
  const totalOut = Object.values(after).reduce((a, b) => a + b, 0);
  return {
    dxf,
    report: {
      version: VERSION_NAMES[versionCode] || versionCode,
      versionCode,
      dxfVersion: VERSION_NAMES[outCode] || outCode,
      dxfVersionCode: outCode,
      objectsInDwg: before.objects,
      entitiesInDwg: totalIn,
      entitiesInDxf: totalOut,
      byType: after,
      missing,
      unreadable: before.unreadable,
    },
  };
}
