/**
 * La mise en page : des couches de gauche à droite (brut, atelier, matière, atelier…), puis les ouvrages finis en panneaux, à droite.
 * Les croisements sont réduits en ramenant chaque chose à la hauteur de ses voisines (barycentre), plusieurs fois dans les deux sens.
 */
export const CASE = { l: 96, h: 112 };
const GROUPES = [['ramasser', 'On ramasse'], ['cultiver', 'On cultive'], ['elever', 'On élève'], ['chasser', 'On chasse, on pêche'], ['creuser', 'On creuse la montagne'], ['acheter', 'Seulement chez le marchand']];
const ORDRE = ['Plats', 'À manger et à boire', 'Habits et coiffes', 'Bijoux', 'Outils', 'Chasse et pêche', 'Porter et labourer', 'Autres ouvrages', 'Lits', 'Sièges', 'Tables', 'Bureaux', 'Rangements', 'Réserves', 'Trésor', 'Feux et fours de cuisine', 'Plans de travail', 'Bain', 'Lumières de la maison', 'Décor', 'Finitions des meubles', 'Garnitures', 'Maisons', 'Murs', 'Sols', 'Toits', 'Portes', 'Fenêtres', 'Portails', 'Ponts', 'Clôtures', 'Réparer et creuser', 'Ateliers et outillage', 'Dépôts et abris', 'Lumières du dehors', 'Dehors', 'Arbres et plantes'];

/** Un même atelier paraît deux fois s'il reprend ce qu'il a lui-même fait (le fer, puis l'acier) : sinon une flèche reviendrait en arrière. */
export function poserAteliers(g, recettes) {
  const rang = {}; const enCours = new Set();
  const amonts = (f) => { const r = g.recettes[f]; return [...r.mat.map(([m]) => m), ...(r.chaleur ? ['r:charbon_bois', 'r:charbon'] : [])].flatMap((m) => (g.choses[m].genre === 'brut' ? [] : g.faconsDe[m] ?? [])); };
  const dessus = (f, at, vus = new Set()) => { let n = 0; for (const x of amonts(f)) { if (vus.has(x)) continue; vus.add(x); if (g.recettes[x].at === at) n = Math.max(n, calculer(x) + 1); n = Math.max(n, dessus(x, at, vus)); } return n; };
  const calculer = (f) => { if (rang[f] !== undefined) return rang[f]; if (enCours.has(f)) throw new Error(`Boucle : ${f}`); enCours.add(f); const n = g.recettes[f].at ? dessus(f, g.recettes[f].at) : 0; enCours.delete(f); return (rang[f] = n); };
  const pose = {};
  for (const f of recettes) if (g.recettes[f].at) { const n = calculer(f); pose[f] = `${g.recettes[f].at}${n ? `#${n + 1}` : ''}`; }
  return pose;
}

export function mettreEnPage(g, { choses, recettes }, hauteurCible) {
  const fin = (id) => g.choses[id].genre !== 'brut' && !g.usagesDe[id]?.length;
  const pose = poserAteliers(g, recettes);
  // Liens entre nœuds placés en couches.
  const liens = new Map(); const lier = (a, b) => { const k = `${a}|${b}`; liens.set(k, (liens.get(k) ?? 0) + 1); };
  const dansCouches = new Set([...choses].filter((id) => !fin(id)));
  for (const f of recettes) {
    const r = g.recettes[f]; if (!r.at) continue; dansCouches.add(pose[f]);
    for (const m of [...r.mat.map(([x]) => x), ...(r.chaleur ? ['r:charbon_bois', 'r:charbon'] : []), ...(r.ou ?? [])]) if (choses.has(m)) lier(m, pose[f]);
    if (dansCouches.has(r.p)) lier(pose[f], r.p);
  }
  for (const i of g.idees ?? []) if (choses.has(i.id)) { dansCouches.add(i.id); for (const x of i.de) lier(x, i.id); if (i.versChose) for (const x of i.versChose) if (dansCouches.has(x)) lier(i.id, x); }
  const L = [...liens.keys()].map((k) => k.split('|')); const avant = {}; const apres = {};
  for (const [a, b] of L) { (avant[b] ??= []).push(a); (apres[a] ??= []).push(b); }
  const couche = {}; const vus = new Set();
  const c = (x) => { if (couche[x] !== undefined) return couche[x]; if (vus.has(x)) throw new Error(`Boucle de mise en page : ${x}`); vus.add(x); return (couche[x] = avant[x] && g.choses[x]?.genre !== 'brut' ? 1 + Math.max(...avant[x].map(c)) : 0); };
  for (const x of dansCouches) c(x);
  // Les couches paires portent les choses, les impaires les ateliers ; une idée se range avec les choses.
  const couches = []; for (const x of dansCouches) (couches[couche[x]] ??= []).push(x);
  const y = {}; const pas = (x) => (couche[x] === 0 ? 52 : 98);
  // Première colonne : par origine, dans l'ordre des titres.
  const titres = []; const T = 44;
  const colonne0 = () => { let h = 0; titres.length = 0; for (const [gr, t] of GROUPES) { const l = couches[0].filter((x) => g.choses[x].groupe === gr).sort((a, b) => vise(a) - vise(b)); if (!l.length) continue; titres.push({ t, x: 0, y: h, l: 420 }); h += T; for (const x of l) { y[x] = h + 26; h += 52; } h += 16; } return h; };
  const vise = (x) => { const l = [...(avant[x] ?? []), ...(apres[x] ?? [])].map((v) => y[v]).filter((v) => v !== undefined); return l.length ? l.reduce((a, b) => a + b, 0) / l.length : 1e6; };
  const hBrut = colonne0(); const milieu = hBrut / 2;
  couches.forEach((l, i) => i && l.forEach((x, k) => (y[x] = (k + 0.5) * 98)));
  const ranger = (i) => {
    const l = couches[i]; const v = new Map(l.map((x) => [x, vise(x) === 1e6 ? milieu : vise(x)])); l.sort((a, b) => v.get(a) - v.get(b));
    // Des blocs qui se poussent : chacun reste au plus près de la hauteur voulue.
    const blocs = []; for (const x of l) { blocs.push({ n: [x], v: v.get(x), h: pas(x) }); while (blocs.length > 1) { const [a, b] = blocs.slice(-2); if (a.v + a.h / 2 <= b.v - b.h / 2) break; blocs.splice(-2, 2, { n: [...a.n, ...b.n], h: a.h + b.h, v: (a.v * a.n.length + b.v * b.n.length) / (a.n.length + b.n.length) }); } }
    for (const b of blocs) { let h = b.v - b.h / 2; for (const x of b.n) { y[x] = h + pas(x) / 2; h += pas(x); } }
  };
  for (let t = 0; t < 40; t++) { for (let i = 1; i < couches.length; i++) ranger(i); colonne0(); for (let i = couches.length - 1; i > 0; i--) ranger(i); }
  const X = [215]; for (let i = 1; i < couches.length; i++) X[i] = X[i - 1] + (i === 1 ? 260 : 235);
  const pos = {}; for (const x of dansCouches) pos[x] = [X[couche[x]], y[x]];
  let haut = Math.min(0, ...Object.values(pos).map((p) => p[1] - 52)); const bas = Math.max(hBrut, ...Object.values(pos).map((p) => p[1] + 60));
  // Les ouvrages finis, en panneaux rangés par colonnes.
  const parPanneau = {}; for (const id of choses) if (fin(id) && g.choses[id].genre !== 'idee') (parPanneau[g.choses[id].sous] ??= []).push(id);
  const noms = Object.keys(parPanneau).sort((a, b) => ORDRE.indexOf(a) - ORDRE.indexOf(b)); for (const n of noms) if (!ORDRE.includes(n)) throw new Error(`Panneau sans place : ${n}`);
  const cols = noms.length > 12 ? 6 : 5; const PL = cols * CASE.l + 24; const hP = (n) => 46 + Math.ceil(parPanneau[n].length / cols) * CASE.h + 12;
  const H = Math.max(hauteurCible ?? 0, bas - haut, 700); const total = noms.reduce((s, n) => s + hP(n) + 26, 0); const nCol = Math.max(1, Math.ceil(total / H)); const cible = total / nCol;
  const x0 = X.at(-1) + 260; const panneaux = []; let col = 0; let h = haut;
  for (const n of noms) {
    if (h > haut && h - haut + hP(n) / 2 > cible && col < nCol - 1) { col++; h = haut; }
    const px = x0 + col * (PL + 56); parPanneau[n].sort((a, b) => g.choses[a].niv - g.choses[b].niv || g.choses[a].nom.localeCompare(g.choses[b].nom, 'fr'));
    parPanneau[n].forEach((id, i) => (pos[id] = [px + 12 + (i % cols + 0.5) * CASE.l, h + 46 + (Math.floor(i / cols) + 0.5) * CASE.h - 8]));
    panneaux.push({ t: n, x: px, y: h, l: PL, h: hP(n) }); h += hP(n) + 26;
  }
  const maxX = panneaux.length ? Math.max(...panneaux.map((p) => p.x + p.l)) : X.at(-1) + 80; const maxY = Math.max(bas, ...panneaux.map((p) => p.y + p.h));
  const arr = (v) => Math.round(v);
  return { boite: [-20, arr(haut - 20), arr(maxX + 40), arr(maxY - haut + 40)], pos: Object.fromEntries(Object.entries(pos).map(([k, [a, b]]) => [k, [arr(a), arr(b)]])), titres: titres.map((t) => ({ ...t, y: arr(t.y) })), panneaux: panneaux.map((p) => ({ ...p, y: arr(p.y), h: arr(p.h) })), pose };
}
