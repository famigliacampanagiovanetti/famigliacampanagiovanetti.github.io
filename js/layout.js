// Disposizione classica dell'albero: antenati in alto, discendenti verso il basso.
// Coniugi affiancati. Ogni persona compare UNA sola volta.
// Se i due coniugi hanno entrambi una famiglia d'origine, i due gruppi di genitori
// vengono messi simmetrici ai lati della coppia, alla stessa distanza, e da ciascuno
// scende una linea fino al proprio figlio/a.
import { year } from './model.js';

export const CARD = { w: 188, h: 100, gapX: 26, coupleGap: 12, gapY: 80, treeGap: 70, parentGap: 40 };

// Disposizione di un singolo blocco di persone (usata da layout, in fondo al file).
// `low`: persone disegnate un po' più in basso della loro generazione (vedi BASSO).
function layoutBlock(db, low = new Set()) {
  const P = new Map(db.persone.map(p => [p.id, p]));
  const hasPar = p => (p.genitori || []).some(id => P.has(id));
  const unioni = db.unioni.filter(([a, b]) => P.has(a) && P.has(b));
  const { w, h, gapX, coupleGap, gapY, treeGap, parentGap } = CARD;

  // Chi "ospita" una coppia: chi ha genitori nell'albero; se entrambi, il primo.
  const host = (a, b) => {
    const pa = hasPar(P.get(a)), pb = hasPar(P.get(b));
    return pb && !pa ? b : a;
  };
  const foreign = new Set();   // coniugi acquisiti con famiglia d'origine propria
  const attached = new Set();  // coniugi senza genitori: stanno nell'unità del partner
  for (const [a, b] of unioni) {
    const hh = host(a, b), o = hh === a ? b : a;
    if (hasPar(P.get(o))) foreign.add(o); else attached.add(o);
  }

  // unione terminata (ex coniuge): terzo elemento della coppia
  const isEx = (a, b) => unioni.some(u => u.includes(a) && u.includes(b) && u[2]);

  // Ordine nella riga: gli ex stanno a sinistra della persona, i coniugi attuali a destra.
  const unitOf = hd => {
    const arr = [hd];
    const seen = new Set([hd]);
    const side = new Map();   // persona -> { ex: [...], cur: [...] }
    for (let i = 0; i < arr.length; i++) {
      const x = arr[i];
      for (const [a, b, ex] of unioni) {
        if (a !== x && b !== x) continue;
        const o = a === x ? b : a;
        if (seen.has(o)) continue;
        if (host(a, b) === x) {
          seen.add(o); arr.push(o);
          if (!side.has(x)) side.set(x, { ex: [], cur: [] });
          side.get(x)[ex ? 'ex' : 'cur'].push(o);
        }
      }
    }
    const order = x => {
      const s = side.get(x) || { ex: [], cur: [] };
      return [...s.ex.flatMap(order), x, ...s.cur.flatMap(order)];
    };
    return order(hd);
  };

  const drop = u => (low.has(u.head) ? BASSO : 0);
  const sortKey = p => (year(p.nascita) || '9999') + (p.nome || '');
  const placed = new Set();
  const linkMap = new Map(); // id del figlio -> unità del genitore che gli sta in un altro albero
  let curTree = 0;

  // ---------- alberi ----------
  function build(hd, parent) {
    const ids = unitOf(hd);
    ids.forEach(i => placed.add(i));
    const n = { head: hd, ids, kids: [], links: [], parent, ti: curTree, hoff: ids.indexOf(hd) * (w + coupleGap) + w / 2 };
    const cand = db.persone.filter(c => !ids.includes(c.id) && (c.genitori || []).some(g => ids.includes(g)));
    cand.sort((a, b) => sortKey(a).localeCompare(sortKey(b)));
    for (const c of cand) {
      if (foreign.has(c.id) || placed.has(c.id)) { n.links.push(c.id); if (!linkMap.has(c.id)) linkMap.set(c.id, n); }
      else n.kids.push(build(c.id, n));
    }
    return n;
  }
  const roots = db.persone
    .filter(p => !hasPar(p) && !attached.has(p.id) && !foreign.has(p.id))
    .sort((a, b) => sortKey(a).localeCompare(sortKey(b)));
  const trees = [];
  for (const r of roots) if (!placed.has(r.id)) { curTree = trees.length; trees.push(build(r.id, null)); }
  for (const p of db.persone) if (!placed.has(p.id)) { curTree = trees.length; trees.push(build(p.id, null)); }

  // ---------- larghezze ----------
  const all = [];
  (function collect(n) { all.push(n); n.kids.forEach(collect); })({ kids: trees });
  all.shift();
  all.forEach(n => {
    const k = n.ids.length;
    n.uw = k * w + (k - 1) * coupleGap;
    n.fq = null;
  });
  // unità figlio con un coniuge che ha la famiglia d'origine in un altro albero
  all.forEach(n => {
    if (!n.parent) return;
    for (const o of n.ids) {
      const q = linkMap.get(o);
      if (foreign.has(o) && q && q.ti !== n.ti) { n.fq = q; break; }
    }
  });

  // Regola: in ogni coppia la famiglia del primo coniuge sta a sinistra, quella del secondo a destra.
  //  - tra i fratelli, l'unità che ha un coniuge con famiglia propria va per ULTIMA (così i suoi
  //    fratelli stanno tutti a sinistra);
  //  - la persona acquisita è come il PRIMO figlio dei propri genitori (un "posto" virtuale a sinistra):
  //    i suoi fratelli stanno tutti alla sua destra.
  all.forEach(n => { n.virt = []; });
  all.forEach(n => { if (n.fq) n.fq.virt.push(n); });
  all.forEach(n => { n.kids.sort((a, b) => (a.fq ? 1 : 0) - (b.fq ? 1 : 0)); });

  // ---------- posizione relativa dei figli ----------
  function lay(n) {
    n.kids.forEach(lay);
    const items = [...n.virt.map(() => ({ virtual: true, l: 0, r: w, uw: w, fq: null })), ...n.kids];
    if (!items.length) { n.l = 0; n.r = n.uw; return; }
    let prevR = 0;
    const att = [];
    items.forEach((k, i) => {
      k.ox = i === 0 ? -k.l : prevR + gapX - k.l;
      prevR = k.ox + k.r;
      // un solo figlio: i genitori si spostano a sinistra della coppia, per lasciare posto alla famiglia del coniuge
      const a = k.fq && items.length === 1 ? k.uw / 2 - ((n.uw + k.fq.uw) / 2 + parentGap) / 2 : (k.hoff || w / 2);
      att.push(k.ox + a);
    });
    const shift = n.uw / 2 - (Math.min(...att) + Math.max(...att)) / 2;
    items.forEach(k => { k.ox += shift; });
    if (n.virt.length) n.vCx = items[0].ox + w / 2;   // centro del posto virtuale (dove sta la persona acquisita)
    n.l = Math.min(0, ...items.map(k => k.ox + k.l));
    n.r = Math.max(n.uw, ...items.map(k => k.ox + k.r));
    // spazio riservato, sulla riga dei genitori, alla famiglia del coniuge acquisito
    const kf = n.kids.find(k => k.fq);
    if (kf) n.r = Math.max(n.r, n.uw / 2 + (n.uw + kf.fq.uw) / 2 + parentGap + kf.fq.uw / 2);
  }
  trees.forEach(lay);

  // ---------- coordinate assolute dentro ogni albero ----------
  const parts = trees.map((t, ti) => {
    const nodes = [], lines = [], units = [];
    (function put(n, x, y) {
      n.x = x; n.y = y; n.cx = x + n.uw / 2; n.hx = x + n.hoff;
      const ay = y + drop(n);   // altezza effettiva (n.y resta quella della generazione)
      n.stemY = n.ids.length % 2 === 0 ? ay + h / 2 : ay + h;
      units.push(n);
      n.ids.forEach((id, i) => nodes.push({ id, x: x + i * (w + coupleGap), y: ay }));
      for (let i = 1; i < n.ids.length; i++) {
        const xr = x + (i - 1) * (w + coupleGap) + w;
        lines.push([xr, ay + h / 2, xr + coupleGap, ay + h / 2, isEx(n.ids[i - 1], n.ids[i]) ? 1 : 0]);
      }
      n.kids.forEach(k => put(k, x + k.ox, y + h + gapY));
      if (n.kids.length) {
        const lowKids = n.kids.some(k => drop(k));
        const yb = lowKids ? y + h + gapY + BASSO - BUS : ay + h + gapY / 2;
        const xs = n.kids.map(k => k.hx);
        lines.push([n.cx, n.stemY, n.cx, yb]);
        lines.push([Math.min(...xs, n.cx), yb, Math.max(...xs, n.cx), yb]);
        n.kids.forEach(k => lines.push([k.hx, yb, k.hx, y + h + gapY + drop(k)]));
      }
    })(t, 0, 0);
    return { root: t, nodes, lines, units, dx: 0, dy: 0, ti };
  });

  // ---------- collegamenti tra alberi ----------
  const cardPart = new Map();
  parts.forEach(pt => pt.nodes.forEach(n => cardPart.set(n.id, pt)));
  const links = [];
  parts.forEach(pt => pt.units.forEach(u => u.links.forEach(cid => {
    const ct = cardPart.get(cid);
    if (!ct) return;
    const K = ct.units.find(x => x.ids.includes(cid));
    const card = ct.nodes.find(n => n.id === cid);
    links.push({ pt, u, cid, ct, K, card, sym: K.fq === u });
  })));
  const adj = new Map(parts.map(p => [p, []]));
  links.forEach(l => { if (l.pt !== l.ct) { adj.get(l.pt).push(l); adj.get(l.ct).push(l); } });

  // altezze: i genitori sul livello sopra al figlio
  const known = new Set();
  for (const start of parts) {
    if (known.has(start)) continue;
    known.add(start);
    const queue = [start];
    while (queue.length) {
      const cur = queue.shift();
      for (const l of adj.get(cur)) {
        const rel = l.card.y - l.u.y - h - gapY;   // dy_parent = dy_child + rel
        if (cur === l.ct && !known.has(l.pt)) { l.pt.dy = cur.dy + rel; known.add(l.pt); queue.push(l.pt); }
        else if (cur === l.pt && !known.has(l.ct)) { l.ct.dy = cur.dy - rel; known.add(l.ct); queue.push(l.ct); }
      }
    }
  }
  const minDy = Math.min(0, ...parts.map(p => p.dy));
  parts.forEach(p => { p.dy -= minDy; });

  // ---------- posizione orizzontale degli alberi ----------
  const cards = [];
  const isPlaced = new Set();
  const settle = (part, dx) => {
    for (let it = 0; it < 60; it++) {
      let push = 0;
      for (const n of part.nodes) {
        const mx = n.x + dx, my = n.y + part.dy;
        for (const o of cards) {
          if (Math.abs(o.y - my) < h && mx < o.x + w + gapX && o.x < mx + w + gapX) push = Math.max(push, o.x + w + gapX - mx);
        }
      }
      if (!push) break;
      dx += push;
    }
    part.dx = dx;
    isPlaced.add(part);
    part.nodes.forEach(n => cards.push({ x: n.x + dx, y: n.y + part.dy }));
  };
  for (const part of parts) {
    if (isPlaced.has(part)) continue;
    const right = cards.length ? Math.max(...cards.map(c => c.x + w)) + treeGap : 0;
    settle(part, right - part.root.l);
    const queue = [part];
    while (queue.length) {
      const cur = queue.shift();
      for (const l of adj.get(cur)) {
        const other = l.pt === cur ? l.ct : l.pt;
        if (isPlaced.has(other)) continue;
        // i due gruppi di genitori della coppia stanno affiancati, sulla stessa riga
        const sep = l.sym ? (l.u.uw + l.K.parent.uw) / 2 + parentGap : 0;
        const slot = l.u.x + (l.u.vCx !== undefined ? l.u.vCx : l.u.uw / 2);   // posto virtuale del figlio, nei genitori
        let dx;
        if (other === l.pt) {   // si posiziona la famiglia del coniuge acquisito
          // la persona è il primo figlio dei suoi genitori (i fratelli stanno alla sua destra),
          // e i due gruppi di genitori restano affiancati senza sovrapporsi
          dx = l.sym
            ? Math.max((l.card.x + w / 2 + l.ct.dx) - slot, (l.K.parent.cx + l.ct.dx) + sep - l.u.cx)
            : (l.card.x + w / 2 + l.ct.dx) - l.u.cx;
        } else {                // si posiziona l'albero del figlio
          dx = l.sym
            ? Math.min((slot + l.pt.dx) - (l.card.x + w / 2), (l.u.cx + l.pt.dx) - sep - l.K.parent.cx)
            : (l.u.cx + l.pt.dx) - (l.card.x + w / 2);
        }
        settle(other, dx);
        queue.push(other);
      }
    }
  }

  // ---------- risultato ----------
  const nodes = [], lines = [];
  for (const pt of parts) {
    pt.nodes.forEach(n => nodes.push({ id: n.id, x: n.x + pt.dx, y: n.y + pt.dy }));
    pt.lines.forEach(l => lines.push([l[0] + pt.dx, l[1] + pt.dy, l[2] + pt.dx, l[3] + pt.dy, l[4] || 0]));
  }
  // dai genitori alla persona (coniuge acquisito): la linea parte dai genitori e arriva a lei
  for (const l of links) {
    const px = l.u.cx + l.pt.dx, py = l.u.stemY + l.pt.dy;
    const tx = l.card.x + l.ct.dx + w / 2, ty = l.card.y + l.ct.dy;
    const yb = Math.max(ty - (low.has(l.cid) ? BUS : gapY / 2), l.u.y + drop(l.u) + l.pt.dy + h + gapY / 2);
    lines.push([px, py, px, yb], [Math.min(px, tx), yb, Math.max(px, tx), yb], [tx, yb, tx, ty]);
  }
  const minX = nodes.length ? Math.min(...nodes.map(n => n.x)) : 0;
  nodes.forEach(n => { n.x -= minX; });
  lines.forEach(l => { l[0] -= minX; l[2] -= minX; });
  const width = nodes.length ? Math.max(...nodes.map(n => n.x + w)) : 0;
  const height = nodes.length ? Math.max(...nodes.map(n => n.y + h)) : 0;
  return { nodes, lines, width, height };
}

// ---------- i due lati ----------
// Regola: tutti i parenti di Fabio (radice1) stanno alla sua sinistra, tutti quelli di
// Eleonora (radice2) alla sua destra, rami derivati compresi. L'albero è quindi fatto di
// tre blocchi disposti separatamente e affiancati: parenti di Fabio | coppia e discendenti
// | parenti di Eleonora. Nessun blocco può invadere lo spazio di un altro.
const FABIO = 'radice1', ELEONORA = 'radice2';
// Fabio, Eleonora, i loro fratelli e tutti i loro discendenti stanno BASSO pixel più sotto dei
// cugini: la linea che unisce i fratelli passa così sotto i riquadri dei cugini, senza toccarli.
const BASSO = 140, BUS = 20;   // BUS: distanza della linea dei fratelli sopra i loro riquadri

export function layout(db) {
  const P = new Map(db.persone.map(p => [p.id, p]));
  if (!P.has(FABIO) || !P.has(ELEONORA)) return layoutBlock(db);
  const par = id => (P.get(id).genitori || []).filter(g => P.has(g));
  const kids = id => db.persone.filter(p => (p.genitori || []).includes(id)).map(p => p.id);
  const spouses = id => db.unioni.filter(u => u[0] === id || u[1] === id)
    .map(u => (u[0] === id ? u[1] : u[0])).filter(x => P.has(x));

  const down = new Set([FABIO, ELEONORA]);
  for (const id of down) kids(id).forEach(k => down.add(k));
  // antenati di una persona e tutto ciò che vi è collegato senza passare dalla coppia o dai discendenti
  const relatives = me => {
    const s = new Set(), q = par(me);
    while (q.length) {
      const x = q.pop();
      if (s.has(x) || down.has(x)) continue;
      s.add(x);
      q.push(...par(x), ...kids(x), ...spouses(x));
    }
    return s;
  };
  const left = relatives(FABIO), right = relatives(ELEONORA);
  right.forEach(id => { if (left.has(id)) right.delete(id); });

  const low = new Set([FABIO, ELEONORA]);
  for (const me of [FABIO, ELEONORA]) par(me).forEach(g => kids(g).forEach(k => low.add(k)));
  // coniugi e discendenti, anche quelli registrati con il solo genitore acquisito
  for (const id of low) [...spouses(id), ...kids(id)].forEach(x => low.add(x));

  const sub = keep => {
    const persone = db.persone.filter(p => keep(p.id));
    return persone.length ? layoutBlock({ ...db, persone }, low) : null;
  };
  const core = sub(id => !left.has(id) && !right.has(id));
  const A = sub(id => left.has(id)), B = sub(id => right.has(id));

  const { w, h, gapY, treeGap } = CARD;
  const card = (blk, id) => blk.nodes.find(n => n.id === id);
  // altezza: i genitori un livello sopra al figlio
  const dyFor = (blk, me) => {
    const g = blk && par(me).map(id => card(blk, id)).find(Boolean);
    return g ? card(core, me).y - BASSO - h - gapY - g.y : 0;
  };
  const dyA = dyFor(A, FABIO), dyB = dyFor(B, ELEONORA);
  const minDy = Math.min(0, dyA, dyB);
  const dxCore = A ? A.width + treeGap : 0;
  const dxB = dxCore + core.width + treeGap;

  const nodes = [], lines = [];
  const add = (blk, dx, dy) => {
    if (!blk) return;
    blk.nodes.forEach(n => nodes.push({ id: n.id, x: n.x + dx, y: n.y + dy - minDy }));
    blk.lines.forEach(l => lines.push([l[0] + dx, l[1] + dy - minDy, l[2] + dx, l[3] + dy - minDy, l[4] || 0]));
  };
  add(A, 0, dyA);
  add(core, dxCore, 0);
  add(B, dxB, dyB);

  // linee dai genitori a Fabio e a Eleonora, che stanno in blocchi diversi
  const placed = new Map(nodes.map(n => [n.id, n]));
  for (const me of [FABIO, ELEONORA]) {
    const gs = par(me).map(id => placed.get(id)).filter(Boolean);
    if (!gs.length) continue;
    const c = placed.get(me);
    const px = gs.reduce((t, g) => t + g.x + w / 2, 0) / gs.length;
    const py = gs.length > 1 ? gs[0].y + h / 2 : gs[0].y + h;
    // stessa altezza della linea dei fratelli: è un'unica linea
    const yb = c.y - BUS, tx = c.x + w / 2;
    lines.push([px, py, px, yb, 0], [px, yb, tx, yb, 0], [tx, yb, tx, c.y, 0]);
  }

  const width = Math.max(...nodes.map(n => n.x + w));
  const height = Math.max(...nodes.map(n => n.y + h));
  return { nodes, lines, width, height };
}
