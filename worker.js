// Runs the conversion away from the screen thread, so the page never freezes on big drawings.
// Everything happens on the user's own computer; nothing is sent anywhere.
import { LibreDwg, Dwg_File_Type } from './vendor/libredwg-web/dist/libredwg-web.js';
import { convertDwg } from './src/convert.js';

let libPromise = null;
function lib() {
  if (!libPromise) libPromise = LibreDwg.create();
  return libPromise;
}

self.onmessage = async (e) => {
  const { id, name, buffer } = e.data;
  const started = performance.now();
  try {
    const l = await lib();
    const result = convertDwg(l, buffer, Dwg_File_Type);
    const seconds = (performance.now() - started) / 1000;
    if (result.error) {
      self.postMessage({ id, name, error: result.error });
    } else {
      const dxf = result.dxf.buffer.slice(result.dxf.byteOffset, result.dxf.byteOffset + result.dxf.byteLength);
      self.postMessage({ id, name, dxf, report: { ...result.report, seconds } }, [dxf]);
    }
  } catch (err) {
    // A crash inside the library: report it plainly and start a fresh library next time.
    libPromise = null;
    self.postMessage({ id, name, error: `The converter stopped on this file: ${err && err.message ? err.message : err}. Nothing was saved.` });
  }
};
