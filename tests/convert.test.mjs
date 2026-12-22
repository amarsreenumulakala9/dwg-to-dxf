// Known answers for the converter core. The same LibreDWG example drawing is saved in seven
// DWG versions; every version must give the same DXF content, with nothing missing.
// Counts were taken from the DWG itself (object by object) and must all reach the DXF.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { LibreDwg, Dwg_File_Type } from '@mlightcad/libredwg-web';
import { convertDwg, countDxfEntities, dxfNameOf } from '../src/convert.js';

const here = path.dirname(new URL(import.meta.url).pathname);
const fixtures = path.join(here, 'fixtures');
const outDir = path.join(here, '..', 'test-output');
const lib = await LibreDwg.create(path.join(here, '..', 'node_modules/@mlightcad/libredwg-web/wasm'));
const ab = (b) => b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength);

const VERSIONS = [
  ['example_r14.dwg', 'AC1014'], ['example_2000.dwg', 'AC1015'], ['example_2004.dwg', 'AC1018'],
  ['example_2007.dwg', 'AC1021'], ['example_2010.dwg', 'AC1024'], ['example_2013.dwg', 'AC1027'],
  ['example_2018.dwg', 'AC1032'],
];

test('seven DWG versions convert completely and give the same content', () => {
  fs.mkdirSync(outDir, { recursive: true });
  let first = null;
  for (const [file, code] of VERSIONS) {
    const r = convertDwg(lib, ab(fs.readFileSync(path.join(fixtures, file))), Dwg_File_Type);
    assert.equal(r.error, undefined, `${file}: ${r.error}`);
    const rep = r.report;
    assert.equal(rep.versionCode, code, file);
    assert.equal(rep.entitiesInDwg, 226, `${file}: drawing objects in the DWG`);
    assert.equal(rep.entitiesInDxf, 226, `${file}: drawing objects in the DXF`);
    assert.deepEqual(rep.missing, {}, `${file}: nothing missing`);
    assert.equal(rep.byType.LINE, 68, file);
    assert.equal(rep.byType.DIMENSION, 9, file);
    assert.equal(rep.byType.INSERT, 10, file);
    // Five add-on objects in this example are of classes LibreDWG cannot read; they must be reported.
    assert.deepEqual(rep.unreadable, { UNKNOWN_OBJ: 5 }, file);
    const text = new TextDecoder('latin1').decode(r.dxf);
    assert.match(text, /\$ACADVER\r?\n\s*1\r?\n/);
    assert.equal(rep.dxfVersionCode, code, `${file}: DXF keeps the DWG version`);
    assert.match(text.trimEnd(), /\n\s*0\r?\nEOF$/, `${file}: DXF ends properly`);
    if (first) assert.deepEqual(rep.byType, first, `${file}: same objects as ${VERSIONS[0][0]}`);
    else first = rep.byType;
    fs.writeFileSync(path.join(outDir, file.replace(/\.dwg$/, '.dxf')), r.dxf);
  }
});

test('a file that is not a DWG is refused plainly, nothing is made', () => {
  const r = convertDwg(lib, ab(Buffer.from('  0\nSECTION\n  2\nHEADER\n  0\nENDSEC\n  0\nEOF\n')), Dwg_File_Type);
  assert.match(r.error, /not a DWG file/);
  assert.equal(r.dxf, undefined);
  const pic = convertDwg(lib, ab(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0, 0, 0, 0])), Dwg_File_Type);
  assert.match(pic.error, /not a DWG file/);
});

test('a cut-off or damaged DWG gives a plain error, never a crash or a half file', () => {
  const full = fs.readFileSync(path.join(fixtures, 'example_2018.dwg'));
  for (const frac of [0.1, 0.33, 0.6, 0.9]) {
    const cut = full.subarray(0, Math.floor(full.length * frac));
    const r = convertDwg(lib, ab(cut), Dwg_File_Type);
    assert.ok(r.error, `cut at ${frac}: must be refused`);
    assert.equal(r.dxf, undefined);
  }
});

test('DXF counting skips block markers and nests nothing twice', () => {
  const dxf = ['0', 'SECTION', '2', 'BLOCKS', '0', 'BLOCK', '0', 'LINE', '0', 'ENDBLK', '0', 'ENDSEC',
    '0', 'SECTION', '2', 'ENTITIES', '0', 'LINE', '0', 'POLYLINE', '0', 'VERTEX', '0', 'SEQEND', '0', 'ENDSEC',
    '0', 'SECTION', '2', 'OBJECTS', '0', 'DICTIONARY', '0', 'ENDSEC', '0', 'EOF'].join('\n');
  assert.deepEqual(countDxfEntities(dxf), { LINE: 2, POLYLINE: 1, VERTEX: 1 });
  assert.equal(dxfNameOf('DIMENSION_LINEAR'), 'DIMENSION');
  assert.equal(dxfNameOf('VERTEX_PFACE_FACE'), 'VERTEX');
  assert.equal(dxfNameOf('POLYLINE_3D'), 'POLYLINE');
  assert.equal(dxfNameOf('LINE'), 'LINE');
});
