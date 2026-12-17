// Disposizione classica dell'albero: antenati in alto, discendenti verso il basso.
// Coniugi affiancati. Un coniuge acquisito che ha una propria famiglia d'origine compare
// accanto al partner e, come riquadro "fantasma", anche tra i figli dei suoi genitori.
import { year } from './model.js';

export const CARD = { w: 168, h: 92, gapX: 24, coupleGap: 12, gapY: 76, treeGap: 80 };

export function layout(db) {
  const P = new Map(db.persone.map(p => [p.id, p]));
  const hasPar = p => (p.genitori || []).some(id => P.has(id));
  const unioni = db.unioni.filter(([a, b]) => P.has(a) && P.has(b));

  // Chi "ospita" una coppia: chi ha genitori nell'albero; se entrambi, il primo.
  const host = (a, b) => {
    const pa = hasPar(P.get(a)), pb = hasPar(P.get(b));
    if (pb && !pa) return b;
    return a;
  };
  const ghost = new Set();
  const attached = new Set();
  for (const [a, b] of unioni) {
    const h = host(a, b), o = h === a ? b : a;
    if (hasPar(P.get(o))) ghost.add(o); else attached.add(o);
  }

  const unitOf = h => {
    const arr = [h];
    const seen = new Set([h]);
    for (let i = 0; i < arr.length; i++) {
      const x = arr[i];
      for (const [a, b] of unioni) {
        if (a !== x && b !== x) continue;
        const o = a === x ? b : a;
        if (seen.has(o)) continue;
        if (host(a, b) === x) { seen.add(o); arr.push(o); }
      }
    }
    return arr;
  };

  const sortKey = p => (year(p.nascita) || '9999') + (p.nome || '');
  const placed = new Set();

  function build(h) {
    const ids = unitOf(h);
    ids.forEach(i => placed.add(i));
    const kids = [];
    const cand = db.persone.filter(c => !ids.includes(c.id) && (c.genitori || []).some(g => ids.includes(g)));
    cand.sort((a, b) => sortKey(a).localeCompare(sortKey(b)));
    for (const c of cand) {
      if (kids.some(k => k.head === c.id || k.ghost === c.id)) continue;
      if (ghost.has(c.id) || placed.has(c.id)) kids.push({ ghost: c.id, head: c.id, ids: [], kids: [] });
      else kids.push(build(c.id));
    }
    return { head: h, ids, kids };
  }

  const roots = db.persone
    .filter(p => !hasPar(p) && !attached.has(p.id) && !ghost.has(p.id))
    .sort((a, b) => sortKey(a).localeCompare(sortKey(b)));
  const trees = [];
  for (const r of roots) if (!placed.has(r.id)) trees.push(build(r.id));
  // eventuali persone rimaste fuori (cicli o dati incoerenti)
  for (const p of db.persone) if (!placed.has(p.id) && !ghost.has(p.id)) trees.push(build(p.id));

  const { w, h, gapX, coupleGap, gapY, treeGap } = CARD;
  function size(n) {
    if (n.ghost) { n.uw = w; n.cw = 0; n.tw = w; return; }
    const k = n.ids.length;
    n.uw = k * w + (k - 1) * coupleGap;
    n.kids.forEach(size);
    n.cw = n.kids.reduce((s, c) => s + c.tw, 0) + Math.max(0, n.kids.length - 1) * gapX;
    n.tw = Math.max(n.uw, n.cw);
  }

  const nodes = [];
  const lines = []; // [x1,y1,x2,y2]
  function place(n, x, y) {
    n.y = y;
    if (n.ghost) {
      n.hx = x + (n.tw - w) / 2 + w / 2;
      nodes.push({ id: n.ghost, x: x + (n.tw - w) / 2, y, ghost: true });
      return;
    }
    const ux = x + (n.tw - n.uw) / 2;
    n.ids.forEach((id, i) => nodes.push({ id, x: ux + i * (w + coupleGap), y }));
    n.hx = ux + w / 2;
    n.cx = ux + n.uw / 2;
    for (let i = 1; i < n.ids.length; i++) {
      const xr = ux + (i - 1) * (w + coupleGap) + w;
      lines.push([xr, y + h / 2, xr + coupleGap, y + h / 2]);
    }
    let cx = x + (n.tw - n.cw) / 2;
    for (const c of n.kids) { place(c, cx, y + h + gapY); cx += c.tw + gapX; }
    if (n.kids.length) {
      const yb = y + h + gapY / 2;
      const y0 = n.ids.length % 2 === 0 ? y + h / 2 : y + h;
      lines.push([n.cx, y0, n.cx, yb]);
      const xs = n.kids.map(c => c.hx);
      lines.push([Math.min(...xs, n.cx), yb, Math.max(...xs, n.cx), yb]);
      for (const c of n.kids) lines.push([c.hx, yb, c.hx, c.y]);
    }
  }

  let x = 0, maxY = 0;
  for (const t of trees) {
    size(t);
    place(t, x, 0);
    x += t.tw + treeGap;
  }
  for (const n of nodes) maxY = Math.max(maxY, n.y + h);
  return { nodes, lines, width: Math.max(0, x - treeGap), height: maxY };
}
