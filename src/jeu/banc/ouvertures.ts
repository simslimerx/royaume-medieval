import type { EtatJeu } from '../contrat';
import * as M from '../../modele';
import { contoursMonde, numeros } from '../../modele/etat';
import { centreDeGravite, versMonde } from '../../modele/geometrie';
import { numeroteur } from '../../modele/murs';
import { type PlanMaison, noeudsMur, placerOuvertures, segmentsMur } from '../../modele/plan';
import { versMurs } from '../../modele/pont';
import { installerBati } from '../../modele/retouches';
import { placesDesPieces } from '../../rendu/chantiers/maison';
import { type AVenir, empriseCouchee } from '../../rendu/chantiers/reperes';
import { rectangle, tourner } from '../../rendu/formes';
import { tracerMurs } from '../../rendu/maison/murs';
import { heuresMaison, planDe, reperesDe } from '../../simulation/chantiers';
import { ETAPES_CHANTIER } from '../../simulation/donnees/chantiers';
import { fermer, ouvrir } from '../../simulation/monde';
import { accorder } from '../../simulation/temps';
import { FENETRES, PORTES } from '../../donnees/ouvertures';
import { domaine, sansSouci, vider } from './entrepots';
import { type P, avecSim, batiTout } from './ferme';

/**
 * Trois maisons en chantier côte à côte, arrêtées à l'étape voulue, pour regarder où seront leurs portes et leurs fenêtres (`tests/`, `scripts/essai-jeu.mjs`).
 * Le jeu ne s'en sert pas : ce fichier n'est pas dans la page.
 */
/** Chaque modèle de porte et de fenêtre du jeu, une maison par paire : `chez[id]` dit où regarder. */
export interface Modeles { etats: Record<string, EtatJeu>; chez: Record<string, P>; portes: readonly string[]; fenetres: readonly string[] }
export interface MaisonsEnChantier { etats: Record<string, EtatJeu>; bois: P; pierre: P; deux: P; annexe: P; milieu: P }
/** Ce qui l'annonce : des rectangles du monde. `piquets` : le seuil d'une porte, les deux piquets et la ficelle d'une fenêtre ; `terre` : la pièce couchée. */
export interface AOuvrir { maison: string; type: 'porte' | 'fenetre'; dedans: boolean; x: number; y: number; piquets: P[]; terre: P[] | null }
export const aOuvrir = (h: PlanMaison): AOuvrir[] => {
  const segments = segmentsMur(h);
  const places = placerOuvertures(h, segments);
  const murs = tracerMurs(segments, noeudsMur(segments), places);
  const liste = places.map((o, i): AVenir => ({ o, m: murs.find((m) => m.segment === o.segment)!, pose: 0, graine: h.graine + i * 17 }));
  const couchees = placesDesPieces(h, liste);
  return liste.map((q) => {
    const e = q.m.epaisseur / 2;
    const porte = q.o.ouverture.type === 'porte';
    const c = couchees.get(q);
    const monde = (l: readonly P[]): P[] => l.map((p) => versMonde(h, p));
    const f = porte ? rectangle(0, -(e + 0.1), q.o.largeur, 0.4) : rectangle(0, -(e + 0.5), q.o.largeur + 0.2, 0.26);
    return { maison: h.id, type: q.o.ouverture.type, dedans: q.o.segment.type !== 'exterieur', ...versMonde(h, q.o.centre), piquets: monde(f.map((p) => { const t = tourner(p, q.m.angle); return { x: q.o.centre.x + t.x, y: q.o.centre.y + t.y }; })), terre: c ? monde(empriseCouchee(q, c)) : null };
  });
};
const v = (...p: [number, number][]): P[] => p.map(([x, y]) => ({ x, y }));
type Brut = Pick<PlanMaison, 'pieces' | 'ouvertures' | 'toit'>;
/** Celle que le créateur a photographiée : cinq mètres sur huit, une porte et trois fenêtres. */
const longue = (mur: string, toit: string): Brut => ({
  toit, pieces: [{ id: 'salle', contour: v([0, 0], [8, 0], [8, 5], [0, 5]), sol: 'bois', mur }],
  ouvertures: [
    { id: 'entree', type: 'porte', pieceId: 'salle', cote: 2, position: 0.4, largeur: 0.95, style: 'porte_planches' },
    { id: 'f1', type: 'fenetre', pieceId: 'salle', cote: 0, position: 0.7, largeur: 0.7, style: 'volet_bois' },
    { id: 'f2', type: 'fenetre', pieceId: 'salle', cote: 1, position: 0.5, largeur: 0.7, style: 'volet_bois' },
    { id: 'f3', type: 'fenetre', pieceId: 'salle', cote: 2, position: 0.8, largeur: 0.7, style: 'volet_bois' },
  ],
});
/** Deux pièces de torchis, et la porte qui va de l'une à l'autre. */
const deuxPieces: Brut = {
  toit: 'chaume',
  pieces: [{ id: 'salle', contour: v([0, 0], [5, 0], [5, 4], [0, 4]), sol: 'terre_battue', mur: 'torchis' }, { id: 'chambre', contour: v([5, 0], [8, 0], [8, 4], [5, 4]), sol: 'bois', mur: 'torchis' }],
  ouvertures: [
    { id: 'entree', type: 'porte', pieceId: 'salle', cote: 2, position: 0.4, largeur: 0.95, style: 'porte_planches' },
    { id: 'passage', type: 'porte', pieceId: 'chambre', cote: 3, position: 0.4, largeur: 0.8, style: 'porte_planches' },
    { id: 'f1', type: 'fenetre', pieceId: 'salle', cote: 3, position: 0.5, largeur: 0.7, style: 'volet_bois' },
    { id: 'f2', type: 'fenetre', pieceId: 'chambre', cote: 1, position: 0.5, largeur: 0.7, style: 'volet_bois' },
  ],
};
/** Moments à regarder : l'étape en cours, et la part qui en est faite. */
const MOMENTS: Readonly<Record<string, readonly [string, number]>> = {
  trace: ['piquets', 0], fondations: ['fondations', 0.6], murs_debut: ['murs_bas', 0.3], murs_bas: ['murs_bas', 0.9], murs: ['murs', 0.6], murs_finis: ['charpente', 0], charpente: ['charpente', 0.6], toit: ['toit', 0.6], portes: ['portes', 0.2], fenetres: ['fenetres', 0.5], sols: ['sols', 0.3],
};

/** Un terrain dégagé où poser des maisons, et de quoi les arrêter à une étape. */
function atelier() {
  const d = domaine();
  const p = (x: number, y: number): P => ({ x: d.o.x + x, y: d.o.y + y });
  let e = sansSouci(vider({ ...d.e, horloge: { ...d.e.horloge, heure: 13, vitesse: 0 } }));
  e = avecSim(e, { personnes: e.simulation!.personnes.map((q) => (q.statut === 'joueur' ? { ...q, ...p(42, 31), chemin: [] } : q)) });
  const poser = (brut: Brut, ou: P): void => {
    const n = numeros(e);
    const r = installerBati(e, versMurs({ id: n.id('maison'), ...ou, angle: 0, graine: 8, ...brut } as PlanMaison, numeroteur(n))!, n, null);
    if (!r.ok) throw new Error(r.raison);
    e = r.etat;
  };
  return { p, poser, lire: () => e, ecrire: (x: EtatJeu) => void (e = x) };
}
/** Les chantiers s'ouvrent, comme lorsque le temps passe. */
const ouvrirChantiers = (e: EtatJeu): EtatJeu => { const m = ouvrir(e); accorder(m); return fermer(m); };
/** Toutes les maisons en travaux de cet état, arrêtées là. */
export function arreter(e: EtatJeu, etape: string, part: number): EtatJeu {
  const rang = ETAPES_CHANTIER.findIndex((x) => x.id === etape);
  const faites = new Set<string>(ETAPES_CHANTIER.slice(0, rang).map((x) => x.id));
  const s = e.simulation!;
  const ids = s.chantiers.filter((c) => c.genre === 'maison').map((c) => c.id);
  const batis = [...(s.batis ?? []).filter((b) => !ids.includes(b.id)), ...ids.map((id) => {
    const avant = s.batis?.find((b) => b.id === id);
    const h = e.maisons.find((x) => x.id === id)!;
    return { ...(avant?.debout && { debout: avant.debout }), id, pieces: h.pieces.map((q) => q.id), ...centreDeGravite(contoursMonde(h)), reperes: reperesDe(h), postes: { ...avant?.postes, ...Object.fromEntries([...planDe(h).values()].filter((q) => faites.has(q.etape)).map((q) => [q.cle, q.quantite])) } };
  })];
  const avant = avecSim(e, { batis, chantiers: s.chantiers.map((c) => (ids.includes(c.id) ? { ...c, etape: etape as typeof c.etape, fait: 0 } : c)) });
  return avecSim(avant, { chantiers: avant.simulation!.chantiers.map((c) => {
    if (!ids.includes(c.id)) return c;
    const { total } = heuresMaison(avant, avant.maisons.find((x) => x.id === c.id)!, c).find((x) => x.etape === etape)!;
    return { ...c, total, fait: total * part };
  }) });
}

type Resultat = { ok: true; etat: EtatJeu } | { ok: false; raison: string };
const ok = (r: Resultat): EtatJeu => { if (!r.ok) throw new Error(r.raison); return r.etat; };
export function maisonsEnChantier(): MaisonsEnChantier {
  const { p, poser, lire } = atelier();
  poser(longue('bois', 'chaume'), p(28, 18));
  poser(longue('pierre', 'tuiles'), p(41, 18));
  poser(deuxPieces, p(28, 28));
  const enChantier = ouvrirChantiers(lire());
  const etats = Object.fromEntries(Object.entries(MOMENTS).map(([k, [etape, part]]) => [k, arreter(enChantier, etape, part)]));
  // Le joueur change d'avis en plein chantier : une porte double, un vitrail.
  let autre = etats['murs_bas']!;
  const { id, ouvertures } = autre.maisons[0]!.ouvertures.length === 4 ? autre.maisons[0]! : autre.maisons.find((h) => h.ouvertures.length === 4)!;
  for (const o of ouvertures) autre = ok(M.changerStyleOuverture(autre, { genre: 'ouverture', maisonId: id, ouvertureId: o.id }, o.type === 'porte' ? 'porte_double' : 'vitrail'));
  etats['modeles_changes'] = autre;
  // La première, bâtie ; on lui ajoute une pièce à droite, avec sa porte et sa fenêtre.
  let e = batiTout(enChantier);
  for (const [a, b] of [[p(36, 18), p(39.5, 18)], [p(39.5, 18), p(39.5, 23)], [p(39.5, 23), p(36, 23)]] as const) e = ok(M.poserMur(e, a, b));
  for (const [type, ou] of [['porte', p(38, 23)], ['fenetre', p(38.4, 18)]] as const) e = ok(M.poserOuvertureAuPoint(e, type, ou, 0.6));
  e = ouvrirChantiers(e);
  Object.assign(etats, { annexe_trace: arreter(e, 'piquets', 0), annexe_murs: arreter(e, 'murs', 0.6) });
  return { etats, bois: p(32, 20.5), pierre: p(45, 20.5), deux: p(32, 30), annexe: p(37, 20.5), milieu: p(38.5, 24) };
}

/** Une maison par modèle de porte et de fenêtre, à terre puis dans le mur. */
export function tousLesModeles(): Modeles {
  const { p, poser, lire } = atelier();
  const [portes, fenetres] = [Object.keys(PORTES), Object.keys(FENETRES)];
  const chez: Record<string, P> = {};
  for (let i = 0; i < Math.max(portes.length, fenetres.length); i++) {
    const [a, b] = [portes[i], fenetres[i]];
    const [x, y] = [28 + (i % 2) * 11, 12 + Math.floor(i / 2) * 10];
    poser({
      toit: 'chaume', pieces: [{ id: 'salle', contour: v([0, 0], [8, 0], [8, 4], [0, 4]), sol: 'bois', mur: i % 2 ? 'pierre' : 'bois' }],
      ouvertures: [
        ...(a ? [{ id: 'entree', type: 'porte' as const, pieceId: 'salle', cote: 2, position: 0.36, largeur: PORTES[a]!.largeur, style: a }] : []),
        ...(b ? [{ id: 'f1', type: 'fenetre' as const, pieceId: 'salle', cote: 2, position: 0.84, largeur: FENETRES[b]!.largeur, style: b }] : []),
      ],
    }, p(x, y));
    if (a) chez[a] = p(x + 5, y + 4.4);
    if (b) chez[b] = p(x + 1.6, y + 4.4);
  }
  const e = ouvrirChantiers(lire());
  return { etats: { a_terre: arreter(e, 'murs_bas', 0.9), dans_le_mur: batiTout(e) }, chez, portes, fenetres };
}
