import type { TailleCarte } from '../../carte/contrat';
import { carteDe, constructible, convertirRoutes, estEau } from '../../modele';
import { ajouterPlages, plagesDe } from '../../modele/masque';
import { sauvagesPres } from '../../modele/monde';
import type { Vec } from '../../rendu/contrat';
import type { EtatJeu, SauvageChange, TracePose } from '../contrat';
import { sceneVillage } from './scene-carte';

/** Où l'eau est étroite, d'est en ouest, avec de la terre ferme des deux côtés. */
function gue(etat: EtatJeu): { x0: number; x1: number; y: number } {
  const carte = carteDe(etat)!;
  let mieux: { x0: number; x1: number; y: number; d: number } | null = null;
  for (let y = 40; y < carte.cote - 40; y += 2) {
    for (let x = 40; x < carte.cote - 60; x++) {
      if (!estEau(carte, x + 0.5, y + 0.5) || estEau(carte, x - 0.5, y + 0.5)) continue;
      let l = 1;
      while (l < 30 && estEau(carte, x + l + 0.5, y + 0.5)) l++;
      const bon = l >= 4 && l <= 20 && [-20, -12, -6, -2].every((k) => [-8, 0, 8].every((j) => constructible(carte, x + k, y + j) && constructible(carte, x + l - k, y + j)));
      const d = Math.hypot(x - carte.depart.x, y - carte.depart.y);
      if (bon && !carte.lieux.some((q) => Math.hypot(q.x - x, q.y - y) < 30) && (!mieux || d < mieux.d)) mieux = { x0: x, x1: x + l, y, d };
    }
  }
  if (!mieux) throw new Error('Aucun gué sur cette carte : change la graine.');
  return mieux;
}

/**
 * Trois routes d'une ancienne partie, dont deux passent la rivière, à travers une clôture, une haie et un muret, converties en
 * sols, ponts et portails comme à la lecture.
 */
export function scenePonts(taille: TailleCarte, graine: number): { etat: EtatJeu; centre: Vec } {
  const nu = sceneVillage(taille, graine, 0, true);
  const carte = carteDe(nu)!;
  const { x0, x1, y } = gue(nu);
  const cases = [];
  for (let j = y - 16; j < y + 16; j++) for (let i = x0 - 24; i < x1 + 24; i++) if (constructible(carte, i, j)) cases.push({ x: i, y: j });
  const etat0: EtatJeu = { ...nu, exterieurs: [], meubles: [], maisons: [], carte: { ...nu.carte!, possede: ajouterPlages(nu.carte!.possede, plagesDe(cases, carte.cote, carte.cote)) } };
  const ligne = (id: string, type: string, trace: Vec[], modele = 0): TracePose => ({ id, type, modele, graine: 5, ferme: false, trace });
  const [g, d] = [x0 - 21, x1 + 21];
  const traces = [
    ligne('pavee', 'route_pavee', [{ x: g, y: y + 0.5 }, { x: d, y: y + 0.5 }]),
    ligne('terre', 'route_terre', [{ x: g, y: y + 8 }, { x: d, y: y + 8 }]),
    ligne('montee', 'route_gravier', [{ x: x0 - 12, y: y - 8 }, { x: x0 - 12, y: y + 8 }]),
    ligne('piquets', 'cloture_piquets', [{ x: x0 - 6, y: y - 7 }, { x: x0 - 6, y: y + 12 }]),
    ligne('haie', 'haie', [{ x: x1 + 7, y: y - 7 }, { x: x1 + 7.5, y: y + 12 }]),
    ligne('muret', 'muret_pierre', [{ x: x0 - 18, y: y + 4 }, { x: x0 - 7.5, y: y + 4 }]),
  ];
  /** D'une rive à l'autre, en suivant la route depuis son départ : la rivière n'est pas droite. */
  const passage = (de: Vec): { debut: number; fin: number } => {
    let [debut, fin] = [0, 0];
    for (let s = 0; s < d - g; s += 0.25) if (estEau(carte, de.x + s, de.y)) [debut, fin] = [debut || s - 0.5, s + 0.5];
    return { debut, fin };
  };
  const avant: EtatJeu = { ...etat0, traces: traces.map((t) => (t.id === 'pavee' || t.id === 'terre' ? { ...t, ponts: [passage(t.trace[0]!)] } : t)) };
  const b = { x0: x0 - 26, y0: y - 14, x1: x1 + 26, y1: y + 16 };
  const enleves = sauvagesPres(avant, b, 1.5).map((s): SauvageChange => ({ id: s.id }));
  const propre: EtatJeu = { ...avant, carte: { ...avant.carte!, sauvages: enleves } };
  return { etat: convertirRoutes(propre), centre: { x: (x0 + x1) / 2, y: y + 3 } };
}
