import { type IdRessource, RESSOURCES } from '../../donnees/ressources';
import { nombre, quantiteEnClair } from '../../economie';
import { ouTrouver } from '../../simulation/fours';
import type { EtatJeu } from '../contrat';
import { type VueChantier, disponible, lireCommerce } from './lectures';
import { raisonClaire } from './raisons';

/** Où en sont les matériaux d'un chantier, pour le petit menu et pour « Détails » : les mêmes nombres, les mêmes mots, les mêmes couleurs. Rien n'est changé ici. Sans DOM. */

export interface Materiau {
  ressource: IdRessource;
  /** Déjà sur place, ce que demande l'étape en cours, et ce que l'on a ailleurs (réserves, tas, bras). */
  apporte: number;
  requis: number;
  disponible: number;
  /** Ce qu'il faut encore trouver, une fois tout apporté. */
  manque: number;
  /** Tout est sur place ; quelqu'un l'apporte ; on en a de côté, assez ou non ; il n'y en a nulle part. */
  sorte: 'place' | 'route' | 'reserve' | 'absent';
}
const MINI = 1e-6;

export function materiauxDe(etat: EtatJeu, c: Pick<VueChantier, 'id' | 'materiaux'>): Materiau[] {
  const la = disponible(etat);
  const porteurs = (etat.simulation?.personnes ?? []).filter((p) => p.activite.cle === `a:${c.id}`);
  return c.materiaux.map(({ ressource, voulu, apporte }): Materiau => {
    const reste = voulu - apporte;
    const ailleurs = Math.max(0, la[ressource] ?? 0);
    const enRoute = porteurs.some((p) => p.activite.ressource === ressource || (p.porte[ressource] ?? 0) > MINI);
    return {
      // Jamais « 6 sur 6 » quand il manque encore un bout de bûche.
      ressource, apporte: Math.floor(apporte + MINI), requis: Math.ceil(voulu - MINI), disponible: Math.floor(ailleurs + MINI), manque: Math.max(0, Math.ceil(reste - ailleurs - MINI)),
      sorte: reste <= MINI ? 'place' : ailleurs <= MINI ? 'absent' : enRoute ? 'route' : 'reserve',
    };
  });
}
/** « 6/10 ». */
export const compte = (m: Materiau): string => `${nombre(m.sorte === 'place' ? m.requis : m.apporte)}/${nombre(m.requis)}`;
/** Pour une case du petit menu : « 29 » et « 40 » ; le nombre seul quand tout est là. */
export const enCase = (m: Materiau): { la: string; sur?: string } => (m.sorte === 'place' ? { la: nombre(m.requis) } : { la: nombre(m.apporte), sur: nombre(m.requis) });
/** Vert ; orange, on en a assez de côté ; rouge, il en manque. */
export const tonDe = (m: Materiau): 'bon' | 'attente' | 'manque' => (m.sorte === 'place' ? 'bon' : m.sorte === 'absent' || m.manque ? 'manque' : 'attente');
/** Ce que l'on en dit, en deux mots. */
export const direMateriau = (m: Materiau): string => (m.sorte === 'place' ? 'sur place' : m.manque ? `il en manque ${nombre(m.manque)}` : m.sorte === 'route' ? 'en route' : 'en réserve');
/** Une ligne par matériau, pour « Détails ». */
export const infosMateriaux = (l: readonly Materiau[]): { texte: string; ressource: IdRessource; etat: string; ton: 'bon' | 'attente' | 'manque' }[] =>
  l.map((m) => ({ texte: quantiteEnClair(m.ressource, m.requis), ressource: m.ressource, etat: `${compte(m)}, ${direMateriau(m)}`, ton: tonDe(m) }));

const enumerer = (l: readonly string[]): string => (l.length < 2 ? (l[0] ?? '') : `${l.slice(0, -1).join(', ')} et ${l.at(-1)}`);
/** La première piste seulement, et une seule phrase : le petit menu est étroit. */
export const abregerPhrase = (t: string): string => {
  const [avant, apres] = t.split(' : ') as [string, string | undefined];
  return apres === undefined ? t : `${avant} : ${apres.split(/\. |, (?:ou|et|avec|des|trois) | ou /)[0]!.replace(/\.$/, '')}.`;
};
/** Comment avoir cette ressource, d'après ce que le jeu en dit déjà ; le marchand d'abord, s'il tient son étal et en vend. */
function piste(etat: EtatJeu, r: IdRessource): string | undefined {
  const m = lireCommerce(etat);
  if (m?.la && m.acheter.some((x) => x.ressource === r && x.quantite >= 1)) return 'le marchand en vend';
  // Il les scie lui-même : ce sont des bûches qu'il lui faut.
  if (r === 'planches' && (disponible(etat).bois ?? 0) < 2) return 'abats un arbre, il les scie lui-même';
  return ouTrouver(etat, r);
}

/**
 * Ce qui retient ce chantier, en entier pour « Détails » et abrégé pour le petit menu ; absent quand rien ne manque.
 * `autre` : un métier, un toit, un sol… que les cases des matériaux ne disent pas.
 */
export function direAttente(etat: EtatJeu, c: Pick<VueChantier, 'gens' | 'raison'>, l: readonly Materiau[]): { phrase: string; court: string; autre?: true } | null {
  const raison = c.raison && !c.gens ? raisonClaire(etat, c.raison) : undefined;
  const manquent = l.filter((m) => m.manque);
  // Un métier, un toit, du bois gardé pour le feu : la simulation le dit mieux.
  if (raison && !(manquent.length && raison.startsWith('Il manque'))) return { phrase: raison, court: abregerPhrase(raison), autre: true };
  if (!manquent.length) return null;
  const tout = `Il manque ${enumerer(manquent.map((m) => quantiteEnClair(m.ressource, m.manque)))}`;
  const pistes = manquent.flatMap((m) => {
    const ou = piste(etat, m.ressource);
    return ou ? [{ nom: RESSOURCES[m.ressource].nom, ou }] : [];
  });
  if (manquent.length === 1) {
    const phrase = `${tout}${pistes[0] ? ` : ${pistes[0].ou}` : ''}.`;
    return { phrase, court: abregerPhrase(phrase) };
  }
  // Plusieurs choses manquent : chacune a sa piste, et dit de quoi elle parle.
  const dire = (abrege: boolean): string => [`${tout}.`, ...pistes.map(({ nom, ou }) => (abrege ? abregerPhrase(`${nom} : ${ou}.`) : `${nom} : ${ou}.`))].join(' ');
  return { phrase: dire(false), court: dire(true) };
}
/** Pour la voix : « Pierre : 6 sur 10, en route », « Fer : 0 sur 1, il en manque 1 ». */
export const lireMateriau = (m: Materiau): string => { const { la, sur } = enCase(m); return `${RESSOURCES[m.ressource].nom} : ${la}${sur ? ` sur ${sur}` : ''}, ${direMateriau(m)}`; };
