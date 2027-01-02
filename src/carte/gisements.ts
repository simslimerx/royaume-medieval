/** Gisements cachés selon le sol et la roche. Rien en plaine, en forêt ni sur les coteaux. */
import type { Alea } from '../rendu/alea';
import type { IdRessource } from '../donnees/ressources';
import { COTE_DEPART, EAUX, ROCHES, SOLS, type Carte, type Gisement, type Roche } from './contrat';
import { longueur } from './outils';

type Chances = Partial<Record<IdRessource, number>>;

/**
 * Poids de tirage par roche. Le calcaire donne le marbre et le lapis, le schiste ardoisier l'ardoise et l'émeraude,
 * le granit l'étain, l'or et les gemmes, le grès rouge le charbon, le fer et le cuivre.
 */
const PAR_ROCHE: Record<Roche, Chances> = {
  granit: { pierre: 26, fer: 14, charbon: 5, cuivre: 9, etain: 9, plomb: 4, argent: 5, or: 3.5, emeraude: 1.2, diamant: 1 },
  calcaire: { pierre: 26, charbon: 11, fer: 9, plomb: 8, marbre: 11, cuivre: 5, argent: 3, lapis_lazuli: 2.4, or: 1.2, diamant: 0.3 },
  ardoise: { pierre: 16, ardoise: 24, charbon: 11, fer: 11, cuivre: 8, plomb: 6, etain: 3, argent: 3, or: 2.2, emeraude: 1.8, diamant: 0.3 },
  gres_rouge: { pierre: 24, charbon: 18, fer: 17, cuivre: 14, plomb: 4, argent: 2, or: 1.4, lapis_lazuli: 1, diamant: 0.5 },
};
/** Toute montagne contient au moins de quoi outiller un village. */
const INDISPENSABLES: readonly IdRessource[] = ['pierre', 'fer', 'charbon', 'cuivre'];
const RARES: Chances = { or: 1, argent: 1, lapis_lazuli: 1, emeraude: 1, diamant: 1 };

/** Une surface de ce sol par gisement, en m². */
const SURFACE = { montagne: 1100, rive: 420, humide: 2600 } as const;

function tirer(alea: Alea, chances: Chances): IdRessource {
  const liste = Object.entries(chances) as [IdRessource, number][];
  let r = alea.suivant() * liste.reduce((s, [, p]) => s + p, 0);
  for (const [id, p] of liste) if ((r -= p) < 0) return id;
  return liste[0]![0];
}

export function placerGisements(alea: Alea, carte: Omit<Carte, 'lieux' | 'gisements'>): Gisement[] {
  const { cote, sols, eaux, varietes, depart } = carte;
  const gisements: Gisement[] = [];
  const listes: Record<keyof typeof SURFACE, number[]> = { montagne: [], rive: [], humide: [] };
  // Un échantillon de cases (une sur 7) suffit pour tirer au sort et mesurer les surfaces.
  const SAUT = 7;
  for (let i = 3; i < sols.length; i += SAUT) {
    const s = SOLS[sols[i]!]!;
    if (s === 'montagne' || s === 'rive' || s === 'humide') listes[s].push(i);
  }
  const auBordDeLaMer = (x: number, y: number): boolean => {
    for (let dy = -12; dy <= 12; dy += 4) {
      for (let dx = -12; dx <= 12; dx += 4) {
        const [u, v] = [x + dx, y + dy];
        if (u >= 0 && v >= 0 && u < cote && v < cote && EAUX[eaux[v * cote + u]!] === 'ocean') return true;
      }
    }
    return false;
  };
  for (const sol of ['montagne', 'rive', 'humide'] as const) {
    const liste = listes[sol];
    const surface = liste.length * SAUT;
    if (surface < 60) continue;
    const nombre = Math.max(sol === 'montagne' ? INDISPENSABLES.length + 1 : 2, Math.round(surface / SURFACE[sol]));
    for (let q = 0; q < nombre; q++) {
      for (let essai = 0; essai < 12; essai++) {
        const i = liste[Math.floor(alea.suivant() * liste.length)]!;
        const x = i % cote;
        const y = (i - x) / cote;
        let ressource: IdRessource;
        if (sol === 'montagne') ressource = q < INDISPENSABLES.length ? INDISPENSABLES[q]! : tirer(alea, PAR_ROCHE[ROCHES[varietes[i]!]!]);
        else if (sol === 'humide') ressource = 'argile';
        else ressource = q === 0 ? 'argile' : q === 1 ? 'sable' : auBordDeLaMer(x, y) ? tirer(alea, { sable: 6, argile: 2, sel: 2 }) : tirer(alea, { argile: 6, sable: 4 });
        const rare = ressource in RARES;
        const rayon = sol === 'montagne' ? (rare ? alea.entre(2, 4.5) : alea.entre(4, 11)) : alea.entre(3, 8);
        const presse = essai < 8 && gisements.some((a) => longueur(a.x - x, a.y - y) < (a.rayon + rayon) * 0.8);
        const surDepart = x > depart.x - rayon && y > depart.y - rayon && x < depart.x + COTE_DEPART + rayon && y < depart.y + COTE_DEPART + rayon;
        if (presse || surDepart) continue;
        const a = alea.suivant();
        gisements.push({ ressource, x: x + 0.5, y: y + 0.5, rayon, richesse: rare ? 0.15 + 0.6 * a * a : 0.3 + 0.7 * a });
        break;
      }
    }
  }
  return gisements;
}
