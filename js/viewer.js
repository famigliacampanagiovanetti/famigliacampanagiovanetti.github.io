import { t, getLang, setLang, applyStatic, fmtDate } from './i18n.js';
import { byId, genitoriOf, childrenOf, spousesOf, siblingsOf, sortByBirth, relationLabel, fullName, mergePrivate, year } from './model.js';
import { layout, CARD } from './layout.js';
import { keyFromHash, decryptJson, decryptBytes } from './crypto.js';

const $ = s => document.querySelector(s);
const viewport = $('#viewport'), stage = $('#stage'), svg = $('#lines');
let db = { persone: [], unioni: [] };
let privKey = '';
let view = { x: 0, y: 0, k: 1 };
let lay = null;
let refId = (() => { try { return localStorage.getItem('cg_ref') || ''; } catch (e) { return ''; } })();

const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const initials = p => ((p.nome || '')[0] || '') + ((p.cognome || '')[0] || '') || '?';
const roleName = ruolo => t('r.' + ruolo);

function displayName(p) {
  if (p.segnaposto) {
    const di = byId(db, p.segnaposto.di);
    return t('placeholder', { role: roleName(p.segnaposto.ruolo), name: di ? (fullName(di) || t('unknown')) : '?' });
  }
  return fullName(p) || t('unknown');
}
// nome negli elenchi (menu, ricerca, collegamenti del pop-up): prima il cognome, poi il nome
function listName(p) {
  if (p.segnaposto) return displayName(p);
  return [p.cognome, p.nome].filter(Boolean).join(' ') || displayName(p);
}
// candela di lutto (disegnata, uguale su ogni dispositivo)
const CANDLE = '<svg class="candle" width="11" height="15" viewBox="0 0 12 16" aria-hidden="true"><path d="M6 0c1.6 2 2.2 3 2.2 4.2A2.2 2.2 0 0 1 6 6.4 2.2 2.2 0 0 1 3.8 4.2C3.8 3 4.4 2 6 0z" fill="#e8a317"/><rect x="5.6" y="6" width="0.8" height="1.6" fill="#555"/><rect x="2.5" y="7.6" width="7" height="8" rx="1" fill="#f1ead8" stroke="#b9ad8c" stroke-width="0.8"/></svg>';
// testo già sicuro per innerHTML: solo anni noti; per i deceduti, la candela davanti
function yearsLabel(p) {
  if (p.segnaposto) return '';
  const b = year(p.nascita), d = p.morte ? year(p.morte) : '';
  if (!p.deceduto) return b ? esc(b) : '';
  // solo la nascita: la candela va dopo, al posto della data di morte
  if (b && !d) return esc(b) + ' – ' + CANDLE;
  const txt = b ? `${b} – ${d}` : d ? `– ${d}` : '';
  return CANDLE + (txt ? ' ' + esc(txt) : '');
}

// ---------- caricamento ----------
async function load() {
  try {
    const r = await fetch('data/famiglia.json', { cache: 'no-cache' });
    if (!r.ok) throw new Error(r.status);
    db = await r.json();
  } catch (e) {
    $('#empty').hidden = false; $('#empty').textContent = t('loadError');
    return;
  }
  privKey = keyFromHash();
  if (privKey) {
    try {
      const r = await fetch('data/riservato.json', { cache: 'no-cache' });
      if (!r.ok) throw new Error('no file');
      db = mergePrivate(db, await decryptJson(privKey, await r.json()));
      const b = $('#privBadge'); b.hidden = false; b.textContent = t('privateView');
    } catch (e) {
      privKey = '';
      const b = $('#privBadge'); b.hidden = false; b.textContent = t('privateFail');
    }
  }
}

// ---------- disegno ----------
function render() {
  applyStatic();
  $('#lang-it').classList.toggle('on', getLang() === 'it');
  $('#lang-en').classList.toggle('on', getLang() === 'en');
  const pb = $('#privBadge');
  if (!pb.hidden) pb.textContent = privKey ? t('privateView') : t('privateFail');
  fillRef();
  stage.querySelectorAll('.card').forEach(n => n.remove());
  $('#empty').hidden = db.persone.length > 0;
  if (!db.persone.length) { $('#empty').textContent = t('empty'); return; }

  lay = layout(db);
  svg.setAttribute('width', lay.width); svg.setAttribute('height', lay.height);
  svg.innerHTML = lay.lines.map(l => `<line x1="${l[0]}" y1="${l[1]}" x2="${l[2]}" y2="${l[3]}"${l[4] ? ' class="ex"' : ''}/>`).join('');
  stage.style.width = lay.width + 'px'; stage.style.height = lay.height + 'px';

  for (const n of lay.nodes) {
    const p = byId(db, n.id);
    if (!p) continue;
    const d = document.createElement('div');
    d.className = 'card ' + (p.sesso || '') + (p.segnaposto ? ' ph' : '') + (n.ghost ? ' ghost' : '');
    d.style.left = n.x + 'px'; d.style.top = n.y + 'px';
    d.dataset.id = p.id; if (n.ghost) d.dataset.ghost = '1';
    const av = p.foto && !p.segnaposto ? `<img src="${esc(p.foto)}" alt="" loading="lazy">` : esc(p.segnaposto ? '?' : initials(p));
    d.innerHTML = `<div class="av">${av}</div><div class="tx"><div class="nm">${esc(displayName(p))}</div><div class="yr">${yearsLabel(p)}</div></div>`;
    d.tabIndex = 0;
    stage.appendChild(d);
  }
}

function fillRef() {
  const sel = $('#refSel');
  // in ordine alfabetico, prima il cognome
  const label = listName;
  const cmp =(a, b) => (a.cognome || '').localeCompare(b.cognome || '', 'it', { sensitivity: 'base' })
    || (a.nome || '').localeCompare(b.nome || '', 'it', { sensitivity: 'base' });
  const list = db.persone.filter(p => !p.segnaposto).sort(cmp);
  sel.innerHTML = `<option value="">${esc(t('refNone'))}</option>` + list.map(p => `<option value="${p.id}">${esc(label(p))}</option>`).join('');
  if (!list.some(p => p.id === refId)) refId = '';
  sel.value = refId;
}

// ---------- vista: pan e zoom ----------
function applyView() { stage.style.transform = `translate(${view.x}px,${view.y}px) scale(${view.k})`; }
function fit() {
  if (!lay) return;
  const vw = viewport.clientWidth, vh = viewport.clientHeight, pad = 30;
  const k = Math.max(0.2, Math.min(1, (vw - pad * 2) / Math.max(lay.width, 1), (vh - pad * 2) / Math.max(lay.height, 1)));
  view.k = k;
  view.x = (vw - lay.width * k) / 2;
  view.y = Math.max(pad, (vh - lay.height * k) / 2);
  applyView();
}
function zoomAt(f, cx, cy) {
  const k = Math.min(2.5, Math.max(0.15, view.k * f));
  const r = k / view.k;
  view.x = cx - (cx - view.x) * r; view.y = cy - (cy - view.y) * r; view.k = k;
  applyView();
}
const MOVE_MS = 700, ZOOM_MS = 500, POPUP_DELAY_MS = 1000;
const clearBig = () => stage.querySelectorAll('.card.sel-big').forEach(c => c.classList.remove('sel-big'));
let popupTimer = 0, moveTimer = 0, zoomTimer = 0;
// animate = true: prima lo spostamento al centro, il pop-up si apre 1 secondo dopo che è finito
function focusPerson(id, open = false, animate = false) {
  const n = lay && lay.nodes.find(x => x.id === id && !x.ghost);
  if (!n) return;
  clearTimeout(popupTimer); clearTimeout(moveTimer); clearTimeout(zoomTimer);
  clearBig();
  const vw = viewport.clientWidth, vh = viewport.clientHeight;
  const centerAt = k => {
    view.k = k;
    view.x = vw / 2 - (n.x + CARD.w / 2) * k;
    view.y = vh / 2 - (n.y + CARD.h / 2) * k;
    applyView();
  };
  const el = stage.querySelector(`.card[data-id="${id}"]:not([data-ghost])`);
  if (el) { el.classList.remove('flash'); void el.offsetWidth; el.classList.add('flash'); }
  if (!animate) {
    centerAt(Math.max(view.k, 0.8));
    if (open) openModal(id);
    return;
  }
  // 1) spostamento al centro, 2) il riquadro si ingrandisce del 90% (come con il mouse),
  // 3) un secondo dopo si apre il pop-up
  stage.classList.add('anim');
  centerAt(Math.max(view.k, 0.8));
  moveTimer = setTimeout(() => stage.classList.remove('anim'), MOVE_MS + 50);
  zoomTimer = setTimeout(() => { if (el) el.classList.add('sel-big'); }, MOVE_MS);
  if (open) popupTimer = setTimeout(() => openModal(id), MOVE_MS + ZOOM_MS + POPUP_DELAY_MS);
}

const pointers = new Map();
let dragMoved = false, pinchD = 0;
viewport.addEventListener('pointerdown', e => {
  if (e.target.closest('.controls')) return;
  pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
  dragMoved = false;
  if (pointers.size === 2) { const [a, b] = [...pointers.values()]; pinchD = Math.hypot(a.x - b.x, a.y - b.y); }
});
viewport.addEventListener('pointermove', e => {
  const p = pointers.get(e.pointerId);
  if (!p) return;
  const dx = e.clientX - p.x, dy = e.clientY - p.y;
  if (pointers.size === 1) {
    p.moved = (p.moved || 0) + Math.abs(dx) + Math.abs(dy);
    if (!dragMoved && p.moved > 6) {
      dragMoved = true;
      viewport.classList.add('dragging');
      try { viewport.setPointerCapture(e.pointerId); } catch (err) { /* ignore */ }
    }
    if (dragMoved) { view.x += dx; view.y += dy; applyView(); }
  } else if (pointers.size === 2) {
    dragMoved = true;
    pointers.set(e.pointerId, { ...p, x: e.clientX, y: e.clientY });
    const [a, b] = [...pointers.values()];
    const d = Math.hypot(a.x - b.x, a.y - b.y);
    if (pinchD) { const r = viewport.getBoundingClientRect(); zoomAt(d / pinchD, (a.x + b.x) / 2 - r.left, (a.y + b.y) / 2 - r.top); }
    pinchD = d;
    return;
  }
  pointers.set(e.pointerId, { ...p, x: e.clientX, y: e.clientY });
});
const endPtr = e => { pointers.delete(e.pointerId); pinchD = 0; viewport.classList.remove('dragging'); };
viewport.addEventListener('pointerup', endPtr);
viewport.addEventListener('pointercancel', endPtr);
viewport.addEventListener('wheel', e => {
  e.preventDefault();
  const r = viewport.getBoundingClientRect();
  zoomAt(e.deltaY < 0 ? 1.12 : 1 / 1.12, e.clientX - r.left, e.clientY - r.top);
}, { passive: false });
stage.addEventListener('click', e => {
  if (dragMoved) { dragMoved = false; return; }
  const c = e.target.closest('.card');
  if (!c) return;
  if (c.dataset.ghost) focusPerson(c.dataset.id, true); else openModal(c.dataset.id);
});
stage.addEventListener('keydown', e => {
  if (e.key === 'Enter') { const c = e.target.closest('.card'); if (c) openModal(c.dataset.id); }
});
$('#zin').onclick = () => zoomAt(1.25, viewport.clientWidth / 2, viewport.clientHeight / 2);
$('#zout').onclick = () => zoomAt(0.8, viewport.clientWidth / 2, viewport.clientHeight / 2);
$('#zfit').onclick = fit;
window.addEventListener('resize', () => { if (lay) fit(); });

// ---------- popup ----------
const overlay = $('#overlay'), modal = $('#modal');
function chips(list, extra) {
  return `<div class="chips">${list.map(p => `<button class="chip" data-go="${p.id}">${esc(listName(p))}${extra ? ' <small>' + esc(extra(p)) + '</small>' : ''}</button>`).join('')}</div>`;
}
function openModal(id) {
  const p = byId(db, id);
  if (!p) return;
  const lang = getLang();
  const note = (lang === 'en' && p.note_en) ? p.note_en : p.note;
  const gen = genitoriOf(db, p), sp = spousesOf(db, id), ch = sortByBirth(childrenOf(db, id));
  const sib = sortByBirth(siblingsOf(db, p).map(s => s.p));
  const sibLato = Object.fromEntries(siblingsOf(db, p).map(s => [s.p.id, s.lato]));
  const ref = refId ? byId(db, refId) : null;
  let rel = '';
  if (ref) {
    const lbl = ref.id === p.id ? t('isSelf') : relationLabel(db, ref, p, t);
    rel = `<div class="relline">${esc(t('relationTo', { rel: lbl, name: displayName(ref) }))}</div>`;
    if (ref.id === p.id) rel = `<div class="relline">${esc(lbl)}</div>`;
  }
  const docs = (p.documenti || []);
  const dates = [];
  if (p.nascita) dates.push([t('born'), fmtDate(p.nascita)]);
  if (p.deceduto && p.morte) dates.push([t('died'), fmtDate(p.morte)]);
  if (p.luogo) dates.push([t('place'), p.luogo]);
  modal.innerHTML = `
    <button class="x" type="button" data-close aria-label="${esc(t('close'))}">✕</button>
    <div class="head">
      <div class="big">${p.foto && !p.segnaposto ? `<img src="${esc(p.foto)}" alt="" data-bigimg="${esc(p.foto)}">` : esc(p.segnaposto ? '?' : initials(p))}</div>
      <div><h2>${esc(displayName(p))}</h2><div class="years">${yearsLabel(p)}</div></div>
    </div>
    ${p.didascalia ? `<div class="cap">${esc(p.didascalia)}</div>` : ''}
    ${rel}
    ${dates.length ? `<dl>${dates.map(d => `<dt>${esc(d[0])}</dt><dd>${esc(d[1])}</dd>`).join('')}</dl>` : ''}
    ${note ? `<h3>${esc(t('notes'))}</h3><div class="note">${esc(note)}</div>` : ''}
    ${docs.length ? `<h3>${esc(t('documents'))}</h3><div class="docs">${docs.map((d, i) => d.enc
      ? `<button type="button" data-doc="${i}">${esc(d.titolo || d.nome || 'Documento')}</button>`
      : `<a href="${esc(d.file)}" target="_blank" rel="noopener">${esc(d.titolo || d.nome || 'Documento')}</a>`).join('')}</div>` : ''}
    ${gen.length ? `<h3>${esc(t('parents'))}</h3>${chips(gen)}` : ''}
    ${sp.length ? `<h3>${esc(t('spouses'))}</h3>${chips(sp)}` : ''}
    ${sib.length ? `<h3>${esc(t('siblings'))}</h3>${chips(sib, s => (sibLato[s.id] === 'padre' ? t('r.' + (s.sesso === 'F' ? 'sorella' : 'fratello') + '_p') : sibLato[s.id] === 'madre' ? t('r.' + (s.sesso === 'F' ? 'sorella' : 'fratello') + '_m') : ''))}` : ''}
    ${ch.length ? `<h3>${esc(t('children'))}</h3>${chips(ch)}` : ''}`;
  modal.dataset.id = id;
  overlay.hidden = false;
}
function closeModal() { overlay.hidden = true; clearBig(); }
overlay.addEventListener('click', async e => {
  if (e.target === overlay || e.target.closest('[data-close]')) return closeModal();
  const go = e.target.closest('[data-go]');
  if (go) { closeModal(); focusPerson(go.dataset.go, true); return; }
  const im = e.target.closest('[data-bigimg]');
  if (im) { window.open(im.dataset.bigimg, '_blank', 'noopener'); return; }
  const dc = e.target.closest('[data-doc]');
  if (dc) {
    const p = byId(db, modal.dataset.id), d = p.documenti[+dc.dataset.doc];
    const win = window.open('', '_blank');
    try {
      const r = await fetch(d.file);
      const bytes = await decryptBytes(privKey, await r.arrayBuffer());
      const url = URL.createObjectURL(new Blob([bytes], { type: d.mime || 'application/octet-stream' }));
      if (win) win.location = url; else location.href = url;
    } catch (err) { if (win) win.close(); alert('Documento non leggibile.'); }
  }
});
document.addEventListener('keydown', e => { if (e.key === 'Escape') closeModal(); });

// ---------- ricerca, lingua, riferimento ----------
const q = $('#q'), results = $('#results');
q.addEventListener('input', () => {
  const s = q.value.trim().toLowerCase();
  if (!s) { results.hidden = true; return; }
  const m = db.persone.filter(p => !p.segnaposto && (fullName(p) + ' ' + (p.cognome || '') + ' ' + (p.nome || '')).toLowerCase().includes(s))
    .sort((a, b) => listName(a).localeCompare(listName(b), 'it', { sensitivity: 'base' })).slice(0, 8);
  results.innerHTML = m.map(p => `<button type="button" data-go="${p.id}">${esc(listName(p))} <small>${yearsLabel(p)}</small></button>`).join('') || '';
  results.hidden = !m.length;
});
// Invio: sceglie il primo risultato, come il clic
q.addEventListener('keydown', e => {
  if (e.key !== 'Enter') return;
  const first = results.querySelector('[data-go]');
  if (first) { e.preventDefault(); first.click(); }
});
results.addEventListener('click', e => {
  const b = e.target.closest('[data-go]');
  if (!b) return;
  results.hidden = true; q.value = '';
  focusPerson(b.dataset.go, true);
});
document.addEventListener('click', e => { if (!e.target.closest('.search')) results.hidden = true; });
$('#lang-it').onclick = () => { setLang('it'); render(); };
$('#lang-en').onclick = () => { setLang('en'); render(); };
$('#refSel').onchange = e => {
  refId = e.target.value;
  try { localStorage.setItem('cg_ref', refId); } catch (err) { /* ignore */ }
  // la persona scelta viene portata al centro, evidenziata, con il suo pop-up
  if (refId) focusPerson(refId, true, true);
};

setLang(getLang());
await load();
render();
fit();
const first = location.hash.match(/[#&]p=([\w]+)/);
if (first) focusPerson(first[1], true);
