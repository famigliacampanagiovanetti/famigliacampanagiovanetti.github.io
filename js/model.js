// Modello dati dell'albero: persone, unioni, relazioni, privacy.
//
// db = { versione: 1, persone: [ { id, nome, cognome, sesso:'M'|'F', genitori:[id,id],
//        nascita, morte, deceduto, luogo, note, note_en, foto, didascalia,
//        documenti:[{titolo,file,enc,mime,nome}], segnaposto?:{ruolo,di} } ],
//        unioni: [ [idA, idB] ] }

export const uid = () => 'p' + Math.random().toString(36).slice(2, 8) + Date.now().toString(36).slice(-3);
export const emptyDb = () => ({ versione: 1, persone: [], unioni: [] });
export const byId = (db, id) => db.persone.find(p => p.id === id);
export const year = s => (s ? String(s).slice(0, 4) : '');

// ---------- date ----------
const pad = n => String(n).padStart(2, '0');
// Accetta 1950, 03/1950, 21/03/1950, 1950-03-21. Ritorna '' se vuoto, null se non valido.
export function normDate(s) {
  s = (s || '').trim();
  if (!s) return '';
  let m;
  if ((m = s.match(/^(\d{1,2})[/\-.](\d{1,2})[/\-.](\d{4})$/))) return `${m[3]}-${pad(m[2])}-${pad(m[1])}`;
  if ((m = s.match(/^(\d{1,2})[/\-.](\d{4})$/))) return `${m[2]}-${pad(m[1])}`;
  if (/^\d{4}(-\d{2}(-\d{2})?)?$/.test(s)) return s;
  return null;
}

// ---------- accessi ----------
export const isLiving = p => !p.deceduto;
export const genitoriOf = (db, p) => (p.genitori || []).map(id => byId(db, id)).filter(Boolean);
export const childrenOf = (db, id) => db.persone.filter(c => (c.genitori || []).includes(id));
export function spousesOf(db, id) {
  return db.unioni.filter(u => u.includes(id)).map(u => byId(db, u[0] === id ? u[1] : u[0])).filter(Boolean);
}
export function addUnion(db, a, b) {
  if (a === b) return;
  if (!db.unioni.some(u => u.includes(a) && u.includes(b))) db.unioni.push([a, b]);
}
// Unione terminata (ex coniuge): terzo elemento 1 nella coppia [a, b, 1]
export const isExUnion = (db, a, b) => db.unioni.some(u => u.includes(a) && u.includes(b) && u[2]);
export function setExUnion(db, a, b, ex) {
  const u = db.unioni.find(x => x.includes(a) && x.includes(b));
  if (!u) return;
  u.length = 2;
  if (ex) u.push(1);
}
// Fratelli/sorelle con indicazione del lato: 'both' | 'padre' | 'madre'
export function siblingsOf(db, p) {
  const out = [];
  const gen = genitoriOf(db, p);
  if (!gen.length) return out;
  for (const x of db.persone) {
    if (x.id === p.id) continue;
    const shared = gen.filter(g => (x.genitori || []).includes(g.id));
    if (!shared.length) continue;
    let lato = 'both';
    if (gen.length > 1 && shared.length < gen.length) lato = shared[0].sesso === 'F' ? 'madre' : 'padre';
    else if (gen.length === 1 && (x.genitori || []).length > 1) lato = 'both';
    out.push({ p: x, lato });
  }
  return out;
}
export function sortByBirth(list) {
  return [...list].sort((a, b) => (year(a.nascita) || '9999').localeCompare(year(b.nascita) || '9999') || (a.nome || '').localeCompare(b.nome || ''));
}
export const fullName = p => [p.nome, p.cognome].filter(Boolean).join(' ');

// ---------- privacy: pubblico / riservato ----------
// Dei viventi il file pubblico contiene solo nome, cognome, anno di nascita e foto.
// Tutto il resto finisce nel file riservato (cifrato).
export function splitDb(db) {
  const pub = { versione: 1, persone: [], unioni: db.unioni.map(u => [...u]) };
  const priv = {};
  for (const p of db.persone) {
    const q = { id: p.id, nome: p.nome || '', cognome: p.cognome || '', sesso: p.sesso || '', genitori: [...(p.genitori || [])] };
    if (p.segnaposto) q.segnaposto = p.segnaposto;
    if (p.foto) { q.foto = p.foto; if (p.didascalia) q.didascalia = p.didascalia; }
    if (p.deceduto) {
      q.deceduto = true;
      for (const k of ['nascita', 'morte', 'luogo', 'note', 'note_en']) if (p[k]) q[k] = p[k];
      if (p.documenti && p.documenti.length) q.documenti = p.documenti;
    } else {
      if (p.nascita) q.nascita = year(p.nascita);
      const r = {};
      for (const k of ['nascita', 'luogo', 'note', 'note_en']) if (p[k]) r[k] = p[k];
      if (p.documenti && p.documenti.length) r.documenti = p.documenti;
      if (Object.keys(r).length) priv[p.id] = r;
    }
    pub.persone.push(q);
  }
  if ((db.genitoriIgnorati || []).length) pub.genitoriIgnorati = [...db.genitoriIgnorati];
  return { pub, priv };
}
export function mergePrivate(pub, priv) {
  const db = JSON.parse(JSON.stringify(pub));
  for (const p of db.persone) if (priv && priv[p.id]) Object.assign(p, priv[p.id]);
  return db;
}

// ---------- relazioni: passi ----------
const S = (t, sex, role, extra = {}) => ({ t, sex, role, ...extra });

// rel: genitore | figlio | coniuge | fratello | nonno | zio | cugino | nipote
// sex: 'M' | 'F' (sesso della nuova persona)
// o: { lato:'padre'|'madre', latoFr:'both'|'padre'|'madre', zioSex, via:'figlio'|'fratello', viaSex }
export function buildSteps(rel, sex, o = {}) {
  const g = (m, f) => (sex === 'M' ? m : f);
  const latoSex = o.lato === 'madre' ? 'F' : 'M';
  const latoRole = o.lato === 'madre' ? 'madre' : 'padre';
  switch (rel) {
    case 'genitore': return [S('up', sex, g('padre', 'madre'))];
    case 'figlio': return [S('down', sex, g('figlio', 'figlia'))];
    case 'coniuge': return [S('spouse', sex, g('marito', 'moglie'))];
    case 'fratello': return [S('sib', sex, g('fratello', 'sorella'), { lato: o.latoFr || 'both' })];
    case 'nonno': return [S('up', latoSex, latoRole), S('up', sex, g('nonno', 'nonna'))];
    case 'zio': return [S('up', latoSex, latoRole), S('sib', sex, g('zio', 'zia'), { lato: 'both' })];
    case 'cugino': return [
      S('up', latoSex, latoRole),
      S('sib', o.zioSex === 'F' ? 'F' : 'M', o.zioSex === 'F' ? 'zia' : 'zio', { lato: 'both' }),
      S('down', sex, g('cugino', 'cugina'))
    ];
    case 'nipote':
      if (o.via === 'fratello') {
        const vs = o.viaSex === 'F' ? 'F' : 'M';
        return [S('sib', vs, vs === 'F' ? 'sorella' : 'fratello', { lato: 'both' }), S('down', sex, 'nipote')];
      } else {
        const vs = o.viaSex === 'F' ? 'F' : 'M';
        return [S('down', vs, vs === 'F' ? 'figlia' : 'figlio'), S('down', sex, 'nipote')];
      }
    default: throw new Error('Relazione sconosciuta: ' + rel);
  }
}

function sibCandidates(db, from, sex, lato) {
  const gen = genitoriOf(db, from);
  if (!gen.length) return [];
  let need;
  if (lato === 'padre') need = gen.filter(g => g.sesso !== 'F').slice(0, 1);
  else if (lato === 'madre') need = gen.filter(g => g.sesso === 'F').slice(0, 1);
  else need = gen;
  if (!need.length) return [];
  return db.persone.filter(x => x.id !== from.id && (sex ? x.sesso === sex : true) &&
    need.every(g => (x.genitori || []).includes(g.id)));
}

// Regola: non si creano mai persone ipotizzate. Ogni persona di collegamento deve essere
// già inserita; l'unica persona nuova è quella di cui si compilano i dati.
// Passi intermedi: i parenti già registrati. Ultimo passo: chiunque sia già nell'albero.
export function candidates(db, fromId, step, isLast) {
  const from = byId(db, fromId);
  if (!from) return [];
  if (isLast) return db.persone.filter(p => p.id !== fromId && p.sesso === step.sex && !linkError(db, from, step, p));
  if (step.t === 'up') return genitoriOf(db, from).filter(p => p.sesso === step.sex);
  if (step.t === 'down') return childrenOf(db, fromId).filter(p => p.sesso === step.sex);
  if (step.t === 'spouse') return spousesOf(db, fromId).filter(p => p.sesso === step.sex);
  if (step.t === 'sib') return sibCandidates(db, from, step.sex, step.lato);
  return [];
}

// genitori che un fratello/sorella di `from` deve avere
function sibParents(db, from, lato) {
  const gen = genitoriOf(db, from);
  if (lato === 'padre') return gen.filter(g => g.sesso !== 'F').slice(0, 1);
  if (lato === 'madre') return gen.filter(g => g.sesso === 'F').slice(0, 1);
  return gen;
}
const isAncestor = (db, a, p, seen = new Set()) => genitoriOf(db, p).some(g =>
  g.id === a || (!seen.has(g.id) && seen.add(g.id) && isAncestor(db, a, g, seen)));
const parentsError = (db, child, extra) => {
  const all = [...new Set([...(child.genitori || []), ...extra])].map(id => byId(db, id)).filter(Boolean);
  if (all.length > 2 || (all.length === 2 && all[0].sesso === all[1].sesso)) return 'I genitori non coincidono con quelli già registrati.';
  return '';
};

// Perché il legame tra `from` e la persona `p` non è possibile ('' = si può fare).
function linkError(db, from, step, p, extra = {}) {
  if (p.id === from.id) return 'È la stessa persona.';
  if (step.t === 'up') {
    if ((from.genitori || []).includes(p.id)) return 'È già suo genitore.';
    if (isAncestor(db, from.id, p)) return 'È un suo discendente.';
    return parentsError(db, from, [p.id]);
  }
  if (step.t === 'spouse') return spousesOf(db, from.id).some(s => s.id === p.id) ? 'Sono già coniugi.' : '';
  if (step.t === 'down') {
    if ((p.genitori || []).includes(from.id)) return 'È già suo figlio.';
    if (p.id === extra.altroGenitore || isAncestor(db, p.id, from)) return 'È un suo antenato o l\'altro genitore.';
    return parentsError(db, p, [from.id, ...(extra.altroGenitore ? [extra.altroGenitore] : [])]);
  }
  if (step.t === 'sib') {
    const gen = sibParents(db, from, step.lato);
    if (!gen.length) return 'Prima inserisci il genitore che hanno in comune.';
    if (gen.every(g => (p.genitori || []).includes(g.id))) return 'Sono già fratelli.';
    if (gen.some(g => g.id === p.id) || isAncestor(db, p.id, from)) return 'È un suo antenato.';
    return parentsError(db, p, gen.map(g => g.id));
  }
  return 'Passo sconosciuto';
}

function link(db, from, step, p, extra) {
  if (step.t === 'spouse') return addUnion(db, from.id, p.id);
  if (step.t === 'up') {
    const other = genitoriOf(db, from)[0];
    from.genitori = [...(from.genitori || []), p.id];
    if (other) addUnion(db, other.id, p.id);
    return;
  }
  const add = step.t === 'sib' ? sibParents(db, from, step.lato).map(g => g.id)
    : [from.id, ...(byId(db, extra.altroGenitore) && extra.altroGenitore !== from.id ? [extra.altroGenitore] : [])];
  p.genitori = [...new Set([...(p.genitori || []), ...add])];
  if (step.t === 'down' && add.length === 2) addUnion(db, add[0], add[1]);
}

// Stesso nome, cognome e sesso, e anno di nascita uguale o mancante: probabile doppione.
export function findDuplicate(db, data) {
  const k = p => fullName(p).trim().toLowerCase();
  return db.persone.find(p => k(p) === k(data) && p.sesso === data.sesso &&
    (!year(p.nascita) || !year(data.nascita) || year(p.nascita) === year(data.nascita)));
}

// choices[i]: id esistente | 'new' (solo all'ultimo passo). Ritorna l'id della persona finale.
// Se l'ultima scelta è una persona già presente viene solo collegata: i suoi dati non cambiano.
export function applyRelation(db, baseId, steps, choices, data, extra = {}) {
  let cur = byId(db, baseId);
  for (let i = 0; i < steps.length - 1; i++) {
    const cands = candidates(db, cur.id, steps[i], false);
    const next = choices[i] === undefined ? cands[0] : cands.find(c => c.id === choices[i]);
    if (!next) throw new Error('Prima inserisci la persona di collegamento (' + steps[i].role + ').');
    cur = next;
  }
  const step = steps[steps.length - 1];
  const chosen = choices[steps.length - 1];
  const old = chosen && chosen !== 'new' ? byId(db, chosen) : null;
  if (!old) {
    const dup = findDuplicate(db, data);
    if (dup) throw new Error(fullName(dup) + ' è già nell\'albero: sceglila dall\'elenco delle persone presenti.');
  }
  const p = old || { id: uid(), genitori: [], ...data };
  const err = linkError(db, cur, step, p, extra);
  if (err) throw new Error(err);
  if (!old) db.persone.push(p);
  link(db, cur, step, p, extra);
  return p.id;
}

export function removePerson(db, id) {
  db.persone = db.persone.filter(p => p.id !== id);
  db.persone.forEach(p => { p.genitori = (p.genitori || []).filter(g => g !== id); });
  db.unioni = db.unioni.filter(u => !u.includes(id));
}

// ---------- genitori mancanti ----------
// Persone collegate a un solo genitore che ha un coniuge (o ex) dell'altro sesso: possibile dimenticanza.
// I casi confermati come giusti restano in db.genitoriIgnorati ("idFiglio:idConiuge").
export const missingKey = (childId, otherId) => childId + ':' + otherId;
export function missingParents(db) {
  const ignored = new Set(db.genitoriIgnorati || []);
  const out = [];
  for (const child of db.persone) {
    const gen = genitoriOf(db, child);
    if (gen.length !== 1) continue;
    for (const other of spousesOf(db, gen[0].id)) {
      if (other.sesso === gen[0].sesso || ignored.has(missingKey(child.id, other.id))) continue;
      if (!candidates(db, child.id, { t: 'up', sex: other.sesso }, true).some(c => c.id === other.id)) continue;
      out.push({ child, parent: gen[0], other });
    }
  }
  return out;
}

// Dopo un inserimento collega da solo i casi NUOVI e non ambigui (il genitore ha un solo coniuge).
// `before` = chiavi dei casi che c'erano già; per i figli in `skip` il caso è segnato come voluto.
export const missingKeys = db => new Set(missingParents(db).map(x => missingKey(x.child.id, x.other.id)));
export function autoLink(db, before, skip = new Set()) {
  const linked = [];
  for (const x of missingParents(db)) {
    const key = missingKey(x.child.id, x.other.id);
    if (before.has(key)) continue;
    if (skip.has(x.child.id)) { db.genitoriIgnorati = [...(db.genitoriIgnorati || []), key]; continue; }
    if (spousesOf(db, x.parent.id).length !== 1) continue;
    x.child.genitori = [...x.child.genitori, x.other.id];
    linked.push(x);
  }
  return linked;
}

// ---------- etichetta di parentela ----------
// Dice "chi è target rispetto a ref". Ritorna testo già tradotto tramite la funzione tr.
export function relationLabel(db, ref, target, tr) {
  if (!ref || !target || ref.id === target.id) return null;
  const g = (m, f) => (target.sesso === 'F' ? f : m);
  const par = p => genitoriOf(db, p);
  const ids = arr => arr.map(x => x.id);
  const side = parent => (parent.sesso === 'F' ? 'materno' : 'paterno');
  const sideTxt = (parent, fem) => {
    const k = side(parent);
    return tr(fem && target.sesso === 'F' ? k.replace('o', 'a') : k);
  };
  const gender = key => tr('r.' + key);

  if (ids(par(ref)).includes(target.id)) return gender(g('padre', 'madre'));
  if (ids(par(target)).includes(ref.id)) return gender(g('figlio', 'figlia'));
  if (spousesOf(db, ref.id).some(s => s.id === target.id)) return gender(g('marito', 'moglie'));
  const sib = siblingsOf(db, ref).find(s => s.p.id === target.id);
  if (sib) {
    if (sib.lato === 'padre') return tr('r.' + g('fratello', 'sorella') + '_p');
    if (sib.lato === 'madre') return tr('r.' + g('fratello', 'sorella') + '_m');
    return gender(g('fratello', 'sorella'));
  }
  for (const p of par(ref)) {
    if (ids(par(p)).includes(target.id)) return gender(g('nonno', 'nonna')) + ' ' + sideTxt(p, true);
    for (const s of siblingsOf(db, p)) {
      if (s.p.id === target.id) return gender(g('zio', 'zia')) + ' ' + sideTxt(p, true);
      if (ids(par(target)).includes(s.p.id)) return gender(g('cugino', 'cugina')) + ' ' + tr('primoGrado');
    }
  }
  // nipote di nonno / di zio
  for (const p of par(target)) {
    if (ids(par(p)).includes(ref.id)) return tr('r.nipote_n');
    if (siblingsOf(db, ref).some(s => s.p.id === p.id)) return tr('r.nipote_z');
  }
  return tr('r.parente');
}

export const roleKey = ruolo => 'r.' + ruolo;
