import type { MobilierPose, TexteLibre } from '../../donnees/mobilier';
import type { ObjetScene } from '../contrat';
import { type Epargne, type OptionsNeige, enneiger } from '../exterieur/neige';
import { etatDe } from '../exterieur/saisons';
import { type Boite, ovale, rectangle } from '../formes';

/** Ce que l'hiver fait à chaque objet du mobilier : la matière est dans `exterieur/neige.ts`, ici seulement les exceptions. */

/** Part de neige retenue, quand elle n'est pas entière : fers, fils, tissus tendus, objets à l'abri d'un mur. */
const FORCE: Record<string, number> = {
  enseigne: 0.7, lanterne_murale: 0.6, fanions: 0.5, banderole: 0.45, guirlande_lanternes: 0.5, grille_fer: 0.85,
  brasero: 0.7, torche_jardin: 0.8, statue: 0.85, petite_serre: 0.6, grande_serre: 0.55,
};
/** Sous verre : l'intérieur reste vert, seule la verrière se couvre. */
const SOUS_VERRE: ReadonlySet<string> = new Set(['petite_serre', 'grande_serre']);

/** Leur dessin porte déjà sa neige, branche par branche. */
const NEIGE_PROPRE: ReadonlySet<string> = new Set(['hutte_branches', 'babillard', 'fumoir', 'meule_charbon', 'meule_briques', 'bas_fourneau', 'four_fondeur', 'puits_fortune', 'parc_minerai', 'appentis_charbon', 'aire_depot', 'aire_couverte', 'depot_bois', 'depot_pierre', 'depot_marbre']);

/** Bassins et trous, dans le repère de l'objet. `part` : neige qui s'y tient une fois l'eau prise. */
function eaux(type: string, modele: number, fiche: MobilierPose): Epargne[] {
  const { rayon: R, l, h } = fiche;
  if (type === 'fontaine') return [{ forme: ovale(0, 0, R * 0.79, R * 0.79, 1, 0), part: 0.62 }];
  if (type === 'abreuvoir') return [{ forme: rectangle(0, 0, l - 0.24, h * (modele === 2 ? 0.48 : 0.62)), part: 0.55 }];
  if (type === 'puits') return [{ forme: modele === 2 ? rectangle(0, 0, (R - 0.27) * 2, (R - 0.27) * 2) : ovale(0, 0, R * 0.59, R * 0.59, 1, 0), part: 0 }];
  return [];
}

export function mobilierSousLaNeige(type: string, objets: ObjetScene[], fiche: MobilierPose, modele: number, graine: number, surface?: TexteLibre, texte?: string): ObjetScene[] {
  if (NEIGE_PROPRE.has(type)) return objets;
  const r = Math.max(fiche.rayon, Math.hypot(fiche.l, fiche.h) / 2) + 0.45 + (fiche.portee ?? 0);
  const boite: Boite = { x0: -r, y0: -r, x1: r, y1: r };
  const creux = eaux(type, modele, fiche);
  // On déblaie ce que le joueur a écrit : un panneau doit se lire toute l'année.
  const ecrit: Epargne[] = surface ? [{ forme: rectangle(surface.ancre.x, surface.ancre.y, surface.largeur * 1.04, surface.hauteur * 1.1, surface.angle ?? 0), part: texte ? 0.12 : 0.5 }] : [];
  return objets.map((o) => {
    const dessus = o.couche === 'exterieurHaut';
    const options: OptionsNeige = { boite, graine, force: SOUS_VERRE.has(type) && !dessus ? 0 : (FORCE[type] ?? 1) };
    if (SOUS_VERRE.has(type) && dessus) Object.assign(options, { givre: 0.24, trace: 0.3 });
    if (creux.length || ecrit.length) {
      options.epargne = (env) => {
        const gel = etatDe(env)?.gel ?? 0;
        return [...(dessus ? [] : creux.map((c) => ({ ...c, part: c.part * gel }))), ...ecrit];
      };
    }
    return enneiger(o, options);
  });
}

export function traceSousLaNeige(type: string, objets: ObjetScene[], b: Boite, largeur: number): ObjetScene[] {
  const m = largeur + 0.6;
  return objets.map((o) => enneiger(o, { boite: { x0: b.x0 - m, y0: b.y0 - m, x1: b.x1 + m, y1: b.y1 + m }, graine: 1, force: FORCE[type] ?? 1 }));
}
