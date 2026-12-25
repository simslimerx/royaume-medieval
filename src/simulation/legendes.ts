import { FINITIONS_LEGENDE, FONTES, FOUR_LEGENDE, METAUX_LEGENDE, type Metal, NOMS_LEGENDE, OUTILS_LEGENDE, OUVRAGE_ROYAL, PRESTIGE, deMetal } from '../donnees/legendes';
import { MEUBLES } from '../donnees/meubles';
import type { Quantites, Recette } from '../donnees/recettes';
import { type Cout, coutRecette, coutRessource, quantiteEnClair, recetteMeuble } from '../economie';
import type { EtatJeu, MeublePose } from '../jeu/contrat';
import { estAMoi } from '../modele';
import type { Vec } from '../rendu/contrat';
import { estFait } from './bati';
import type { CommandeLegende, GenreTravail, OuvrageLegende, Personne, Simulation } from './contrat';
import { COMMANDES_MAX, MAITRE } from './donnees/legendes';
import { OUTILS } from './donnees/chantiers';
import { HEURES_JOURNEE, TRAVAUX } from './donnees/travaux';
import { coutEn, grilleDe } from './grille';
import { type Monde, entrees, noter, nouvelId, quantite } from './monde';
import { poserASol, prendre, stockDe } from './stocks';
import { type ResultatTache, commander } from './taches';
import { type Travail, nombreOutils, travailDe } from './travaux';

/**
 * Le mithril et la runite. ÉTEINT par défaut : sans `simulation.legendes`, rien ici ne tourne, aucune veine n'existe (`gisementsDe`) et aucune
 * phrase n'en parle. Tout se fait au four à soufflets, une commande après l'autre, par un maître forgeron. Données : `src/donnees/legendes.ts`.
 */
type Legendes = NonNullable<Simulation['legendes']>;
const PAS_ACTIF = 'On ne connaît pas encore ce métal.';
const NEUF: Legendes = { commandes: [], outils: { mithril: { nombre: 0, usure: 0 }, runite: { nombre: 0, usure: 0 } }, finitions: {}, objets: {} };

/** RÉGLAGE. L'état lui-même si c'est déjà fait. Demande la montagne (`activerMontagne`). Va aux pays déjà créés. */
export const activerLegendes = (etat: EtatJeu): ResultatTache =>
  etat.simulation?.legendes ? { ok: true, etat } : commander(etat, (m) => {
    if (!m.sim.montagne) return { raison: 'Il faut d’abord savoir creuser la montagne.' };
    ecrire(m, NEUF);
    return undefined;
  });
/** Les gisements se lisent dans l'état publié : on y porte tout de suite le changement. */
function ecrire(m: Monde, o: Partial<Legendes>): void {
  m.sim.legendes = { ...NEUF, ...m.sim.legendes, ...o };
  m.etat = { ...m.etat, simulation: { ...m.etat.simulation!, legendes: m.sim.legendes } };
}

// ───────────── Ce que demande un ouvrage ─────────────

const part = (type: string): number => recetteMeuble(type).ouvrage ?? OUVRAGE_ROYAL;
/** Les ferrures d'un meuble : selon sa taille, le métal compté par lingots entiers. */
export function recetteFinition(type: string, metal: Metal): Recette {
  const { recette } = FINITIONS_LEGENDE[metal];
  return { ...recette, jours: recette.jours * part(type), materiaux: Object.fromEntries(entrees(recette.materiaux).map(([r, q]) => [r, Math.ceil(q * part(type) - 1e-9)])) as Quantites };
}
function recetteDe(etat: EtatJeu, q: OuvrageLegende): Recette | null {
  switch (q.genre) {
    case 'four': return FOUR_LEGENDE;
    case 'fondre': return FONTES[q.metal];
    case 'outil': return OUTILS_LEGENDE[q.metal].recette;
    case 'objet': return PRESTIGE[q.objet]?.recette ?? null;
    case 'finition': { const f = etat.meubles.find((x) => x.id === q.meubleId); return f ? recetteFinition(f.type, q.metal) : null; }
  }
}
function nomDe(etat: EtatJeu, q: OuvrageLegende): string {
  switch (q.genre) {
    case 'four': return FOUR_LEGENDE.nom;
    case 'fondre': return `Lingot ${deMetal(q.metal)}`;
    case 'outil': return OUTILS_LEGENDE[q.metal].nom;
    case 'objet': return PRESTIGE[q.objet]?.nom ?? '';
    case 'finition': return `${FINITIONS_LEGENDE[q.metal].nom} : ${MEUBLES[etat.meubles.find((f) => f.id === q.meubleId)?.type ?? '']?.nom.toLowerCase() ?? 'meuble parti'}`;
  }
}
/** Un meuble peut-il porter ces ferrures ? Une phrase si non. */
function refusFinition(etat: EtatJeu, meuble: Pick<MeublePose, 'id' | 'type'> | undefined, metal: Metal): string | null {
  const f = meuble && MEUBLES[meuble.type];
  if (!f) return 'Ce meuble n’existe plus.';
  if (f.categorie === 'decor' || f.finitionVisible === false || f.niveau < FINITIONS_LEGENDE[metal].niveau) return 'Seuls les meubles les plus riches portent ces ferrures.';
  if (!estFait(etat, meuble.id)) return 'Ce meuble n’est pas encore fini.';
  return etat.simulation!.legendes!.finitions[meuble.id] === metal ? 'Ce meuble les porte déjà.' : null;
}

// ───────────── Commander ─────────────

/** Bâtit le four à soufflets à cet endroit de ton terrain. Un seul par pays. */
export const batirFourLegende = (etat: EtatJeu, point: Vec): ResultatTache =>
  commander(etat, (m) => {
    const l = m.sim.legendes;
    if (!l) return { raison: PAS_ACTIF };
    if (l.four) return { raison: 'Tu as déjà un four à soufflets.' };
    if (!Number.isFinite(point.x) || !Number.isFinite(point.y) || !estAMoi(m.etat, point.x, point.y)) return { raison: 'Choisis un endroit de ton terrain.' };
    if (!(coutEn(grilleDe(m.etat), point) > 0)) return { raison: 'Il n’y a pas la place ici.' };
    ecrire(m, { four: { x: point.x, y: point.y }, commandes: [{ id: nouvelId(m, 'legende'), quoi: { genre: 'four' }, fait: 0 }] });
    return undefined;
  });
/** Ajoute un ouvrage à la file du four. */
export const commanderLegende = (etat: EtatJeu, quoi: Exclude<OuvrageLegende, { genre: 'four' }>): ResultatTache =>
  commander(etat, (m) => {
    const l = m.sim.legendes;
    if (!l) return { raison: PAS_ACTIF };
    if (!l.four?.fini) return { raison: 'Il faut d’abord un four à soufflets.' };
    if (l.commandes.length >= COMMANDES_MAX) return { raison: 'Le four a déjà assez d’ouvrage.' };
    if (quoi.genre === 'objet' ? !Object.hasOwn(PRESTIGE, quoi.objet) : !METAUX_LEGENDE.includes(quoi.metal)) return { raison: 'On ne sait pas faire cela.' };
    if (quoi.genre === 'finition') {
      const raison = l.commandes.some((c) => c.quoi.genre === 'finition' && c.quoi.meubleId === quoi.meubleId) ? 'Ce meuble attend déjà ses ferrures.' : refusFinition(m.etat, m.etat.meubles.find((f) => f.id === quoi.meubleId), quoi.metal);
      if (raison) return { raison };
    }
    ecrire(m, { commandes: [...l.commandes, { id: nouvelId(m, 'legende'), quoi, fait: 0 }] });
    return undefined;
  });
/** Retire une commande pas encore entamée. */
export const annulerCommandeLegende = (etat: EtatJeu, id: string): ResultatTache =>
  commander(etat, (m) => {
    const l = m.sim.legendes;
    const c = l?.commandes.find((x) => x.id === id);
    if (!l || !c) return { raison: 'Cette commande n’existe plus.' };
    if (c.fait > 0) return { raison: 'La matière est déjà au feu : il faut finir.' };
    const { four, ...reste } = l;
    m.sim.legendes = c.quoi.genre === 'four' ? reste : l;
    ecrire(m, { commandes: l.commandes.filter((x) => x !== c) });
    return undefined;
  });

// ───────────── Au four ─────────────

const enStock = (m: Monde, r: Parameters<typeof quantite>[1]): number => m.sim.stocks.reduce((s, x) => s + (x.genre === 'foyer' ? 0 : quantite(x.contenu, r)), 0);
const manque = (m: Monde, r: Recette): string[] => entrees(r.materiaux).flatMap(([x, q]) => { const n = q - enStock(m, x); return n > 1e-6 ? [quantiteEnClair(x, Math.ceil(n - 1e-6))] : []; });
/** Celle qu'on a commencée ; sinon la première qui a sa matière ; sinon la première. */
function enCours(m: Monde): { c: CommandeLegende; r: Recette } | null {
  const l = (m.sim.legendes?.commandes ?? []).flatMap((c) => { const r = recetteDe(m.etat, c.quoi); return r ? [{ c, r }] : []; });
  return l.find((x) => x.c.fait > 0) ?? l.find((x) => !manque(m, x.r).length) ?? l[0] ?? null;
}
export function travailLegende(m: Monde): Travail | null {
  const la = enCours(m);
  const four = m.sim.legendes?.four;
  return la && four ? { cle: 'y:1', genre: 'forger', priorite: 2, x: four.x, y: four.y, portee: 1.6, heures: la.r.jours * HEURES_JOURNEE, fait: la.c.fait, ensemble: 1, metier: 'forgeron', niveau: MAITRE.niveau } : null;
}
export function blocageLegende(m: Monde, sauf?: string): string | null {
  const la = enCours(m);
  if (!la) return null;
  if (!m.sim.personnes.some((p) => p.statut !== 'libre' && (sauf === undefined || p.id === sauf) && (p.metiers.forgeron ?? 0) >= MAITRE.habilete)) return 'Il faut un maître forgeron.';
  const l = la.c.fait > 0 ? [] : manque(m, la.r);
  return l.length ? `Il manque ${l.join(', ')} pour cet ouvrage.` : null;
}
/** Ajoute des heures. Vrai quand l'ouvrage est fini, ou ne peut plus avancer. */
export function forgerLegende(m: Monde, heures: number): boolean {
  const la = enCours(m);
  const l = m.sim.legendes;
  if (!la || !l?.four) return true;
  const { c, r } = la;
  if (c.fait <= 0) {
    if (manque(m, r).length) return true;
    for (const [x, q] of entrees(r.materiaux)) {
      let reste = q;
      for (const { id } of [...m.sim.stocks]) {
        const s = stockDe(m, id);
        const n = !s || s.genre === 'foyer' ? 0 : Math.min(reste, quantite(s.contenu, x));
        if (n > 0) [reste] = [reste - n, prendre(m, s!, x, n)];
      }
      noter(m, 'utilise', x, q);
    }
  }
  const fait = c.fait + heures;
  if (fait < r.jours * HEURES_JOURNEE) {
    ecrire(m, { commandes: l.commandes.map((x) => (x === c ? { ...c, fait } : x)) });
    return false;
  }
  const q = c.quoi;
  const donner = (x: Metal | 'outils', n: number): void => { noter(m, 'fabrique', x, n); poserASol(m, x, n, l.four!.x, l.four!.y); };
  if (q.genre === 'fondre') donner(q.metal, FONTES[q.metal].produit);
  if (q.genre === 'outil') donner('outils', 1);
  ecrire(m, {
    commandes: l.commandes.filter((x) => x !== c),
    ...(q.genre === 'four' && { four: { ...l.four, fini: true } }),
    ...(q.genre === 'outil' && { outils: { ...l.outils, [q.metal]: { ...l.outils[q.metal], nombre: l.outils[q.metal].nombre + 1 } } }),
    ...(q.genre === 'finition' && { finitions: { ...l.finitions, [q.meubleId]: q.metal } }),
    ...(q.genre === 'objet' && { objets: { ...l.objets, [q.objet]: (l.objets[q.objet] ?? 0) + 1 } }),
  });
  return true;
}

// ───────────── Les outils ─────────────

const A_LA_ROCHE: ReadonlySet<GenreTravail> = new Set(['creuser', 'tailler', 'enlever_rocher', 'prospecter']);
/** L'outil de légende que cette personne a en main : la runite va d'abord à la roche, le mithril ailleurs. Null : un outil ordinaire. */
export function outilLegende(m: Monde, p: Personne, genre: GenreTravail): { metal: Metal; vitesse: number } | null {
  const l = m.sim.legendes;
  if (!l || !(l.outils.mithril.nombre + l.outils.runite.nombre)) return null;
  // Des outils ont pu être vendus : ceux-ci partent les derniers.
  let place = nombreOutils(m);
  const la = { runite: Math.min(l.outils.runite.nombre, place), mithril: 0 };
  la.mithril = Math.min(l.outils.mithril.nombre, (place -= la.runite));
  for (const q of m.sim.personnes) {
    const g = q.id === p.id ? genre : q.activite.genre === 'travailler' ? travailDe(m, q.activite.cle)?.genre : undefined;
    if (!g || !TRAVAUX[g].outil) continue;
    const roche = A_LA_ROCHE.has(g);
    const metal = (roche ? (['runite', 'mithril'] as const) : (['mithril', 'runite'] as const)).find((x) => la[x] > 0);
    if (metal) la[metal]--;
    if (q.id === p.id) return metal ? { metal, vitesse: OUTILS_LEGENDE[metal][roche ? 'roche' : 'ailleurs'] } : null;
  }
  return null;
}
/** Il s'use très lentement, à la roche comme ailleurs, puis finit par casser. */
export function userLegende(m: Monde, metal: Metal, heures: number): void {
  const l = m.sim.legendes!;
  const o = l.outils[metal];
  const usure = o.usure + heures;
  const casse = usure >= OUTILS.fer.duree * OUTILS_LEGENDE[metal].duree;
  ecrire(m, { outils: { ...l.outils, [metal]: casse ? { nombre: o.nombre - 1, usure: 0 } : { ...o, usure } } });
  const s = casse && m.sim.stocks.find((x) => quantite(x.contenu, 'outils') >= 1 - 1e-6);
  if (!s) return;
  prendre(m, s, 'outils', 1);
  noter(m, 'use', 'outils', 1);
}

// ───────────── L'écran ─────────────

export interface OffreLegende {
  quoi: OuvrageLegende;
  nom: string;
  /** 8 : seigneur, 9 : roi. */
  niveau: number;
  cout: Cout;
  possible: boolean;
  raison?: string;
}
export interface VueLegendes {
  four: Legendes['four'] | null;
  /** Ce qu'on peut demander au four : fondre, outils, objets de prestige. Pour un meuble : `offresFinition`. */
  offres: readonly OffreLegende[];
  commandes: readonly { id: string; nom: string; avancement: number }[];
  /** Pourquoi le four attend. */
  raison?: string;
  outils: readonly { metal: Metal; nom: string; nombre: number; usure: number }[];
  objets: readonly { id: string; nom: string; nombre: number }[];
  /** Meubles ferrés, encore là. */
  finitions: Readonly<Record<string, Metal>>;
  /** Ce que vaut un lingot, pour les cadeaux et les tributs à venir. */
  valeurs: Readonly<Record<Metal, { nom: string; lingot: number }>>;
}
const offre = (m: Monde, quoi: OuvrageLegende, niveau: number, refus?: string | null): OffreLegende => {
  const r = recetteDe(m.etat, quoi)!;
  const l = manque(m, r);
  const raison = refus ?? (quoi.genre !== 'four' && !m.sim.legendes!.four?.fini ? 'Il faut d’abord un four à soufflets.' : l.length ? `Il manque ${l.join(', ')}.` : undefined);
  return { quoi, nom: nomDe(m.etat, quoi), niveau, cout: coutRecette(r), possible: !raison, ...(raison && { raison }) };
};
/** Tout ce que l'écran doit savoir. Null tant que ce réglage est éteint : n'en montre rien. */
export function legendes(m: Monde): VueLegendes | null {
  const l = m.sim.legendes;
  if (!l) return null;
  const raison = blocageLegende(m);
  return {
    four: l.four ?? null,
    offres: [
      ...(l.four ? [] : [offre(m, { genre: 'four' }, 8)]),
      ...METAUX_LEGENDE.flatMap((metal) => (['fondre', 'outil'] as const).map((genre) => offre(m, { genre, metal }, FINITIONS_LEGENDE[metal].niveau))),
      ...Object.entries(PRESTIGE).map(([objet, o]) => offre(m, { genre: 'objet', objet }, o.niveau)),
    ],
    commandes: l.commandes.map((c) => ({ id: c.id, nom: nomDe(m.etat, c.quoi), avancement: Math.min(1, c.fait / ((recetteDe(m.etat, c.quoi)?.jours ?? 1) * HEURES_JOURNEE)) })),
    ...(raison && { raison }),
    outils: METAUX_LEGENDE.map((metal) => ({ metal, nom: OUTILS_LEGENDE[metal].nom, nombre: l.outils[metal].nombre, usure: l.outils[metal].usure / (OUTILS.fer.duree * OUTILS_LEGENDE[metal].duree) })),
    objets: Object.entries(l.objets).map(([id, nombre]) => ({ id, nom: PRESTIGE[id]!.nom, nombre })),
    finitions: Object.fromEntries(m.etat.meubles.flatMap((f) => (l.finitions[f.id] ? [[f.id, l.finitions[f.id]!]] : []))),
    valeurs: Object.fromEntries(METAUX_LEGENDE.map((x) => [x, { nom: NOMS_LEGENDE[x], lingot: coutRessource(x) }])) as VueLegendes['valeurs'],
  };
}
/** Les ferrures de légende d'un meuble touché. Vide : éteint, ou ce meuble n'est pas assez riche. */
export function offresFinition(m: Monde, meubleId: string): OffreLegende[] {
  const f = m.etat.meubles.find((x) => x.id === meubleId);
  if (!m.sim.legendes || !f) return [];
  return METAUX_LEGENDE.filter((metal) => (MEUBLES[f.type]?.niveau ?? 0) >= FINITIONS_LEGENDE[metal].niveau && MEUBLES[f.type]!.categorie !== 'decor').map((metal) => offre(m, { genre: 'finition', metal, meubleId }, FINITIONS_LEGENDE[metal].niveau, refusFinition(m.etat, f, metal)));
}

// ───────────── Relire une partie ─────────────

type Brut = Readonly<Record<string, unknown>>;
const objet = (x: unknown): Brut => (typeof x === 'object' && x !== null && !Array.isArray(x) ? (x as Brut) : {});
const nombre = (x: unknown): number => (typeof x === 'number' && Number.isFinite(x) && x > 0 ? x : 0);
const metal = (x: unknown): Metal | null => METAUX_LEGENDE.find((k) => k === x) ?? null;
/** Ce qu'on garde d'une partie enregistrée : ce qui est illisible disparaît. */
export function relireLegendes(o: Brut): Legendes {
  const f = objet(o['four']);
  const four = typeof f['x'] === 'number' && typeof f['y'] === 'number' && Number.isFinite(f['x']) && Number.isFinite(f['y']) ? { x: f['x'], y: f['y'], ...(f['fini'] === true && { fini: true as const }) } : undefined;
  const quoi = (b: Brut): OuvrageLegende | null => {
    const k = metal(b['metal']);
    switch (b['genre']) {
      case 'four': return { genre: 'four' };
      case 'fondre': case 'outil': return k && { genre: b['genre'], metal: k };
      case 'finition': return k && typeof b['meubleId'] === 'string' ? { genre: 'finition', metal: k, meubleId: b['meubleId'] } : null;
      case 'objet': return typeof b['objet'] === 'string' && Object.hasOwn(PRESTIGE, b['objet']) ? { genre: 'objet', objet: b['objet'] } : null;
      default: return null;
    }
  };
  const outil = (k: Metal) => { const x = objet(objet(o['outils'])[k]); return { nombre: Math.floor(nombre(x['nombre'])), usure: nombre(x['usure']) }; };
  return {
    ...(four && { four }),
    commandes: (Array.isArray(o['commandes']) ? o['commandes'] : []).flatMap((x): CommandeLegende[] => { const b = objet(x); const q = quoi(objet(b['quoi'])); return q && four && typeof b['id'] === 'string' ? [{ id: b['id'], quoi: q, fait: nombre(b['fait']) }] : []; }),
    outils: { mithril: outil('mithril'), runite: outil('runite') },
    finitions: Object.fromEntries(Object.entries(objet(o['finitions'])).flatMap(([id, x]) => { const k = metal(x); return k ? [[id, k]] : []; })),
    objets: Object.fromEntries(Object.entries(objet(o['objets'])).filter(([id, n]) => Object.hasOwn(PRESTIGE, id) && nombre(n) >= 1).map(([id, n]) => [id, Math.floor(nombre(n))])),
  };
}
