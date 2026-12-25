// Traduzioni italiano / inglese del sito pubblico.
const T = {
  it: {
    title: 'Famiglia Campana Giovanetti',
    subtitle: 'Il nostro albero genealogico',
    search: 'Cerca una persona…',
    fit: 'Vedi tutto',
    zoomin: 'Ingrandisci',
    zoomout: 'Riduci',
    close: 'Chiudi',
    born: 'Nato/a',
    died: 'Morto/a',
    place: 'Luogo',
    notes: 'Note',
    documents: 'Documenti',
    parents: 'Genitori',
    spouses: 'Coniugi',
    children: 'Figli',
    siblings: 'Fratelli e sorelle',
    refLabel: 'Parentela rispetto a',
    refNone: '— nessuno —',
    relationTo: '{rel} di {name}',
    isSelf: 'È la persona scelta',
    empty: 'L\'albero è ancora vuoto.',
    privateView: 'Vista riservata',
    privateFail: 'Il link riservato non è valido.',
    loadError: 'Non riesco a caricare i dati dell\'albero.',
    unknown: '(nome da inserire)',
    placeholder: '{role} di {name}',
    openDoc: 'Apri',
    seeOther: 'Vedi la sua famiglia d\'origine',
    admin: 'Area di modifica',
    priv: 'Area riservata',
    privTip: 'Solo per amministratore e collaboratori: inserimento e modifica delle persone',
    footer: 'Albero in continuo aggiornamento.',
    'r.padre': 'Padre', 'r.madre': 'Madre', 'r.figlio': 'Figlio', 'r.figlia': 'Figlia',
    'r.marito': 'Marito', 'r.moglie': 'Moglie', 'r.fratello': 'Fratello', 'r.sorella': 'Sorella',
    'r.nonno': 'Nonno', 'r.nonna': 'Nonna', 'r.zio': 'Zio', 'r.zia': 'Zia',
    'r.cugino': 'Cugino', 'r.cugina': 'Cugina', 'r.nipote': 'Nipote',
    'r.nipote_n': 'Nipote (figlio/a di figlio/a)', 'r.nipote_z': 'Nipote (figlio/a di fratello/sorella)',
    'r.fratello_p': 'Fratello di padre', 'r.fratello_m': 'Fratello di madre',
    'r.sorella_p': 'Sorella di padre', 'r.sorella_m': 'Sorella di madre',
    'r.parente': 'Parente',
    paterno: 'paterno', paterna: 'paterna', materno: 'materno', materna: 'materna',
    primoGrado: 'di primo grado'
  },
  en: {
    title: 'Campana Giovanetti Family',
    subtitle: 'Our family tree',
    search: 'Search for a person…',
    fit: 'Show all',
    zoomin: 'Zoom in',
    zoomout: 'Zoom out',
    close: 'Close',
    born: 'Born',
    died: 'Died',
    place: 'Place',
    notes: 'Notes',
    documents: 'Documents',
    parents: 'Parents',
    spouses: 'Spouses',
    children: 'Children',
    siblings: 'Brothers and sisters',
    refLabel: 'Relationship to',
    refNone: '— nobody —',
    relationTo: '{rel} of {name}',
    isSelf: 'This is the selected person',
    empty: 'The tree is still empty.',
    privateView: 'Private view',
    privateFail: 'The private link is not valid.',
    loadError: 'Cannot load the tree data.',
    unknown: '(name to be added)',
    placeholder: '{role} of {name}',
    openDoc: 'Open',
    seeOther: 'See their family of origin',
    admin: 'Edit area',
    priv: 'Private area',
    privTip: 'For the administrator and collaborators only: add and edit people',
    footer: 'A family tree that keeps growing.',
    'r.padre': 'Father', 'r.madre': 'Mother', 'r.figlio': 'Son', 'r.figlia': 'Daughter',
    'r.marito': 'Husband', 'r.moglie': 'Wife', 'r.fratello': 'Brother', 'r.sorella': 'Sister',
    'r.nonno': 'Grandfather', 'r.nonna': 'Grandmother', 'r.zio': 'Uncle', 'r.zia': 'Aunt',
    'r.cugino': 'Cousin', 'r.cugina': 'Cousin', 'r.nipote': 'Nephew / niece / grandchild',
    'r.nipote_n': 'Grandchild', 'r.nipote_z': 'Nephew / niece',
    'r.fratello_p': 'Half-brother (same father)', 'r.fratello_m': 'Half-brother (same mother)',
    'r.sorella_p': 'Half-sister (same father)', 'r.sorella_m': 'Half-sister (same mother)',
    'r.parente': 'Relative',
    paterno: 'paternal', paterna: 'paternal', materno: 'maternal', materna: 'maternal',
    primoGrado: 'first cousin'
  }
};

const MESI = {
  it: ['gennaio', 'febbraio', 'marzo', 'aprile', 'maggio', 'giugno', 'luglio', 'agosto', 'settembre', 'ottobre', 'novembre', 'dicembre'],
  en: ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December']
};

let lang = (() => {
  try { const s = localStorage.getItem('cg_lang'); if (s === 'it' || s === 'en') return s; } catch (e) { /* ignore */ }
  return (navigator.language || 'it').toLowerCase().startsWith('it') ? 'it' : 'en';
})();

export const getLang = () => lang;
export function setLang(l) {
  lang = l === 'en' ? 'en' : 'it';
  try { localStorage.setItem('cg_lang', lang); } catch (e) { /* ignore */ }
  document.documentElement.lang = lang;
}
export function t(key, vars) {
  let s = (T[lang] && T[lang][key]) ?? T.it[key] ?? key;
  if (vars) for (const k in vars) s = s.split('{' + k + '}').join(vars[k]);
  return s;
}
export function applyStatic(root = document) {
  root.querySelectorAll('[data-i18n]').forEach(e => { e.textContent = t(e.dataset.i18n); });
  root.querySelectorAll('[data-i18n-ph]').forEach(e => { e.placeholder = t(e.dataset.i18nPh); });
  root.querySelectorAll('[data-i18n-title]').forEach(e => { e.title = t(e.dataset.i18nTitle); e.setAttribute('aria-label', e.title); });
  document.title = t('title');
}

// Formatta una data parziale "AAAA", "AAAA-MM" o "AAAA-MM-GG".
export function fmtDate(s) {
  if (!s) return '';
  const m = String(s).match(/^(\d{4})(?:-(\d{2}))?(?:-(\d{2}))?$/);
  if (!m) return s;
  const [, y, mo, d] = m;
  if (!mo) return y;
  const nome = MESI[lang][parseInt(mo, 10) - 1] || mo;
  return d ? `${parseInt(d, 10)} ${nome} ${y}` : `${nome} ${y}`;
}
