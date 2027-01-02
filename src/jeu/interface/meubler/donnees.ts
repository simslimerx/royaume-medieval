import { raisonClaire } from '../raisons';
import type { EntreeCatalogue } from '../../../catalogue/index';
import { nomGarniture } from '../../../catalogue/couts';
import { FINITIONS, type IdFinition } from '../../../donnees/finitions';
import { D_ATELIER, MEUBLES, OU_SE_FAIT } from '../../../donnees/meubles';
import { type IdRessource, RESSOURCES } from '../../../donnees/ressources';
import { coutAmelioration, nombre, quantiteEnClair } from '../../../economie';
import { SANS_METIER } from '../../../simulation/donnees/chantiers';
import type { EtatJeu, MeublePose } from '../../contrat';
import { etatCarte, comparer } from '../devis';
import { ameliorer, caravane, chantierDe, estFait, finitionDe } from '../lectures';
import { auxNiveaux, offre, offreCle } from '../tiroirs/offre';
import { type Rubrique, type Sorte, entreeMeuble, prixNeuf, sorteDe, sorteDuMeuble, sortesDe, versionsDe } from './rubriques';

/** Ce que disent le tiroir et les menus : versions, ce qui manque, amélioration suivante. Sans DOM. */

export interface Dispo {
  /** Ce qui manque, en un mot, pour une ligne serrée : « Menuisier », « 4 planches », « Caravane : 1 ». */
  mot: string;
  /** « Possible », « Il manque 4 planches », « Dans ta caravane : 1 ». */
  texte: string;
  ton: 'bon' | 'manque';
  /** La phrase entière, quand on ne saurait pas le faire. */
  raison?: string;
  /** Déjà là, ou déjà à lui : rien à payer, et sa ligne le dit d'un mot. */
  la?: true;
}
export interface Version {
  type: string;
  entree: EntreeCatalogue;
  dispo: Dispo;
  /** Attend tout monté dans la caravane : on le pose tel quel, sans devis. */
  caravane: boolean;
  /** Il en a déjà, mais c'est bien au-dessus de son niveau : on le montre, sans en proposer un neuf. */
  acquis?: true;
}
export interface VueSorte {
  sorte: Sorte;
  /** Du plus simple au plus riche. */
  versions: Version[];
  /** Le plus riche que l'on puisse faire maintenant ; sinon le plus simple que l'on saurait faire, sinon le premier. */
  meilleur: Version;
}

/** Bâtit-on pour de bon dans cette partie ? Sinon (Atelier) tout est possible, et gratuit. */
export const vit = (etat: EtatJeu): boolean => !!etat.simulation && !etat.simulation.seulement;
/** Pour une ligne du menu : un nom de ressource plus bref, et un nombre qui reste avec ses deux-points. */
const court = (t: string): string => t.replace(/lots? de graines et plants/, 'graines').replace(/ : (\d)/, '\u00a0:\u00a0$1');
/** « Il faut un menuisier » → « Menuisier » ; la couleur dit que c'est ce qui manque. */
const enUnMot = (t: string): string => {
  if (/pas encore découvert/.test(t)) return 'À découvrir';
  if (t === 'Tout de suite') return 'Gratuit';
  const m = t.replace(/^Dans ta caravane/, 'Caravane').replace(/^Il faut une? /, '').replace(/(fagots?) d’osier$/, '$1').replace(/^Il manque (?:les |la |le |l’|du |de la |de l’|des )?/, '');
  return m.charAt(0).toUpperCase() + m.slice(1);
};
const dire = (texte: string, ton: Dispo['ton'], raison?: string): Dispo => ({ mot: enUnMot(court(texte)), texte: court(texte), ton, ...(raison && { raison }) });
export const LIBRE: Dispo = { mot: 'Possible', texte: 'Possible', ton: 'bon' };

/** « … : choisis un modèle plus simple » nomme ce modèle quand la même carte en a un possible ; sinon, on dit seulement ce qui manque. */
export function nommerPlutot(etat: EtatJeu, entree: EntreeCatalogue, raison: string): string {
  if (!/un modèle plus simple/.test(raison)) return raison;
  const s = sorteDe(entree);
  const autre = s && !s.melange ? versionsDe(s).filter((e) => e.id !== entree.id && offre(etat, e).permis && (e.niveau ?? 0) <= (entree.niveau ?? 0) && etatCarte(etat, e).ton === 'bon').at(-1) : undefined;
  return autre ? raison.replace('un modèle plus simple', `plutôt « ${autre.nom} »`) : raisonClaire(etat, raison);
}
const DEJA: Dispo = { mot: 'Déjà à toi', texte: 'Déjà à toi', ton: 'bon', la: true };
export function lireVersion(etat: EtatJeu, entree: EntreeCatalogue): Version {
  // Il se fait à son atelier, et se place ensuite depuis « En réserve » : on n'en commence pas de neuf ici.
  if (vit(etat) && D_ATELIER.has(entree.id)) return { type: entree.id, entree, dispo: { mot: 'À l’atelier', texte: 'Se fait à l’atelier', ton: 'manque', raison: `Ne se commande pas ici : ${OU_SE_FAIT[entree.id] ?? 'il se fait à son atelier'}.` }, caravane: false, acquis: true };
  if (!offre(etat, entree).permis) return { type: entree.id, entree, dispo: DEJA, caravane: false, acquis: true };
  const lu = vit(etat) ? etatCarte(etat, entree) : LIBRE;
  if ('raison' in lu && lu.raison) lu.raison = nommerPlutot(etat, entree, lu.raison);
  const dispo = dire(lu.texte, lu.ton, lu.raison);
  return { type: entree.id, entree, dispo, caravane: dispo.texte.startsWith('Dans ta caravane') };
}
const prixDans = (s: Sorte, e: EntreeCatalogue | undefined): number => (e ? prixNeuf(e.id, s.dehors, s.batir) : 0);
/** Les versions que le joueur peut voir. Avec les niveaux : rien au-delà de trois niveaux d'avance, et du moins cher au plus cher. */
export function versionsOffertes(etat: EtatJeu, s: Sorte): EntreeCatalogue[] {
  const l = versionsDe(s);
  return auxNiveaux(etat) ? l.filter((e) => offre(etat, e).visible).sort((a, b) => prixDans(s, a) - prixDans(s, b)) : l;
}
/** Les cartes d'une rubrique, de même : une sorte dont rien n'est offert n'a pas de carte. */
export function sortesOffertes(etat: EtatJeu, r: Rubrique): readonly Sorte[] {
  const l = sortesDe(r);
  if (!auxNiveaux(etat)) return l;
  // Le lit qui attend tout monté dans la caravane passe devant : c'est lui que l'on vient chercher.
  const lits = caravane(etat)?.reste.lits ?? 0;
  const dansLaCaravane = (s: Sorte): number => Number(lits > 0 && s.types.includes('lit_planches'));
  // Un meuble en réserve garde sa case, même s'il est au-dessus de son niveau.
  const gardes = new Set((etat.simulation?.ranges ?? []).map((r) => r.type));
  const garde = (s: Sorte): boolean => !s.dehors && !s.batir && s.types.some((t) => gardes.has(t));
  return l.map((s) => ({ s, v: versionsOffertes(etat, s) })).filter((x) => x.v.length || garde(x.s)).map((x) => ({ s: x.s, prix: prixDans(x.s, x.v[0]) })).sort((a, b) => dansLaCaravane(b.s) - dansLaCaravane(a.s) || a.prix - b.prix).map((x) => x.s);
}
export function lireSorte(etat: EtatJeu, s: Sorte): VueSorte {
  const offertes = versionsOffertes(etat, s);
  const versions = (offertes.length ? offertes : versionsDe(s)).map((e) => lireVersion(etat, e));
  const meilleur = versions.filter((v) => !v.acquis && v.dispo.ton === 'bon').at(-1) ?? versions.find((v) => !v.acquis && !v.dispo.raison) ?? versions[0]!;
  return { sorte: s, versions, meilleur };
}
/**
 * La ligne sur laquelle s'ouvre une liste : une version du niveau de richesse du joueur, la première possible s'il y en a plusieurs ; à
 * défaut la plus proche en dessous ; à défaut la première. `versions` : du plus simple au plus riche. `n` : sur quelle échelle on compte.
 */
export function ouverture(versions: readonly Version[], niveau: number, n: (v: Version) => number = (v) => v.entree.niveau ?? 1): number {
  const vise = Math.max(...versions.map(n).filter((x) => x <= niveau));
  const premiere = versions.findIndex((v) => n(v) === vise);
  const possible = versions.findIndex((v) => n(v) === vise && v.dispo.ton === 'bon');
  return Math.max(0, possible >= 0 ? possible : premiere);
}
/** La première ligne montrée, pour que `ligne` soit au milieu d'une fenêtre de `vues` lignes. */
export const premiereVue = (ligne: number, nombre_: number, vues: number): number => Math.max(0, Math.min(ligne - Math.floor(vues / 2), nombre_ - vues));
/** « 9 versions » ; « 3 choix » quand ce sont des choses différentes. */
export const compter = (s: Sorte, n: number): string => (s.melange ? `${n} choix` : `${n} version${n > 1 ? 's' : ''}`);

// ───────────── Un meuble déjà posé ─────────────

export interface LignePrix {
  ressource: IdRessource;
  /** « Planches ». */
  nom: string;
  /** « 2/6 » : ce que l'on a, sur ce qu'il faut. */
  compte: string;
  manque: boolean;
  /** Pour la voix : « 6 planches, tu en as 2 ». */
  dit: string;
}
export interface Amelioration {
  de: IdFinition;
  vers: IdFinition;
  /** « Teinté et verni ». */
  nom: string;
  prix: LignePrix[];
  dispo: Dispo;
  /** Ce que l'on y gagne, tel que le jeu le compte aujourd'hui, et qui s'en charge. */
  atout: string;
  /** Peut-on le commander ? Un matériau manquant n'empêche pas : le chantier l'attendra. */
  permis: boolean;
}
export interface VueMeuble {
  meuble: MeublePose;
  entree: EntreeCatalogue;
  sorte: Sorte;
  /** La finition qu'il porte, si elle est plus riche que la neuve. */
  finition: string | null;
  /** null : ce meuble ne s'améliore pas, ou l'on est en Atelier. Phrase : il ne s'améliore plus, ou pas maintenant. */
  amelioration: Amelioration | string | null;
  /** Les versions au-dessus de la sienne, de la plus simple à la plus riche. */
  plusRiches: Version[];
  /** Il y en a de plus riches, mais trop au-dessus du joueur : on n'en dit rien. */
  tues: boolean;
}

/** La première finition plus riche que la sienne et que le niveau du meuble, comme au catalogue ; null au bout de l'échelle, ou si rien ne s'embellit. */
export function finitionSuivante(type: string, de: IdFinition): IdFinition | null {
  const rang = Math.max(FINITIONS[de].niveau, MEUBLES[type]?.niveau ?? 0);
  const suite = Object.values(FINITIONS).filter((f) => f.niveau > rang).sort((a, b) => a.niveau - b.niveau)[0]?.id;
  if (!suite) return null;
  try {
    coutAmelioration(type, de, suite);
    return suite;
  } catch {
    return null;
  }
}
const pieces = (q: number): string => `${nombre(q)} pièce${q >= 2 ? 's' : ''}`;

function lireAmelioration(etat: EtatJeu, m: MeublePose): VueMeuble['amelioration'] {
  const fiche = MEUBLES[m.type]!;
  if (!vit(etat) || fiche.finitionVisible === false) return null;
  const chantier = chantierDe(etat, m.id);
  if (chantier?.genre === 'amelioration') return 'En cours';
  // Trop au-dessus de son niveau : on n'en montre rien, même en attendant qu'il soit fini.
  const offerte = (vers: IdFinition): boolean => offreCle(etat, fiche.amelioration === 'garniture' ? `garniture/${fiche.categorie}/${vers}` : `finition/${vers}`).permis;
  if (chantier || !estFait(etat, m.id)) {
    const suite = finitionSuivante(m.type, fiche.finition ?? 'brut');
    return suite && !offerte(suite) ? null : 'Pas encore fini';
  }
  const de = finitionDe(etat, m);
  const vers = finitionSuivante(m.type, de);
  // Rien au-dessus : au bout de l'échelle, ou un meuble qui n'a rien à embellir.
  if (!vers) return Math.max(FINITIONS[de].niveau, fiche.niveau) >= 9 ? 'Au plus beau' : null;
  if (!offerte(vers)) return null;
  const cout = coutAmelioration(m.type, de, vers);
  const lignes = comparer(etat, cout.materiaux);
  const { niveau } = FINITIONS[vers];
  const seul = niveau <= SANS_METIER.niveau;
  const quelquun = seul || etat.simulation!.personnes.some((p) => p.statut !== 'libre' && p.metiers.menuisier !== undefined);
  // La simulation a le dernier mot : on le lui demande sans rien garder.
  const essai = ameliorer(etat, m.id, vers);
  const manque = [...lignes].sort((a, b) => b.manque - a.manque)[0];
  const dispo: Dispo = !essai.ok ? dire('Pas maintenant', 'manque', essai.raison)
    : !quelquun ? dire('Il faut un menuisier', 'manque', 'Il te faut un menuisier. Engage quelqu’un qui connaît ce métier.')
      : manque?.manque ? dire(`Il manque ${quantiteEnClair(manque.ressource, manque.manque)}`, 'manque') : LIBRE;
  const vaut = Math.round(cout.total);
  return {
    de, vers, nom: fiche.amelioration === 'garniture' ? nomGarniture(m.type, vers) : FINITIONS[vers].nom, dispo, permis: essai.ok && quelquun,
    prix: lignes.map((l) => ({ ressource: l.ressource, nom: l.ressource === 'graines_plants' ? 'Graines' : RESSOURCES[l.ressource].nom, compte: `${nombre(Math.min(l.la, l.voulu))}/${nombre(l.voulu)}`, manque: l.manque > 0, dit: `${court(quantiteEnClair(l.ressource, l.voulu))}, tu en as ${nombre(l.la)}` })),
    atout: [vaut >= 1 && `Vaut ${pieces(vaut)} de plus`, quelquun && !seul && 'par ton menuisier'].filter(Boolean).join(', '),
  };
}

/** Ce qui distingue ce meuble-là des autres pareils : son modèle, sa finition. */
export const direPose = (v: VueMeuble): string[] => [v.entree.modeles.length > 1 ? `Modèle : ${v.entree.modeles[v.meuble.modele] ?? ''}.` : '', v.finition ? `Finition : ${v.finition.toLowerCase()}.` : ''].filter(Boolean);

/** Tout ce que propose le menu d'un meuble posé ; null s'il n'existe plus. */
export function lireMeublePose(etat: EtatJeu, meubleId: string): VueMeuble | null {
  const meuble = etat.meubles.find((x) => x.id === meubleId);
  const entree = meuble && entreeMeuble(meuble.type);
  const s = meuble && sorteDuMeuble(meuble.type);
  if (!meuble || !entree || !s) return null;
  const finition = vit(etat) ? finitionDe(etat, meuble) : null;
  const neuve = MEUBLES[meuble.type]!.finition ?? 'brut';
  const dessus = s.melange ? [] : versionsDe(s).filter((e) => (e.niveau ?? 0) > (entree.niveau ?? 0));
  const offerts = dessus.filter((e) => offre(etat, e).permis);
  return {
    meuble, entree, sorte: s, amelioration: lireAmelioration(etat, meuble),
    finition: finition && finition !== neuve ? (MEUBLES[meuble.type]!.amelioration === 'garniture' ? 'Garni' : FINITIONS[finition].nom) : null,
    plusRiches: offerts.map((e) => lireVersion(etat, e)), tues: !offerts.length && dessus.length > 0,
  };
}
