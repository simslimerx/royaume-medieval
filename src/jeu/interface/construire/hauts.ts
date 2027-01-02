import type { Peintre } from '../../../catalogue/peintre';
import type { Recette } from '../../../donnees/recettes';
import { type IdRessource, RESSOURCES } from '../../../donnees/ressources';
import { recettePoste } from '../../../economie/couts';
import { GRENIER, type Niveau, appuiDe, estCommence, etageDe, pieceSous, planDuNiveau, versMonde } from '../../../modele';
import {
  type Destination, RICHESSES_LIAISON, commeEnBas, destinations, enrichirLiaison, niveauDuToit, niveauxDeLiaison, nomDuNiveau, partCouverte, piecesFermees, poserLiaison, poserLucarne, retirerLiaison, retirerLucarne,
  retirerNiveau, sommetDe,
} from '../../../modele/chantier-etages';
import { lireCarreaux } from '../../../modele/sols-dedans';
import { type Commence, type Liaison, MODELES_BALUSTRADE, type ModeleBalustrade, type PlanMaison, segmentsMur } from '../../../modele/plan';
import { balconDe, changerBalustrade, estOte, longueurBalustrade, modeleBalustrade, oterPan, remettrePan } from '../../../modele/balustrade';
import { dessinerBalustrade } from '../../../rendu/maison/balcon';
import { dessinerPoteau } from '../../../rendu/maison/murs';
import type { Vec } from '../../../rendu/contrat';
import { envPourHeure } from '../../../rendu/env';
import { boite, rectangle } from '../../../rendu/formes';
import { dessinerEchelle, dessinerEscalier } from '../../../rendu/maison/escaliers';
import { dessinerLucarne } from '../../../rendu/maison/lucarnes';
import { PALETTE } from '../../../rendu/palette';
import { planches, tuiles } from '../../../rendu/textures';
import { recetteLiaison, sousSolsActifs } from '../../../simulation';
import { refusDuSousSol } from '../../../modele/sous-sol-terrain';
import { batiMaisonDe } from '../../../simulation/bati';
import { nomDuNiveauBati } from '../../../simulation/etages-maisons';
import { BALUSTRADES, HAUSSE, NIVEAU_ETAGE, NOMS_ECHELLES, NOMS_ESCALIERS, NOMS_FORMES, RECETTE_LUCARNE } from '../../../simulation/donnees/etages-maisons';
import type { EtatJeu } from '../../contrat';
import { type Devis, devisDeMaison, devisDuNiveau } from '../devis';
import { h } from '../dom';
import { peindreOuNeutre } from '../incidents';
import { type Dispo, LIBRE, vit } from '../meubler/donnees';
import type { Essai, Main } from '../outils/types';
import type { Session } from '../session';
import { niveauDuJoueur } from '../tiroirs/offre';
import type { Detail, Modele } from './modeles';
import { enLignes, enTemps } from './modeles';
import type { Case } from './sections';
import type { Changement } from './changer';
import type { Morceau } from '../outils/pinceau';
import type { Ligne } from './ligne';
import { enMorceaux } from './ligne';

/** Bâtir en hauteur, dans Construire : les trois tuiles (Escalier, Échelle, Lucarne), ce qu'on en pose, et le petit menu de ce qui est posé. Un étage n'a pas de tuile : on
 * pose l'escalier qui y mène, on dit s'il mène à un étage ou à un grenier, et l'on y trace ses murs avec les outils d'en bas. */

export type QuoiHaut = 'lucarne' | 'echelle' | 'escalier';
export type MainHaut = Extract<Main, { genre: 'haut' }>;
const caseHaut = (quoi: QuoiHaut, nom: string): Case => ({ id: `h-${quoi}`, nom, section: 'maison', quoi: { genre: 'haut', quoi } });
const CASES: readonly Case[] = [caseHaut('escalier', 'Escalier'), caseHaut('echelle', 'Échelle'), caseHaut('lucarne', 'Lucarne')];
export const casesHautes = (etat: EtatJeu): readonly Case[] => (etat.simulation?.demeures ? CASES : []);
export const caseDuHaut = (m: MainHaut): Case => CASES.find((c) => c.id === `h-${m.quoi === 'lucarne' ? 'lucarne' : m.forme === 'echelle' ? 'echelle' : 'escalier'}`)!;

const FORMES = ['droit', 'tournant', 'rond'] as const;
const LOOKS = ['Droit', 'En coin', 'Rond'] as const;
/** Trop tôt : on le montre, et l'on dit quand. */
const dispoDe = (etat: EtatJeu, niveau: number): { dispo: Dispo; acquis?: true } => {
  const n = niveauDuJoueur(etat);
  return n === null || n >= niveau ? { dispo: LIBRE } : { dispo: { mot: `Niv.\u00a0${niveau}`, texte: `Au niveau ${niveau}`, ton: 'manque', raison: `Il faut être au niveau ${niveau}.` }, acquis: true };
};
const ligne = (etat: EtatJeu, cle: string, nom: string, niveau: number, haut: MainHaut, infos: Modele['infos'], looks: readonly string[] = []): Modele => ({ cle, nom, ...dispoDe(etat, niveau), looks, haut: { main: haut, niveau }, infos: infos! });
export function modelesHauts(s: Session, quoi: QuoiHaut): Modele[] {
  const { etat } = s.partie;
  const creuse = sousSolsActifs(s.partie.reel) ? ' Ou l’on descend creuser un sous-sol.' : '';
  switch (quoi) {
    case 'lucarne': return [ligne(etat, 'haut/lucarne', 'Lucarne', NIVEAU_ETAGE, { genre: 'haut', quoi: 'lucarne' }, [['À quoi cela sert', 'Une petite fenêtre dans le toit d’une maison à étage ou à grenier.'], ['Si tu n’en mets pas', 'Le jeu pose les siennes, et elles ne coûtent rien.']])];
    case 'echelle': return Object.entries(NOMS_ECHELLES).map(([n, nom]) => ligne(etat, `haut/echelle-${n}`, nom, Number(n), { genre: 'haut', quoi: 'liaison', forme: 'echelle', richesse: Number(n) }, [['À quoi cela sert', `Monter d’un niveau au suivant. S’il n’y a rien au-dessus, tu y bâtis un étage ou un grenier.${creuse}`], ['Une personne à la fois', 'Celle qui est dessus finit ; puis celle qui porte une charge passe d’abord.']]));
    case 'escalier': return Object.entries(NOMS_ESCALIERS).map(([n, nom]) => {
      const double = Number(n) >= RICHESSES_LIAISON.double;
      return ligne(etat, `haut/escalier-${n}`, nom, Number(n), { genre: 'haut', quoi: 'liaison', forme: 'droit', richesse: Number(n) }, [['À quoi cela sert', `Monter d’un niveau au suivant. S’il n’y a rien au-dessus, tu y bâtis un étage ou un grenier.${creuse} Dehors, il mène à un balcon.`], ['Se croiser', double ? 'Double, deux personnes s’y croisent.' : 'Une personne à la fois. Le double vient au niveau 5.']], [...LOOKS, ...(double ? LOOKS.map((x) => `${x}, double`) : [])]);
    });
  }
}
/** Ce que l'on prend en main. `look` : la forme d'un escalier. */
export function mainHaute(m: Modele, look: number | null): MainHaut {
  const { main } = m.haut!;
  const i = look ?? 0;
  return main.quoi === 'liaison' && main.forme !== 'echelle' ? { ...main, forme: FORMES[i % 3]!, ...(i >= 3 && { double: true as const }) } : main;
}

// ───────────── Le prix ─────────────

const fois = (r: Recette, k: number): Recette['materiaux'] => Object.fromEntries(Object.entries(r.materiaux).map(([x, q]) => [x, Math.ceil(q! * k - 1e-9)]));
export function detailHaut(s: Session, m: Modele): Detail {
  const { etat } = s.partie;
  const note = m.dispo.raison ? { note: m.dispo.raison } : {};
  if (!vit(etat)) return { temps: 'Gratuit ici', lignes: [], ...note };
  const { main } = m.haut!;
  const r = main.quoi === 'lucarne' ? RECETTE_LUCARNE : recetteLiaison(main);
  return { temps: `${enTemps(r.jours * HAUSSE[1]!)}`, lignes: enLignes(etat, fois(r, HAUSSE[1]!)), ...note };
}
/** La ligne au-dessus de la barre, pendant qu'on le place. */
export function ligneHaute(s: Session, m: MainHaut): Ligne {
  const nom = nomDeMain(m, s);
  const { guides, partie } = s;
  const apercu = guides.apercu && partie.entier(guides.apercu);
  const id = guides.cible && 'maisonId' in guides.cible ? guides.cible.maisonId : null;
  const ici = apercu?.ok && id ? apercu.etat.maisons.find((x) => x.id === id) : undefined;
  if (!ici || !apercu?.ok) return { nom, morceaux: [{ texte: m.quoi === 'lucarne' ? 'Touche un toit' : 'Touche une maison' }] };
  if (!s.vit) return { nom, morceaux: [{ texte: 'Gratuit ici' }] };
  const avant = partie.reel.maisons.find((x) => x.id === id);
  if (m.quoi === 'lucarne') return { nom, morceaux: enMorceaux(enLignes(apercu.etat, fois(RECETTE_LUCARNE, HAUSSE[sommetDe(ici)] ?? 1))) };
  // Une échelle se paie à chaque niveau qu'elle franchit.
  const neuve = ici.liaisons?.find((x) => !avant?.liaisons?.some((y) => y.id === x.id));
  const total: Record<string, number> = {};
  const r = recetteLiaison(m);
  for (const n of neuve ? niveauxDeLiaison(ici, neuve).slice(1) : [1]) for (const [x, q] of Object.entries(r.materiaux)) total[x] = (total[x] ?? 0) + q! * (HAUSSE[n] ?? 1);
  return { nom, morceaux: enMorceaux(enLignes(apercu.etat, Object.fromEntries(Object.entries(total).map(([x, q]) => [x, Math.ceil(q - 1e-9)])))) };
}
/** À un étage : ce que demande ce que l'on vient d'y changer, matériaux du niveau compris ; null : on est en bas, ou rien n'a changé. */
export function prixDIci(s: Session): Morceau[] | null {
  const { partie, guides } = s;
  const { niveau: n } = partie;
  const e = n ? partie.entier(guides.apercu ?? partie.etat) : null;
  if (!e?.ok || !s.vit) return null;
  const avant = new Map(partie.monde.maisons.map((m) => [m.id, JSON.stringify(etageDe(m, n))]));
  const l = e.etat.maisons.filter((m) => etageDe(m, n) && JSON.stringify(etageDe(m, n)) !== avant.get(m.id));
  if (!l.length) return null;
  return l.flatMap((m): Morceau[] => {
    if (estCommence(m, n)) return [...enMorceaux(enLignes(e.etat, sommeCommencee(m, n))), { texte: n < 0 ? (etageDe(m, n)!.pieces.length ? 'Peins aussi là où l’on descend' : 'Ferme les murs : on creusera dedans') : etageDe(m, n)!.pieces.length ? 'Trop petit pour porter le grenier' : 'Ferme les murs, et le toit se refera' }];
    const vieux = partie.monde.maisons.find((x) => x.id === m.id);
    const perdu = n > 0 && n !== GRENIER && partCouverte(m, appuiDe(m, n)) > (vieux ? partCouverte(vieux, appuiDe(m, n)) : 0) + 0.01;
    // Les poteaux d'un balcon se plantent au niveau du dessous : ils se paient avec son plancher, et l'on dit le temps du tout.
    const a = appuiDe(m, n);
    const dessous = vieux && JSON.stringify(planDuNiveau(vieux, a)!.murs) !== JSON.stringify(planDuNiveau(m, a)!.murs) ? (a ? devisDuNiveau(e.etat, m.id, a) : devisDeMaison(e.etat, m)) : null;
    const d = n < 0 ? devisDuNiveau(e.etat, m.id, n) : null;
    if (d) return [...enMorceaux(d.lignes), { texte: d.duree }];
    if (dessous) return [...enMorceaux(ensemble(devisDuNiveau(e.etat, m.id, n)?.lignes ?? [], dessous.lignes)), { texte: 'Poteaux compris' }];
    return [...enMorceaux(avecLeBout(e.etat, m, n, devisDuNiveau(e.etat, m.id, n)?.lignes ?? [])), ...(perdu ? [{ texte: etageDe(m, GRENIER) ? 'Le grenier monte, le toit d’avant est perdu' : 'Le toit d’avant est perdu' }] : [])];
  });
}
/** Sous un grenier déjà bâti, l'échelle continue jusqu'à lui : ce bout de plus se paie avec l'étage. */
function avecLeBout(etat: EtatJeu, m: PlanMaison, n: number, lignes: Devis['lignes']): Devis['lignes'] {
  return n < GRENIER && etageDe(m, GRENIER) && batiMaisonDe(etat, nomDuNiveauBati(m.id, GRENIER)) ? ensemble(lignes, devisDuNiveau(etat, m.id, GRENIER)?.lignes ?? []) : lignes;
}
/** Deux devis à payer ensemble. */
function ensemble(a: Devis['lignes'], b: Devis['lignes']): Devis['lignes'] {
  const res = new Map(a.map((l) => [l.ressource, l]));
  for (const l of b) { const x = res.get(l.ressource); res.set(l.ressource, x ? { ...x, voulu: x.voulu + l.voulu, manque: Math.max(0, x.voulu + l.voulu - x.la) } : l); }
  return [...res.values()].sort((x, y) => y.voulu - x.voulu);
}
/** Ce que demande déjà un étage dont les murs ne ferment encore rien : ce que l'on y a tracé, au prix de ce niveau. Le toit s'y ajoute quand il ferme. */
function sommeCommencee(m: PlanMaison, n: number): Recette['materiaux'] {
  const total: Record<string, number> = {};
  const ajouter = (r: Recette, k: number): void => { for (const [x, q] of Object.entries(r.materiaux)) total[x] = (total[x] ?? 0) + q! * k * (HAUSSE[n] ?? 1); };
  const e = etageDe(m, n)!;
  for (const sol of lireCarreaux(e.dalles).values()) ajouter(recettePoste('sol', sol), 0.25);
  for (const x of e.murs) { const [a, b] = [x.a, x.b].map((c) => e.coins.find((y) => y.id === c)!); ajouter(recettePoste('mur', x.materiau), Math.hypot(a!.x - b!.x, a!.y - b!.y)); }
  for (const x of m.liaisons ?? []) if (x.vers === n) ajouter(recetteLiaison(x), 1);
  return Object.fromEntries(Object.entries(total).map(([x, q]) => [x, Math.ceil(q - 1e-9)]));
}

// ───────────── Un étage que l'on commence ─────────────

/** La maison que l'on regarde, quand le niveau montré n'y est que commencé. */
export function commenceIci(s: Session): { maison: PlanMaison; n: Niveau; commence: Commence } | null {
  const { niveau: n, reel } = s.partie;
  if (!n || s.visite) return null;
  const proche = s.niveaux.regardee();
  const maison = proche && etageDe(proche, n)?.commence ? proche : reel.maisons.find((m) => etageDe(m, n)?.commence && m.id === s.niveaux.maison?.id);
  const commence = maison && estCommence(maison, n) ? etageDe(maison, n)!.commence : undefined;
  return maison && commence ? { maison, n: n as Niveau, commence } : null;
}
/** « Il mène où ? », pendant que l'on place un escalier : les deux réponses, celle qui vaut ici, et pourquoi l'autre ne se peut pas. */
export function ouMene(s: Session, m: Extract<MainHaut, { quoi: 'liaison' }>): { quoi: Destination; nom: string; actif: boolean; raison: string | null }[] {
  const creuse = sousSolsActifs(s.partie.reel);
  const { guides, partie } = s;
  const id = guides.cible && 'maisonId' in guides.cible ? guides.cible.maisonId : pieceSous(partie.reel, s.placement?.ou ?? { x: NaN, y: NaN })?.maison.id;
  const h0 = partie.reel.maisons.find((x) => x.id === id) ?? s.niveaux.regardee();
  const d = h0 ? destinations(h0, etageDe(h0, partie.niveau) ? partie.niveau : 0) : { etage: null, grenier: null, soussol: null };
  const la = m.mene ?? (d.etage && !d.grenier ? 'grenier' : 'etage');
  return [{ quoi: 'etage', nom: 'Étage', actif: la === 'etage', raison: d.etage }, { quoi: 'grenier', nom: 'Grenier', actif: la === 'grenier', raison: d.grenier }, { quoi: 'soussol', nom: 'Sous-sol', actif: creuse && la === 'soussol', raison: creuse ? d.soussol : 'Le sous-sol viendra bientôt.' }];
}
/** La réponse : ce que l'on place se refait aussitôt, au même endroit. */
export function choisirOu(s: Session, mene: Destination): void {
  if (s.main?.genre !== 'haut' || s.main.quoi !== 'liaison') return;
  s.main = { ...s.main, mene };
  s.placement?.revoir(s.main);
  s.version++;
}
export const SOULEVER = { titre: 'Le grenier monte avec le toit ?', texte: 'Pendant les travaux, on n’y a plus accès : ce qu’il garde reste à sa place, et attend.' } as const;
/** Ce que l'on a tracé ferme-t-il un étage sous un grenier déjà là ? */
export const grenierSouleve = (s: Session): boolean => {
  const { monde, reel, enTrace } = s.partie;
  return enTrace && reel.maisons.some((h) => etageDe(h, GRENIER) && h.etages!.some((e) => e.n > 0 && e.n < GRENIER && !e.commence && !!monde.maisons.find((x) => x.id === h.id)?.etages?.find((x) => x.n === e.n)?.commence));
};
/** Ce que l'on peut faire d'un étage ou d'un grenier commencé, tant que l'on ne tient rien. */
export function menuCommence(s: Session): { titre: string; sous: string; copier?: () => void; motCopier?: string; sol: () => void; motSol?: string; mur?: () => void; oter: () => void } | null {
  const c = commenceIci(s);
  if (!c) return null;
  const { maison: { id }, n } = c;
  const sol = (): void => s.prendreSol('bois');
  const oter = (): void => void oterNiveau(s, id);
  const murDEnBas = (): void => {
    const bas = planDuNiveau(c.maison, appuiDe(c.maison, n))!;
    const metres = new Map<string, number>();
    for (const g of segmentsMur(bas)) if (g.type === 'exterieur' && !g.genre) metres.set(g.mur, (metres.get(g.mur) ?? 0) + Math.hypot(g.b.x - g.a.x, g.b.y - g.a.y));
    const mur = [...metres].sort((a, b) => b[1] - a[1])[0]?.[0];
    if (mur) s.materiaux = { ...s.materiaux, mur };
  };
  if (c.commence === 'grenier') return { titre: 'Grenier', sous: 'Pose le sol, c’est tout : le toit reste en place. L’escalier attend aussi.', sol, oter };
  const copier = (titre: string, texte: string): void => {
    const r = commeEnBas(s.partie.reel, id, n);
    const refus = r.ok ? refusDuSousSol(s.partie.reel, r.etat, n) : null;
    if (!r.ok || refus) return s.avis(refus?.raison ?? (r.ok ? '' : r.raison), 'limite');
    const d = s.vit ? devisDuNiveau(r.etat, id, n) : null;
    const prix = d?.lignes.map((l) => `${l.voulu}\u00a0${RESSOURCES[l.ressource].nom.toLowerCase()}`).join(', ');
    s.construire.demander({ titre, texte: `${texte}${d ? ` Il faut ${prix ? `${prix} ; ` : ''}${d.duree}.` : ''}`, faire: () => void s.appliquer(s.partie.surLeTout((e) => commeEnBas(e, id, n)), false) });
  };
  if (c.commence === 'soussol') return {
    titre: nomDuNiveau(n), sous: etageDe(c.maison, n)!.pieces.length ? 'La zone ne va pas encore jusqu’à l’escalier ou l’échelle : peins aussi là où l’on descend.' : 'Peins la zone à creuser : les murs se dressent autour. On doit y arriver en descendant.', oter, motSol: 'Zone', motCopier: n === -1 ? 'Toute la maison' : 'Comme au-dessus',
    sol: () => { s.brosse.largeur = Math.max(2, s.brosse.largeur) as typeof s.brosse.largeur; sol(); }, mur: () => { murDEnBas(); s.prendreMur(); },
    copier: () => copier(n === -1 ? 'Sous toute la maison ?' : 'Comme au-dessus ?', 'On creuse une pièce sous chaque pièce.'),
  };
  return {
    titre: nomDuNiveau(n), sous: etageDe(c.maison, GRENIER) ? 'Il doit porter tout le grenier : ferme des murs aussi grands que lui. L’escalier attend aussi.' : 'Ferme les murs, et le toit se refera. L’escalier attend aussi.', sol, oter,
    // Les mêmes murs qu'en bas, tant que le joueur n'en a pas pris d'autres dans la liste.
    mur: () => { murDEnBas(); s.prendreMur(); },
    copier: () => {
      const r = commeEnBas(s.partie.reel, id, n);
      if (!r.ok) return s.avis(r.raison, 'limite');
      const d = s.vit ? devisDuNiveau(r.etat, id, n) : null;
      const prix = d && avecLeBout(r.etat, r.etat.maisons.find((x) => x.id === id)!, n, d.lignes).map((l) => `${l.voulu}\u00a0${RESSOURCES[l.ressource].nom.toLowerCase()}`).join(', ');
      s.construire.demander({ titre: 'Comme en bas ?', texte: `Les murs et les fenêtres d’en bas, d’un coup.${prix ? ` Il faut ${prix} ; ${d!.duree}.` : ''} Le toit d’avant est perdu.${etageDe(c.maison, GRENIER) ? ` Le grenier monte avec le toit. ${SOULEVER.texte}` : ''}`, faire: () => void s.appliquer(s.partie.surLeTout((e) => commeEnBas(e, id, n)), false) });
    },
  };
}
const nomDeMain = (m: MainHaut, s: Session): string => (m.quoi === 'lucarne' ? 'Lucarne' : `${NOMS_FORMES[m.forme]}${m.double ? ', double' : ''}${s.bureau ? ` : ${(m.forme === 'echelle' ? NOMS_ECHELLES : NOMS_ESCALIERS)[m.richesse]!.toLowerCase()}` : ''}`);

// ───────────── Poser ─────────────

/** Ce que donnerait ce geste à cet endroit ; il porte sur la maison entière, quel que soit le niveau montré. */
export function essaiHaut(s: Session, base: EtatJeu, m: MainHaut, p: Vec): Essai {
  return { r: s.partie.surLeTout((reel, n) => {
    if (m.quoi === 'lucarne') return poserLucarne(reel, p);
    const r = poserLiaison(reel, n, { forme: m.forme, richesse: m.richesse, ...(m.double && { double: true as const }), ...(m.mene && { mene: m.mene }), point: p, ...(m.angle !== undefined && { angle: m.angle }) });
    // Il n'y avait rien au-dessus : c'est un niveau de plus, et cela vient avec le rang.
    const neuf = r.ok && r.etat.maisons.some((h) => (h.etages?.length ?? 0) > (reel.maisons.find((x) => x.id === h.id)?.etages?.length ?? 0));
    return neuf && dispoDe(reel, NIVEAU_ETAGE).acquis ? { ok: false as const, raison: `Il faut être au niveau ${NIVEAU_ETAGE} pour bâtir ${m.mene === 'soussol' ? 'au-dessous' : 'au-dessus'}.` } : r;
  }, base) };
}
/** Les endroits à proposer d'abord, les plus près de ce point devant. */
export function placesHautes(s: Session, m: MainHaut, c: Vec): Vec[] {
  const { reel } = s.partie;
  const l = reel.maisons.flatMap((x): Vec[] => {
    // Contre un coin d'abord : un escalier ne barre pas le milieu d'une pièce.
    if (m.quoi === 'liaison') return piecesFermees(x).flatMap((q) => { const b = boite(q.contour); return [[b.x0 + 1.5, b.y0 + 1.6], [b.x1 - 1.5, b.y0 + 1.6], [b.x0 + 1.5, b.y1 - 1.6], [b.x1 - 1.5, b.y1 - 1.6]].map(([px, py]) => versMonde(x, { x: px!, y: py! })); });
    if (sommetDe(x) <= 0) return [];
    return segmentsMur(planDuNiveau(x, niveauDuToit(x))!).filter((g) => g.type === 'exterieur' && !g.genre).map((g) => versMonde(x, { x: (g.a.x + g.b.x) / 2 - g.normale.x, y: (g.a.y + g.b.y) / 2 - g.normale.y }));
  });
  return l.sort((a, b) => Math.hypot(a.x - c.x, a.y - c.y) - Math.hypot(b.x - c.x, b.y - c.y));
}
/** C'est commandé : si l'escalier mène à un niveau encore vide, l'écran y monte. */
export function apresHaut(s: Session, m: MainHaut, maisonId: string | undefined): void {
  s.prendre(null);
  const h0 = s.partie.reel.maisons.find((x) => x.id === maisonId);
  const neuf = m.quoi === 'liaison' ? h0?.etages?.find((e) => e.commence && estCommence(h0, e.n)) : undefined;
  if (neuf) s.niveaux.montrer(neuf.n);
}

// ───────────── Ce qui est posé ─────────────

export function menuHaut(s: Session): { titre: string; sous?: string; richesse?: () => void; modele?: () => void; remettre?: () => void; enlever?: () => void } | null {
  const c = s.hautChoisi;
  const m = c && s.partie.reel.maisons.find((x) => x.id === c.maisonId);
  if (!c || !m) return null;
  const faire = (f: (etat: EtatJeu) => ReturnType<typeof retirerLiaison>): boolean => s.appliquer(s.partie.surLeTout(f), false);
  if (c.lucarneId) return { titre: 'Lucarne', enlever: () => { if (faire((e) => retirerLucarne(e, m.id, c.lucarneId!))) s.hautChoisi = null; } };
  if (c.pan) {
    const [n, pan] = [s.niveaux.haut, c.pan];
    if (!balconDe(m, n)?.pans.some((p) => p.milieu.x === pan.milieu.x && p.milieu.y === pan.milieu.y)) return null;
    const sous = nomBalustrade(modeleBalustrade(m, n));
    if (estOte(m, n, pan)) return { titre: 'Bord ouvert', sous: 'Sans balustrade', remettre: () => void faire((e) => remettrePan(e, m.id, n, pan)) };
    return { titre: 'Balustrade', sous, modele: () => s.construire.changer('balustrade'), enlever: () => void faire((e) => oterPan(e, m.id, n, pan)) };
  }
  const x = m.liaisons?.find((y) => y.id === c.liaisonId);
  if (!x) return null;
  const noms = x.forme === 'echelle' ? NOMS_ECHELLES : NOMS_ESCALIERS;
  const [, max] = x.forme === 'echelle' ? RICHESSES_LIAISON.echelle : RICHESSES_LIAISON.escalier;
  const mieux = x.richesse < max && !dispoDe(s.partie.etat, x.richesse + 1).acquis;
  return {
    titre: `${NOMS_FORMES[x.forme]}${x.double ? ', double' : ''}`, sous: noms[x.richesse] ?? '',
    ...(mieux && { richesse: () => enrichir(s, m, x, noms[x.richesse + 1]!) }),
    enlever: () => { if (faire((e) => retirerLiaison(e, m.id, x.id))) s.hautChoisi = null; },
  };
}
/** Plus riche d'un cran : le prix d'abord, puis « Oui ». */
function enrichir(s: Session, m: PlanMaison, x: Liaison, nom: string): void {
  const richesse = x.richesse + 1;
  const faire = (): void => { if (s.appliquer(s.partie.surLeTout((e) => enrichirLiaison(e, m.id, x.id, richesse)), false)) s.avis(`${nom} : c’est commandé.`, 'info', true); };
  if (!s.vit) return faire();
  const r = recetteLiaison({ ...x, richesse });
  const k = x.bati !== undefined ? (HAUSSE[x.bati] ?? 1) : niveauxDeLiaison(m, x).slice(1).reduce((t, n) => t + (HAUSSE[n] ?? 1), 0);
  const prix = Object.entries(fois(r, k)).map(([q, v]) => `${v}\u00a0${RESSOURCES[q as IdRessource].nom.toLowerCase()}`).join(', ');
  s.construire.demander({ titre: `${nom} ?`, texte: `Il faut ${prix} ; ${enTemps(r.jours * k)}. L’ancien sert jusqu’à ce que le neuf soit bâti, puis rend la moitié de ses matériaux.`, faire });
}
const nomBalustrade = (m: ModeleBalustrade | 'simple'): string => (m === 'simple' ? 'Bois simple' : BALUSTRADES[m].nom);
/** Le modèle de la balustrade que l'on touche : tout le tour change. */
export function changerLaBalustrade(s: Session): Changement | null {
  const c = s.hautChoisi;
  const n = s.niveaux.haut;
  const plan = (): PlanMaison | undefined => s.partie.reel.maisons.find((x) => x.id === c?.maisonId);
  if (!c?.pan || !plan()) return null;
  const idDe = (m: Modele): ModeleBalustrade | 'simple' => m.cle.slice('balustrade/'.length) as ModeleBalustrade | 'simple';
  const la = (): ModeleBalustrade | 'simple' => modeleBalustrade(plan()!, n);
  return {
    titre: 'Balustrade', mot: 'Changer',
    modeles: () => (['simple', ...MODELES_BALUSTRADE] as const).map((id): Modele => ({
      cle: `balustrade/${id}`, nom: nomBalustrade(id), looks: [], balustrade: { modele: id, niveau: id === 'simple' ? 1 : BALUSTRADES[id].niveau }, ...dispoDe(s.partie.etat, id === 'simple' ? 1 : BALUSTRADES[id].niveau),
      infos: [['Où elle se pose', 'Sur tous les bords ouverts du balcon, toute seule.'], ['Ce qu’elle coûte', id === 'simple' ? 'Rien : elle est comprise avec le plancher.' : 'Elle se paie au mètre ; l’ancienne reste en place jusqu’à ce que la neuve soit posée.']],
    })),
    courant: () => (plan() ? { cle: `balustrade/${la()}`, look: 0 } : null),
    detail(m) {
      const id = idDe(m);
      const h0 = plan();
      if (!h0) return { temps: '', lignes: [] };
      const metres = longueurBalustrade(h0, n);
      const long = `${String(Math.round(metres * 10) / 10).replace('.', ',')}\u00a0m`;
      const note = m.dispo.raison ? { note: m.dispo.raison } : {};
      if (id === la()) return { temps: `Déjà là, ${long}`, lignes: [] };
      if (id === 'simple') return { temps: `Gratuit, ${long}`, lignes: [] };
      if (!vit(s.partie.etat)) return { temps: `Gratuit ici, ${long}`, lignes: [] };
      const r = BALUSTRADES[id].recette;
      return { temps: `${long}, ${enTemps(r.jours * metres * (HAUSSE[n] ?? 1))}`, lignes: enLignes(s.partie.etat, fois(r, metres * (HAUSSE[n] ?? 1))), ...note };
    },
    faire: (m) => s.appliquer(s.partie.surLeTout((e) => changerBalustrade(e, c.maisonId, n, idDe(m))), false),
  };
}
/** Ôter tout le niveau montré. */
export const oterNiveau = (s: Session, maisonId: string): boolean => {
  const n = s.partie.niveau as Niveau;
  const r = s.appliquer(s.partie.surLeTout((e) => retirerNiveau(e, maisonId, n)), false);
  if (r) s.selection.choisir(null);
  return r;
};

// ───────────── Les images ─────────────

function peindre(c: HTMLCanvasElement, m: MainHaut, nuit: boolean): void {
  const g = c.getContext('2d')!;
  const cadrer = (metres: number): void => { const k = c.width / metres; g.setTransform(k, 0, 0, k, c.width / 2, c.height / 2); g.lineJoin = g.lineCap = 'round'; };
  const sol = (): void => planches(g, rectangle(0, 0, 9, 9), { angle: 0, teinte: PALETTE.boisDore, largeur: 0.32, longueur: 2.4, graine: 4 });
  const fini = (): void => g.setTransform(1, 0, 0, 1, 0, 0);
  if (m.quoi === 'lucarne') {
    cadrer(2.4);
    tuiles(g, rectangle(0, 0, 4, 4), { angle: Math.PI / 2, teinte: PALETTE.toitRouge, graine: 2, rang: 0.2, largeur: 0.2 });
    dessinerLucarne(g, envPourHeure(nuit ? 23 : 13, { pxParM: c.width / 2.4 }), 'tuiles', 3);
    return fini();
  }
  cadrer(m.forme === 'echelle' ? 2.1 : m.forme === 'droit' ? 3.6 : m.double ? 3.6 : 2.9);
  sol();
  if (m.forme === 'echelle') dessinerEchelle(g, 0, 0, { niveau: m.richesse, dessous: true, dessus: true });
  else dessinerEscalier(g, 0, 0, { forme: m.forme, double: !!m.double, niveau: m.richesse });
  fini();
}
function peindreBalustrade(c: HTMLCanvasElement, modele: ModeleBalustrade | 'simple', nuit: boolean): void {
  const g = c.getContext('2d')!;
  const k = c.width / 1.5;
  g.fillStyle = '#5f9a30';
  g.fillRect(0, 0, c.width, c.height);
  g.setTransform(k, 0, 0, k, c.width / 2, c.height / 2);
  g.lineJoin = g.lineCap = 'round';
  planches(g, rectangle(0, -0.5, 3, 1.1), { angle: 0, teinte: PALETTE.boisDore, largeur: 0.32, longueur: 2.4, graine: 4 });
  dessinerBalustrade(g, envPourHeure(nuit ? 23 : 13, { pxParM: k }), { x: -1.3, y: 0.05 }, { x: 1.3, y: 0.05 }, 7, modele);
  dessinerPoteau(g, { x: -0.55, y: 0.05 }, 0, 0.3, PALETTE.bois, 3);
  g.setTransform(1, 0, 0, 1, 0, 0);
}
export function imageHaute(peintre: Peintre, m: Modele, look: number | null): HTMLElement {
  if (m.balustrade) {
    const { modele } = m.balustrade;
    const v = h('canvas', 'vignette');
    v.setAttribute('aria-hidden', 'true');
    peintre.poser(v, (canevas, nuit) => peindreOuNeutre(canevas, m.nom, () => peindreBalustrade(canevas, modele, nuit)), { nom: m.nom, cle: m.cle });
    return v;
  }
  const main = mainHaute(m, look);
  const t = h('canvas', 'vignette');
  t.setAttribute('aria-hidden', 'true');
  const cle = `haut/${JSON.stringify(main)}`;
  peintre.poser(t, (canevas, nuit) => peindreOuNeutre(canevas, m.nom, () => peindre(canevas, main, nuit)), { nom: m.nom, cle });
  return t;
}
