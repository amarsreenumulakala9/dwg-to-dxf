// Builds the static site into site/: our own files plus the LibreDWG WebAssembly from npm.
// No bundler: the page is plain ES modules, so what you read in the repo is what runs.
import fs from 'node:fs';
import path from 'node:path';

const root = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..');
const out = path.join(root, 'site');
const pkg = path.join(root, 'node_modules/@mlightcad/libredwg-web');

fs.rmSync(out, { recursive: true, force: true });
fs.mkdirSync(path.join(out, 'src'), { recursive: true });
fs.mkdirSync(path.join(out, 'vendor/libredwg-web/wasm'), { recursive: true });
fs.mkdirSync(path.join(out, 'vendor/libredwg-web/dist'), { recursive: true });

for (const f of ['index.html', 'app.js', 'worker.js', 'config.js', 'styles.css', 'favicon.png', 'LICENSE', 'NOTICE.md']) {
  fs.copyFileSync(path.join(root, f), path.join(out, f));
}
fs.copyFileSync(path.join(root, 'src/convert.js'), path.join(out, 'src/convert.js'));
fs.copyFileSync(path.join(pkg, 'dist/libredwg-web.js'), path.join(out, 'vendor/libredwg-web/dist/libredwg-web.js'));
for (const f of ['libredwg-web.js', 'libredwg-web.wasm']) {
  fs.copyFileSync(path.join(pkg, 'wasm', f), path.join(out, 'vendor/libredwg-web/wasm', f));
}
// Exact version of the library we ship, shown on the page next to its source link (GPL section 6).
const libVersion = JSON.parse(fs.readFileSync(path.join(pkg, 'package.json'), 'utf8')).version;
const ourVersion = JSON.parse(fs.readFileSync(path.join(root, 'package.json'), 'utf8')).version;
fs.writeFileSync(path.join(out, 'version.json'), JSON.stringify({ version: ourVersion, libredwgWeb: libVersion }) + '\n');
fs.writeFileSync(path.join(out, '.nojekyll'), '');
console.log(`Built site/ (dwg-to-dxf ${ourVersion}, libredwg-web ${libVersion})`);
