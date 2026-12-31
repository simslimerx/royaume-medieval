const D = JSON.parse(document.getElementById('donnees').textContent);
const $ = (id) => document.getElementById(id);
const PETIT = matchMedia('(max-width: 899px)');
const etat = { vue: 'carte', fam: PETIT.matches ? 'nourriture' : 'tout', niveau: 30, ch6: true, idees: false, sel: null, choix: {}, chaine: 'r:pain', combien: 1, plein: {}, sortes: { faire: true, batir: true, feu: true }, ...(window.claude?.hot?.data ?? {}) };
window.claude?.hot?.snapshot?.(() => etat);

const ORDRE = [...new Set(D.pages[0].panneaux.map((p) => p.t))];
// ───────────── Les mots ─────────────
const nombre = (x) => { const a = Math.abs(x); const d = a >= 100 ? 0 : a >= 10 ? 1 : 2; let t = x.toFixed(d); if (a > 0 && Number(t) === 0) t = x.toPrecision(1); return String(Number(t)).replace('.', ',').replace(/(\d)(?=(\d{3})+(,|$))/g, '$1 '); };
const mot = (id, q) => { const c = D.choses[id]; return c.compte ? c.compte[q >= 2 ? 1 : 0] : c.nom.charAt(0).toLowerCase() + c.nom.slice(1); };
const direQ = (id, q) => (D.choses[id].compte ? `${nombre(q)} ${mot(id, q)}` : `${nombre(q)} × ${mot(id, q)}`);
const duree = (h) => (h < 1 ? `${Math.max(1, Math.round(h * 60))} min` : `${nombre(h)} h`);
const attente = (r) => `${r.feu >= 48 ? `${nombre(r.feu / 24)} jours` : `${nombre(r.feu)} h`} ${r.sansFeu ? 'd’attente' : 'au feu'}`;
const nomAt = (a) => D.ateliers[a.split('#')[0]].nom;
const E = (t) => String(t).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
const P = D.planche;
const image = (n) => { const c = P.col - 1; return `<i class="im" style="background-size:${P.col * 100}% ${(P.h / P.cote) * 100}%;background-position:${((n % P.col) / c) * 100}% ${(Math.floor(n / P.col) / (P.h / P.cote - 1)) * 100}%"></i>`; };
// Une adresse courte pour la planche : ses deux mégaoctets, recopiés dans le style de chaque image, feraient ramer un téléphone.
{ const o = atob($('planche').src.split(',')[1]); const t = new Uint8Array(o.length); for (let i = 0; i < o.length; i++) t[i] = o.charCodeAt(i); const s = document.createElement('style'); s.textContent = `i.im{background-image:url(${URL.createObjectURL(new Blob([t], { type: 'image/webp' }))})}`; document.head.append(s); }
const niveauDit = (c) => (c.genre === 'idee' ? 'Pas décidé' : c.attend && !c.trouve ? 'Mis de côté : pas encore proposé dans le jeu' : c.sansNiveau ? 'Dès le début' : c.libre ? `Niveau conseillé : ${c.niv} (toujours permis)` : `S’ouvre au niveau ${c.niv}`);
const etiquettes = (c) => `${c.ch6 ? ' <span class="etiq">Chapitre 6</span>' : ''}${c.genre === 'idee' ? ' <span class="etiq pro">proposé</span>' : ''}`;

// ───────────── Le graphe, selon le chapitre 6 ─────────────
let G; let C;
function refaireGraphe() {
  const recettes = {}; for (const [id, r] of Object.entries(D.recettes)) if (etat.ch6 || !r.ch6) recettes[id] = !etat.ch6 && r.mat0 ? { ...r, mat: r.mat0, ou: r.ou.filter((x) => !D.choses[x].ch6) } : !etat.ch6 && r.ou ? { ...r, ou: r.ou.filter((x) => !D.choses[x].ch6) } : r;
  G = indexer(D.choses, recettes); for (const id of Object.keys(G.faconsDe)) if (D.choses[id].genre === 'brut') { (G.aussi ??= {})[id] = G.faconsDe[id]; delete G.faconsDe[id]; }
  C = creerCalcul(G);
}
const existe = (id) => (etat.ch6 || !D.choses[id].ch6) && (etat.idees || D.choses[id].genre !== 'idee');
const fabrique = (id) => !!G.faconsDe[id];
/** Les recettes qui bâtissent un atelier : lui, et ce qui va avec (le soufflet de l'enclume). */
const devisDe = (a) => { const c = D.ateliers[a.split('#')[0]]; return [c.objet, ...(c.avec ?? [])].filter((o) => o && G.faconsDe[o]).map((o) => G.faconsDe[o][0]); };
const directs = (id) => [...new Set((G.usagesDe[id] ?? []).map((f) => G.recettes[f].p))].sort((a, b) => D.choses[a].niv - D.choses[b].niv);

// ───────────── La mise en page courante ─────────────
let page; let noeuds; let traits; let allume = null;
const R = { chose: 24, at: 25 };
function refairePage() {
  page = D.pages.find((p) => p.id === etat.fam); noeuds = []; traits = new Map();
  const vuAt = {}; const vus = new Set();
  const bon = (id) => page.pos[id] && existe(id) && D.choses[id].niv <= etat.niveau;
  for (const [f, r] of Object.entries(G.recettes)) { if (!page.pose[f] || !page.pos[page.pose[f]]) continue; (vuAt[page.pose[f]] ??= { tous: [], bons: [] }).tous.push(f); if (r.niv <= etat.niveau && bon(r.p)) vuAt[page.pose[f]].bons.push(f); }
  for (const id of Object.keys(page.pos)) if (!id.startsWith('a:') && existe(id)) { const ok = bon(id); if (ok) vus.add(id); noeuds.push({ id, c: D.choses[id], x: page.pos[id][0], y: page.pos[id][1], ok, brut: D.choses[id].genre === 'brut' }); }
  for (const [a, l] of Object.entries(vuAt)) { const c = D.ateliers[a.split('#')[0]]; if (l.bons.length) vus.add(a); noeuds.push({ id: a, at: true, c, x: page.pos[a][0], y: page.pos[a][1], ok: l.bons.length > 0, lignes: resumeAt(c, l.bons.length ? l.bons : l.tous) }); }
  // Les traits de fond : d'une chose à un atelier, d'un atelier à ce qu'il fait ; vers les ouvrages finis, un seul trait par panneau.
  const trait = (a, b, q, tirets, s = 'faire') => { if (!vus.has(a) || !etat.sortes[s]) return; const pan = page.panneaux.find((p) => page.pos[b] && dansPanneau(p, page.pos[b])); if (!vus.has(b)) return; const k = `${a}|${pan ? `#${pan.t}` : b}|${s}`; const t = traits.get(k) ?? { a, b, pan, q: [], n: 0, tirets: true, s, buts: new Set() }; t.n++; t.buts.add(b); t.q.push(q); t.tirets &&= !!tirets; traits.set(k, t); };
  for (const [f, r] of Object.entries(G.recettes)) if (r.niv <= etat.niveau && vus.has(r.p)) liensDe(f).forEach((l) => trait(l.a, l.b, l.q, l.ou, l.s));
  for (const a of Object.keys(vuAt)) liensBatir(a).forEach((l) => trait(l.a, l.b, l.q, false, 'batir'));
  if (etat.idees) for (const i of D.idees) { i.de.forEach((d) => trait(d, i.id, null, true)); i.vers.forEach((v) => trait(i.id, v, null, true)); }
  noeuds.sort((a, b) => Number(!!a.at) - Number(!!b.at)); parId = new Map(noeuds.map((n) => [n.id, n])); allumer();
}
let parId = new Map();
const dansPanneau = (p, [x, y]) => x > p.x && x < p.x + p.l && y > p.y && y < p.y + p.h;
/** Les flèches d'une recette dans cette page. `ou` : l'une ou l'autre. */
function liensDe(f) {
  const r = G.recettes[f]; const at = r.at ? page.pose[f] : null; const but = at ?? r.p; const l = [];
  for (const [m, q] of r.mat) l.push({ a: m, b: but, q, m, s: !at && r.sorte === 'batir' ? 'batir' : r.brule?.includes(m) ? 'feu' : 'faire' });
  if (r.chaleur) { l.push({ a: 'r:charbon_bois', b: but, q: r.chaleur, m: 'r:charbon_bois', s: 'feu' }); l.push({ a: 'r:charbon', b: but, q: r.chaleur / 2, m: 'r:charbon', ou: true, s: 'feu' }); }
  for (const m of r.ou ?? []) l.push({ a: m, b: but, q: null, m, ou: true, s: 'faire' });
  if (at) l.push({ a: at, b: r.p, q: r.qp, sortie: true, s: 'faire' });
  return l.filter((x) => page.pos[x.a] && page.pos[x.b]);
}
/** Les flèches « pour le bâtir » d'un atelier posé dans cette page. */
const liensBatir = (a) => devisDe(a).flatMap((f) => G.recettes[f].mat.map(([m, q]) => ({ a: m, b: a, q, m, s: 'batir', f }))).filter((x) => page.pos[x.a]);
const etendue = (l, f) => { const a = Math.min(...l); const b = Math.max(...l); return a === b ? f(a) : `${nombre(a)} à ${f(b)}`; };
function resumeAt(c, l) {
  const r = l.map((f) => G.recettes[f]); const m = [...new Set(r.flatMap((x) => x.metiers))]; const ch = r.map((x) => x.chaleur).filter(Boolean); const feu = r.map((x) => x.feu).filter(Boolean);
  return [[`niv. ${c.niv}`, c.main ? 'à la main' : null, m.length ? m.slice(0, 2).join(', ') + (m.length > 2 ? '…' : '') : 'tout le monde'].filter(Boolean).join(' · '),
    [etendue(r.map((x) => x.h), duree), feu.length ? `+ ${etendue(feu, (h) => `${nombre(h)} h`)}` : null, ch.length ? `· feu : ${etendue(ch, nombre)}` : null].filter(Boolean).join(' ')];
}

// ───────────── Ce qui s'allume ─────────────
function allumer() {
  allume = null; const s = etat.sel; if (!s) return;
  const n = new Map(); const l = []; const mettre = (id, c) => { if (n.get(id) !== 'am') n.set(id, c); };
  const poser = (f, cote, filtre) => { for (const x of liensDe(f)) { if (!existeN(x.a) || !existeN(x.b) || (filtre && !filtre(x))) continue; l.push({ ...x, cote }); mettre(x.a, cote); mettre(x.b, cote); } };
  const existeN = (id) => id.startsWith('a:') || existe(id);
  const enAval = (id) => { const v = C.aval(id); for (const f of v.recettes) poser(f, 'av', (x) => x.sortie || v.par.has(`${x.m}>${f}`)); for (const n of noeuds) if (n.at) for (const x of liensBatir(n.id)) if (v.par.has(`${x.m}>${x.f}`)) { l.push({ ...x, cote: 'av' }); mettre(x.b, 'av'); } };
  const enAmont = (id) => { for (const f of C.amont(id, etat.choix).recettes) poser(f, 'am', (x) => !x.ou); };
  const idee = D.idees.find((i) => i.id === s);
  if (s.startsWith('a:')) { const fs = Object.keys(G.recettes).filter((f) => G.recettes[f].at === s); for (const f of fs) { poser(f, 'am', (x) => !x.sortie); for (const [m] of C.entrees(G.recettes[f])) enAmont(m); poser(f, 'av', (x) => x.sortie); } for (const n of noeuds) if (n.id.split('#')[0] === s) for (const x of liensBatir(n.id)) { if (!existe(x.a)) continue; enAmont(x.a); l.push({ ...x, cote: 'am' }); mettre(x.a, 'am'); } } else if (idee) {
    for (const d of idee.de) { enAmont(d); if (page.pos[d]) { l.push({ a: d, b: s, cote: 'am', q: null, ou: true }); mettre(d, 'am'); } } for (const v of idee.vers) if (page.pos[v] && existe(v)) { l.push({ a: s, b: v, cote: 'av', q: null, ou: true }); mettre(v, 'av'); }
  } else { enAval(s); enAmont(s); if (etat.idees) for (const i of D.idees) { if (i.vers.includes(s) && page.pos[i.id]) { l.push({ a: i.id, b: s, cote: 'am', q: null, ou: true }); mettre(i.id, 'am'); } if (i.de.includes(s) && page.pos[i.id]) { l.push({ a: s, b: i.id, cote: 'av', q: null, ou: true }); mettre(i.id, 'av'); } } }
  n.set(s, 'sel'); if (s.startsWith('a:')) for (const x of noeuds) if (x.id.split('#')[0] === s) n.set(x.id, 'sel');
  // Une même flèche ne se trace qu'une fois ; si plusieurs recettes la prennent, on écrit de tant à tant.
  const uns = new Map(); for (const x of l) { if (x.s && !etat.sortes[x.s]) continue; const k = `${x.a}|${x.b}|${x.cote}|${x.s}`; const u = uns.get(k); if (u) { if (x.q !== null) u.qs.push(x.q); u.ou &&= !!x.ou; } else uns.set(k, { ...x, qs: x.q === null ? [] : [x.q] }); }
  allume = { n, l: [...uns.values()] };
}

// ───────────── Le dessin ─────────────
const toile = $('toile'); const X = toile.getContext('2d'); const cam = { x: 0, y: 0, k: 1 }; let L = 0; let H = 0; let demande = 0;
const dessinerBientot = () => { demande ||= requestAnimationFrame(() => { demande = 0; dessiner(); }); };
let sprites = null;
function preparerImages() { const c = document.createElement('canvas'); c.width = P.l; c.height = P.h; const x = c.getContext('2d'); const n = Object.values(D.choses).concat(Object.values(D.ateliers)).reduce((m, k) => Math.max(m, k.img), 0) + 1; x.beginPath(); for (let i = 0; i < n; i++) x.roundRect((i % P.col) * P.cote + 1, Math.floor(i / P.col) * P.cote + 1, P.cote - 2, P.cote - 2, 16); x.clip(); x.drawImage($('planche'), 0, 0); sprites = c; dessinerBientot(); }
const bout = (id, cote) => { const n = parId.get(id); const r = n?.at ? R.at : R.chose; return [n.x + (cote ? r : -r), n.y]; };
function courbe(x0, y0, x1, y1) { const d = Math.max(40, (x1 - x0) * 0.42); X.moveTo(x0, y0); X.bezierCurveTo(x0 + d, y0, x1 - d, y1, x1, y1); }
function pointe(x, y, t) { X.moveTo(x - t, y - t * 0.62); X.lineTo(x, y); X.lineTo(x - t, y + t * 0.62); }
const lignes2 = new Map();
function couper(t, max) { const k = `${t}|${max}`; let l = lignes2.get(k); if (l) return l; l = ['']; for (const m of t.split(' ')) { const e = l.at(-1) ? `${l.at(-1)} ${m}` : m; if (X.measureText(e).width <= max || !l.at(-1)) l[l.length - 1] = e; else l.push(m); } if (l.length > 2) l = [l[0], `${l.slice(1).join(' ').slice(0, 15)}…`]; lignes2.set(k, l); return l; }
/** Trois sortes de flèches : la matière d'une recette, le devis d'un chantier, ce que l'on brûle. */
const COULEUR = { faire: '#8a5f2c', batir: '#4c6a35', feu: '#c8541c' }; const TIRETS = { faire: [], batir: [13, 6], feu: [2, 5] };
const entree = (t) => { const l = page.panneaux.indexOf(t.pan); const n = parId.get(t.a); return [t.pan.x, t.pan.y + 40 + ((n.y * 7 + l) % Math.max(30, t.pan.h - 56))]; };
function dessiner() {
  if (!L || !H) return; const dpr = devicePixelRatio || 1; const { k } = cam;
  X.setTransform(dpr, 0, 0, dpr, 0, 0); X.fillStyle = '#efe0bb'; X.fillRect(0, 0, L, H);
  X.setTransform(dpr * k, 0, 0, dpr * k, dpr * cam.x, dpr * cam.y);
  const v = { x0: -cam.x / k - 60, y0: -cam.y / k - 60, x1: (L - cam.x) / k + 60, y1: (H - cam.y) / k + 60 }; const vu = (x, y) => x > v.x0 && x < v.x1 && y > v.y0 && y < v.y1;
  const fin = 1 / k;
  // Panneaux des ouvrages finis.
  const pleins = page.panneaux.filter((p) => noeuds.some((n) => (n.ok || allume?.n.has(n.id)) && dansPanneau(p, [n.x, n.y])));
  // Traits de fond.
  X.lineCap = 'round';
  for (const sorte of ['faire', 'batir', 'feu']) for (const tirets of [false, true]) {
    X.beginPath(); for (const t of traits.values()) { if (t.s !== sorte || t.tirets !== tirets) continue; const [x0, y0] = bout(t.a, 1); const [x1, y1] = t.pan ? entree(t) : bout(t.b, 0); courbe(x0, y0, x1, y1); if (k > 0.2) pointe(x1, y1, 7); }
    X.setLineDash(tirets ? [3, 7] : TIRETS[sorte]); X.strokeStyle = COULEUR[sorte]; X.globalAlpha = allume ? 0.1 : k > 0.35 ? 0.6 : 0.42; X.lineWidth = Math.max(1.5, 0.8 * fin); X.stroke(); X.setLineDash([]); X.globalAlpha = 1;
  }
  for (const p of pleins) { X.fillStyle = '#f8eed3'; X.strokeStyle = '#b99a6b'; X.lineWidth = Math.max(1, fin); X.beginPath(); X.roundRect(p.x, p.y, p.l, p.h, 14); X.fill(); X.stroke(); }
  // La chaîne allumée.
  if (allume) for (const cote of ['av', 'am']) for (const sorte of ['faire', 'batir', 'feu', 'ou']) { X.beginPath(); for (const t of allume.l) { if (t.cote !== cote || (t.ou ? 'ou' : t.s ?? 'faire') !== sorte) continue; const [x0, y0] = bout(t.a, 1); const [x1, y1] = bout(t.b, 0); courbe(x0, y0, x1 - 1, y1); pointe(x1, y1, 9); } X.setLineDash(sorte === 'ou' ? [3, 8] : TIRETS[sorte]); X.strokeStyle = cote === 'am' ? '#963a26' : '#24587a'; X.globalAlpha = cote === 'av' && allume.l.length > 80 ? 0.4 : 0.92; X.lineWidth = Math.max(cote === 'am' ? 3 : 2, (cote === 'am' ? 1.6 : 1) * fin); X.stroke(); X.globalAlpha = 1; X.setLineDash([]); }
  // Titres.
  X.textBaseline = 'alphabetic'; X.textAlign = 'left'; X.fillStyle = '#963a26';
  const titre = (t, x, y, max) => { let p = Math.max(20, Math.min(12.5 * fin, 62)); X.font = `700 ${p}px Palatino, Georgia, serif`; const l = X.measureText(t).width; if (l > max) { p = Math.max(12, (p * max) / l); X.font = `700 ${p}px Palatino, Georgia, serif`; } X.strokeStyle = '#efe0bb'; X.lineWidth = p * 0.2; X.lineJoin = 'round'; X.strokeText(t, x, y); X.fillText(t, x, y); };
  for (const p of pleins) titre(p.t, p.x + 14, p.y + 30, p.l - 28);
  for (const t of page.titres) if (noeuds.some((n) => n.brut && n.ok && n.y > t.y && n.y < t.y + 1200 && n.x < 300)) titre(t.t, t.x, t.y + 32, t.l);
  // Les choses et les ateliers.
  const texte = k > 0.42; const details = k > 0.8;
  for (const n of noeuds) {
    const l = allume?.n.get(n.id); if (!n.ok && !l) continue; if (!vu(n.x, n.y)) continue;
    X.globalAlpha = allume && !l ? 0.22 : 1; /* De loin, ce qui est allumé grossit pour rester visible. */ const r = (n.at ? R.at : R.chose) * (l && allume.n.size <= 45 ? Math.max(1, 13 / (R.chose * k)) : 1); const { c } = n; const sx = (c.img % P.col) * P.cote; const sy = Math.floor(c.img / P.col) * P.cote;
    X.lineWidth = l === 'sel' ? 5 : l ? 3 : n.at ? 2.4 : 1.2; X.strokeStyle = l === 'sel' ? '#2a1a16' : l === 'am' ? '#963a26' : l === 'av' ? '#24587a' : n.at ? '#2a1a16' : '#b99a6b';
    X.fillStyle = n.at ? '#fff6e0' : '#f8eed3'; X.beginPath(); if (n.at) X.arc(n.x, n.y, r, 0, 7); else X.roundRect(n.x - r, n.y - r, r * 2, r * 2, 9);
    X.fill(); if ((n.at && c.main) || c.genre === 'idee') X.setLineDash([6, 5]); X.stroke(); X.setLineDash([]);
    if (sprites) { if (n.at) { X.save(); X.beginPath(); X.arc(n.x, n.y, r - 2, 0, 7); X.clip(); X.drawImage(sprites, sx + 6, sy + 6, P.cote - 12, P.cote - 12, n.x - r, n.y - r, r * 2, r * 2); X.restore(); } else X.drawImage(sprites, sx, sy, P.cote, P.cote, n.x - r + 2, n.y - r + 2, r * 2 - 4, r * 2 - 4); }
    if (c.ch6) { X.fillStyle = '#e8b93c'; X.strokeStyle = '#2a1a16'; X.lineWidth = 1; X.beginPath(); X.arc(n.x + r - 3, n.y - r + 3, 5.5, 0, 7); X.fill(); X.stroke(); }
    if (!texte) continue;
    X.fillStyle = '#2a1a16'; X.strokeStyle = '#efe0bb'; X.lineWidth = 3.5; X.lineJoin = 'round'; const ecrire = (t, x, y) => { X.strokeText(t, x, y); X.fillText(t, x, y); };
    if (n.brut) { X.font = '600 13.5px system-ui, sans-serif'; X.textAlign = 'right'; ecrire(c.nom, n.x - r - 8, n.y + 5); } else {
      X.textAlign = 'center'; X.font = n.at ? '700 13px system-ui, sans-serif' : '600 11.5px system-ui, sans-serif'; const pan = !n.at && n.x > (page.panneaux[0]?.x ?? 1e9); if (pan) X.strokeStyle = '#f8eed3';
      (n.at ? [c.nom] : couper(c.nom, pan ? 92 : 130)).forEach((t, i) => ecrire(t, n.x, n.y + r + 14 + i * 12.5));
      // Une matière dit toujours à combien de choses elle sert, même quand la famille montrée n'en a aucune.
      if (!n.at && !pan && c.genre === 'fait') { const d = n.sert ??= directs(n.id).filter(existe).length; if (d) { X.font = '11px system-ui, sans-serif'; X.fillStyle = '#5b3d2f'; ecrire(`sert à ${d} chose${d > 1 ? 's' : ''}`, n.x, n.y + r + 13 + couper(c.nom, 130).length * 12.5); } }
      // Sous un ouvrage fini, ce dont il est fait, en petites images.
      if (pan && k > 0.55 && sprites) { const m = G.faconsDe[n.id] ? C.entrees(G.recettes[C.facon(n.id, etat.choix)]).map(([q]) => q) : []; const w = Math.min(15, 88 / m.length); m.forEach((q, i) => { const g = D.choses[q].img; X.drawImage(sprites, (g % P.col) * P.cote, Math.floor(g / P.col) * P.cote, P.cote, P.cote, n.x + (i - m.length / 2) * w, n.y + r + 31, w, w); }); }
      if (n.at && details) { X.font = '11px system-ui, sans-serif'; X.fillStyle = '#5b3d2f'; n.lignes.forEach((t, i) => ecrire(t, n.x, n.y + r + 27 + i * 12)); }
      if (c.genre === 'idee') { X.font = 'italic 11px system-ui, sans-serif'; ecrire('proposé', n.x, n.y - r - 5); }
    }
  }
  X.globalAlpha = 1;
  // Les quantités sur les flèches.
  const p = Math.max(12, 11 * fin); X.font = `700 ${p}px system-ui, sans-serif`; X.textAlign = 'center'; X.textBaseline = 'middle';
  const marque = (t, x, y, coul) => { if (!vu(x, y)) return; const l = X.measureText(t).width + p * 0.7; X.fillStyle = '#fff6e0'; X.strokeStyle = coul; X.lineWidth = Math.max(1, fin * 0.8); X.beginPath(); X.roundRect(x - l / 2, y - p * 0.68, l, p * 1.36, p * 0.4); X.fill(); X.stroke(); X.fillStyle = coul; X.fillText(t, x, y + p * 0.04); };
  const ecart = 34 + p * 0.9;
  if (allume) {
    // Ce qu'il faut, écrit en liste devant chaque but, sans que deux étiquettes se couvrent ; le reste, un nombre par flèche.
    const buts = new Map(); if (k > 0.3) for (const t of allume.l) { if (!t.qs.length) continue; const n = `${t.ou ? 'ou ' : ''}${etendue(t.qs, nombre)}`;
      if (t.cote === 'am' && !t.sortie) { if (!buts.has(t.b)) buts.set(t.b, []); buts.get(t.b).push({ t: k > 0.42 ? `${n} ${D.choses[t.a].nom.toLowerCase()}${!t.b.startsWith('a:') ? '' : t.s === 'batir' ? ' (bâtir)' : t.s === 'feu' ? ' (feu)' : ''}` : n, y: bout(t.a, 1)[1] }); } else if (k > (allume.l.length > 60 ? 0.6 : 0.3)) { const [x0, y0] = bout(t.a, 1); const [x1, y1] = bout(t.b, 0); marque(n, t.sortie ? x0 + ecart * 0.75 : x1 - ecart * 0.75, t.sortie ? y0 + (y1 - y0) * 0.1 : y1 + (y0 - y1) * 0.1, t.cote === 'am' ? '#963a26' : '#24587a'); } }
    for (const [b, l] of buts) { const [x, y] = bout(b, 0); l.sort((u, v) => u.y - v.y).forEach((u, i) => { const large = X.measureText(u.t).width / 2 + p * 0.35; marque(u.t, x - 16 - large, y + (i - (l.length - 1) / 2) * p * 1.5, '#963a26'); }); }
  } else if (details) for (const t of traits.values()) { if (t.pan) continue; const q = t.q.filter((x) => x !== null); if (!q.length) continue; const [x0, y0] = bout(t.a, 1); const [x1, y1] = bout(t.b, 0); const s = t.a.startsWith('a:'); marque(`${t.tirets ? 'ou ' : ''}${etendue(q, nombre)}`, s ? x0 + ecart * 0.75 : x1 - ecart * 0.75, s ? y0 + (y1 - y0) * 0.1 : y1 + (y0 - y1) * 0.1, COULEUR[t.s]); }
}

// ───────────── Se déplacer ─────────────
function cadrerSur(x, y, l, h, marge = 16, max = 1.4) { cam.k = Math.min(max, (L - marge * 2) / l, (H - marge * 2) / h); cam.x = L / 2 - (x + l / 2) * cam.k; cam.y = H / 2 - (y + h / 2) * cam.k; dessinerBientot(); }
const toutVoir = () => { const n = noeuds.filter((x) => x.ok); if (!n.length) return cadrerSur(...page.boite); const g = n.some((x) => x.brut); const x0 = Math.min(...n.map((x) => x.x)) - (g ? 230 : 60); const y0 = Math.min(...n.map((x) => x.y)) - 90; cadrerSur(x0, y0, Math.max(...n.map((x) => x.x)) + 70 - x0, Math.max(...n.map((x) => x.y)) + 80 - y0); /* La place des boutons, à droite. */ if (!PETIT.matches) { const libre = L - (Math.max(...n.map((x) => x.x)) * cam.k + cam.x); const aussi = x0 * cam.k + cam.x; cam.x -= Math.max(0, Math.min(aussi - 10, 230 - libre)); } };
function zoomer(f, x = L / 2, y = H / 2) { const k = Math.min(3, Math.max(0.05, cam.k * f)); const r = k / cam.k; cam.x = x - (x - cam.x) * r; cam.y = y - (y - cam.y) * r; cam.k = k; dessinerBientot(); }
const vers = (id, zoom) => { const n = parId.get(id) ?? noeuds.find((x) => x.id.split('#')[0] === id); if (!n) return; if (zoom) cam.k = Math.max(cam.k, 0.75); const [x, y] = [n.x * cam.k + cam.x, n.y * cam.k + cam.y]; if (zoom || x < 40 || y < 40 || x > L - 40 || y > H - 60) { cam.x = L / 2 - n.x * cam.k; cam.y = H / 2 - n.y * cam.k; } dessinerBientot(); };
/** Montre tout ce qu'il faut pour la faire, si cela reste lisible. */
function cadrerChaine(id) { const l = noeuds.filter((n) => ['am', 'sel'].includes(allume?.n.get(n.id))); if (l.length < 2 || !parId.get(id)) return false; const x0 = Math.min(...l.map((n) => n.x - (n.brut ? 190 : 60))); const y0 = Math.min(...l.map((n) => n.y)) - 45; const w = Math.max(...l.map((n) => n.x)) + 60 - x0; const h = Math.max(...l.map((n) => n.y)) + 65 - y0; if (Math.min(L / w, H / h) < (PETIT.matches ? 0.42 : 0.12)) return false; cadrerSur(x0, y0, w, h, 10, 1.1); return true; }
const sous = (x, y) => { const [a, b] = [(x - cam.x) / cam.k, (y - cam.y) / cam.k]; const tol = Math.max(R.at + 5, 22 / cam.k); let m = null; let d = tol; for (const n of noeuds) { if (!n.ok && !allume?.n.has(n.id)) continue; const e = Math.max(Math.abs(n.x - a), Math.abs(n.y + (b > n.y ? 10 : 0) - b) * 0.9); if (e < d) { d = e; m = n; } } return m; };
const doigts = new Map(); let bouge = 0; let ecartD = 0;
toile.addEventListener('pointerdown', (e) => { toile.setPointerCapture(e.pointerId); if (!doigts.size) bouge = 0; doigts.set(e.pointerId, [e.offsetX, e.offsetY]); ecartD = 0; toile.classList.add('tire'); fermerListes(); });
toile.addEventListener('pointermove', (e) => {
  const a = doigts.get(e.pointerId); if (!a) return; const b = [e.offsetX, e.offsetY]; bouge += Math.hypot(b[0] - a[0], b[1] - a[1]); doigts.set(e.pointerId, b);
  if (doigts.size === 2) { const [p, q] = [...doigts.values()]; const d = Math.hypot(p[0] - q[0], p[1] - q[1]); if (ecartD) zoomer(d / ecartD, (p[0] + q[0]) / 2, (p[1] + q[1]) / 2); ecartD = d; bouge += 20; }
  if (bouge > 6) { cam.x += (b[0] - a[0]) / doigts.size; cam.y += (b[1] - a[1]) / doigts.size; dessinerBientot(); }
});
const lever = (e) => { if (!doigts.delete(e.pointerId)) return; ecartD = 0; if (doigts.size) return; toile.classList.remove('tire'); if (bouge <= 6 && e.type === 'pointerup') { const n = sous(e.offsetX, e.offsetY); choisir(n ? n.id.split('#')[0] : null); } };
toile.addEventListener('pointerup', lever); toile.addEventListener('pointercancel', lever);
toile.addEventListener('wheel', (e) => { e.preventDefault(); zoomer(Math.exp(-e.deltaY * (e.deltaMode ? 0.05 : 0.0015)), e.offsetX, e.offsetY); }, { passive: false });
$('tout-voir').onclick = toutVoir; $('plus').onclick = () => zoomer(1.35); $('moins').onclick = () => zoomer(1 / 1.35);
let premier = true;
const mesurer = () => { const b = toile.parentElement.getBoundingClientRect(); if (!b.width) return; const [dx, dy] = [b.width - L, b.height - H]; if (!premier && !dx && !dy) return; L = b.width; H = b.height; const dpr = devicePixelRatio || 1; toile.width = L * dpr; toile.height = H * dpr; if (premier) { premier = false; toutVoir(); /* Sur un téléphone debout, on commence assez près pour lire les noms ; « Tout voir » recule. */ if (PETIT.matches && H > L) { const x = Math.min(...noeuds.map((n) => n.x)); const y = Math.min(...noeuds.map((n) => n.y)); cam.k = 0.62; cam.x = 12 - (x - 215) * cam.k; cam.y = 74 - y * cam.k; } } else if (Math.abs(dx) > 60 && !etat.sel) toutVoir(); else if (etat.sel) vers(etat.sel); dessiner(); };
const observeur = new ResizeObserver(mesurer);
observeur.observe(toile.parentElement);

// ───────────── La fiche ─────────────
const puce = (id, t) => `<button class="puce" data-chose="${id}">${image(D.choses[id].img)}<span>${E(t ?? D.choses[id].nom)}</span></button>`;
const direRecette = (r) => { const m = r.mat.map(([x, q]) => `${direQ(x, q)}${r.brule?.includes(x) ? ' pour le feu' : ''}`); if (r.chaleur) m.push(`${direQ('r:charbon_bois', r.chaleur)} pour le feu (ou ${direQ('r:charbon', r.chaleur / 2)})`); const c = D.choses[r.p]; return `${m.join(' + ') || 'Rien que du travail'} → ${c.compte ? direQ(r.p, r.qp) : r.qp > 1 ? `${r.qp} × ${c.nom}` : `1 ${c.par ?? c.nom.toLowerCase()}`}`; };
const un = (m) => (m === 'fileuse' ? `une ${m}` : `un ${m}`);
const direQui = (r) => { if (!r.metiers.length) return 'tout le monde'; const m = r.metiers.map(un).join(' ou '); return r.oblig ? `il faut ${m}` : r.at && !r.facile ? `${m}, ou n’importe qui${r.casse ? `, qui n’en tire que ${nombre(Math.max(1, Math.floor(r.qp * (1 - r.casse) + 1e-6)))}` : ', moins vite'}` : r.facile ? `${m}, ou n’importe qui` : m; };
const direFacon = (r) => `${r.at ? E(nomAt(r.at)) : r.sorte === 'batir' ? 'Se bâtit sur place' : 'À la main, sans atelier'} · ${duree(r.h)} d’ouvrage${r.feu ? ` + ${attente(r)}` : ''} · ${E(direQui(r))}`;
const totauxHtml = (id, n) => { const t = C.totaux(id, n, etat.choix); const tri = (o) => Object.entries(o).sort((a, b) => b[1] - a[1]); return { t, bruts: tri(t.bruts).map(([m, q]) => puce(m, direQ(m, q))).join(''), etapes: tri(t.etapes).map(([m, q]) => puce(m, direQ(m, q))).join('') }; };
function sertHtml(id, max = 14) {
  const c = D.choses[id]; const l = directs(id).filter(existe); const tout = etat.plein[id]; const fait = (sorte) => l.filter((p) => (G.usagesDe[id] ?? []).some((f) => G.recettes[f].p === p && (G.recettes[f].sorte === 'batir') === (sorte === 'batir')));
  const u = [...(c.sert ? [c.sert] : []), ...(c.usages ?? []), ...(c.vend ? [`Se vend au marchand : ${nombre(c.vend)} ${c.vend >= 2 ? 'pièces' : 'pièce'}`] : [])];
  const groupe = (t, x) => { if (!x.length) return ''; const vu = tout ? x : x.slice(0, max); return `<h4>${t} (${x.length})</h4><div class="puces">${vu.map((y) => puce(y)).join('')}${x.length > vu.length ? `<button class="puce" data-plein="${id}" style="padding-left:10px">Voir les ${x.length - vu.length} autres</button>` : ''}</div>`; };
  const bat = fait('batir'); const parSous = new Map(); for (const x of bat) { const t = D.choses[x].sous; parSous.set(t, [...(parSous.get(t) ?? []), x]); }
  return `<h3>À quoi ça sert</h3>${u.map((x) => `<p>${E(x)}</p>`).join('')}${groupe('Pour fabriquer', fait('faire'))}${bat.length ? `<h4>Pour bâtir (${bat.length})</h4>${[...parSous].sort((x, y) => ORDRE.indexOf(x[0]) - ORDRE.indexOf(y[0])).map(([t, x]) => { const o = tout || etat.plein[`${id}/${t}`]; return `<details${o || (parSous.size < 3 && x.length < 9) ? ' open' : ''}><summary>${E(t)} : ${x.length}</summary><div class="puces">${x.map((y) => puce(y)).join('')}</div></details>`; }).join('')}` : ''}${!l.length && !u.length ? `<p>${c.genre === 'fini' ? 'C’est un ouvrage fini : il se pose et s’utilise tel quel.' : 'À rien d’autre pour le moment.'}</p>` : ''}`;
}
function faconsHtml(id) {
  const l = G.faconsDe[id] ?? []; const la = C.facon(id, etat.choix);
  return l.map((f) => { const r = G.recettes[f]; const dedans = `<b>${E(direRecette(r))}</b><span class="petit">${l.length > 1 && r.nom !== D.choses[id].nom ? `${E(r.nom)} · ` : ''}${direFacon(r)}</span>`; return l.length > 1 ? `<button class="facon" data-facon="${f}" aria-pressed="${f === la}">${dedans}</button>` : `<div class="facon">${dedans}</div>`; }).join('');
}
const SORTES = { faire: 'fabriquer', batir: 'bâtir', feu: 'chauffer' };
/** Les trois sortes de flèches ; toucher l'une la cache ou la montre. */
const legendeHtml = () => Object.entries(SORTES).map(([s, t]) => `<button class="sorte ${s}" data-sorte="${s}" aria-pressed="${etat.sortes[s]}" aria-label="Flèches : sert à ${t}"><i></i>${t}</button>`).join('');
function dessinerFiche() {
  const f = $('fiche'); const s = etat.sel; f.classList.toggle('vide', !s); f.scrollTop = 0;
  if (!s) { f.classList.remove('replie'); f.innerHTML = `<div class="legende"><b>Touche une chose : sa chaîne s’allume. Une flèche sert à :</b><span class="sortes">${legendeHtml()}</span><span><i></i>atelier</span><span><i class="main"></i>à la main</span><span><i class="am"></i>ce qu’il faut</span><span><i class="av"></i>à quoi ça sert</span><span><i class="six"></i>chapitre 6</span></div>`; return; }
  const at = s.startsWith('a:'); const c = at ? D.ateliers[s] : D.choses[s]; const idee = D.idees.find((i) => i.id === s);
  let corps;
  if (at) {
    const l = Object.values(G.recettes).filter((r) => r.at === s); const bati = devisDe(s).map((f) => G.recettes[f]);
    corps = `<div class="large"><h3>Ce qu’on y fait (${l.length})</h3>${l.map((r) => `<button class="facon" data-chose="${r.p}"><b>${E(direRecette(r))}</b><span class="petit">${E(r.nom)} · ${duree(r.h)} d’ouvrage${r.feu ? ` + ${attente(r)}` : ''} · ${E(direQui(r))}</span></button>`).join('')}</div><div>${c.veut.length ? `<h3>Il lui faut</h3><p>${E(c.veut.join(' ; '))}</p>` : ''}${bati.map((r) => `<h3 style="margin-top:8px">Pour bâtir : ${E(D.choses[r.p].nom.toLowerCase())}</h3><div class="puces">${r.mat.map(([m, q]) => puce(m, direQ(m, q))).join('')}</div><p class="petit">${duree(r.h)} d’ouvrage. <button class="lien" data-chose="${r.p}">Voir sur la carte</button></p>`).join('')}</div>`;
  } else if (idee) corps = `<div><h3>Une idée, pas une décision</h3><p>${E(c.sert)} Aucune quantité n’est fixée.</p></div><div><h3>Viendrait de</h3><div class="puces">${idee.de.map((x) => puce(x)).join('')}</div></div><div><h3>Servirait à ${idee.vers.length > 1 ? `${idee.vers.filter(existe).length} choses` : ''}</h3><div class="puces">${idee.vers.filter(existe).slice(0, etat.plein[s] ? 999 : 10).map((x) => puce(x)).join('')}${idee.vers.length > 10 && !etat.plein[s] ? `<button class="puce" data-plein="${s}" style="padding-left:10px">Voir tout</button>` : ''}</div></div>`;
  else {
    const fait = fabrique(s); const r = fait && G.recettes[C.facon(s, etat.choix)]; const x = fait && totauxHtml(s, 1);
    corps = `${fait ? `<div><h3>Pour ${c.par ? `1 ${E(c.par)}` : 'en faire 1'}, il faut au total :</h3><div class="puces">${x.bruts || '<p>Rien que du travail.</p>'}</div>${r.qp > 1 ? `<p class="petit" style="margin-top:6px">Pour une fois (${E(direQ(s, r.qp))}) : ${E(Object.entries(C.totaux(s, r.qp, etat.choix).bruts).map(([m, q]) => direQ(m, q)).join(', '))}.</p>` : ''}<p class="petit">${duree(x.t.heures)} d’ouvrage en tout, sans compter la récolte.</p></div><div><h3>Comment${G.faconsDe[s].length > 1 ? ` : ${G.faconsDe[s].length} façons, touche pour choisir` : ' on le fait'}</h3>${faconsHtml(s)}${c.ingredients ? `<p class="petit">Au choix : ${E(c.ingredients.join(' ; '))}.</p>` : ''}</div>` : ''}<div>${c.trouve ? `<p>${E(c.trouve)}</p>` : ''}${c.origines ? `<h3>D’où ça vient</h3><ul>${c.origines.slice(0, etat.plein[`o${s}`] ? 99 : 5).map((o) => `<li>${E(o)}</li>`).join('')}</ul>${c.origines.length > 5 && !etat.plein[`o${s}`] ? `<button class="b" data-plein="o${s}">Voir les ${c.origines.length - 5} autres</button>` : ''}` : ''}${c.marchand ? `<p class="petit">Le marchand en apporte ${c.origines || fait ? 'aussi ' : ''}de temps en temps${c.marchand.des > 1 ? `, dès le niveau ${c.marchand.des}` : ''}.${!c.origines && !fait ? ' On ne peut pas l’avoir autrement.' : ''}</p>` : ''}${G.aussi?.[s] ? `<p class="petit">Une serre en donne aussi.</p>` : ''}${sertHtml(s)}</div>`;
  }
  f.innerHTML = `<div class="tete">${image(c.img)}<span><h2>${E(c.nom)}${etiquettes(c)}</h2><small class="petit">${at ? `${c.main ? 'Travail à la main, sans atelier' : c.feuDeCuisine ? 'Feu de cuisine' : 'Atelier'} · ` : ''}${niveauDit(c)}</small></span>${!at && fabrique(s) ? `<button class="b" data-chaine="${s}">Sa chaîne</button>` : ''}<button class="rond" data-replier aria-label="Replier ou ouvrir la fiche">${f.classList.contains('replie') ? '▴' : '▾'}</button><button class="rond" data-fermer aria-label="Fermer">✕</button></div><div class="corps">${corps}</div>`;
}
function choisir(id) { etat.sel = id; allumer(); dessinerFiche(); dessinerBientot(); }
/** Aller à une chose sur la carte ; la famille montrée change si elle n'y est pas. */
function montrer(id, centrer = true) {
  if (etat.vue !== 'carte') changerVue('carte'); const la = (p) => p.pos[id] || Object.keys(p.pos).some((x) => x.split('#')[0] === id);
  const c = D.choses[id] ?? D.ateliers[id]; let refaire = false; if (c.niv > etat.niveau) { etat.niveau = c.niv; refaire = true; } if (!la(page)) { etat.fam = 'tout'; refaire = true; } if (refaire) { refairePage(); filtresDits(); }
  choisir(id); if (centrer) requestAnimationFrame(() => { mesurer(); if (!cadrerChaine(id)) vers(id, true); });
}

// ───────────── Une chaîne, à la verticale ─────────────
function dessinerListe() {
  const gr = new Map([['Matières que l’on fabrique', []]]); for (const t of ORDRE) gr.set(t, []);
  for (const [id, c] of Object.entries(D.choses)) if (existe(id) && fabrique(id) && c.niv <= etat.niveau && dansFamille(id)) gr.get(ORDRE.includes(c.sous) && page0.pos[id] && D.pages[0].panneaux.some((p) => dansPanneau(p, page0.pos[id])) ? c.sous : 'Matières que l’on fabrique').push(id);
  $('liste').innerHTML = [...gr].filter(([, l]) => l.length).map(([t, l]) => `<h3>${E(t)}</h3>${l.sort((a, b) => D.choses[a].niv - D.choses[b].niv).map((id) => `<button class="rang" data-chaine="${id}" aria-current="${id === etat.chaine}">${image(D.choses[id].img)}<span>${E(D.choses[id].nom)}<small>niveau ${D.choses[id].niv}${D.choses[id].ch6 ? ', chapitre 6' : ''}</small></span></button>`).join('')}`).join('') || '<p style="padding:14px">Rien à ce niveau dans cette famille.</p>';
}
const page0 = D.pages[0];
const dansFamille = (id) => { const p = D.pages.find((x) => x.id === etat.fam); return !p.membres || p.membres.includes(id); };
function branche(id, q, p = 0) {
  const c = D.choses[id]; const f = C.facon(id, etat.choix); const r = f && G.recettes[f]; const l = G.faconsDe[id] ?? []; const fois = r ? q / r.qp : 0;
  return `<li><div class="noeud${r ? '' : ' brut'}"><button data-montrer="${id}" aria-label="${E(c.nom)} : voir sur la carte">${image(c.img)}</button><div><b>${E(p ? direQ(id, q) : c.compte ? direQ(id, q) : `${nombre(q)} ${c.par ? `${c.par} · ${c.nom}` : `× ${c.nom}`}`)}</b>${r ? `<span class="petit">${E(r.at ? nomAt(r.at) : r.sorte === 'batir' ? 'Se bâtit sur place' : 'À la main, sans atelier')} · ${duree(r.h * fois)} d’ouvrage${r.feu ? ` + ${attente(r)}` : ''} · ${E(direQui(r))}</span>${r.qp > 1 ? `<span class="petit">D’un coup : ${E(direRecette(r))}</span>` : ''}${r.at && !p && devisDe(r.at).length ? `<span class="petit">L’atelier, une fois pour toutes, se bâtit avec ${E(devisDe(r.at).flatMap((x) => G.recettes[x].mat).map(([m, k]) => direQ(m, k)).join(', '))}.</span>` : ''}${l.length > 1 ? `<select data-choix="${id}" aria-label="Façon de faire : ${E(c.nom)}">${l.map((x) => `<option value="${x}"${x === f ? ' selected' : ''}>${E(`${G.recettes[x].at ? nomAt(G.recettes[x].at) : 'Sur place'} : ${G.recettes[x].mat.map(([m, k]) => direQ(m, k)).join(' + ')}`)}</option>`).join('')}</select>` : ''}` : `<span class="petit">${E(c.origines?.[0] ?? (c.trouve || 'Chez le marchand'))}</span>`}</div></div>${r ? `<ul>${C.entrees(r).map(([m, k]) => branche(m, k * fois, p + 1)).join('')}</ul>` : ''}</li>`;
}
function dessinerChaine() {
  const id = etat.chaine; $('vue-chaine').classList.toggle('choisi', !!id); if (!id) { $('ouvrage').innerHTML = '<p>Choisis une chose dans la liste.</p>'; return; }
  const c = D.choses[id]; const x = totauxHtml(id, etat.combien);
  $('ouvrage').innerHTML = `<button class="b" id="autre" data-autre>Choisir autre chose</button><h2 style="margin-top:8px">${E(c.nom)}${etiquettes(c)}</h2><p class="petit">${niveauDit(c)}</p>
  <div class="combien"><label for="combien">Combien</label><button class="b" data-plusmoins="-1" aria-label="Un de moins">−</button><input id="combien" type="number" inputmode="numeric" min="1" max="9999" value="${etat.combien}"><button class="b" data-plusmoins="1" aria-label="Un de plus">+</button>${c.par ? E(c.par) : ''}</div>
  ${fabrique(id) ? `<div class="total"><div><h3>Il faut au total</h3><div class="puces">${x.bruts || 'Rien que du travail.'}</div></div>${x.etapes ? `<div><h3>À fabriquer en route</h3><div class="puces">${x.etapes}</div></div>` : ''}<p>${duree(x.t.heures)} d’ouvrage en tout, sans compter la récolte ni l’attente.</p></div><ul class="arbre">${branche(id, etat.combien)}</ul><p class="petit" style="margin:8px 0 14px">Quantités quand la personne connaît le métier. Le feu est compté en charbon de bois ; celui de la mine chauffe deux fois plus.</p>` : '<p>Cette chose ne se fabrique pas.</p>'}${sertHtml(id)}`;
}
function choisirChaine(id) { etat.chaine = id; etat.combien = 1; if (etat.vue !== 'chaine') changerVue('chaine'); else { dessinerListe(); dessinerChaine(); } $(PETIT.matches ? 'vue-chaine' : 'ouvrage').scrollTop = 0; }

// ───────────── Ce que la carte révèle ─────────────
function dessinerSavoir() {
  const n = D.comptes; const cases = [[n.ressources, 'ressources, dont ' + n.brutes + ' brutes'], [n.ateliers, 'ateliers'], [n.recettesAteliers, 'recettes d’atelier'], [n.finis, 'choses finies'], [n.meubles, 'meubles'], [n.habits, 'habits et coiffes'], [n.bijoux, 'bijoux']];
  $('vue-savoir').innerHTML = `<div class="savoir"><h2>Ce que la carte révèle</h2><ul class="comptes">${cases.map(([x, t]) => `<li><b>${x}</b>${t}</li>`).join('')}</ul><div class="dec">${D.decouvertes.map((d) => `<section><h3>${E(d.titre)}</h3><p>${E(d.texte)}</p>${d.lignes.map((l) => (l.id ? `<button class="rang" data-montrer="${l.atelier ?? l.id}">${image((l.atelier ? D.ateliers[l.atelier] : D.choses[l.id]).img)}<span>${E(l.atelier ? D.ateliers[l.atelier].nom : D.choses[l.id].nom)}<small>${E(l.atelier ? l.texte.split(' : ')[1] : l.texte)}</small>${l.part ? `<span class="jauge"><i style="width:${l.part * 100}%"></i></span>` : ''}</span></button>` : `<p class="rang"><span>${E(l.texte)}</span></p>`)).join('')}</section>`).join('')}</div><p class="petit">Tout est calculé d’après le code du jeu, version ${E(D.version)}, chapitre 6 compris. Les filtres ne changent pas cette page.</p></div>`;
}

// ───────────── Filtres, recherche, vues ─────────────
function filtresDits() { $('familles').innerHTML = D.pages.map((p) => `<button data-fam="${p.id}" aria-pressed="${p.id === etat.fam}">${p.nom}</button>`).join(''); $('niveau').value = etat.niveau; $('niveau-dit').textContent = etat.niveau; $('ch6').checked = etat.ch6; $('idees').checked = etat.idees; $('bouton-filtres').textContent = etat.fam === 'tout' ? 'Filtres' : D.pages.find((p) => p.id === etat.fam).nom; }
function toutRefaire(cadrer) { if (etat.sel && (D.choses[etat.sel] ? !existe(etat.sel) : D.ateliers[etat.sel].ch6 && !etat.ch6)) etat.sel = null; if (etat.chaine && !(existe(etat.chaine) && fabrique(etat.chaine))) { etat.chaine = null; } refairePage(); filtresDits(); dessinerFiche(); if (etat.vue === 'chaine') { dessinerListe(); dessinerChaine(); } if (cadrer) requestAnimationFrame(toutVoir); dessinerBientot(); }
function changerVue(v) { etat.vue = v; for (const x of ['carte', 'chaine', 'savoir']) $(`vue-${x}`).hidden = x !== v; for (const b of document.querySelectorAll('[data-vue]')) b.setAttribute('aria-pressed', b.dataset.vue === v); $('barre').hidden = v === 'savoir'; fermerListes(); if (v === 'chaine') { dessinerListe(); dessinerChaine(); } if (v === 'savoir') dessinerSavoir(); }
/** Sans accents ni marque du pluriel : « couronne » trouve « Couronnes ». */
const simple = (t) => t.normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/œ/gi, 'oe').replace(/’/g, '\'').toLowerCase().replace(/([a-z]{2})[sx](?= |$)/g, '$1');
function fermerListes() { $('resultats').hidden = true; $('filtres').classList.remove('ouvert'); $('bouton-filtres').setAttribute('aria-expanded', false); }
function chercher() {
  const t = simple($('chercher').value.trim()); const r = $('resultats'); if (!t) { r.hidden = true; return; } $('filtres').classList.remove('ouvert');
  const l = [...Object.entries(D.choses).filter(([id]) => existe(id) && (etat.vue !== 'chaine' || fabrique(id))), ...(etat.vue === 'carte' ? Object.entries(D.ateliers).filter(([, a]) => etat.ch6 || !a.ch6) : [])].map(([id, c]) => ({ id, c, n: simple(c.nom) })).filter((x) => x.n.includes(t)).sort((a, b) => Number(!a.n.startsWith(t)) - Number(!b.n.startsWith(t)) || a.n.length - b.n.length || Number(b.id.startsWith('a:')) - Number(a.id.startsWith('a:'))).slice(0, 40);
  r.innerHTML = l.map(({ id, c }) => `<button class="rang" data-trouve="${id}">${image(c.img)}<span>${E(c.nom)}<small>${id.startsWith('a:') ? 'atelier' : c.genre === 'brut' ? 'matière brute' : E(c.sous ?? 'proposé')}</small></span></button>`).join('') || '<p style="padding:14px">Rien de ce nom.</p>'; r.hidden = false;
}
$('chercher').addEventListener('input', chercher); $('chercher').addEventListener('focus', chercher);
$('chercher').addEventListener('keydown', (e) => { if (e.key === 'Enter') $('resultats').querySelector('button')?.click(); });
$('bouton-filtres').onclick = () => { const o = $('filtres').classList.toggle('ouvert'); $('resultats').hidden = true; $('bouton-filtres').setAttribute('aria-expanded', o); };
$('niveau').addEventListener('input', () => { etat.niveau = Number($('niveau').value); toutRefaire(false); });
$('ch6').addEventListener('change', () => { etat.ch6 = $('ch6').checked; refaireGraphe(); toutRefaire(false); });
$('idees').addEventListener('change', () => { etat.idees = $('idees').checked; toutRefaire(false); });
addEventListener('keydown', (e) => { if (e.key === 'Escape') { if (!$('resultats').hidden || $('filtres').classList.contains('ouvert')) fermerListes(); else if (etat.vue === 'carte' && etat.sel) choisir(null); } });
document.addEventListener('change', (e) => { const x = e.target.dataset?.choix; if (x) { etat.choix[x] = e.target.value; dessinerChaine(); allumer(); dessinerFiche(); } if (e.target.id === 'combien') { etat.combien = Math.min(9999, Math.max(1, Math.round(Number(e.target.value) || 1))); dessinerChaine(); } });
document.addEventListener('click', (e) => {
  const b = e.target.closest('button'); if (!e.target.closest('#barre')) fermerListes(); if (!b) return; const d = b.dataset;
  if (d.vue) changerVue(d.vue);
  else if (d.fam) { etat.fam = d.fam; etat.sel = null; toutRefaire(true); if (PETIT.matches) fermerListes(); } else if (d.trouve) { fermerListes(); $('chercher').value = ''; $('chercher').blur(); if (etat.vue === 'chaine') choisirChaine(d.trouve); else montrer(d.trouve); } else if (d.chose) { if (etat.vue === 'chaine') { if (fabrique(d.chose)) choisirChaine(d.chose); else montrer(d.chose); } else montrer(d.chose, false), vers(d.chose); } else if (d.montrer) montrer(d.montrer); else if (d.chaine) choisirChaine(d.chaine);
  else if (d.sorte) { etat.sortes[d.sorte] = !etat.sortes[d.sorte]; refairePage(); dessinerFiche(); dessinerBientot(); } else if (d.facon) { etat.choix[G.recettes[d.facon].p] = d.facon; allumer(); const y = $('fiche').scrollTop; dessinerFiche(); $('fiche').scrollTop = y; dessinerBientot(); } else if (d.plein) { etat.plein[d.plein] = true; if (etat.vue === 'chaine') dessinerChaine(); else { const y = $('fiche').scrollTop; dessinerFiche(); $('fiche').scrollTop = y; } } else if ('fermer' in d) choisir(null); else if ('replier' in d) { $('fiche').classList.toggle('replie'); dessinerFiche(); } else if ('autre' in d) { etat.chaine = null; dessinerListe(); dessinerChaine(); $('vue-chaine').scrollTop = 0; } else if (d.plusmoins) { etat.combien = Math.max(1, etat.combien + Number(d.plusmoins)); dessinerChaine(); }
});

refaireGraphe(); refairePage(); filtresDits(); dessinerFiche(); changerVue(etat.vue);
if ($('planche').complete && $('planche').naturalWidth) preparerImages(); else $('planche').onload = preparerImages;
/** Pour les vérifications automatiques : où est une chose à l'écran, et ce qui est allumé. */
window.carte = { etat, ou: (id) => { const n = parId.get(id); const b = toile.getBoundingClientRect(); return n && [b.x + n.x * cam.k + cam.x, b.y + n.y * cam.k + cam.y]; }, allume: () => allume && Object.fromEntries(allume.n), liens: () => [...traits.values()].flatMap((t) => [...t.buts].map((b) => [t.a, b.split('#')[0], t.s, !!t.pan])), visibles: () => noeuds.filter((n) => n.ok).map((n) => n.id), totaux: (id, n) => C.totaux(id, n, etat.choix), donnees: D };
