import type { IdRessource } from '../donnees/ressources';
import type { EtatJeu } from '../jeu/contrat';
import type { Sauvage } from '../carte/contrat';
import { climatDe, estBuisson } from '../modele';
import { croissanceDe } from '../modele/croissance';
import { rayonSauvage } from '../modele/monde';
import type { Vec } from '../rendu/contrat';
import { type Designation, ajouterTache, preparer, resteARamasser } from './designation';
import { OUTILS } from './donnees/chantiers';
import { boisAVenir, foisRestantes } from './entames';
import { ID_JOUEUR } from './donnees/depart';
import { BUISSON_A_BAIES, CUEILLETTE, GLANAGE, type IdGlanage, RAMASSAGE } from './donnees/travaux';
import { vigueur } from './gens';
import { caseLibre, grilleDe } from './grille';
import { actionsNature } from './nature';
import { type AuPied, duSol, idDuPied, joursAvantDePorter, piedDe, sourcesDe } from './lieux';
import { lire } from './lecture';
import { vitesseOutil, outilPour } from './outils';
import { entrees, ouvrir } from './monde';
import type { Demande } from './taches';
import { actionsTerre } from './terrassement';
import { habilete, outilDe, raisonBlocage, travailDe } from './travaux';

/** Ce que le joueur peut faire d'une chose qu'il touche : la petite carte « Couper, Ramasser ». */

export type CibleRecolte = { sauvageId: string } | { exterieurId: string } | { marqueId: string };
/** Le sol nu, par un appui long : pré, bois, marais, bord de l'eau. */
export type CibleSol = { point: Vec };
export interface ActionRecolte {
  id: 'couper' | 'casser' | 'debroussailler' | 'arracher' | 'ramasser' | 'cueillir' | 'faucher' | 'graines' | 'racines' | 'osier' | 'argile' | 'sable' | 'sel' | 'creuser' | 'remblayer' | 'pecher' | 'collet';
  /** « Couper ». */
  nom: string;
  /** À passer à `ordonner(etat, ID_JOUEUR, demande)`. */
  demande: Demande;
  possible: boolean;
  /** Pourquoi on ne peut pas, en une phrase. */
  raison?: string;
  /** L'endroit est vide : jours avant qu'il se regarnisse. */
  revient?: number;
  /** Ce que cela rapportera. */
  donne: readonly (readonly [IdRessource, number])[];
  /** Abattre : en combien de fois ce bois viendra. */
  fois?: number;
  /** Heures de jeu que cela lui prendra une fois sur place, avec l'outil qu'il a. */
  heures: number;
  /** Ne pas l'ordonner : rouvrir l'outil Terrain sur ce geste. */
  pinceau?: 'creuser' | 'remblayer';
  /** Déjà demandé : la tâche à annuler, et ce qui en est fait (0..1). */
  tacheId?: string;
  avancement?: number;
}

const NOMS = { couper: 'Couper', casser: 'Casser', debroussailler: 'Débroussailler', arracher: 'Arracher la souche', cueillir: 'Cueillir les fruits' } as const;
const RAMASSER: Readonly<Record<IdGlanage, { id: ActionRecolte['id']; nom: string }>> = {
  bois: { id: 'ramasser', nom: 'Ramasser des branches' }, pierre: { id: 'ramasser', nom: 'Ramasser des pierres' }, fruits: { id: 'ramasser', nom: 'Ramasser des baies' },
  paille: { id: 'faucher', nom: 'Faucher pour la paille' }, graines_plants: { id: 'graines', nom: 'Ramasser des graines' }, legumes: { id: 'racines', nom: 'Déterrer des racines' },
  osier: { id: 'osier', nom: 'Couper de l’osier' }, argile: { id: 'argile', nom: 'Ramasser de l’argile' }, sable: { id: 'sable', nom: 'Ramasser du sable' }, sel: { id: 'sel', nom: 'Ramasser du sel' },
};

/** Les actions possibles ou non, dans l'ordre où les proposer. Vide : rien à récolter ici, ou ce morceau du jeu n'est pas encore là. */
export const actionsSur = (etat: EtatJeu, cible: CibleRecolte | CibleSol): ActionRecolte[] => {
  const m = lire(etat);
  const plus = m && ('point' in cible || 'sauvageId' in cible) ? actionsNature(m, cible) : [];
  return plus.length ? [...plus, ...recoltesSur(etat, cible)] : recoltesSur(etat, cible);
};
/** Planté, mais pas encore en âge de porter. */
function buissonJeune(etat: EtatJeu, exterieurId: string): ActionRecolte | null {
  const e = etat.exterieurs.find((x) => x.id === exterieurId);
  const n = e?.type === BUISSON_A_BAIES ? joursAvantDePorter(etat, e.id) : null;
  return e && n ? { ...RAMASSER.fruits, demande: { genre: 'glaner', ressource: 'fruits', exterieurId, point: { x: e.x, y: e.y } }, possible: false, revient: n, raison: `Ce buisson est encore jeune : ses premières baies viendront dans ${n} jour${n > 1 ? 's' : ''}.`, donne: [], heures: 0 } : null;
}
function recoltesSur(etat: EtatJeu, cible: CibleRecolte | CibleSol): ActionRecolte[] {
  const m = lire(etat);
  const joueur = m?.sim.personnes.find((p) => p.id === ID_JOUEUR);
  if (!m || !joueur || m.sim.seulement === 'deplacements') return [];
  const g = grilleDe(m.etat);

  const action = (id: ActionRecolte['id'], nom: string, d: Designation): ActionRecolte => {
    const n = preparer(m.etat, d);
    if ('raison' in n) {
      const revient = d.genre === 'glaner' ? resteARamasser(m.etat, d.ressource, d.point, idDuPied(d)).revient : undefined;
      return { id, nom, demande: d, possible: false, raison: n.raison, ...(revient !== undefined && { revient }), donne: [], heures: 0 };
    }
    const la = m.sim.taches.find((t) => t.genre === n.genre && (n.genre !== 'glaner' || Object.keys(t.produit)[0] === Object.keys(n.produit)[0]) && t.sauvageId === n.sauvageId && t.exterieurId === n.exterieurId && t.marqueId === n.marqueId);
    // On l'essaie sur une copie : les mêmes règles que pour de vrai, saison et outils compris.
    const essai = ouvrir(m.etat);
    const t = travailDe(essai, `t:${ajouterTache(essai, n, 2)}`)!;
    const raison = raisonBlocage(essai, t, ID_JOUEUR);
    const sorte = outilDe(essai, joueur);
    const allure = habilete(joueur, t) * vigueur(joueur) * (m.sim.outils ? vitesseOutil(essai, outilPour(essai, joueur, t), t) : n.genre !== 'glaner' && sorte ? OUTILS[sorte].efficacite : 1);
    // Un arbre désigné avant que l'abattage ne change garde ses chiffres : la carte annonce ce qu'il donnera vraiment.
    const prevu = la?.genre === 'abattre' ? la : n;
    const [bois, reste] = [prevu.produit.bois ?? 0, boisAVenir(m.sim, prevu)];
    const donne = entrees(prevu.produit).map(([r, q]) => [r, r === 'bois' ? reste : q] as const);
    return { id, nom, demande: d, possible: !raison, ...(raison && { raison }), donne, ...(n.genre === 'abattre' && { fois: foisRestantes(bois, bois - reste) }), heures: (prevu.heures - (la?.fait ?? n.fait ?? 0)) / allure, ...(la && { tacheId: la.id, avancement: la.fait / la.heures }) };
  };
  /** Au pied de la chose, du côté d'où il vient. */
  const pied = (s: Sauvage): Vec => {
    const d = Math.hypot(joueur.x - s.x, joueur.y - s.y) || 1;
    const r = rayonSauvage(s) + 0.6;
    const p = { x: s.x + ((joueur.x - s.x) / d) * r, y: s.y + ((joueur.y - s.y) / d) * r };
    return caseLibre(g, p, 3) ?? p;
  };
  const ramasser = (s: Sauvage, ressource: IdGlanage, ou: AuPied): ActionRecolte => action(RAMASSER[ressource].id, RAMASSER[ressource].nom, { genre: 'glaner', ressource, ...ou, point: pied(s), quantite: { ...RAMASSAGE, ...CUEILLETTE }[ressource] });
  if ('marqueId' in cible) return m.sim.marques.some((x) => x.id === cible.marqueId && x.genre === 'souche') ? [action('arracher', NOMS.arracher, { genre: 'arracher_souche', marqueId: cible.marqueId })] : [];
  if ('exterieurId' in cible) {
    const couper = action('couper', NOMS.couper, { genre: 'abattre', exterieurId: cible.exterieurId });
    const s = piedDe(m.etat, cible);
    // Un buisson encore jeune le dit, plutôt que de ne rien proposer.
    const jeune = s ? null : buissonJeune(m.etat, cible.exterieurId);
    if (jeune) return [jeune];
    const siens = [...(couper.donne.length || croissanceDe(m.etat, cible.exterieurId) ? [couper] : []), ...(s ? sourcesDe(s).map((r) => ramasser(s, r, cible)) : [])];
    const t = travailDe(m, `f:${cible.exterieurId}`);
    if (!t) return siens;
    const raison = raisonBlocage(m, t, ID_JOUEUR);
    return [{ id: 'cueillir', nom: NOMS.cueillir, demande: { genre: 'cueillir', exterieurId: cible.exterieurId }, possible: !raison, ...(raison && { raison }), donne: [], heures: (t.heures - t.fait) / (habilete(joueur, t) * vigueur(joueur)), avancement: t.fait / t.heures }, ...siens];
  }
  const terre = 'point' in cible && m.sim.terrassement ? actionsTerre(m, cible.point) : [];
  if (terre.length) return terre;
  if ('point' in cible) return duSol(m.etat, cible.point).map((r) => action(RAMASSER[r].id, RAMASSER[r].nom, { genre: 'glaner', ressource: r, point: cible.point, quantite: { ...RAMASSAGE, ...CUEILLETTE }[r] }));
  const s = piedDe(m.etat, cible);
  if (!s) return [];
  if (s.sorte === 'arbre') return [action('couper', NOMS.couper, { genre: 'abattre', sauvageId: s.id }), ramasser(s, 'bois', cible)];
  if (s.sorte === 'rocher') return [action('casser', NOMS.casser, { genre: 'enlever_rocher', sauvageId: s.id }), ramasser(s, 'pierre', cible)];
  return estBuisson(s) ? [ramasser(s, 'fruits', cible), action('debroussailler', NOMS.debroussailler, { genre: 'debroussailler', sauvageId: s.id })] : sourcesDe(s).map((r) => ramasser(s, r, cible));
}

/** Ce qui traîne au pied d'un arbre (branches), d'un rocher (pierres) ou sur un buisson (baies), et la part qu'il en reste. */
export interface ARamasser {
  ressource: 'bois' | 'pierre' | 'fruits';
  /** 1 : rien n'a été pris, ou tout est revenu ; 0 : plus rien, ou ce n'est pas la saison. */
  part: number;
  /** En unités : ce que donnerait « Ramasser ». */
  quantite: number;
}
/** Pour montrer au sol ce qu'on peut ramasser. Null : il n'y a jamais rien là (fougère, herbes), ou ce morceau du jeu n'est pas encore là. */
export function aRamasserAuPied(etat: EtatJeu, s: Pick<Sauvage, 'id' | 'sorte' | 'type' | 'x' | 'y'>): ARamasser | null {
  const sim = etat.simulation;
  if (!sim || !etat.carte || sim.seulement === 'deplacements') return null;
  const ressource = s.sorte === 'arbre' ? 'bois' : s.sorte === 'rocher' ? 'pierre' : estBuisson(s) ? 'fruits' : null;
  if (!ressource) return null;
  const [plein, la] = [RAMASSAGE[ressource], (ressource === 'bois' && croissanceDe(etat, s.id)?.branches) || RAMASSAGE[ressource]];
  const saison = (GLANAGE[ressource].saisons as readonly string[]).includes(climatDe(etat).saison);
  const quantite = saison ? Math.min(la, sim.ramasses?.length ? resteARamasser(etat, ressource, s, s.id).quantite : la) : 0;
  return { ressource, part: quantite / plein, quantite };
}

/** Part d'une touffe déjà fauchée, 0..1 : pour la dessiner plus courte, le temps qu'elle repousse. */
export function fauchee(etat: EtatJeu, s: Pick<Sauvage, 'id' | 'x' | 'y'>): number {
  const sim = etat.simulation;
  if (!sim?.ramasses?.length || !etat.carte) return 0;
  return 1 - Math.min(1, resteARamasser(etat, 'paille', s, s.id).quantite / CUEILLETTE.paille);
}

/** La souche sous le doigt, la plus proche ; null sinon. Le modèle ne connaît pas les souches : elles sont à la simulation. */
export function soucheSous(etat: EtatJeu, point: Vec, tolerance: number): string | null {
  let mieux: string | null = null;
  let d = Infinity;
  for (const x of etat.simulation?.marques ?? []) {
    const e = Math.hypot(x.x - point.x, x.y - point.y) - x.rayon;
    if (x.genre === 'souche' && e <= tolerance && e < d) [mieux, d] = [x.id, e];
  }
  return mieux;
}
