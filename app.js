// DWG to DXF converter page. Plain ES module, no build step.
// The user's files are read in this browser and converted in a background worker;
// nothing is uploaded.
import { ALLOWED_ORIGINS, ALLOW_LOCALHOST, SOURCE_URL, VCAD_URL } from './config.js';

const $ = (sel) => document.querySelector(sel);
const list = $('#results');
const picker = $('#picker');
const drop = $('#drop');
const worker = new Worker('./worker.js', { type: 'module' });
const jobs = new Map();
let nextId = 1;

// ---- Hand-off with another app (for example V CAD) ----------------------------------
// The other app opens this page with ?from=<its web address>. If that address is on the
// allowed list, the page tells it "ready", accepts DWG files from it and sends DXF back.
// Only file contents are exchanged, so the two remain separate programs.
function originAllowed(origin) {
  if (!origin) return false;
  if (ALLOWED_ORIGINS.includes(origin)) return true;
  if (ALLOW_LOCALHOST && /^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(origin)) return true;
  return false;
}
const fromParam = new URLSearchParams(location.search).get('from');
const partner = window.opener && originAllowed(fromParam) ? fromParam : null;
const partnerName = new URLSearchParams(location.search).get('app') || 'the app that opened this page';

function tellPartner(msg, transfer) {
  if (!partner || !window.opener || window.opener.closed) return false;
  window.opener.postMessage(msg, partner, transfer || []);
  return true;
}

window.addEventListener('message', (e) => {
  if (!partner || e.origin !== partner || e.source !== window.opener) return; // ignore everyone else
  const m = e.data;
  if (m && m.type === 'dwg-to-dxf:convert' && m.dwg instanceof ArrayBuffer) {
    startJob(String(m.name || 'drawing.dwg'), m.dwg, { partnerId: m.id ?? null });
  }
});

if (partner) {
  $('#partner').hidden = false;
  $('#partner-name').textContent = partnerName;
}

// ---- Picking and dropping files --------------------------------------------------------
drop.addEventListener('click', () => picker.click());
drop.addEventListener('keydown', (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); picker.click(); } });
picker.addEventListener('change', () => { addFiles(picker.files); picker.value = ''; });
for (const ev of ['dragenter', 'dragover']) {
  document.addEventListener(ev, (e) => { e.preventDefault(); document.body.classList.add('dragging'); });
}
for (const ev of ['dragleave', 'drop']) {
  document.addEventListener(ev, (e) => { e.preventDefault(); if (ev === 'drop' || e.target === document.documentElement) document.body.classList.remove('dragging'); });
}
document.addEventListener('drop', (e) => addFiles(e.dataTransfer?.files));

async function addFiles(files) {
  if (!files) return;
  for (const file of files) {
    startJob(file.name, await file.arrayBuffer(), {});
  }
}

// ---- Jobs --------------------------------------------------------------------------------
function startJob(name, buffer, extra) {
  const id = nextId++;
  const row = document.createElement('li');
  row.className = 'job busy';
  row.innerHTML = `<div class="name"></div><div class="status">Converting…</div><div class="details"></div><div class="actions"></div>`;
  row.querySelector('.name').textContent = name;
  list.prepend(row);
  jobs.set(id, { name, row, ...extra });
  worker.postMessage({ id, name, buffer }, [buffer]);
}

worker.onmessage = (e) => {
  const { id, name, error, dxf, report } = e.data;
  const job = jobs.get(id);
  if (!job) return;
  const { row } = job;
  row.classList.remove('busy');
  if (error) {
    row.classList.add('failed');
    row.querySelector('.status').textContent = 'Not converted';
    row.querySelector('.details').textContent = error;
    tellPartner({ type: 'dwg-to-dxf:error', id: job.partnerId ?? null, name, error });
    return;
  }
  const complete = Object.keys(report.missing).length === 0;
  row.classList.add(complete ? 'done' : 'partial');
  row.querySelector('.status').textContent = complete
    ? `Done: all ${report.entitiesInDwg.toLocaleString()} drawing objects written`
    : `Done with gaps: ${report.entitiesInDxf.toLocaleString()} of ${report.entitiesInDwg.toLocaleString()} drawing objects written`;
  row.querySelector('.details').append(...reportLines(report));

  const dxfName = name.replace(/\.dwg$/i, '') + '.dxf';
  const blob = new Blob([dxf], { type: 'application/dxf' });
  const a = document.createElement('a');
  a.className = 'button';
  a.href = URL.createObjectURL(blob);
  a.download = dxfName;
  a.textContent = 'Download DXF';
  row.querySelector('.actions').append(a);

  if (partner) {
    const send = document.createElement('button');
    send.className = 'button secondary';
    send.textContent = `Send to ${partnerName}`;
    const doSend = () => {
      const copy = dxf.slice(0);
      const ok = tellPartner({ type: 'dwg-to-dxf:result', id: job.partnerId ?? null, name: dxfName, dxf: copy, report }, [copy]);
      send.textContent = ok ? `Sent to ${partnerName}` : `${partnerName} is closed`;
    };
    send.addEventListener('click', doSend);
    row.querySelector('.actions').append(send);
    doSend(); // a choice made in the other app runs at once, no extra click
  } else {
    const open = document.createElement('button');
    open.className = 'button secondary';
    open.textContent = 'Open in V CAD';
    open.addEventListener('click', () => openInVcad(dxfName, dxf, open));
    row.querySelector('.actions').append(open);
  }
};

// Opens V CAD in a new window and gives it the DXF once it says it is ready.
// If V CAD does not answer within 30 s the button says so; the download still works.
function openInVcad(name, dxf, button) {
  const target = new URL(VCAD_URL, location.href);
  const win = window.open(target.href, '_blank');
  if (!win) { button.textContent = 'Allow pop-ups, then try again'; return; }
  button.textContent = 'Opening V CAD…';
  const timer = setTimeout(() => { window.removeEventListener('message', onReady); button.textContent = 'V CAD did not answer; use Download DXF'; }, 30000);
  function onReady(e) {
    if (e.source !== win || e.origin !== target.origin || !e.data || e.data.type !== 'vcad-ready') return;
    clearTimeout(timer);
    window.removeEventListener('message', onReady);
    const copy = dxf.slice(0);
    win.postMessage({ type: 'vcad-dxf', name, data: copy }, target.origin, [copy]);
    button.textContent = 'Opened in V CAD';
  }
  window.addEventListener('message', onReady);
}

function line(text, cls) {
  const p = document.createElement('p');
  p.textContent = text;
  if (cls) p.className = cls;
  return p;
}

function plural(n, one, many) { return `${n.toLocaleString()} ${n === 1 ? one : many}`; }

/** Plain-words report. Every gap is named; nothing is dropped quietly. */
export function reportLines(r) {
  const out = [line(`${r.version} drawing (${r.versionCode}), ${plural(r.objectsInDwg, 'item', 'items')} in the file, converted in ${r.seconds.toFixed(1)} s. Saved as DXF in the ${r.dxfVersion} format.`)];
  const top = Object.entries(r.byType).sort((a, b) => b[1] - a[1]).slice(0, 6)
    .map(([t, n]) => `${t} ${n.toLocaleString()}`).join(', ');
  if (top) out.push(line(`Most common: ${top}.`));
  for (const [t, n] of Object.entries(r.missing)) {
    out.push(line(`Not written: ${plural(n, `${t} object`, `${t} objects`)}. Check this part of the drawing in the DXF.`, 'warn'));
  }
  const unread = Object.values(r.unreadable).reduce((a, b) => a + b, 0);
  if (unread) {
    out.push(line(`${plural(unread, 'non-drawing item', 'non-drawing items')} of types the converter cannot read yet (add-on or custom data) left out. These are not lines, text or blocks, so the drawing itself is complete.`, 'note'));
  }
  return out;
}

// Version and source link in the footer (GPL: the source must be easy to get).
fetch('./version.json').then((r) => r.json()).then((v) => {
  $('#version').textContent = `Version ${v.version} · LibreDWG web ${v.libredwgWeb}`;
}).catch(() => {});
$('#source').href = SOURCE_URL;

tellPartner({ type: 'dwg-to-dxf:ready' });
