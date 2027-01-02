import { ritagliaViso } from './ritaglio.js';
import {
  uid, emptyDb, isExUnion, setExUnion, byId, genitoriOf, childrenOf, spousesOf, siblingsOf, fullName, year, normDate,
  splitDb, mergePrivate, buildSteps, candidates, applyRelation, removePerson, sortByBirth,
  missingParents, missingKey, missingKeys, autoLink
} from './model.js';
import { newKey, randomName, encryptBytes, decryptBytes, encryptJson, decryptJson } from './crypto.js';
import { GH, DEFAULTS } from './github.js';
import { makeZip } from './zip.js';

const $ = s => document.querySelector(s);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const ls = {
  get: k => { try { return localStorage.getItem(k) || ''; } catch (e) { return ''; } },
  set: (k, v) => { try { localStorage.setItem(k, v); } catch (e) { /* ignore */ } },
  del: k => { try { localStorage.removeItem(k); } catch (e) { /* ignore */ } }
};
const MAX_DOC = 5 * 1024 * 1024;
const ROLE = { padre: 'Padre', madre: 'Madre', figlio: 'Figlio', figlia: 'Figlia', marito: 'Marito', moglie: 'Moglie', fratello: 'Fratello', sorella: 'Sorella', nonno: 'Nonno', nonna: 'Nonna', zio: 'Zio', zia: 'Zia', cugino: 'Cugino', cugina: 'Cugina', nipote: 'Nipote' };

let db = emptyDb();
let gh = null;
let key = ls.get('cg_key');
let remoteHasPriv = false;
let local = false;
let selected = '';
let mode = 'view'; // view | add
let addCtx = null;
let dirty = false;
const history = [];
const pending = new Map();   // percorso temporaneo -> { bytes, mime }
const previews = new Map();  // percorso temporaneo -> url oggetto
const toDelete = new Set();  // file del repository da eliminare al salvataggio

// ---------- utilità ----------
function status(msg, kind = '') {
  const s = $('#status');
  s.hidden = !msg; s.className = 'status ' + kind; s.textContent = msg || '';
  if (msg) s.scrollIntoView({ block: 'nearest' });
}
function dn(p) {
  if (!p) return '';
  if (p.segnaposto) {
    const di = byId(db, p.segnaposto.di);
    return `${ROLE[p.segnaposto.ruolo] || 'Persona'} di ${di ? (fullName(di) || '(senza nome)') : '?'}`;
  }
  return fullName(p) || '(senza nome)';
}
// negli elenchi: prima il cognome, in ordine alfabetico
const ln = p => (p.segnaposto ? dn(p) : [p.cognome, p.nome].filter(Boolean).join(' ') || '(senza nome)');
const perCognome = (a, b) => (a.cognome || '~').localeCompare(b.cognome || '~', 'it', { sensitivity: 'base' })
  || (a.nome || '').localeCompare(b.nome || '', 'it', { sensitivity: 'base' });
const ys = p => {
  const b = year(p.nascita), d = year(p.morte);
  if (!p.deceduto) return b || '';
  return b && d ? `${b} – ${d}` : b ? String(b) : d ? `– ${d}` : '';
};
function setDirty(v) {
  dirty = v;
  $('#btnSave').disabled = !v || local;
  $('#btnUndo').disabled = !history.length;
  $('#btnSave').textContent = local ? 'Salva (solo prova)' : 'Salva su GitHub';
}
function mutate(fn) {
  history.push(JSON.stringify(db));
  if (history.length > 40) history.shift();
  const res = fn();
  setDirty(true);
  return res;
}
window.addEventListener('beforeunload', e => { if (dirty) { e.preventDefault(); e.returnValue = ''; } });

// ---------- collegamento ----------
$('#owner').value = ls.get('cg_owner') || DEFAULTS.owner;
$('#repo').value = ls.get('cg_repo') || DEFAULTS.repo;
$('#branch').value = ls.get('cg_branch') || DEFAULTS.branch;
$('#token').value = ls.get('cg_token');

function parseKey(s) {
  const m = String(s || '').match(/k=([A-Za-z0-9_-]+)/);
  return m ? m[1] : String(s || '').trim();
}

async function connect() {
  const token = $('#token').value.trim();
  if (!token) return status('Incolla prima il token di GitHub.', 'err');
  gh = new GH({ owner: $('#owner').value.trim(), repo: $('#repo').value.trim(), branch: $('#branch').value.trim() || 'main', token, api: ls.get('cg_api') || undefined });
  status('Mi collego a GitHub…');
  try {
    await gh.check();
    const pub = (await gh.getJson('data/famiglia.json')) || emptyDb();
    const privObj = await gh.getJson('data/riservato.json');
    remoteHasPriv = !!privObj;
    let priv = {};
    if (privObj) {
      if (!key) {
        const k = parseKey(prompt('Incolla qui il LINK RISERVATO (o la chiave) della famiglia, per leggere i dati dei viventi:'));
        if (!k) throw new Error('Serve il link riservato per modificare senza perdere i dati dei viventi.');
        key = k;
      }
      try { priv = await decryptJson(key, privObj); } catch (e) { key = ''; ls.del('cg_key'); throw new Error('Il link riservato non è corretto.'); }
      ls.set('cg_key', key);
    }
    db = mergePrivate(pub, priv);
    if ($('#remember').checked) { ls.set('cg_token', token); } else ls.del('cg_token');
    ls.set('cg_owner', gh.owner); ls.set('cg_repo', gh.repo); ls.set('cg_branch', gh.branch);
    local = false;
    start();
    status('Collegato. Dati caricati.');
  } catch (e) {
    gh = null;
    status(e.message || String(e), 'err');
  }
}
async function startLocal() {
  try {
    const r = await fetch('data/famiglia.json', { cache: 'no-cache' });
    db = await r.json();
    local = true; gh = null;
    start();
    status('Modalità prova: i dati dei viventi sono quelli pubblici e il salvataggio scarica solo dei file.', 'warn');
  } catch (e) { status('Impossibile leggere data/famiglia.json', 'err'); }
}
function start() {
  $('#connect').hidden = true; $('#app').hidden = false;
  ['btnBackup', 'btnKey'].forEach(i => { $('#' + i).disabled = local && i === 'btnBackup'; });
  history.length = 0; setDirty(false);
  selected = db.persone[0] ? db.persone[0].id : '';
  mode = 'view';
  render();
}
$('#btnConnect').onclick = connect;
$('#btnLocal').onclick = startLocal;

// ---------- elenco ----------
function renderList() {
  const f = $('#filter').value.trim().toLowerCase();
  const list = [...db.persone].sort(perCognome);
  $('#list').innerHTML = list.filter(p => !f || (dn(p) + ' | ' + ln(p)).toLowerCase().includes(f)).map(p =>
    `<button type="button" data-sel="${p.id}" class="${p.id === selected ? 'on' : ''}"><span class="${p.segnaposto ? 'ph' : ''}">${esc(ln(p))}</span><small>${esc(ys(p))}</small></button>`).join('');
  const n = db.persone.filter(p => p.segnaposto).length;
  const m = missingParents(db).length;
  $('#todo').hidden = !n && !m;
  $('#todo').innerHTML = (n ? `<div>Da completare: ${n} segnaposto</div>` : '')
    + (m ? `<button type="button" id="b_missing">Genitori mancanti: ${m}</button>` : '');
  if (m) $('#b_missing').onclick = () => { mode = 'missing'; render(); };
}

// ---------- genitori mancanti ----------
function renderMissing() {
  const list = missingParents(db).sort((a, b) => perCognome(a.child, b.child));
  const panel = $('#panel');
  panel.onchange = null;
  panel.innerHTML = `
    <h2>Genitori mancanti</h2>
    <p class="hint">Queste persone sono collegate a un solo genitore, che ha un coniuge. Collega solo se è davvero il padre o la madre; altrimenti (per esempio figlio di un'unione precedente) scegli "Non è suo genitore".</p>
    ${list.length ? list.map((x, i) => `<div class="miss">
      <div><a href="#" data-sel="${x.child.id}"><b>${esc(dn(x.child))}</b></a> risulta solo di ${esc(dn(x.parent))}.
      ${x.other.sesso === 'F' ? 'La madre è' : 'Il padre è'} <b>${esc(dn(x.other))}</b>?</div>
      <div class="row"><button type="button" class="primary" data-link="${i}">Sì, collega</button>
      <button type="button" data-ignore="${i}">Non è suo genitore</button></div>
    </div>`).join('') : '<p>Nessun caso da controllare.</p>'}`;
  panel.onclick = e => {
    const a = e.target.closest('a[data-sel]');
    if (a) { e.preventDefault(); selected = a.dataset.sel; mode = 'view'; render(); return; }
    const l = e.target.closest('[data-link]'), g = e.target.closest('[data-ignore]');
    if (!l && !g) return;
    const x = list[+(l ? l.dataset.link : g.dataset.ignore)];
    try {
      mutate(() => {
        if (l) applyRelation(db, x.child.id, buildSteps('genitore', x.other.sesso), [x.other.id]);
        else db.genitoriIgnorati = [...(db.genitoriIgnorati || []), missingKey(x.child.id, x.other.id)];
      });
      status((l ? 'Collegato.' : 'Segnato come corretto.') + ' Ricorda di premere "Salva su GitHub" per pubblicare.');
    } catch (err) { status(err.message, 'err'); }
    render();
  };
}
$('#filter').oninput = renderList;
$('#list').onclick = e => {
  const b = e.target.closest('[data-sel]');
  if (b) { selected = b.dataset.sel; mode = 'view'; render(); }
};

// ---------- campi persona ----------
function personFields(p = {}) {
  const docs = p.documenti || [];
  return `
  <div class="grid2" id="pf">
    <label>Nome <input id="f_nome" value="${esc(p.nome)}"></label>
    <label>Cognome <input id="f_cognome" value="${esc(p.cognome)}"></label>
    <div class="wide"><label>Sesso</label>
      <div class="radios" id="f_sesso">
        <label><input type="radio" name="sesso" value="M" ${p.sesso === 'M' ? 'checked' : ''}> Maschio</label>
        <label><input type="radio" name="sesso" value="F" ${p.sesso === 'F' ? 'checked' : ''}> Femmina</label>
      </div></div>
    <label>Data di nascita <input id="f_nascita" value="${esc(p.nascita)}" placeholder="21/03/1950, 03/1950 o 1950"></label>
    <label class="inline wide"><input type="checkbox" id="f_deceduto" ${p.deceduto ? 'checked' : ''}> Deceduto/a</label>
    <label id="lbMorte">Data di morte <input id="f_morte" value="${esc(p.morte)}" placeholder="21/03/2010, 03/2010 o 2010"></label>
    <label>Luogo (nascita, residenza…) <input id="f_luogo" value="${esc(p.luogo)}"></label>
    <label class="wide">Note (italiano) <textarea id="f_note">${esc(p.note)}</textarea></label>
    <label class="wide">Note (inglese, facoltative) <textarea id="f_note_en">${esc(p.note_en)}</textarea></label>
  </div>
  <h3>Foto</h3>
  <div class="photo">
    <img id="f_img" alt="" ${p.foto ? `src="${esc(previews.get(p.foto) || p.foto)}"` : 'hidden'}>
    <div>
      <input type="file" id="f_foto" accept="image/*">
      <div class="hint">Della foto viene tenuto solo il viso: controlla il riquadro e conferma. Puoi anche scattarla dal telefono.</div>
      <label>Didascalia (facoltativa) <input id="f_did" value="${esc(p.didascalia)}"></label>
      <button type="button" id="f_fotodel" ${p.foto ? '' : 'hidden'}>Togli la foto</button>
    </div>
  </div>
  <h3>Documenti (PDF o scansioni, massimo 5 MB ciascuno)</h3>
  <div class="doclist" id="f_docs">${docs.map((d, i) => docRow(d, i)).join('')}</div>
  <div class="row">
    <label>Titolo (obbligatorio) <input id="f_doctitle" placeholder="es. Atto di nascita" required></label>
    <label>File <input type="file" id="f_docfile" accept=".pdf,image/*"></label>
    <button type="button" id="f_docadd">Aggiungi documento</button>
  </div>
  <div class="hint">I documenti delle persone in vita sono cifrati: si aprono solo con il link riservato.</div>`;
}
const docRow = (d, i) => `<div class="d"><span>${esc(d.titolo || d.nome || 'Documento')} <small class="hint">${d.pending ? '(da salvare)' : ''}</small></span><button type="button" data-docdel="${i}" class="danger">Togli</button></div>`;

let formDocs = [];   // documenti del form in corso
let formFoto = '';
let formFotoOld = '';

function bindFields(p) {
  formDocs = (p.documenti || []).map(d => ({ ...d }));
  formFoto = p.foto || '';
  formFotoOld = p.foto || '';
  const upd = () => { $('#lbMorte').style.display = $('#f_deceduto').checked ? '' : 'none'; };
  $('#f_deceduto').onchange = upd; upd();
  $('#f_foto').onchange = async e => {
    const f = e.target.files[0]; if (!f) return;
    try {
      const taglio = await ritagliaViso(f);
      e.target.value = '';
      if (!taglio) return;
      const { bytes, url } = taglio;
      const path = `media/${randomName(10)}.jpg`;
      pending.set(path, { bytes, mime: 'image/jpeg' }); previews.set(path, url);
      if (formFoto && pending.has(formFoto)) pending.delete(formFoto);
      formFoto = path;
      $('#f_img').src = url; $('#f_img').hidden = false; $('#f_fotodel').hidden = false;
    } catch (err) { status('Foto non leggibile: ' + err.message, 'err'); }
  };
  $('#f_fotodel').onclick = () => { formFoto = ''; $('#f_img').hidden = true; $('#f_fotodel').hidden = true; $('#f_foto').value = ''; };
  const drawDocs = () => { $('#f_docs').innerHTML = formDocs.map(docRow).join(''); };
  $('#f_docs').onclick = e => { const b = e.target.closest('[data-docdel]'); if (b) { formDocs.splice(+b.dataset.docdel, 1); drawDocs(); } };
  $('#f_docadd').onclick = async () => {
    const titolo = $('#f_doctitle').value.trim();
    if (!titolo) {
      const t = $('#f_doctitle');   // avviso accanto al campo, oltre a quello in cima alla pagina
      t.value = ''; t.reportValidity();
      return status('Scrivi il titolo del documento: è obbligatorio.', 'err');
    }
    const f = $('#f_docfile').files[0];
    if (!f) return status('Scegli prima un file.', 'err');
    if (f.size > MAX_DOC) return status(`Il file pesa ${(f.size / 1048576).toFixed(1)} MB: il massimo è 5 MB.`, 'err');
    const bytes = new Uint8Array(await f.arrayBuffer());
    const ext = (f.name.split('.').pop() || 'bin').toLowerCase().replace(/[^a-z0-9]/g, '').slice(0, 5) || 'bin';
    const tmp = `tmp/${randomName(8)}.${ext}`;
    pending.set(tmp, { bytes, mime: f.type || (ext === 'pdf' ? 'application/pdf' : 'application/octet-stream') });
    formDocs.push({ titolo, file: tmp, nome: f.name, mime: f.type || 'application/octet-stream', enc: false, pending: true });
    $('#f_doctitle').value = ''; $('#f_docfile').value = '';
    status('');
    drawDocs();
  };
}

function readFields() {
  const v = id => $('#' + id).value.trim();
  const sesso = (document.querySelector('input[name=sesso]:checked') || {}).value || '';
  const nascita = normDate(v('f_nascita')), morte = normDate(v('f_morte'));
  if (nascita === null) throw new Error('Data di nascita non valida. Usa 21/03/1950, 03/1950 oppure 1950.');
  const deceduto = $('#f_deceduto').checked;
  if (deceduto && morte === null) throw new Error('Data di morte non valida. Usa 21/03/2010, 03/2010 oppure 2010.');
  if (!v('f_nome') && !v('f_cognome')) throw new Error('Scrivi almeno il nome o il cognome.');
  if (!sesso) throw new Error('Indica il sesso (serve per i legami di parentela).');
  return {
    nome: v('f_nome'), cognome: v('f_cognome'), sesso, nascita: nascita || '', deceduto,
    morte: deceduto ? (morte || '') : '', luogo: v('f_luogo'), note: $('#f_note').value.trim(), note_en: $('#f_note_en').value.trim(),
    foto: formFoto, didascalia: formFoto ? v('f_did') : '', documenti: formDocs.map(d => ({ ...d }))
  };
}
// Segna da eliminare i file sostituiti o tolti.
function trackRemoved(oldP, data) {
  if (oldP && oldP.foto && oldP.foto !== data.foto && !pending.has(oldP.foto) && oldP.foto.startsWith('media/')) toDelete.add(oldP.foto);
  for (const d of (oldP && oldP.documenti) || []) {
    if (!d.pending && !data.documenti.some(x => x.file === d.file)) toDelete.add(d.file);
  }
}

// ---------- pannello ----------
function render() {
  renderList();
  const panel = $('#panel');
  if (!db.persone.length) {
    mode = 'first';
    panel.innerHTML = `<h2>Prima persona</h2><p class="hint">L'albero è vuoto: inserisci la prima persona (la radice).</p>${personFields({})}<div class="btns"><button class="primary" id="b_first" type="button">Aggiungi</button></div>`;
    bindFields({});
    $('#b_first').onclick = () => {
      try {
        const d = readFields();
        mutate(() => { const p = { id: uid(), genitori: [], ...d }; db.persone.push(p); selected = p.id; });
        mode = 'view'; render();
      } catch (e) { status(e.message, 'err'); }
    };
    return;
  }
  const p = byId(db, selected) || db.persone[0];
  selected = p.id;
  if (mode === 'missing') return renderMissing();
  if (mode === 'add') return renderAdd(p);
  renderView(p);
}

function relLine(title, list, extra) {
  if (!list.length) return '';
  return `<div><b>${title}:</b> ${list.map(x => `<a href="#" data-sel="${x.id}">${esc(dn(x))}</a>${extra ? extra(x) : ''}`).join(', ')}</div>`;
}
function renderView(p) {
  const gen = genitoriOf(db, p), sp = spousesOf(db, p.id), ch = sortByBirth(childrenOf(db, p.id)), sib = siblingsOf(db, p);
  $('#panel').innerHTML = `
    <h2>${esc(dn(p))}${p.segnaposto ? ' <small class="hint">(segnaposto: compila i dati per completarlo)</small>' : ''}</h2>
    <div class="relinfo">
      ${relLine('Genitori', gen, x => ` <button type="button" class="unlink" data-unlink="${x.id}">scollega</button>`)}${sp.length ? `<div><b>Coniugi:</b> ${sp.map(s => `<span class="spx"><a href="#" data-sel="${s.id}">${esc(dn(s))}</a> <label class="exlab"><input type="checkbox" data-ex="${s.id}"${isExUnion(db, p.id, s.id) ? ' checked' : ''}> ex (divorziati/separati)</label></span>`).join(' &nbsp; ')}</div>` : ''}${relLine('Figli', ch)}
      ${sib.length ? `<div><b>Fratelli e sorelle:</b> ${sib.map(s => `<a href="#" data-sel="${s.p.id}">${esc(dn(s.p))}</a>${s.lato === 'padre' ? ' (di padre)' : s.lato === 'madre' ? ' (di madre)' : ''}`).join(', ')}</div>` : ''}
      ${!gen.length && !sp.length && !ch.length && !sib.length ? '<span class="hint">Nessun legame.</span>' : ''}
    </div>
    <h3>Aggiungi un parente di ${esc(dn(p))}</h3>
    <div class="relbtns">
      ${[['genitore', 'Genitore'], ['figlio', 'Figlio/a'], ['coniuge', 'Coniuge'], ['fratello', 'Fratello/sorella'], ['nonno', 'Nonno/a'], ['zio', 'Zio/a'], ['cugino', 'Cugino/a'], ['nipote', 'Nipote']]
        .map(([r, l]) => `<button type="button" data-add="${r}">+ ${l}</button>`).join('')}
    </div>
    <h3>Dati della persona</h3>
    ${personFields(p)}
    <div class="btns">
      <button class="primary" id="b_save" type="button">Salva i dati</button>
      <button class="danger" id="b_del" type="button">Elimina questa persona</button>
    </div>`;
  bindFields(p);
  $('#panel').onchange = e => {
    const c = e.target.closest('input[data-ex]');
    if (c) { mutate(() => setExUnion(db, p.id, c.dataset.ex, c.checked)); render(); }
  };
  $('#panel').onclick = e => {
    const a = e.target.closest('a[data-sel]');
    if (a) { e.preventDefault(); selected = a.dataset.sel; render(); return; }
    const u = e.target.closest('[data-unlink]');
    if (u) {
      const g = byId(db, u.dataset.unlink);
      if (!confirm(`${dn(g)} non è genitore di ${dn(p)}?\nIl legame viene tolto; nessuna persona viene eliminata.`)) return;
      mutate(() => {
        p.genitori = p.genitori.filter(id => id !== g.id);
        db.genitoriIgnorati = [...(db.genitoriIgnorati || []), missingKey(p.id, g.id)];
      });
      status('Scollegato. Ricorda di premere "Salva su GitHub" per pubblicare.');
      render(); return;
    }
    const b = e.target.closest('[data-add]');
    if (b) { addCtx = { baseId: p.id, rel: b.dataset.add, sex: '', o: { lato: 'padre', latoFr: 'both', zioSex: 'M', via: 'figlio', viaSex: 'M' }, choices: [], altro: undefined }; mode = 'add'; render(); }
  };
  $('#b_save').onclick = () => {
    try {
      const d = readFields();
      mutate(() => { trackRemoved(p, d); Object.assign(p, d); if (p.segnaposto) delete p.segnaposto; });
      status('Dati salvati nell\'elenco. Ricorda di premere "Salva su GitHub" per pubblicare.', '');
      render();
    } catch (e) { status(e.message, 'err'); }
  };
  $('#b_del').onclick = () => {
    const n = childrenOf(db, p.id).length;
    if (!confirm(`Eliminare ${dn(p)}?${n ? `\nHa ${n} figli/e: resteranno nell'albero ma senza questo genitore.` : ''}\nPuoi annullare con il pulsante "Annulla" prima di salvare.`)) return;
    mutate(() => { for (const d of p.documenti || []) if (!d.pending) toDelete.add(d.file); if (p.foto && !pending.has(p.foto) && p.foto.startsWith('media/')) toDelete.add(p.foto); removePerson(db, p.id); });
    selected = db.persone[0] ? db.persone[0].id : ''; render();
  };
}

// ---------- aggiungi parente ----------
const REL_TITLE = { genitore: 'Genitore', figlio: 'Figlio/a', coniuge: 'Coniuge', fratello: 'Fratello/sorella', nonno: 'Nonno/a', zio: 'Zio/a', cugino: 'Cugino/a', nipote: 'Nipote' };
function renderAdd(base) {
  const c = addCtx;
  $('#panel').innerHTML = `
    <h2>Aggiungi ${REL_TITLE[c.rel]} di ${esc(dn(base))}</h2>
    <div class="grid2">
      <div class="wide"><label>Sesso della nuova persona</label>
        <div class="radios" id="r_sesso">
          <label><input type="radio" name="rsesso" value="M" ${c.sex === 'M' ? 'checked' : ''}> Maschio</label>
          <label><input type="radio" name="rsesso" value="F" ${c.sex === 'F' ? 'checked' : ''}> Femmina</label>
        </div></div>
    </div>
    <div id="relOpts"></div>
    <h3>Dati della nuova persona</h3>
    <div id="pfbox">${personFields({ sesso: c.sex })}</div>
    <div class="btns">
      <button class="primary" id="b_ok" type="button">Aggiungi</button>
      <button id="b_cancel" type="button">Annulla</button>
    </div>`;
  bindFields({});
  const sync = () => { c.sex = (document.querySelector('input[name=rsesso]:checked') || {}).value || ''; const m = document.querySelector('input[name=sesso][value="' + c.sex + '"]'); if (m) m.checked = true; c.choices = []; drawOpts(base); };
  $('#r_sesso').onchange = sync;
  $('#f_sesso').onchange = () => { const v = (document.querySelector('input[name=sesso]:checked') || {}).value; const m = document.querySelector('input[name=rsesso][value="' + v + '"]'); if (m) { m.checked = true; sync(); } };
  drawOpts(base);
  $('#b_cancel').onclick = () => { mode = 'view'; render(); };
  $('#b_ok').onclick = () => {
    try {
      if (!c.sex) throw new Error('Scegli il sesso della persona.');
      const steps = buildSteps(c.rel, c.sex, c.o);
      const choices = resolveChoices(base.id, steps);
      // persona già presente: si collega soltanto, senza leggere il modulo dei dati
      const d = choices[steps.length - 1] === 'new' ? readFields() : null;
      if (d && d.sesso !== c.sex) throw new Error('Il sesso scelto non coincide.');
      let newId, linked = [];
      mutate(() => {
        const before = missingKeys(db);
        newId = applyRelation(db, base.id, steps, choices, d, c.rel === 'figlio' ? { altroGenitore: c.altro } : {});
        // scelta esplicita di un solo genitore: non si completa da sola
        const unSolo = (c.rel === 'figlio' && c.altro === '') || (c.rel === 'fratello' && c.o.latoFr !== 'both');
        linked = autoLink(db, before, new Set(unSolo ? [newId] : []));
      });
      selected = newId; mode = 'view';
      const auto = linked.map(x => `${dn(x.child)} → ${dn(x.other)}`).join('; ');
      status('Aggiunto.' + (auto ? ` Collegati in automatico anche i genitori: ${auto} (se è sbagliato premi "Annulla").` : '')
        + ' Ricorda di premere "Salva su GitHub" per pubblicare.');
      render();
    } catch (e) { status(e.message, 'err'); }
  };
}

function resolveChoices(baseId, steps) {
  const out = []; let cur = baseId;
  steps.forEach((st, i) => {
    const last = i === steps.length - 1;
    const cands = cur ? candidates(db, cur, st, last) : [];
    let ch = addCtx.choices[i];
    if (ch === undefined) ch = last ? 'new' : (cands[0] ? cands[0].id : 'new');
    if (ch !== 'new' && !cands.some(x => x.id === ch)) ch = 'new';
    out.push(ch); cur = ch === 'new' ? null : ch;
  });
  return out;
}

function drawOpts(base) {
  const c = addCtx, o = c.o, box = $('#relOpts');
  let h = '';
  const sel = (id, val, opts) => `<label>${opts.label}<select id="${id}">${opts.items.map(([v, l]) => `<option value="${v}" ${v === val ? 'selected' : ''}>${esc(l)}</option>`).join('')}</select></label>`;
  const bn = dn(base);
  if (['nonno', 'zio', 'cugino'].includes(c.rel)) h += sel('o_lato', o.lato, { label: 'Dal lato di', items: [['padre', 'padre di ' + bn], ['madre', 'madre di ' + bn]] });
  if (c.rel === 'fratello') h += sel('o_latoFr', o.latoFr, { label: 'Genitori in comune', items: [['both', 'Stessi genitori'], ['padre', 'Solo il padre (fratello/sorella di padre)'], ['madre', 'Solo la madre (fratello/sorella di madre)']] });
  if (c.rel === 'cugino') h += sel('o_zioSex', o.zioSex, { label: 'È figlio/a di', items: [['M', 'uno zio (fratello del genitore)'], ['F', 'una zia (sorella del genitore)']] });
  if (c.rel === 'nipote') {
    h += sel('o_via', o.via, { label: 'È figlio/a di', items: [['figlio', 'un figlio o una figlia di ' + bn], ['fratello', 'un fratello o una sorella di ' + bn]] });
    h += sel('o_viaSex', o.viaSex, { label: o.via === 'fratello' ? 'Quel fratello/sorella è' : 'Quel figlio/a è', items: [['M', o.via === 'fratello' ? 'un fratello' : 'un figlio'], ['F', o.via === 'fratello' ? 'una sorella' : 'una figlia']] });
  }
  if (c.rel === 'figlio') {
    const sp = spousesOf(db, base.id);
    // se c'è un solo coniuge attuale, è già proposto come altro genitore (si può cambiare)
    const attuali = sp.filter(s => !isExUnion(db, base.id, s.id));
    if (c.altro === undefined && sp.length) c.altro = sp.length === 1 ? sp[0].id : attuali.length === 1 ? attuali[0].id : '';
    if (sp.length) h += sel('o_altro', c.altro, { label: 'Altro genitore', items: [['', 'Nessuno / non indicato'], ...[...sp].sort(perCognome).map(s => [s.id, ln(s)])] });
  }
  // persone di collegamento (devono esistere) e scelta tra persona nuova o già presente
  let esistente = false;
  if (c.sex) {
    const steps = buildSteps(c.rel, c.sex, o);
    let cur = base.id;
    for (let i = 0; i < steps.length; i++) {
      const st = steps[i], last = i === steps.length - 1;
      const cands = candidates(db, cur, st, last);
      if (!last && !cands.length) {
        h += `<div class="hint wide"><b>Prima inserisci ${esc((ROLE[st.role] || 'la persona').toLowerCase())}</b> di ${esc(dn(byId(db, cur)))}: l'albero non crea persone ipotizzate.</div>`;
        break;
      }
      let ch = c.choices[i];
      if (ch === undefined) ch = last ? 'new' : cands[0].id;
      if (ch !== 'new' && !cands.some(x => x.id === ch)) ch = last ? 'new' : cands[0].id;
      const label = last ? 'È una persona già nell\'albero?' : `Quale ${(ROLE[st.role] || 'persona').toLowerCase()}?`;
      const items = [...(last ? [['new', 'No, è una persona nuova']] : []), ...[...cands].sort(perCognome).map(x => [x.id, (last ? 'Sì, collega: ' : '') + ln(x)])];
      h += `<label class="wide">${label}<select data-step="${i}">${items.map(([v, l]) => `<option value="${v}" ${v === ch ? 'selected' : ''}>${esc(l)}</option>`).join('')}</select></label>`;
      if (last) esistente = ch !== 'new';
      cur = ch;
    }
  } else h += '<div class="hint">Scegli il sesso per continuare.</div>';
  $('#pfbox').hidden = esistente;
  $('#pfbox').previousElementSibling.hidden = esistente;
  box.innerHTML = `<div class="grid2">${h}</div>`;
  box.querySelectorAll('select').forEach(s => {
    s.onchange = () => {
      if (s.dataset.step !== undefined) { const i = +s.dataset.step; c.choices[i] = s.value; c.choices.length = i + 1; }
      else {
        if (s.id === 'o_lato') o.lato = s.value;
        if (s.id === 'o_latoFr') o.latoFr = s.value;
        if (s.id === 'o_zioSex') o.zioSex = s.value;
        if (s.id === 'o_via') o.via = s.value;
        if (s.id === 'o_viaSex') o.viaSex = s.value;
        if (s.id === 'o_altro') c.altro = s.value;
        c.choices = [];
      }
      drawOpts(base);
    };
  });
}

// ---------- salvataggio ----------
const extOf = p => ((p.split('.').pop()) || 'bin');
async function saveAll() {
  if (local) return downloadLocal();
  if (!gh) return status('Non sei collegato a GitHub.', 'err');
  $('#btnSave').disabled = true;
  try {
    if (!key) { key = newKey(); ls.set('cg_key', key); }
    const uploads = [];
    const del = [...toDelete];
    const work = JSON.parse(JSON.stringify(db));
    for (const p of work.persone) {
      if (p.foto && pending.has(p.foto)) {
        const path = p.foto; // percorso già definitivo in media/
        uploads.push([path, pending.get(path).bytes]);
      }
      for (const d of p.documenti || []) {
        const want = !p.deceduto;
        if (pending.has(d.file)) {
          const e = pending.get(d.file);
          const np = `docs/${randomName(14)}.${want ? 'enc' : extOf(d.file)}`;
          uploads.push([np, want ? await encryptBytes(key, e.bytes) : e.bytes]);
          d.file = np; d.enc = want; delete d.pending;
        } else if (!!d.enc !== want) {
          const f = await gh.getFile(d.file);
          if (!f) throw new Error('Documento non trovato: ' + d.file);
          const plain = d.enc ? await decryptBytes(key, f.bytes) : f.bytes;
          const np = `docs/${randomName(14)}.${want ? 'enc' : (((d.nome || '').split('.').pop()) || 'pdf').toLowerCase().replace(/[^a-z0-9]/g, '').slice(0, 5) || 'pdf'}`;
          uploads.push([np, want ? await encryptBytes(key, plain) : plain]);
          del.push(d.file); d.file = np; d.enc = want;
        }
      }
    }
    // non cancellare mai un file ancora in uso (es. dopo un "Annulla")
    const inUse = new Set();
    for (const p of work.persone) { if (p.foto) inUse.add(p.foto); for (const d of p.documenti || []) inUse.add(d.file); }
    for (let k = del.length - 1; k >= 0; k--) if (inUse.has(del[k])) del.splice(k, 1);
    let i = 0; const total = uploads.length + 2 + del.length;
    for (const [path, bytes] of uploads) { status(`Salvo i file… (${++i}/${total})`); await gh.putFile(path, bytes, 'Aggiunto ' + path); }
    const { pub, priv } = splitDb(work);
    status(`Salvo i dati… (${++i}/${total})`);
    await gh.putJson('data/famiglia.json', pub, 'Aggiornamento albero');
    await gh.putJson('data/riservato.json', await encryptJson(key, priv), 'Aggiornamento dati riservati');
    for (const f of del) { status(`Pulizia… (${++i}/${total})`); await gh.deleteFile(f, 'Rimosso ' + f); }
    db = work; pending.clear(); toDelete.clear();
    for (const [, u] of previews) URL.revokeObjectURL(u);
    previews.clear();
    history.length = 0; setDirty(false);
    remoteHasPriv = true;
    status('Salvato su GitHub. Il sito si aggiorna in uno o due minuti.');
    render();
  } catch (e) {
    status('Salvataggio non riuscito: ' + (e.message || e), 'err');
    setDirty(true);
  }
}
async function downloadLocal() {
  if (!key) { key = newKey(); ls.set('cg_key', key); }
  const { pub, priv } = splitDb(db);
  const dl = (name, text) => { const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([text], { type: 'application/json' })); a.download = name; a.click(); };
  dl('famiglia.json', JSON.stringify(pub, null, 1));
  dl('riservato.json', JSON.stringify(await encryptJson(key, priv), null, 1));
  status('Prova: scaricati famiglia.json e riservato.json (foto e documenti non inclusi).', 'warn');
}
$('#btnSave').onclick = saveAll;
$('#btnUndo').onclick = () => {
  if (!history.length) return;
  db = JSON.parse(history.pop());
  if (!byId(db, selected)) selected = db.persone[0] ? db.persone[0].id : '';
  setDirty(true); mode = 'view'; render();
};

// ---------- backup e link riservato ----------
$('#btnBackup').onclick = async () => {
  if (!gh) return;
  try {
    const files = [];
    const walk = async dir => {
      for (const it of await gh.list(dir)) {
        if (it.type === 'dir') await walk(it.path);
        else { status('Backup: ' + it.path); const f = await gh.getFile(it.path); if (f) files.push({ name: it.path, bytes: f.bytes }); }
      }
    };
    for (const d of ['data', 'media', 'docs']) await walk(d);
    const blob = makeZip(files);
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = `backup-albero-${new Date().toISOString().slice(0, 10)}.zip`;
    a.click();
    status(`Backup scaricato (${files.length} file). Conservalo in un posto sicuro, insieme al link riservato.`);
  } catch (e) { status('Backup non riuscito: ' + e.message, 'err'); }
};
$('#btnKey').onclick = () => {
  if (!key) { key = newKey(); ls.set('cg_key', key); }
  const link = `${location.origin}${location.pathname.replace(/admin\.html$/, '')}#k=${key}`;
  $('#keyModal').innerHTML = `<button class="x" type="button" id="keyX">✕</button>
    <h2>Link riservato</h2>
    <p>Chi apre il sito con questo link vede anche date complete, note e documenti delle persone in vita. Mandalo solo ai familiari di cui ti fidi.</p>
    <div class="keybox">${esc(link)}</div>
    <p class="hint"><b>Conservalo bene</b> (anche nel backup): se lo perdi, i dati riservati cifrati non si possono più leggere. Senza di esso il sito mostra solo i dati pubblici.</p>
    <div class="btns"><button type="button" id="keyCopy" class="primary">Copia il link</button></div>`;
  $('#keyOverlay').hidden = false;
  $('#keyX').onclick = () => { $('#keyOverlay').hidden = true; };
  $('#keyCopy').onclick = async () => { try { await navigator.clipboard.writeText(link); status('Link copiato.'); } catch (e) { status('Seleziona il link e copialo a mano.', 'warn'); } };
};
$('#keyOverlay').onclick = e => { if (e.target.id === 'keyOverlay') e.target.hidden = true; };
