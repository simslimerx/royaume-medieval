/**
 * Le calcul des totaux, partagé par le script (qui vérifie) et par la page (qui affiche). `g` : { choses, recettes, faconsDe }.
 * `choix[chose]` : la façon choisie ; sans choix, la première de la table du jeu. Le feu se compte en charbon de bois.
 */
export function creerCalcul(g) {
  const FEU = 'r:charbon_bois';
  const facon = (id, choix = {}) => { const l = g.faconsDe[id]; return l ? (l.includes(choix[id]) ? choix[id] : l[0]) : null; };
  const entrees = (r) => (r.chaleur ? [...r.mat.filter(([m]) => m !== FEU), [FEU, r.chaleur + (r.mat.find(([m]) => m === FEU)?.[1] ?? 0)]] : r.mat);
  /** Pour `n` de cette chose : les matières brutes, ce qu'on fabrique en route, les heures d'ouvrage. */
  function totaux(id, n = 1, choix = {}) {
    const bruts = {}; const etapes = {}; let heures = 0; let profondeur = 0;
    const suivre = (x, q, p) => {
      const f = facon(x, choix);
      if (!f) { bruts[x] = (bruts[x] ?? 0) + q; return; }
      const r = g.recettes[f];
      if (x !== id) etapes[x] = (etapes[x] ?? 0) + q;
      const fois = q / r.qp;
      heures += fois * r.h;
      profondeur = Math.max(profondeur, p);
      for (const [m, k] of entrees(r)) suivre(m, k * fois, p + 1);
    };
    suivre(id, n, 1);
    return { bruts, etapes, heures, profondeur };
  }
  /** Les recettes et les choses en amont, selon les façons choisies. */
  function amont(id, choix = {}) {
    const choses = new Set([id]); const recettes = new Set();
    for (const x of choses) { const f = facon(x, choix); if (f) { recettes.add(f); for (const [m] of entrees(g.recettes[f])) choses.add(m); } }
    return { choses, recettes };
  }
  /** Tout ce à quoi elle sert, de proche en proche, par n'importe quelle façon. `par` : les couples « matière > recette » du chemin. */
  function aval(id) {
    const choses = new Set([id]); const recettes = new Set(); const par = new Set();
    for (const x of choses) for (const f of g.usagesDe[x] ?? []) { recettes.add(f); par.add(`${x}>${f}`); choses.add(g.recettes[f].p); }
    return { choses, recettes, par };
  }
  return { facon, entrees, totaux, amont, aval };
}
/** Les index que demande le calcul. */
export function indexer(choses, recettes) {
  const faconsDe = {}; const usagesDe = {};
  for (const [id, r] of Object.entries(recettes)) {
    (faconsDe[r.p] ??= []).push(id);
    for (const m of new Set([...r.mat.map(([x]) => x), ...(r.chaleur ? ['r:charbon_bois', 'r:charbon'] : []), ...(r.ou ?? []).flat()])) (usagesDe[m] ??= []).push(id);
  }
  return { choses, recettes, faconsDe, usagesDe };
}
