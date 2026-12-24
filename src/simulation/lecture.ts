import type { IdRessource } from '../donnees/ressources';
import type { EtatJeu } from '../jeu/contrat';
import type { Vec } from '../rendu/contrat';
import { jourMur, recolteDe } from './champs';
import type { IdMetier } from '../donnees/metiers';
import type { Chantier, IdEtape, Priorite, Consigne, Contenu, GenreTravail, MarqueSol, Ordre, Personne, PhaseParcelle, Statut, Tache } from './contrat';
import { REPOUSSE, TRAVAUX } from './donnees/travaux';
import { allure, ralentiNeige } from './gens';
import { coutEn, grilleDe } from './grille';
import { DT, MINUTES_JOUR, type Monde, changer, entrees, froideur, ouvrir, quantite, total } from './monde';
import { SAC } from './donnees/ressources';
import { NOMS_ETAPES } from './donnees/chantiers';
import { attenteDePose, besoinDe, resteDe } from './chantiers';
import { capaciteDe, conteneursDe, rationsDe } from './stocks';
import type { Personne as Apparence } from '../rendu/personnages/apparence';
import type { OptionsPersonne } from '../rendu/personnages/dessin';
import { apparence, croiser, optionsDe, poseDe, regard } from './dessin';
import { enAttente, entend } from './ordres';
import { ID_JOUEUR } from './donnees/depart';
import { accorder } from './temps';
import { phraseVocation } from './vocation';
import { type Travail, choisirTravail, estTransport, raisonBlocage, tousLesTravaux, travailDe } from './travaux';

/** Lire la simulation : ce que le moteur dessine et ce que l'interface affiche. Rien ici ne change l'état. */

/** Un plan de travail pour lire : jamais refermé. Gardé pour les lectures d'un même état. */
const lus = new WeakMap<EtatJeu, Monde>();
export function lire(etat: EtatJeu): Monde | null {
  if (!etat.simulation || !etat.carte) return null;
  let m = lus.get(etat);
  if (!m) {
    lus.set(etat, (m = ouvrir(etat)));
    // Une réserve qu'on vient de poser, temps arrêté, se voit déjà.
    accorder(m);
  }
  return m;
}

export type Pose = 'debout' | 'marche' | 'travaille' | 'mange' | 'dort' | 'se_chauffe' | 'se_repose';
export interface Gens {
  id: string;
  nom: string;
  /** `libre` : ne pas proposer d'ordre. */
  statut: Statut;
  vocation: IdMetier;
  /** Sa file d'ordres directs, et ses ordres permanents. */
  ordres: readonly Ordre[];
  consignes: readonly Consigne[];
  /** Un ordre l'attend, qu'il n'a pas entendu. */
  enAttente: boolean;
  /** Le personnage du joueur peut lui parler d'ici. */
  aPortee: boolean;
  /** Position exacte à cet instant, entre deux minutes de jeu : elle glisse sans saut. */
  x: number;
  y: number;
  /** Direction du regard, en radians (0 : vers la droite). */
  angle: number;
  pose: Pose;
  /** Le travail en cours, pour choisir le geste et l'outil. */
  travail?: GenreTravail;
  /** Lit ou feu occupé. */
  meubleId?: string;
  porte: Contenu;
  /** À donner tels quels à `dessinerPersonne(ctx, personne, dessin)`. `personne` est toujours le même objet pour la même personne. */
  personne: Apparence;
  dessin: OptionsPersonne;
  /** « Abat un arbre », « Dort dehors »… */
  phrase: string;
}

/** Où elle en est à cet instant, entre deux minutes ; le reste de son chemin ; et les mètres faits depuis la dernière minute. */
function avancee(etat: EtatJeu, m: Monde, p: Personne): { ou: Vec; reste: readonly Vec[]; metres: number } {
  const minute = etat.horloge.heure * 60;
  // Elle attend devant une porte : elle ne glisse pas.
  let reste = (p.file ?? 0) > 0 ? 0 : allure(p) * DT * Math.max(0, minute - Math.floor(minute + 1e-6));
  let ou: Vec = { x: p.x, y: p.y };
  let metres = 0;
  const g = p.chemin.length ? grilleDe(etat) : null;
  for (const [i, q] of p.chemin.entries()) {
    const d = Math.hypot(q.x - ou.x, q.y - ou.y);
    const cout = coutEn(g!, ou) || 1;
    const portee = reste / (cout * ralentiNeige(m.climat.neige, cout));
    if (d > portee) return { ou: { x: ou.x + ((q.x - ou.x) * portee) / d, y: ou.y + ((q.y - ou.y) * portee) / d }, reste: p.chemin.slice(i), metres: metres + portee };
    ou = q;
    metres += d;
    reste -= portee > 0 ? (d * reste) / portee : 0;
  }
  return { ou, reste: [], metres };
}

const majuscule = (s: string): string => s.charAt(0).toUpperCase() + s.slice(1);
function phraseDe(p: Personne, t: Travail | null): string {
  if (p.visite) return p.visite.etape === 'aller' ? 'T’apporte une lettre' : 'S’en retourne';
  const a = p.activite;
  const enRoute = a.etape !== 'faire';
  switch (a.genre) {
    case 'dormir': return enRoute ? 'Va se coucher' : a.meubleId ? (a.meubleId.startsWith('objet') ? 'Dort dans sa hutte' : 'Dort dans son lit') : a.vers ? 'Dort par terre, à l’abri' : 'Dort dehors';
    case 'manger': return a.etape === 'livrer' ? 'Va cuire son repas' : enRoute ? 'Va manger' : a.cuit ? 'Mange un repas chaud' : 'Mange';
    case 'se_chauffer': return enRoute ? 'Va se chauffer' : 'Se chauffe près du feu';
    case 'souffler': return 'Reprend son souffle';
    case 'porter': return t ? majuscule(TRAVAUX[t.genre].fait) : 'Porte à la réserve';
    case 'travailler': return t ? majuscule(TRAVAUX[t.genre].fait) : 'Attend du travail';
    case 'se_deplacer': return p.ordres.some((o) => o.id === a.ordre && o.genre === 'prevenir') ? 'Va donner un ordre' : 'Va où tu l’envoies';
    case 'vaquer': return phraseVocation(p);
    case 'oisif': return 'Attend du travail';
  }
}

/** Les gens, tels qu'il faut les dessiner à cet instant. À appeler à chaque image. */
export function gens(etat: EtatJeu): Gens[] {
  const m = lire(etat);
  if (!m) return [];
  const vues = m.sim.personnes.map((p) => {
    const v = avancee(etat, m, p);
    return { ...v, angle: regard(v.ou, v.reste) };
  });
  const froid = froideur(m);
  return m.sim.personnes.map((p, i) => {
    const t = travailDe(m, p.activite.cle);
    const v = vues[i]!;
    const a = p.activite;
    const enMarche = v.reste.length > 0 && !(p.file ?? 0);
    const ou = vues.length > 1 && enMarche ? croiser(grilleDe(etat), vues, i) : v.ou;
    const cible = t && a.etape === 'faire' ? t : undefined;
    const angle = v.angle ?? (cible && Math.hypot(cible.x - ou.x, cible.y - ou.y) > 0.05 ? Math.atan2(cible.y - ou.y, cible.x - ou.x) : Math.PI / 2);
    const pose: Pose = enMarche
      ? 'marche'
      : a.etape !== 'faire'
        ? 'debout'
        : ({ travailler: 'travaille', manger: 'mange', dormir: 'dort', se_chauffer: 'se_chauffe', souffler: 'se_repose', oisif: 'debout', porter: 'debout', se_deplacer: 'debout', vaquer: 'debout' } as const)[a.genre];
    return {
      id: p.id, nom: p.nom, statut: p.statut, vocation: p.vocation, ordres: p.ordres, consignes: p.consignes, enAttente: enAttente(p), aPortee: p.statut !== 'libre' && entend(m, p, ID_JOUEUR), x: ou.x, y: ou.y, angle, pose, porte: p.porte, phrase: phraseDe(p, t),
      personne: apparence(p), dessin: optionsDe(etat, m, p, poseDe(p, t?.genre, enMarche, froid), ou, angle, enMarche ? v.metres : -1),
      ...(t && { travail: t.genre }), ...(a.meubleId !== undefined && a.etape === 'faire' && { meubleId: a.meubleId }),
    };
  });
}

/** Une chose désignée, à marquer sur la carte. */
export interface Marquee {
  tache: Tache;
  /** 0..1 */
  avancement: number;
  /** Personnes dessus. */
  gens: number;
  /** Pourquoi rien ne se passe, s'il y a une raison. */
  raison?: string;
}
export function tachesMarquees(etat: EtatJeu): Marquee[] {
  const m = lire(etat);
  if (!m) return [];
  return m.sim.taches.map((tache) => {
    const cle = `t:${tache.id}`;
    const n = m.sim.personnes.filter((p) => p.activite.cle === cle).length;
    const raison = n ? null : raisonBlocage(m, travailDe(m, cle)!);
    return { tache, avancement: tache.fait / tache.heures, gens: n, ...(raison && { raison }) };
  });
}

/** Un ouvrage en cours : maison, meuble, objet, tracé ou amélioration. */
export interface VueChantier {
  /** Identifiant de la maison, du meuble, de l'objet ou du tracé. */
  id: string;
  genre: Chantier['genre'];
  etape: IdEtape;
  /** « Murs ». */
  nom: string;
  /** Étape en cours, puis l'ensemble : 0..1. */
  fraction: number;
  avancement: number;
  /** Chaque étape, dans l'ordre : 0 pas commencée, 1 finie. Une maison qu'on agrandit garde ce qui est déjà bâti. */
  etapes: readonly { etape: IdEtape; nom: string; fraction: number }[];
  /** Matériaux de l'étape en cours : voulus et déjà sur place. */
  materiaux: readonly { ressource: IdRessource; voulu: number; apporte: number }[];
  /** Où sont déposés les matériaux, et où se fabrique un meuble. */
  x: number;
  y: number;
  priorite: Priorite;
  gens: number;
  /** Pourquoi rien ne se passe. */
  raison?: string;
}
/** Tous les chantiers. Ce qui n'y est pas est fini : un meuble ou un objet qui y figure n'est encore qu'une intention, à dessiner en transparence. */
export function chantiers(etat: EtatJeu): VueChantier[] {
  const m = lire(etat);
  if (!m) return [];
  return m.sim.chantiers.flatMap((c): VueChantier[] => {
    const b = besoinDe(m.etat, c);
    if (!b) return [];
    const r = resteDe(m.etat, c);
    const [fait, tout] = [r.reduce((s, x) => s + x.fait, 0), r.reduce((s, x) => s + x.total, 0)];
    const travaux = [travailDe(m, `c:${c.id}`), travailDe(m, `a:${c.id}`)].filter((t) => t !== null);
    const n = m.sim.personnes.filter((p) => p.activite.cle === `c:${c.id}` || p.activite.cle === `a:${c.id}`).length;
    const raisons = travaux.map((t) => raisonBlocage(m, t));
    const raison = n || raisons.some((x) => x === null) ? null : raisons[0];
    return [{
      id: c.id, genre: c.genre, etape: c.etape, nom: NOMS_ETAPES[c.etape], fraction: b.heures ? Math.min(1, c.fait / b.heures) : 1, avancement: tout ? fait / tout : 1,
      etapes: r.map((x) => ({ etape: x.etape, nom: NOMS_ETAPES[x.etape], fraction: x.fait / x.total })),
      materiaux: entrees(b.materiaux).map(([ressource, voulu]) => ({ ressource, voulu, apporte: Math.min(voulu, quantite(c.apporte, ressource)) })), x: c.x, y: c.y, priorite: c.priorite, gens: n, ...(raison && { raison }),
    }];
  });
}
/** Le chantier d'une chose, ou null si elle est finie. */
export const chantierDe = (etat: EtatJeu, id: string): VueChantier | null => chantiers(etat).find((c) => c.id === id) ?? null;

/** Un champ ou un potager. Le dessin suit `phase` et `croissance`. */
export interface Champ {
  id: string;
  culture: 'ble' | 'legumes';
  exterieurId?: string;
  cases: readonly Vec[];
  x: number;
  y: number;
  phase: PhaseParcelle;
  croissance: number;
  herbes: number;
  /** Ce qu'il y a à y faire, et la part déjà faite. */
  travail?: { genre: GenreTravail; avancement: number };
  /** Récolte attendue en l'état. */
  recolte: readonly (readonly [IdRessource, number])[];
  /** Jours avant la récolte, à peu près (quand cela pousse). */
  mur?: number;
  raison?: string;
}
export function champs(etat: EtatJeu): Champ[] {
  const m = lire(etat);
  if (!m) return [];
  return m.sim.parcelles.map((p) => {
    const t = travailDe(m, `p:${p.id}`) ?? travailDe(m, `s:${p.id}`);
    const raison = t && !m.sim.personnes.some((x) => x.activite.cle === t.cle) ? raisonBlocage(m, t) : null;
    const semis = Math.floor(m.jour - (m.sim.pas - p.depuis) / MINUTES_JOUR);
    const mur = p.phase === 'pousse' ? jourMur(p.culture, Math.max(0, semis)) : null;
    return {
      id: p.id, culture: p.culture, cases: p.cases, x: p.x, y: p.y, phase: p.phase, croissance: p.croissance, herbes: p.herbes, recolte: recolteDe(p),
      ...(p.exterieurId !== undefined && { exterieurId: p.exterieurId }), ...(mur !== null && { mur: Math.max(0, mur - m.jour) }),
      ...(t && { travail: { genre: t.genre, avancement: t.heures ? p.fait / t.heures : 0 } }), ...(raison && { raison }),
    };
  });
}

/** Souches et terre nue, avec ce qui en reste : 1 toute fraîche, 0 effacée. */
export const marquesAuSol = (etat: EtatJeu): (MarqueSol & { reste: number })[] =>
  (etat.simulation?.marques ?? []).map((x) => ({ ...x, reste: Math.max(0, 1 - (etat.simulation!.pas - x.depuis) / (REPOUSSE[x.genre] * MINUTES_JOUR)) }));

/** Contenu d'une réserve posée, d'un feu ou d'un tas. */
export interface VueStock {
  id: string;
  genre: 'reserve' | 'foyer' | 'sol';
  /** Meuble ou objet qui le garde. */
  objetId?: string;
  x: number;
  y: number;
  contenu: Contenu;
  occupe: number;
  /** Absent pour un tas à terre. */
  capacite?: number;
  baluchon?: true;
}
export function stocks(etat: EtatJeu): VueStock[] {
  const m = lire(etat);
  const c = m && conteneursDe(etat);
  return (m?.sim.stocks ?? []).map((s) => {
    const k = c!.get(s.id);
    return { ...s, occupe: total(s.contenu), ...(k && { capacite: capaciteDe(k.type)!.quantite }), ...(s.baluchon && { capacite: SAC }) };
  });
}
/** Contenu d'un meuble ou d'un objet du dehors, ou null s'il ne garde rien. */
export const stockDeLObjet = (etat: EtatJeu, objetId: string): VueStock | null => stocks(etat).find((s) => s.objetId === objetId) ?? null;

/** Feuilles clouées sur un babillard : celles que le dessin montre (0 tant que les babillards ne servent pas, étape 3). */
export const avisAffiches = (etat: EtatJeu, babillardId: string): number => (etat.simulation?.avis ?? []).filter((a) => a.babillardId === babillardId && a.etat !== 'a_afficher').length;

/** Tout ce que l'on a, par ressource : réserves, tas, et ce que les gens portent. Pour la bande de ressources. */
export function inventaire(etat: EtatJeu): Contenu {
  let c: Contenu = {};
  for (const x of [...(etat.simulation?.stocks ?? []).map((s) => s.contenu), ...(etat.simulation?.personnes ?? []).map((p) => p.porte)]) for (const [r, q] of entrees(x)) c = changer(c, r, q);
  return c;
}
export const quantiteDe = (etat: EtatJeu, r: IdRessource): number => quantite(inventaire(etat), r);
export const pieces = (etat: EtatJeu): number => etat.simulation?.pieces ?? 0;
/** Y a-t-il un feu où cuisiner ? Sans lui, ni blé ni viande. */
export const aDuFeu = (etat: EtatJeu): boolean => !!etat.simulation && [...conteneursDe(etat).values()].some((k) => k.genre === 'foyer');
/** Jours de nourriture d'avance, pour soi et les gens à sa solde. */
export function joursDeNourriture(etat: EtatJeu): number {
  const n = etat.simulation?.personnes.filter((p) => p.statut !== 'libre').length ?? 0;
  return n ? rationsDe(inventaire(etat), aDuFeu(etat)) / n : 0;
}
/** Y a-t-il quelque chose à faire pour quelqu'un, tout de suite ? */
export const aDuTravail = (m: Monde): boolean => m.sim.personnes.some((p) => p.activite.cle !== undefined || p.ordres.length > 0 || p.consignes.length > 0 || choisirTravail(m, p) !== null);
/** Travaux arrêtés, avec leur raison. */
export const bloques = (m: Monde): { travail: Travail; raison: string }[] => {
  /** Quelqu'un va déjà en rapporter : une tâche en donnera. */
  const enRoute = (r: IdRessource): boolean => m.sim.taches.some((t) => quantite(t.produit, r) > 0);
  return tousLesTravaux(m).flatMap((travail) => {
    if (m.sim.personnes.some((p) => p.activite.cle === travail.cle)) return [];
    // Le bois du baluchon peut rester où il est : on ne réclame pas de réserve pour lui.
    if (estTransport(travail.genre) && m.sim.stocks.some((s) => s.baluchon && `g:${s.id}` === travail.cle)) return [];
    // Ce que le joueur a arrêté lui-même, ou qui s'arrange déjà, n'est pas une alerte.
    if (m.sim.importances[travail.genre] === 0) return [];
    const chantier = travail.cle[0] === 'c' || travail.cle[0] === 'a' ? m.sim.chantiers.find((x) => x.id === travail.cle.slice(2)) : undefined;
    if (chantier && attenteDePose(m.etat, chantier)) return [];
    if (travail.genre === 'apporter_graines' && enRoute('graines_plants')) return [];
    if (travail.genre === 'apporter_materiaux' && !travail.transport) {
      const c = chantier!;
      const manque = entrees(besoinDe(m.etat, c)?.materiaux ?? {}).filter(([r, q]) => quantite(c.apporte, r) < q - 1e-6);
      if (manque.every(([r]) => enRoute(r))) return [];
    }
    const raison = raisonBlocage(m, travail);
    return raison ? [{ travail, raison }] : [];
  });
};
