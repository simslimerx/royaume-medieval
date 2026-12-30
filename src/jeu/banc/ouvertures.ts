import type { EtatJeu } from '../contrat';
import * as M from '../../modele';
import { contoursMonde, numeros } from '../../modele/etat';
import { centreDeGravite, versMonde } from '../../modele/geometrie';
import { numeroteur } from '../../modele/murs';
import { type PlanMaison, placerOuvertures } from '../../modele/plan';
import { versMurs } from '../../modele/pont';
import { installerBati } from '../../modele/retouches';
import { heuresMaison, planDe, reperesDe } from '../../simulation/chantiers';
import { ETAPES_CHANTIER } from '../../simulation/donnees/chantiers';
import { fermer, ouvrir } from '../../simulation/monde';
import { accorder } from '../../simulation/temps';
import { domaine, sansSouci, vider } from './entrepots';
import { type P, avecSim, batiTout } from './ferme';

/**
 * Trois maisons en chantier côte à côte, arrêtées à l'étape voulue, pour regarder où seront leurs portes et leurs fenêtres (`tests/`, `scripts/essai-jeu.mjs`).
 * Le jeu ne s'en sert pas : ce fichier n'est pas dans la page.
 */
export interface MaisonsEnChantier { etats: Record<string, EtatJeu>; bois: P; pierre: P; deux: P; annexe: P; milieu: P }
/** Une ouverture encore à poser : son milieu, le dehors, et le sens du mur, dans le monde. */
export interface AOuvrir { maison: string; type: 'porte' | 'fenetre'; dedans: boolean; x: number; y: number; dehors: P; long: P }
export const aOuvrir = (h: PlanMaison): AOuvrir[] => placerOuvertures(h).map((o) => {
  const { a, b, normale, type } = o.segment;
  const l = Math.hypot(b.x - a.x, b.y - a.y);
  // Les maisons de ces essais ne sont pas tournées.
  return { maison: h.id, type: o.ouverture.type, dedans: type !== 'exterieur', ...versMonde(h, o.centre), dehors: normale, long: { x: (b.x - a.x) / l, y: (b.y - a.y) / l } };
});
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

export function maisonsEnChantier(): MaisonsEnChantier {
  const d = domaine();
  const p = (x: number, y: number): P => ({ x: d.o.x + x, y: d.o.y + y });
  let e = sansSouci(vider({ ...d.e, horloge: { ...d.e.horloge, heure: 13, vitesse: 0 } }));
  e = avecSim(e, { personnes: e.simulation!.personnes.map((q) => (q.statut === 'joueur' ? { ...q, ...p(42, 31), chemin: [] } : q)) });
  const poser = (brut: Brut, ou: P): void => {
    const n = numeros(e);
    const id = n.id('maison');
    const r = installerBati(e, versMurs({ id, ...ou, angle: 0, graine: 8, ...brut } as PlanMaison, numeroteur(n))!, n, null);
    if (!r.ok) throw new Error(r.raison);
    e = r.etat;
  };
  poser(longue('bois', 'chaume'), p(28, 18));
  poser(longue('pierre', 'tuiles'), p(41, 18));
  poser(deuxPieces, p(28, 28));
  const m = ouvrir(e);
  accorder(m);
  e = fermer(m);
  const enChantier = e;
  const arreter = (etape: string, part: number): EtatJeu => {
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
  };
  const etats = Object.fromEntries(Object.entries(MOMENTS).map(([k, [etape, part]]) => [k, arreter(etape, part)]));
  // La première, bâtie ; on lui ajoute une pièce à droite, avec sa porte et sa fenêtre.
  e = batiTout(enChantier);
  for (const [a, b] of [[p(36, 18), p(39.5, 18)], [p(39.5, 18), p(39.5, 23)], [p(39.5, 23), p(36, 23)]] as const) { const r = M.poserMur(e, a, b); if (!r.ok) throw new Error(r.raison); e = r.etat; }
  for (const [type, ou] of [['porte', p(38, 23)], ['fenetre', p(39.5, 20.5)]] as const) { const r = M.poserOuvertureAuPoint(e, type, ou, 0.6); if (!r.ok) throw new Error(r.raison); e = r.etat; }
  const m2 = ouvrir(e);
  accorder(m2);
  e = fermer(m2);
  Object.assign(etats, { annexe_trace: arreter('piquets', 0), annexe_murs: arreter('murs', 0.6) });
  return { etats, bois: p(32, 20.5), pierre: p(45, 20.5), deux: p(32, 30), annexe: p(37, 20.5), milieu: p(38.5, 24) };
}
