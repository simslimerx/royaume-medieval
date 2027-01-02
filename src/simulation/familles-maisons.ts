import { MEUBLES, estAPlat } from '../donnees/meubles';
import type { EtatJeu, ExterieurPose, MeublePose } from '../jeu/contrat';
import { contoursMonde } from '../modele/etat';
import { contient, distancePolygone, penetration, projeter, versMonde } from '../modele/geometrie';
import { versMurs } from '../modele/pont';
import type { Ouverture, PlanMaison } from '../modele/plan';
import { empriseMeuble, rayonGenant } from '../modele/regles';
import { hacher } from '../rendu/alea';
import type { Vec } from '../rendu/contrat';
import { valeurChezEux } from './avoir';
import { BESOINS_MAISON, type CleEchelle, ECHELLES, EN_MOTS, EVOLUER, type Echelle, FACADE, PLAISIRS, RESTE_MAISON } from './donnees/maisons-familles';
import { ARTISANS } from './donnees/marche';
import type { Famille } from './familles-etat';
import { lireTable } from './impots';

/**
 * La maison d'une famille change, une chose à la fois (chapitre 5, lot A8) : des fonctions pures, qui rendent la famille d'après ou null si cela ne tient pas chez elle. Rien
 * n'est retiré sans être remplacé, et les identifiants des lits ne changent pas : la journée d'une famille est écrite d'après eux (`familles-vie.ts`).
 */

/** Ce que vaut, neuf, tout ce qu'elle a bâti et acheté ; zéro dans une maison du joueur. */
export function valeurMaison(etat: EtatJeu, f: Famille): number {
  if (!f.maison) return 0;
  const vu = valeurs.get(f.maison);
  if (vu && vu.meubles === f.meubles && vu.exterieurs === f.exterieurs) return vu.v;
  const v = valeurChezEux(etat, { maison: f.maison, meubles: f.meubles ?? [], exterieurs: f.exterieurs ?? [] });
  valeurs.set(f.maison, { meubles: f.meubles, exterieurs: f.exterieurs, v });
  return v;
}
const valeurs = new WeakMap<PlanMaison, { meubles: Famille['meubles']; exterieurs: Famille['exterieurs']; v: number }>();
/** Le degré de sa maison, sur l'échelle des trente niveaux (C3 de la conception). */
const DEGRES: readonly (readonly [number, number])[] = [[0, 1], [660, 2], [840, 6], [1430, 10], [2630, 13], [5930, 16], [12000, 20]];
export const degreDe = (valeur: number): number => Math.floor(lireTable(DEGRES, valeur) + 1e-6);

// ───────────── Trouver une place ─────────────

const rond = (v: number): number => Math.round(v * 100) / 100;
/** Le milieu de chaque porte, dans le repère de la maison. */
const portesDe = (h: PlanMaison): Vec[] => h.ouvertures.filter((o) => o.type === 'porte').flatMap((o) => {
  const p = h.pieces.find((q) => q.id === o.pieceId);
  if (!p) return [];
  const [a, b] = [p.contour[o.cote]!, p.contour[(o.cote + 1) % p.contour.length]!];
  return [{ x: a.x + (b.x - a.x) * o.position, y: a.y + (b.y - a.y) * o.position }];
});
/** Une place libre pour ce meuble : contre un mur s'il s'y met, sinon au plus près du milieu. Ni sur un autre, ni devant une porte. */
export function placerDedans(f: Famille, type: string, id: string, modele = 0): MeublePose | null {
  const h = f.maison;
  const fiche = MEUBLES[type];
  if (!h || !fiche) return null;
  const autres = (f.meubles ?? []).filter((m) => m.maisonId === h.id && m.id !== id && !estAPlat(m.type)).map(empriseMeuble);
  const portes = portesDe(h);
  const auMur = !!fiche.contreMur || ['lit', 'rangement', 'reserve', 'lumiere', 'decor'].includes(fiche.categorie);
  const pose = (x: number, y: number, angle: number): MeublePose => ({ id, type, modele: modele % fiche.modeles.length, graine: 1 + Math.floor(hacher(f.numero, type.length, 77) * 900), maisonId: h.id, x: rond(x), y: rond(y), angle });
  const libre = (m: MeublePose, contour: readonly Vec[] | undefined): boolean => {
    if (!contour) return false;
    const e = empriseMeuble(m);
    return e.every((q) => contient(contour, q, -0.13)) && !autres.some((a) => penetration(a, e).profondeur > 0.03) && !portes.some((p) => distancePolygone(e, p) < 0.85);
  };
  const essais: { m: MeublePose; rang: number }[] = [];
  for (const [n, p] of h.pieces.entries()) {
    const k = p.contour;
    const c = { x: k.reduce((s, q) => s + q.x, 0) / k.length, y: k.reduce((s, q) => s + q.y, 0) / k.length };
    // Un lit va plutôt dans la chambre ; une table, dans la salle.
    const gout = (fiche.categorie === 'lit' ? -n : n) * 10;
    if (auMur) k.forEach((a, i) => {
      const b = k[(i + 1) % k.length]!;
      const long = Math.hypot(b.x - a.x, b.y - a.y);
      const [ux, uy] = [(b.x - a.x) / long, (b.y - a.y) / long];
      const s = (c.x - a.x) * -uy + (c.y - a.y) * ux >= 0 ? 1 : -1;
      const [nx, ny] = [-uy * s, ux * s];
      const angle = Math.atan2(-nx, ny);
      for (let d = fiche.l / 2 + 0.15; d <= long - fiche.l / 2 - 0.15 + 1e-9; d += 0.15) essais.push({ m: pose(a.x + ux * d + nx * (fiche.h / 2 + 0.15), a.y + uy * d + ny * (fiche.h / 2 + 0.15), angle), rang: gout + (ny > 0.5 ? 0 : 1) + Math.min(d, long - d) * 0.1 });
    });
    else {
      const [x0, x1, y0, y1] = [Math.min(...k.map((q) => q.x)), Math.max(...k.map((q) => q.x)), Math.min(...k.map((q) => q.y)), Math.max(...k.map((q) => q.y))];
      for (let y = y0 + 0.3; y < y1; y += 0.2) for (let x = x0 + 0.3; x < x1; x += 0.2) for (const angle of [0, Math.PI / 2]) essais.push({ m: pose(x, y, angle), rang: gout + Math.hypot(x - c.x, y - c.y) + (angle ? 0.3 : 0) });
    }
  }
  return essais.sort((a, b) => a.rang - b.rang).find((x) => libre(x.m, h.pieces.find((p) => contient(p.contour, x.m))?.contour))?.m ?? null;
}
/** Une place dans leur cour : dans la parcelle, loin des murs, des autres objets et du passage. */
export function placerDehors(f: Famille, type: string, id: string, echelle?: number, sorte: 'exterieur' | 'meuble' = 'exterieur'): { x: number; y: number } | null {
  const p = f.terre?.parcelle;
  if (!p || !f.maison) return null;
  const fiche = MEUBLES[type];
  const r = sorte === 'meuble' ? Math.hypot(fiche!.l, fiche!.h) / 2 : rayonGenant({ id, type, modele: 0, graine: 1, x: 0, y: 0, angle: 0, ...(echelle !== undefined && { echelle }) });
  const murs = contoursMonde(f.maison);
  const objets = [...(f.exterieurs ?? []).filter((e) => e.id !== id).map((e) => ({ x: e.x, y: e.y, r: e.type === 'pancarte_piquet' ? 0.35 : rayonGenant(e) })), ...(f.meubles ?? []).filter((m) => m.maisonId === null && m.id !== id).map((m) => ({ x: m.x, y: m.y, r: Math.hypot(MEUBLES[m.type]!.l, MEUBLES[m.type]!.h) / 2 }))];
  const entree = f.chemins?.['entree']?.[0];
  const seuils = portesDe(f.maison).map((q) => versMonde(f.maison!, q));
  let mieux: { x: number; y: number } | null = null;
  let note = Infinity;
  for (let y = p.y + r + 0.35; y <= p.y + p.h - r - 0.35 + 1e-9; y += 0.25) for (let x = p.x + r + 0.35; x <= p.x + p.l - r - 0.35 + 1e-9; x += 0.25) {
    const q = { x, y };
    if (murs.some((m) => distancePolygone(m, q) < r + 0.3) || objets.some((o) => Math.hypot(o.x - x, o.y - y) < o.r + r * 0.92)) continue;
    if (seuils.some((s) => Math.hypot(s.x - x, s.y - y) < r + 0.9 || (entree && projeter(q, s, entree).d < r + 0.35))) continue;
    // Près de la porte, mais jamais deux jardins pareils.
    const n = Math.hypot((seuils[0]?.x ?? x) - x, (seuils[0]?.y ?? y) - y) + hacher(f.numero, Math.round(x * 4), Math.round(y * 4), 78) * 2;
    if (n < note) [mieux, note] = [q, n];
  }
  return mieux && { x: rond(mieux.x), y: rond(mieux.y) };
}

// ───────────── L'atelier ─────────────

/** L'atelier de son métier, dans la cour : venu avec leurs outils. La famille elle-même s'il n'y a pas la place, ou s'il est déjà là. */
export function poserAtelier(f: Famille): Famille {
  const a = ARTISANS[f.metier]?.atelier;
  const id = `${f.id}/atelier`;
  if (!a || !f.maison || atelierDe(f)) return f;
  for (const echelle of a.genre === 'meuble' ? [undefined] : [0.8, 0.7, 0.6]) {
    const ou = placerDehors(f, a.type, id, echelle, a.genre);
    if (!ou) continue;
    const graine = 1 + (f.numero * 37) % 900;
    if (a.genre === 'meuble') return { ...f, meubles: [...(f.meubles ?? []), { id, type: a.type, modele: f.numero % MEUBLES[a.type]!.modeles.length, graine, maisonId: null, ...ou, angle: 0 }] };
    return { ...f, exterieurs: [...(f.exterieurs ?? []), { id, type: a.type, modele: f.numero % 2, graine, ...ou, angle: 0, ...(echelle !== undefined && { echelle }) }] };
  }
  return f;
}
export const atelierDe = (f: Famille): MeublePose | ExterieurPose | undefined => [...(f.exterieurs ?? []), ...(f.meubles ?? [])].find((x) => x.id === `${f.id}/atelier`);

// ───────────── Une chose de mieux ─────────────

export interface Amelioration {
  cle: CleEchelle | 'plaisir' | 'piece';
  /** « un nouveau toit ». */
  quoi: string;
  apres: Famille;
  /** Ce que cela coûte. */
  prix: number;
  /** Un meuble encore bon, remplacé : de quoi faire plaisir à un voisin. */
  ancien?: { cle: CleEchelle; type: string };
}
const rangDe = (e: Echelle, type: string): number => e.findIndex(([t]) => t === type);
const IDS: Partial<Record<CleEchelle, string>> = { feu: 'foyer', ranger: 'coffre', table: 'table', siege: 'siege' };
const ouverture = (f: Famille, type: Ouverture['type'], style: string): Famille => ({ ...f, maison: { ...f.maison!, ouvertures: f.maison!.ouvertures.map((o) => (o.type === type && !o.libre ? { ...o, style } : o)) } });
/** Ce qu'elle a aujourd'hui sur cette échelle ; -1 : rien. */
function rangActuel(f: Famille, cle: CleEchelle): number {
  const e: Echelle = ECHELLES[cle];
  const h = f.maison!;
  switch (cle) {
    case 'lit': return Math.min(...(f.meubles ?? []).filter((m) => m.id.includes('/lit-')).map((m) => rangDe(e, m.type)), e.length);
    case 'toit': return rangDe(e, h.toit);
    case 'mur': return rangDe(e, h.pieces[0]!.mur);
    case 'sol': return rangDe(e, h.pieces[0]!.sol);
    case 'fenetre': return rangDe(e, h.ouvertures.find((o) => o.type === 'fenetre')?.style ?? '');
    case 'porte': return rangDe(e, h.ouvertures.find((o) => o.type === 'porte')?.style ?? '');
    default: { const m = (f.meubles ?? []).find((x) => x.id === `${f.id}/${IDS[cle]}`); return m ? rangDe(e, m.type) : -1; }
  }
}
function changerRang(f: Famille, cle: CleEchelle, rang: number, combien = Infinity): Famille | null {
  const [type] = ECHELLES[cle][rang] as readonly [string, number];
  const h = f.maison!;
  switch (cle) {
    case 'toit': return { ...f, maison: { ...h, toit: type } };
    case 'mur': return { ...f, maison: { ...h, pieces: h.pieces.map((p) => ({ ...p, mur: type })), ...(h.murs && { murs: h.murs.map((m) => ({ ...m, materiau: type })) }) } };
    case 'sol': return { ...f, maison: { ...h, pieces: h.pieces.map((p) => ({ ...p, sol: type })), ...(h.salles && { salles: h.salles.map((s) => ({ ...s, sol: type })) }) } };
    case 'fenetre': return ouverture(f, 'fenetre', type);
    case 'porte': return ouverture(f, 'porte', type);
    case 'lit': {
      // Les plus pauvres d'abord, autant que la bourse le permet ; chacun reste à sa place s'il y tient encore.
      let r = f;
      let n = 0;
      const bas = Math.min(...(f.meubles ?? []).filter((m) => m.id.includes('/lit-')).map((m) => rangDe(ECHELLES.lit, m.type)));
      for (const m of (f.meubles ?? []).filter((x) => x.id.includes('/lit-') && rangDe(ECHELLES.lit, x.type) === bas)) {
        if (n >= combien) break;
        const neuf = { ...m, type };
        const e = empriseMeuble(neuf);
        const la = h.pieces.find((p) => contient(p.contour, m))?.contour ?? [];
        const tient = e.every((q) => contient(la, q, -0.08)) && !r.meubles!.some((x) => x.id !== m.id && x.maisonId === h.id && penetration(empriseMeuble(x), e).profondeur > 0.03);
        const pose = tient ? neuf : placerDedans({ ...r, meubles: r.meubles!.filter((x) => x.id !== m.id) }, type, m.id, m.modele);
        if (!pose) continue;
        r = { ...r, meubles: r.meubles!.map((x) => (x.id === m.id ? pose : x)) };
        n++;
      }
      return n ? r : null;
    }
    default: {
      const id = `${f.id}/${IDS[cle]}`;
      const reste = (f.meubles ?? []).filter((x) => x.id !== id);
      const pose = placerDedans({ ...f, meubles: reste }, type, id, f.numero);
      return pose && { ...f, meubles: [...reste, pose] };
    }
  }
}
/** Un lit de plus, pour qui dort au pied d'un autre. */
function litDePlus(f: Famille): Famille | null {
  const lits = (f.meubles ?? []).filter((m) => m.id.includes('/lit-'));
  if (lits.length >= f.membres.length) return null;
  const n = Math.max(0, ...lits.map((m) => Number(m.id.split('/lit-')[1]) || 0)) + 1;
  const pose = placerDedans(f, 'paillasse', `${f.id}/lit-${n}`, n) ;
  return pose && { ...f, meubles: [...f.meubles!, pose] };
}
/** Une pièce de plus, d'un côté de la salle qui n'a pas la porte. Mêmes murs, même toit, même sol ; un passage entre les deux. */
export function agrandir(f: Famille): Famille | null {
  const h = f.maison;
  const p = f.terre?.parcelle;
  if (!h || !p || h.pieces.length !== 1) return null;
  const [salle] = h.pieces as [PlanMaison['pieces'][number]];
  const k = salle.contour;
  const w = EVOLUER.piece.largeur;
  for (const cote of [1, k.length - 1]) {
    if (h.ouvertures.some((o) => o.type === 'porte' && o.cote === cote)) continue;
    const [a, b] = [k[cote]!, k[(cote + 1) % k.length]!];
    if (Math.abs(a.x - b.x) > 1e-6) continue;
    const s = cote === 1 ? 1 : -1;
    const [y0, y1] = [Math.min(a.y, b.y), Math.max(a.y, b.y)];
    const [x0, x1] = s > 0 ? [a.x, a.x + w] : [a.x - w, a.x];
    const contour = [{ x: x0, y: y0 }, { x: x1, y: y0 }, { x: x1, y: y1 }, { x: x0, y: y1 }];
    const monde = contour.map((q) => versMonde(h, q));
    if (monde.some((q) => q.x < p.x + 0.55 || q.x > p.x + p.l - 0.55 || q.y < p.y + 0.55 || q.y > p.y + p.h - 0.55)) continue;
    const gene = (f.exterieurs ?? []).filter((e) => distancePolygone(monde, e) < (e.type === 'pancarte_piquet' ? 0.4 : rayonGenant(e) * 0.8) + 0.15);
    if ((f.meubles ?? []).some((m) => m.maisonId === null && distancePolygone(monde, m) < 1.1)) continue;
    // Le tas de bois se pousse ; le potager et l'atelier, non.
    if (gene.some((e) => e.type !== 'bucher')) continue;
    const chambre = `${f.id}/chambre`;
    const ouvertures: Ouverture[] = [
      ...h.ouvertures.filter((o) => !(o.type === 'fenetre' && o.cote === cote)).map(({ murId: _m, surMur: _s, ...o }) => o),
      { id: `${f.id}/passage`, type: 'porte', pieceId: chambre, cote: s > 0 ? 3 : 1, position: s > 0 ? 0.28 : 0.72, largeur: 0.85, style: h.ouvertures.find((o) => o.type === 'porte')?.style ?? 'porte_planches' },
      { id: `${f.id}/f3`, type: 'fenetre', pieceId: chambre, cote: s > 0 ? 1 : 3, position: 0.5, largeur: 0.7, style: h.ouvertures.find((o) => o.type === 'fenetre')?.style ?? 'volet_bois' },
    ];
    const { coins: _c, murs: _m, salles: _s, souvenirs: _v, ...nu } = h;
    let n = 0;
    const maison = versMurs({ ...nu, pieces: [salle, { id: chambre, contour, sol: salle.sol, mur: salle.mur }], ouvertures }, (genre) => `${f.id}/${genre}-b${++n}`);
    if (!maison || maison.pieces.length !== 2) continue;
    let r: Famille = { ...f, maison };
    if (gene.length) {
      const [bois] = gene as [ExterieurPose];
      const ou = placerDehors(r, bois.type, bois.id, bois.echelle);
      if (!ou) continue;
      r = { ...r, exterieurs: r.exterieurs!.map((e) => (e.id === bois.id ? { ...e, ...ou } : e)) };
    }
    return r;
  }
  return null;
}
/** Tout ce qu'elle pourrait s'offrir, dans l'ordre de ses envies, sans dépasser `budget`. La première est la bonne. */
export function ameliorations(etat: EtatJeu, f: Famille, budget: number, desire?: (a: Amelioration) => boolean): Amelioration | null {
  if (!f.maison) return null;
  const avant = valeurMaison(etat, f);
  const plafond = degreDe(avant) + EVOLUER.avance;
  const prixDe = (apres: Famille): number => Math.max(3, Math.round(valeurMaison(etat, apres) - avant));
  const essayer = (a: Omit<Amelioration, 'prix'> & { reprise?: number }): Amelioration | null => { const { reprise = 0, ...x } = a; const prix = prixDe(a.apres) + Math.round(reprise); const r = { ...x, prix }; return prix <= budget && (!desire || desire(r)) ? r : null; };
  const suivant = (cle: CleEchelle): Amelioration | null => {
    const e: Echelle = ECHELLES[cle];
    const la = rangActuel(f, cle);
    if (la >= e.length - 1 || e[la + 1]![1] > plafond) return null;
    // Un vieux meuble repris ne vaut plus que la moitié ; des poutres et des pierres resservent.
    const vieux = la >= 0 && ['ranger', 'table', 'siege'].includes(cle) ? e[la]![0] : undefined;
    const nombre = cle === 'lit' ? f.membres.length : 1;
    for (let n = nombre; n >= 1; n--) {
      const apres = changerRang(f, cle, la + 1, n);
      if (!apres) return null;
      const r = essayer({ cle, quoi: cle === 'toit' ? `un toit ${{ bardeaux: 'de bardeaux', tuiles: 'de tuiles', ardoise: 'd’ardoises', tuiles_vernissees: 'de tuiles vernissées' }[e[la + 1]![0] as 'tuiles'] ?? 'neuf'}` : cle === 'lit' && n > 1 ? 'de meilleurs lits' : EN_MOTS[cle], apres, ...(vieux && { ancien: { cle, type: vieux } }) });
      if (r) return r;
    }
    return null;
  };
  const plaisir = (): Amelioration | null => {
    // Ce qu'ils aiment d'abord ; et quand ils l'ont, ce qu'aiment les autres.
    const l = [...PLAISIRS[f.gouts.aime], ...Object.values(PLAISIRS).flat().filter((x) => !PLAISIRS[f.gouts.aime].some((y) => y[1] === x[1]))];
    for (const [i, [genre, type, niveau]] of l.entries()) {
      const id = `${f.id}/plaisir-${type}`;
      if (niveau > plafond || [...(f.meubles ?? []), ...(f.exterieurs ?? [])].some((x) => x.id === id)) continue;
      const pose = genre === 'm' ? placerDedans(f, type, id, f.numero) : placerDehors(f, type, id, type === 'banc_jardin' ? undefined : 0.8);
      if (!pose) continue;
      const apres: Famille = genre === 'm' ? { ...f, meubles: [...f.meubles!, pose as MeublePose] } : { ...f, exterieurs: [...f.exterieurs!, { id, type, modele: 0, graine: 1 + (f.numero * 53 + i) % 900, ...pose, angle: 0, ...(type !== 'banc_jardin' && { echelle: 0.8 }) }] };
      const r = essayer({ cle: 'plaisir', quoi: DIRE[type] ?? 'une chose qui leur plaît', apres });
      if (r) return r;
    }
    return null;
  };
  const lit = litDePlus(f);
  const grande = (): Amelioration | null => { const apres = agrandir(f); return apres && essayer({ cle: 'piece', quoi: 'une pièce de plus', apres }); };
  const manque = (f.meubles ?? []).filter((m) => m.id.includes('/lit-')).length < f.membres.length;
  const ordre: (() => Amelioration | null)[] = [
    () => lit && essayer({ cle: 'lit', quoi: 'un lit de plus', apres: lit }), ...(manque && !lit ? [grande] : []),
    ...(f.caractere === 'fier' ? FACADE.map((c) => () => suivant(c)) : []), ...BESOINS_MAISON.map((c) => () => suivant(c)), plaisir, ...(degreDe(avant) >= EVOLUER.piece.degre ? [grande] : []), ...RESTE_MAISON.map((c) => () => suivant(c)), grande,
  ];
  // On suit l'ordre de ses envies, mais une année de travail ne s'en va pas en broutilles : la première qui vaut la peine ; à défaut, la plus belle.
  let mieux: Amelioration | null = null;
  for (const x of ordre) {
    const r = x();
    if (r && r.prix >= budget * EVOLUER.vautLaPeine) return r;
    if (r && r.prix > (mieux?.prix ?? 0)) mieux = r;
  }
  return mieux;
}
const DIRE: Readonly<Record<string, string>> = {
  bac_fleurs: 'un bac de fleurs', vase_fleurs: 'un vase de fleurs', massif_fleurs: 'un massif de fleurs', roses: 'des rosiers', etagere: 'une étagère', banc_jardin: 'un banc devant chez eux', buffet: 'un buffet', chat: 'un chat', ruche_paille: 'une ruche', chien: 'un chien',
  cage_oiseau: 'un oiseau', bougie: 'une bougie', lanterne: 'une lanterne', chandelier: 'un chandelier', lanterne_jardin: 'une lanterne dehors', lavande: 'de la lavande', tournesols: 'des tournesols',
};
/** Un voisin plus pauvre serait-il content de ce vieux meuble ? Sa maison d'après, ou null. */
export function heriter(f: Famille, ancien: NonNullable<Amelioration['ancien']>): Famille | null {
  if (!f.maison) return null;
  const n = rangDe(ECHELLES[ancien.cle], ancien.type);
  return n > rangActuel(f, ancien.cle) ? changerRang(f, ancien.cle, n) : null;
}
