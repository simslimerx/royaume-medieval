/** Curiosités à découvrir : chacune là où le pays l'explique. */
import type { Alea } from '../rendu/alea';
import { LIEUX } from '../donnees/nature';
import { SOLS, type Carte, type Lieu, type Sol, type TailleCarte, type TypeLieu } from './contrat';
import { distanceDepart, solEn } from './lecture';
import { TOUR, angleDe, cosinus, longueur, sinus } from './outils';
import type { Pays } from './pays';

type Fond = Omit<Carte, 'lieux' | 'gisements'>;
type Place = Pick<Lieu, 'x' | 'y' | 'angle'>;

/**
 * Les dessins de src/rendu/nature regardent le bas de l'écran à l'angle 0 : l'eau d'une cascade ou d'une source y coule,
 * une grotte s'y ouvre. Un pont, lui, se traverse de gauche à droite.
 */
const versLeSud = (direction: number): number => direction - TOUR / 4;

const NOMBRE: Record<TailleCarte, readonly [number, number]> = { petite: [4, 6], moyenne: [11, 16], grande: [27, 38], immense: [80, 110] };
const ECART: Record<TailleCarte, number> = { petite: 34, moyenne: 52, grande: 72, immense: 90 };
/** Tours de table au plus, à huit curiosités l'un : un pays immense en a plus de 72 à placer. */
const TOURS: Record<TailleCarte, number> = { petite: 9, moyenne: 9, grande: 9, immense: 24 };
/** Pas de curiosité dans les tout premiers agrandissements : elle bloquerait la construction. */
const LOIN_DU_DEPART = 14;

export function placerLieux(alea: Alea, carte: Fond, pays: Pays, dEau: Uint16Array): Lieu[] {
  const { cote, taille } = carte;
  const lieux: Lieu[] = [];
  const cible = alea.entier(...NOMBRE[taille]);

  /** Sols rencontrés au centre et sur deux cercles autour d'un point. */
  const autour = (x: number, y: number, r: number): Partial<Record<Sol, number>> => {
    const vus: Partial<Record<Sol, number>> = { [solEn(carte as Carte, x, y)]: 1 };
    for (const part of [0.55, 1]) {
      for (let k = 0; k < 12; k++) {
        const s = solEn(carte as Carte, x + cosinus((k * TOUR) / 12) * r * part, y + sinus((k * TOUR) / 12) * r * part);
        vus[s] = (vus[s] ?? 0) + 1;
      }
    }
    return vus;
  };
  const eauEn = (x: number, y: number): number => dEau[Math.floor(y) * cote + Math.floor(x)]! / 3;
  /** Direction de la plus forte descente. */
  const versLeBas = (x: number, y: number): number => {
    let mieux = 0;
    let min = Infinity;
    for (let k = 0; k < 24; k++) {
      const a = (k * TOUR) / 24;
      const [u, v] = [x + cosinus(a) * 9, y + sinus(a) * 9];
      if (u < 0 || v < 0 || u >= cote || v >= cote) continue;
      const h = carte.relief[Math.floor(v) * cote + Math.floor(u)]! + (solEn(carte as Carte, u, v) === 'montagne' ? 12 : 0);
      if (h < min) {
        min = h;
        mieux = a;
      }
    }
    return mieux;
  };

  // Sites de rivière : cascades aux sauts du lit, ponts aux passages réguliers entre deux berges.
  const cascades: Place[] = [];
  const ponts: Place[] = [];
  for (const r of pays.rivieres) {
    const m = r.xs.length;
    for (let k = 6; k < m - 8; k++) {
      const x = r.xs[k]!;
      const y = r.ys[k]!;
      const courant = angleDe(r.xs[k + 5]! - r.xs[k - 5]!, r.ys[k + 5]! - r.ys[k - 5]!);
      if (r.niveaux[k]! - r.niveaux[k + 2]! > 0.03) {
        cascades.push({ x, y, angle: versLeSud(courant) });
        k += 20;
        continue;
      }
      if (k % 5 !== 0) continue;
      const [nx, ny] = [-sinus(courant), cosinus(courant)];
      const portee = r.demis[k]! + 3.5;
      if (portee > 9.5) continue;
      const berge = (s: number): boolean => {
        const sol = solEn(carte as Carte, x + nx * portee * s, y + ny * portee * s);
        return sol !== 'eau' && sol !== 'montagne';
      };
      // `angle` d'un pont : la direction dans laquelle on le traverse.
      if (berge(1) && berge(-1) && carte.eaux[Math.floor(borne(y, cote)) * cote + Math.floor(borne(x, cote))] === 1) ponts.push({ x, y, angle: angleDe(nx, ny) });
    }
  }

  const sec = (vus: Partial<Record<Sol, number>>): boolean => !vus.eau && !vus.montagne;
  const chercher: Record<TypeLieu, (x: number, y: number, r: number) => Place | null> = {
    cascade: () => null,
    vieux_pont: () => null,
    ruines: (x, y, r) => {
      const v = autour(x, y, r);
      return sec(v) && !v.humide && !v.rive && ((v.coteau ?? 0) > 8 || ((v.foret ?? 0) > 5 && (v.plaine ?? 0) > 3)) ? { x, y, angle: alea.entre(0, TOUR) } : null;
    },
    cercle_pierres: (x, y, r) => {
      const v = autour(x, y, r);
      return (v.coteau ?? 0) + (v.plaine ?? 0) === 25 && ((v.coteau ?? 0) > 12 || solsProches(carte, x, y, 16).foret) ? { x, y, angle: alea.entre(0, TOUR) } : null;
    },
    grotte: (x, y, r) => {
      // L'entrée s'ouvre au pied : la moitié de l'emprise dans la montagne, l'autre devant.
      const v = autour(x, y, r);
      if (v.eau || v.rive || (v.montagne ?? 0) < 8 || (v.montagne ?? 0) > 18) return null;
      return { x, y, angle: versLeSud(versLeBas(x, y)) };
    },
    arbre_ancien: (x, y, r) => {
      const v = autour(x, y, r);
      return sec(v) && !v.rive && !v.coteau && ((v.foret ?? 0) > 18 || ((v.plaine ?? 0) > 10 && (v.foret ?? 0) > 3)) ? { x, y, angle: alea.entre(0, TOUR) } : null;
    },
    source: (x, y, r) => {
      const v = autour(x, y, r);
      return sec(v) && (v.coteau ?? 0) + (v.foret ?? 0) > 15 && eauEn(x, y) > 22 && carte.relief[Math.floor(y) * cote + Math.floor(x)]! > 20 ? { x, y, angle: versLeSud(versLeBas(x, y)) } : null;
    },
    tour_effondree: (x, y, r) => {
      const v = autour(x, y, r);
      const p = solsProches(carte, x, y, 22);
      return sec(v) && !v.humide && !v.rive && ((v.coteau ?? 0) > 14 || ((v.plaine ?? 0) > 14 && (p.montagne || p.eau))) ? { x, y, angle: alea.entre(0, TOUR) } : null;
    },
  };

  const poser = (type: TypeLieu, p: Place): boolean => {
    const rayon = LIEUX[type].rayon;
    if (p.x < rayon + 2 || p.y < rayon + 2 || p.x > cote - rayon - 2 || p.y > cote - rayon - 2) return false;
    if (distanceDepart(carte, p.x, p.y) < rayon + LOIN_DU_DEPART) return false;
    // Une cascade et un pont de la même rivière peuvent être un peu plus proches que deux ruines.
    const ecart = ECART[taille] * (type === 'cascade' || type === 'vieux_pont' ? 0.7 : 1);
    if (lieux.some((l) => longueur(l.x - p.x, l.y - p.y) < ecart || (l.type === type && longueur(l.x - p.x, l.y - p.y) < ecart * 1.7))) return false;
    lieux.push({ id: `l:${lieux.length}`, type, modele: alea.entier(0, LIEUX[type].modeles.length - 1), x: p.x, y: p.y, angle: p.angle, rayon });
    return true;
  };

  /** Chaque type revient à son tour : un pays offre un peu de tout avant de se répéter. */
  const melange = (): TypeLieu[] => {
    const t: TypeLieu[] = ['ruines', 'cercle_pierres', 'grotte', 'arbre_ancien', 'source', 'tour_effondree'];
    for (let i = t.length - 1; i > 0; i--) {
      const j = alea.entier(0, i);
      [t[i], t[j]] = [t[j]!, t[i]!];
    }
    return ['cascade', 'vieux_pont', ...t];
  };
  for (let tour = 0; tour < TOURS[taille] && lieux.length < cible; tour++) {
    for (const type of melange()) {
      if (lieux.length >= cible) break;
      if (type === 'cascade' || type === 'vieux_pont') {
        const sites = type === 'cascade' ? cascades : ponts;
        for (let essai = 0; essai < 25 && sites.length > 0; essai++) if (poser(type, sites[alea.entier(0, sites.length - 1)]!)) break;
        continue;
      }
      for (let essai = 0; essai < 260; essai++) {
        const p = chercher[type](alea.entre(6, cote - 6), alea.entre(6, cote - 6), LIEUX[type].rayon);
        if (p && poser(type, p)) break;
      }
    }
  }
  return lieux;
}

const borne = (v: number, cote: number): number => Math.min(cote - 1, Math.max(0, v));

function solsProches(carte: Fond, x: number, y: number, d: number): Partial<Record<Sol, true>> {
  const vus: Partial<Record<Sol, true>> = {};
  for (let k = 0; k < 16; k++) {
    const i = Math.floor(borne(y + sinus((k * TOUR) / 16) * d, carte.cote)) * carte.cote + Math.floor(borne(x + cosinus((k * TOUR) / 16) * d, carte.cote));
    vus[SOLS[carte.sols[i]!]!] = true;
  }
  return vus;
}
