/** Mesures partagées par les tests de la carte. */
import { distanceDepart, sauvagesDuBloc, type Carte, type Sauvage, type TailleCarte, COTE_BLOC_SAUVAGES, SOLS } from '../../src/carte';

import { EXTERIEUR } from '../../src/donnees/exterieur';
import { ROCHERS } from '../../src/donnees/nature';

export const TAILLES: readonly TailleCarte[] = ['petite', 'moyenne', 'grande', 'immense'];
export const S = (nom: (typeof SOLS)[number]): number => SOLS.indexOf(nom);

export function sauvagesAutour(carte: Carte, x0: number, y0: number, x1: number, y1: number): Sauvage[] {
  const B = COTE_BLOC_SAUVAGES;
  const liste: Sauvage[] = [];
  for (let by = Math.max(0, Math.floor(y0 / B)); by * B < Math.min(y1, carte.cote); by++) {
    for (let bx = Math.max(0, Math.floor(x0 / B)); bx * B < Math.min(x1, carte.cote); bx++) liste.push(...sauvagesDuBloc(carte, bx, by));
  }
  return liste;
}

/** Ce que le joueur trouve à moins de 60 m de son terrain. */
export function abords(carte: Carte) {
  const { x, y } = carte.depart;
  const pres = sauvagesAutour(carte, x - 60, y - 60, x + 100, y + 100).filter((s) => distanceDepart(carte, s.x, s.y) < 60);
  const occupe = new Set(pres.map((s) => Math.floor(s.y) * carte.cote + Math.floor(s.x)));
  const r = { foret: 0, montagne: 0, plaineLibre: 0, arbres: pres.filter((s) => s.sorte === 'arbre').length, rochers: pres.filter((s) => s.sorte === 'rocher').length };
  for (let j = Math.max(0, y - 60); j < Math.min(carte.cote, y + 100); j++) {
    for (let i = Math.max(0, x - 60); i < Math.min(carte.cote, x + 100); i++) {
      const d = distanceDepart(carte, i + 0.5, j + 0.5);
      if (d === 0 || d >= 60) continue;
      const s = carte.sols[j * carte.cote + i];
      if (s === S('foret')) r.foret++;
      else if (s === S('montagne')) r.montagne++;
      else if (s === S('plaine') && !occupe.has(j * carte.cote + i)) r.plaineLibre++;
    }
  }
  return r;
}

export type Point = { x: number; y: number };
/** Les segments [a, b] et [c, d] se coupent-ils franchement ? */
export function seCoupent(a: Point, b: Point, c: Point, d: Point): boolean {
  const cote = (p: Point, q: Point, r: Point): number => (q.x - p.x) * (r.y - p.y) - (q.y - p.y) * (r.x - p.x);
  return cote(a, b, c) * cote(a, b, d) < 0 && cote(c, d, a) * cote(c, d, b) < 0;
}

/** Rayon à l'échelle 1 et nombre de modèles d'un sauvage. */
export const fiche = (s: Sauvage): { rayon: number; modeles: number } => {
  if (s.type in ROCHERS) {
    const f = ROCHERS[s.type as keyof typeof ROCHERS];
    return { rayon: f.modeles[s.modele]!.rayon, modeles: f.modeles.length };
  }
  const f = EXTERIEUR[s.type as keyof typeof EXTERIEUR];
  if (f?.mode !== 'pose') throw new Error(`type inconnu : ${s.type}`);
  return { rayon: f.rayon, modeles: f.modeles.length };
};
export const rayonDe = (s: Sauvage): number => fiche(s).rayon * s.echelle;
