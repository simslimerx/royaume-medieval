import { METAUX_LEGENDE } from '../donnees/legendes';
import { type IdRessource, RESSOURCES } from '../donnees/ressources';
import type { EtatJeu } from '../jeu/contrat';
import { carteDe } from '../modele';
import { hacher } from '../rendu/alea';
import type { Vec } from '../rendu/contrat';
import type { CaseCreusee, FormeRoche, Personne } from './contrat';
import type { EtatEtages, FilonOuvert } from './etages-etat';
import { MAITRE, VEINES_LEGENDE } from './donnees/legendes';
import { BRUT, BRUT_SANS_MINEUR, ETAGES_MINE, FILONS_MINE, PART_DE_LETAGE, POCHES, POCHES_LEGENDE, POCHE_GARDEE, RARES } from './donnees/montagne';
import { type Monde, noter } from './monde';
import { blocDe, creuseesA, gisementEn, gisementsDe, tirageDe } from './roche';
import { poserASol } from './stocks';

/**
 * Les filons des étages de la mine : une galerie en ouvre un, on le frappe coup par coup, et il s'épuise. Ils se tirent au sort du numéro du pays, de
 * l'étage, du bloc de roche et du nombre de fois qu'il s'est effondré : la carte n'a rien à fournir, et la même partie trouve toujours les mêmes.
 */

type Tire = { ressource: IdRessource; taille: number };
const metalDe = (r: string) => METAUX_LEGENDE.find((m) => r === `minerai_${m}`) ?? null;
/** Ce que cache un bloc de roche ; null : rien que de la pierre. */
export function poche(etat: EtatJeu, etage: number, bloc: string): Tire | null {
  const carte = carteDe(etat);
  const f = ETAGES_MINE[etage];
  if (!carte || !f) return null;
  const [x, y] = bloc.split(',').map(Number) as [number, number];
  const de = (sel: number): number => hacher(carte.graine, x + y * 1000, etage + 8 * tirageDe(etat, etage, bloc), sel);
  // Tirées à part : les allumer ne déplace aucun autre filon.
  if (etat.simulation?.legendes) for (const [i, m] of METAUX_LEGENDE.entries()) if (etage <= POCHES_LEGENDE[m].des && de(91 + i) < POCHES_LEGENDE[m].chance) return { ressource: `minerai_${m}`, taille: POCHES_LEGENDE[m].poche };
  if (de(81) >= POCHES.chance) return null;
  const dessus = FILONS_MINE.filter((q) => q.des > etage);
  const l = dessus.length && de(82) >= PART_DE_LETAGE ? dessus : FILONS_MINE.filter((q) => q.des === etage);
  let reste = de(83) * l.reduce((s, q) => s + q.poids, 0);
  const q = l.find((o) => (reste -= o.poids) < 0) ?? l[l.length - 1]!;
  return { ressource: q.ressource, taille: f.poche };
}
export const centreDuBloc = (bloc: string): Vec => { const [x, y] = bloc.split(',').map(Number) as [number, number]; return { x: (x + 0.5) * POCHES.cote, y: (y + 0.5) * POCHES.cote }; };
/** Le filon que rencontre cette case ; null : aucun. `ouverts` : un gisement rare déjà trouvé n'est qu'une seule poche. */
export function filonDeLaCase(etat: EtatJeu, forme: FormeRoche, c: Vec, etage: number, ouverts: readonly FilonOuvert[]): Tire | null {
  // On ne vit pas dans une mine : une demeure n'ouvre rien.
  if (forme === 'salle') return null;
  const la = etage === -1 ? gisementEn(etat, c)?.g : undefined;
  const brut = la && BRUT[la.ressource as IdRessource];
  if (la && brut) {
    const rare = RARES.has(la.ressource as IdRessource);
    const pris = rare && ouverts.some((o) => o.etage === -1 && o.ressource === brut && ((p) => Math.hypot(p.x - la.x, p.y - la.y) < la.rayon + POCHES.cote)(centreDuBloc(o.bloc)));
    return pris ? null : { ressource: brut, taille: rare ? POCHE_GARDEE : ETAGES_MINE[-1]!.poche };
  }
  return forme === 'galerie' ? poche(etat, etage, blocDe(c)) : null;
}
/** Le filon de ce bloc, plein, si la case qu'on vient d'ouvrir en découvre un. */
export function ouvrirFilon(etat: EtatJeu, forme: FormeRoche, c: Vec, etage: number, ouverts: readonly FilonOuvert[]): FilonOuvert | null {
  const bloc = blocDe(c);
  if (ouverts.some((o) => o.etage === etage && o.bloc === bloc)) return null;
  const t = filonDeLaCase(etat, forme, c, etage, ouverts);
  return t && { bloc, etage, ressource: t.ressource, reste: t.taille };
}
/** Combien il y avait dans ce filon, neuf. */
export function tailleDuFilon(f: Pick<FilonOuvert, 'etage' | 'ressource' | 'reste'>): number {
  const metal = metalDe(f.ressource);
  return Math.max(f.reste, metal ? POCHES_LEGENDE[metal].poche : f.etage === -1 ? POCHE_GARDEE : ETAGES_MINE[f.etage]!.poche);
}
/** Heures d'un coup de pioche, pour une personne du métier. */
export function heuresDuCoup(f: Pick<FilonOuvert, 'etage' | 'ressource'>): number {
  const metal = metalDe(f.ressource);
  return ETAGES_MINE[f.etage]!.coup * (metal ? VEINES_LEGENDE[metal].dur : 1);
}
/** Morceaux entiers qu'il reste à y prendre. Une fraction de `reste` est un coup commencé. */
export const morceaux = (reste: number): number => Math.ceil(reste - 1e-6);
export const cleFilon = (f: Pick<FilonOuvert, 'etage' | 'bloc'>): string => `filon/${f.etage}/${f.bloc}`;
export function filonDeLaCle(l: readonly FilonOuvert[] | undefined, id: string): FilonOuvert | undefined {
  const [genre, etage, bloc] = id.split('/');
  return genre === 'filon' ? l?.find((f) => f.bloc === bloc && f.etage === Number(etage)) : undefined;
}
/** Où se tenir pour le frapper : une case ouverte du bloc, et la roche que l'on regarde. */
export function devantLeFilon(etat: EtatJeu, f: Pick<FilonOuvert, 'etage' | 'bloc'>): { ou: Vec; regard?: Vec } | null {
  const cases = creuseesA(etat, f.etage).filter((c: CaseCreusee) => c.forme !== 'salle' && blocDe(c) === f.bloc);
  if (!cases.length) return null;
  const la = new Set(creuseesA(etat, f.etage).map((c) => `${c.x},${c.y}`));
  const [bx, by] = f.bloc.split(',').map(Number) as [number, number];
  // De préférence là où il reste un mur du bloc à frapper.
  for (const c of cases) for (const [dx, dy] of [[0, -1], [1, 0], [0, 1], [-1, 0]] as const) {
    const [x, y] = [c.x + dx, c.y + dy];
    if (!la.has(`${x},${y}`) && Math.floor(x / POCHES.cote) === bx && Math.floor(y / POCHES.cote) === by) return { ou: { x: c.x + 0.5, y: c.y + 0.5 }, regard: { x: x + 0.5, y: y + 0.5 } };
  }
  return { ou: { x: cases[0]!.x + 0.5, y: cases[0]!.y + 0.5 } };
}
/** Quelqu'un sait-il l'exploiter ? Le charbon, le fer, le cuivre et l'étain se tirent sans métier. */
export const saitFrapper = (p: Pick<Personne, 'metiers' | 'statut'>, r: IdRessource): boolean => p.statut !== 'libre' && (metalDe(r) ? (p.metiers.mineur ?? 0) >= MAITRE.habilete : BRUT_SANS_MINEUR.has(r) || p.metiers.mineur !== undefined);
export const quiFrappe = (r: IdRessource): string => `Il faut un ${metalDe(r) ? 'maître ' : ''}mineur pour ce filon : ${RESSOURCES[r].nom.toLowerCase()}.`;

/** Change la mine sans refaire le tour du monde : pour ce qui bouge à chaque minute. */
export function noterMine(m: Monde, o: Partial<EtatEtages>): void {
  m.sim.montagne = { ...m.sim.montagne!, ...o };
}
/** Des heures d'ouvrage sur un filon : un morceau par coup. Rend vrai quand il est vide. */
export function frapper(m: Monde, f: FilonOuvert, heures: number): boolean {
  const reste = f.reste - heures / heuresDuCoup(f) > 1e-6 ? f.reste - heures / heuresDuCoup(f) : 0;
  const n = morceaux(f.reste) - morceaux(reste);
  // Vide, il reste noté : la même galerie, élargie, ne le retrouve pas plein.
  noterMine(m, { filons: m.sim.montagne!.filons!.map((x) => (x.bloc === f.bloc && x.etage === f.etage ? { ...f, reste } : x)) });
  const la = devantLeFilon(m.etat, f);
  if (n > 0 && la) {
    noter(m, 'recolte', f.ressource, n);
    poserASol(m, f.ressource, n, la.ou.x, la.ou.y, f.etage);
  }
  return reste === 0;
}
/** À l'allumage : les galeries déjà creusées dans un gisement connu y ont chacune leur filon, plein. */
export function filonsDejaOuverts(etat: EtatJeu, connus: readonly number[]): FilonOuvert[] {
  const res: FilonOuvert[] = [];
  if (!connus.length || !gisementsDe(etat).length) return res;
  for (const c of creuseesA(etat)) {
    const la = gisementEn(etat, c);
    const f = la && connus.includes(la.i) ? ouvrirFilon(etat, c.forme, c, -1, res) : null;
    if (f) res.push(f);
  }
  return res;
}
