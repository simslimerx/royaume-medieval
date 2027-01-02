import type { Peintre } from '../../../catalogue/peintre';
import type { Recette } from '../../../donnees/recettes';
import { GRENIER, type Niveau, PLANS, contoursMonde, etageDe, etatInitial, niveauxDe, pieceSous, planDuNiveau, poserPlan, versMonde, vueDuNiveau } from '../../../modele';
import {
  RICHESSES_LIAISON, ajouterNiveau, enrichirLiaison, fauteNiveau, niveauDuToit, niveauxDeLiaison, piecesFermees, poserLiaison, poserLucarne, prochainEtage, retirerLiaison,
  retirerLucarne, retirerNiveau, sommetDe,
} from '../../../modele/chantier-etages';
import { centreDeGravite } from '../../../modele/geometrie';
import { MODELES_BALUSTRADE, type ModeleBalustrade, type PlanMaison, segmentsMur } from '../../../modele/plan';
import { balconDe, changerBalustrade, estOte, longueurBalustrade, modeleBalustrade, oterPan, remettrePan } from '../../../modele/balustrade';
import { dessinerBalustrade } from '../../../rendu/maison/balcon';
import { dessinerPoteau } from '../../../rendu/maison/murs';
import type { Vec } from '../../../rendu/contrat';
import { envPourHeure } from '../../../rendu/env';
import { boite, rectangle } from '../../../rendu/formes';
import { dessinerEchelle, dessinerEscalier } from '../../../rendu/maison/escaliers';
import { dessinerLucarne } from '../../../rendu/maison/lucarnes';
import { PALETTE } from '../../../rendu/palette';
import { rendreScene } from '../../../rendu/pipeline';
import { planches, tuiles } from '../../../rendu/textures';
import { recetteLiaison } from '../../../simulation';
import { BALUSTRADES, HAUSSE, NIVEAU_ETAGE, NOMS_ECHELLES, NOMS_ESCALIERS, NOMS_FORMES, RECETTE_LUCARNE } from '../../../simulation/donnees/etages-maisons';
import type { EtatJeu } from '../../contrat';
import { sceneReference } from '../../moteur/scene';
import { devisDuNiveau } from '../devis';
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

/** Bâtir en hauteur, dans Construire : les quatre tuiles (Étage, Lucarne, Échelle, Escalier), ce qu'on en pose, et le petit menu de ce qui est posé. */

export type QuoiHaut = 'etage' | 'lucarne' | 'echelle' | 'escalier';
export type MainHaut = Extract<Main, { genre: 'haut' }>;
const caseHaut = (quoi: QuoiHaut, nom: string): Case => ({ id: `h-${quoi}`, nom, section: 'maison', quoi: { genre: 'haut', quoi } });
const CASES: readonly Case[] = [caseHaut('etage', 'Étage'), caseHaut('lucarne', 'Lucarne'), caseHaut('echelle', 'Échelle'), caseHaut('escalier', 'Escalier')];
export const casesHautes = (etat: EtatJeu): readonly Case[] => (etat.simulation?.demeures ? CASES : []);
export const caseDuHaut = (m: MainHaut): Case => CASES.find((c) => c.id === `h-${m.quoi === 'niveau' ? 'etage' : m.quoi === 'lucarne' ? 'lucarne' : m.forme === 'echelle' ? 'echelle' : 'escalier'}`)!;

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
  switch (quoi) {
    case 'etage': {
      const bientot: Modele = { ...ligne(etat, 'haut/soussol', 'Sous-sol', NIVEAU_ETAGE, { genre: 'haut', quoi: 'niveau', n: -1 }, [['À quoi cela sert', 'Un niveau creusé sous la maison, au frais et dans le noir.'], ['En ce moment', 'Il viendra bientôt.']]), dispo: { mot: 'Bientôt', texte: 'Bientôt', ton: 'manque', raison: 'Le sous-sol viendra bientôt.' }, acquis: true };
      return [
        ligne(etat, 'haut/etage', 'Étage', NIVEAU_ETAGE, { genre: 'haut', quoi: 'niveau', n: 1 }, [['À quoi cela sert', 'Un niveau de plus, avec ses pièces, ses fenêtres et ses meubles.'], ['Ce qu’il faut', 'Le toit est ôté et perdu : il en faut un neuf. On habite le bas pendant les travaux.'], ['Combien', 'Le torchis et le bois portent un étage, la pierre deux.']]),
        ligne(etat, 'haut/grenier', 'Grenier', NIVEAU_ETAGE, { genre: 'haut', quoi: 'niveau', n: GRENIER }, [['À quoi cela sert', 'Un plancher sous le toit : on y range, on y dort.'], ['Ce qu’il faut', 'Le toit reste en place.']]),
        bientot,
      ];
    }
    case 'lucarne': return [ligne(etat, 'haut/lucarne', 'Lucarne', NIVEAU_ETAGE, { genre: 'haut', quoi: 'lucarne' }, [['À quoi cela sert', 'Une petite fenêtre dans le toit d’une maison à étage ou à grenier.'], ['Si tu n’en mets pas', 'Le jeu pose les siennes, et elles ne coûtent rien.']])];
    case 'echelle': return Object.entries(NOMS_ECHELLES).map(([n, nom]) => ligne(etat, `haut/echelle-${n}`, nom, Number(n), { genre: 'haut', quoi: 'liaison', forme: 'echelle', richesse: Number(n) }, [['À quoi cela sert', 'Monter d’un niveau à l’autre. Elle traverse tous les niveaux au même endroit.'], ['Une personne à la fois', 'Celle qui est dessus finit ; puis celle qui porte une charge passe d’abord.']]));
    case 'escalier': return Object.entries(NOMS_ESCALIERS).map(([n, nom]) => {
      const double = Number(n) >= RICHESSES_LIAISON.double;
      return ligne(etat, `haut/escalier-${n}`, nom, Number(n), { genre: 'haut', quoi: 'liaison', forme: 'droit', richesse: Number(n) }, [['À quoi cela sert', 'Monter d’un niveau au suivant, ou du dehors jusqu’à un balcon ou une porte de l’étage.'], ['Se croiser', double ? 'Double, deux personnes s’y croisent.' : 'Une personne à la fois. Le double vient au niveau 5.']], [...LOOKS, ...(double ? LOOKS.map((x) => `${x}, double`) : [])]);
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
/** La maison dont parle la liste : celle que l'on regarde, si elle peut recevoir ce niveau. */
function prixDuNiveau(s: Session, n: Niveau): ReturnType<typeof devisDuNiveau> {
  const { reel } = s.partie;
  const m = s.niveaux.regardee();
  if (!m) return null;
  const voulu = n === 1 ? prochainEtage(m) : n;
  const r = fauteNiveau(m, voulu) ? null : ajouterNiveau(reel, m.id, voulu);
  return r?.ok ? devisDuNiveau(r.etat, m.id, voulu) : null;
}
export function detailHaut(s: Session, m: Modele): Detail {
  const { etat } = s.partie;
  const note = m.dispo.raison ? { note: m.dispo.raison } : {};
  if (!vit(etat)) return { temps: 'Gratuit ici', lignes: [], ...note };
  const { main } = m.haut!;
  if (main.quoi === 'niveau') {
    const d = m.acquis ? null : prixDuNiveau(s, main.n);
    return { temps: d ? `${d.duree.replace(/^environ (.*) de travail$/, '$1 environ').replace(/^moins/, 'Moins')}, pour la maison d’ici` : 'Selon la taille de la maison', lignes: d?.lignes ?? [], ...note };
  }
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
  if (m.quoi === 'niveau') {
    const n = niveauxDe(ici).find((x) => !avant || !niveauxDe(avant).includes(x)) ?? m.n;
    const d = devisDuNiveau(apercu.etat, ici.id, n);
    return { nom: n === 2 ? 'Deuxième étage' : nom, morceaux: [...(d ? enMorceaux(d.lignes) : []), ...(n === GRENIER ? [] : [{ texte: 'Le toit d’avant est perdu' }])] };
  }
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
  return l.length ? l.flatMap((m) => enMorceaux(devisDuNiveau(e.etat, m.id, n)?.lignes ?? [])) : null;
}
const nomDeMain = (m: MainHaut, s: Session): string => (m.quoi === 'niveau' ? (m.n === GRENIER ? 'Grenier' : 'Étage') : m.quoi === 'lucarne' ? 'Lucarne' : `${NOMS_FORMES[m.forme]}${m.double ? ', double' : ''}${s.bureau ? ` : ${(m.forme === 'echelle' ? NOMS_ECHELLES : NOMS_ESCALIERS)[m.richesse]!.toLowerCase()}` : ''}`);

// ───────────── Poser ─────────────

/** Ce que donnerait ce geste à cet endroit ; il porte sur la maison entière, quel que soit le niveau montré. */
export function essaiHaut(s: Session, base: EtatJeu, m: MainHaut, p: Vec): Essai {
  return { r: s.partie.surLeTout((reel, n) => {
    if (m.quoi === 'lucarne') return poserLucarne(reel, p);
    if (m.quoi === 'liaison') return poserLiaison(reel, n, { forme: m.forme, richesse: m.richesse, ...(m.double && { double: true as const }), point: p, ...(m.angle !== undefined && { angle: m.angle }) });
    const la = pieceSous(reel, p)?.maison;
    return la ? ajouterNiveau(reel, la.id, m.n === 1 ? prochainEtage(la) : m.n) : { ok: false as const, raison: 'Touche la maison où l’ajouter.' };
  }, base) };
}
/** Les endroits à proposer d'abord, les plus près de ce point devant. */
export function placesHautes(s: Session, m: MainHaut, c: Vec): Vec[] {
  const { reel } = s.partie;
  const l = reel.maisons.flatMap((x): Vec[] => {
    if (m.quoi === 'niveau') return fauteNiveau(x, m.n === 1 ? prochainEtage(x) : m.n) ? [] : piecesFermees(x).map((q) => versMonde(x, centreDeGravite([q.contour])));
    if (sommetDe(x) <= 0) return [];
    // Contre un coin d'abord : un escalier ne barre pas le milieu d'une pièce.
    if (m.quoi === 'liaison') return piecesFermees(x).flatMap((q) => { const b = boite(q.contour); return [[b.x0 + 1.5, b.y0 + 1.6], [b.x1 - 1.5, b.y0 + 1.6], [b.x0 + 1.5, b.y1 - 1.6], [b.x1 - 1.5, b.y1 - 1.6]].map(([px, py]) => versMonde(x, { x: px!, y: py! })); });
    return segmentsMur(planDuNiveau(x, niveauDuToit(x))!).filter((g) => g.type === 'exterieur' && !g.genre).map((g) => versMonde(x, { x: (g.a.x + g.b.x) / 2 - g.normale.x, y: (g.a.y + g.b.y) / 2 - g.normale.y }));
  });
  return l.sort((a, b) => Math.hypot(a.x - c.x, a.y - c.y) - Math.hypot(b.x - c.x, b.y - c.y));
}
/** C'est commandé : l'écran monte voir le niveau neuf, prêt à être meublé. */
export function apresHaut(s: Session, m: MainHaut, maisonId: string | undefined): void {
  s.prendre(null);
  const h0 = s.partie.reel.maisons.find((x) => x.id === maisonId);
  if (m.quoi === 'niveau' && h0) s.niveaux.montrer(m.n === GRENIER ? GRENIER : Math.max(...niveauxDe(h0).filter((n) => n !== GRENIER)));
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
    ...(mieux && { richesse: () => { if (faire((e) => enrichirLiaison(e, m.id, x.id, x.richesse + 1))) s.avis(`${noms[x.richesse + 1]} : c’est commandé.`, 'info', true); } }),
    enlever: () => { if (faire((e) => retirerLiaison(e, m.id, x.id))) s.hautChoisi = null; },
  };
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

/** La petite maison des images, avec un étage et un grenier. */
let maison: EtatJeu | null = null;
function maisonDesImages(): EtatJeu {
  if (maison) return maison;
  const plan = PLANS.find((p) => p.id === 'maison_artisan') ?? PLANS[0]!;
  let r = poserPlan(etatInitial(5), plan, { x: 10, y: 10 });
  if (!r.ok) throw new Error(r.raison);
  const { id } = r.etat.maisons[0]!;
  for (const n of [1, GRENIER] as const) { r = ajouterNiveau(r.etat, id, n); if (!r.ok) throw new Error(r.raison); }
  r = poserLiaison(r.etat, 1, { forme: 'echelle', richesse: 3, point: centreDe(r.etat) });
  return (maison = r.ok ? r.etat : maisonDesImages());
}
const centreDe = (etat: EtatJeu): Vec => { const m = etat.maisons[0]!; return versMonde(m, centreDeGravite([piecesFermees(m)[0]!.contour])); };
function peindreNiveau(c: HTMLCanvasElement, n: number, nuit: boolean): void {
  const etat = vueDuNiveau(maisonDesImages(), n);
  const b = boite(contoursMonde(etat.maisons[0]!).flat());
  const echelle = Math.min(c.width / (b.x1 - b.x0 + 1.4), c.height / (b.y1 - b.y0 + 1.4));
  rendreScene(c.getContext('2d')!, sceneReference(etat, () => 0), envPourHeure(nuit ? 23 : 13, { pxParM: echelle }), { cx: (b.x0 + b.x1) / 2, cy: (b.y0 + b.y1) / 2, echelle, px: 0, py: 0, largeur: c.width, hauteur: c.height });
}
function peindre(c: HTMLCanvasElement, m: MainHaut, nuit: boolean): void {
  const g = c.getContext('2d')!;
  const cadrer = (metres: number): void => { const k = c.width / metres; g.setTransform(k, 0, 0, k, c.width / 2, c.height / 2); g.lineJoin = g.lineCap = 'round'; };
  const sol = (): void => planches(g, rectangle(0, 0, 9, 9), { angle: 0, teinte: PALETTE.boisDore, largeur: 0.32, longueur: 2.4, graine: 4 });
  const fini = (): void => g.setTransform(1, 0, 0, 1, 0, 0);
  if (m.quoi === 'niveau') {
    if (m.n > 0) return peindreNiveau(c, m.n, nuit);
    g.fillStyle = '#17110f';
    g.fillRect(0, 0, c.width, c.height);
    cadrer(3.4);
    planches(g, rectangle(0, 0, 2.4, 2), { angle: 0, teinte: '#5d4630', largeur: 0.3, longueur: 2, graine: 3 });
    dessinerEchelle(g, 0, 0, { niveau: 2, dessous: false, dessus: true });
    return fini();
  }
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
