import type { TypeLieu } from '../../carte/contrat';
import { ficheExterieur } from '../../donnees/exterieur';
import { LIEUX, ROCHERS } from '../../donnees/nature';
import { PHRASES_SAUVAGES, boiteTerrain, estAMoi, estBuisson, lieuxDe, lieuxDecouverts, sauvageDe } from '../../modele';
import { recolteActive } from './lectures';
import type { CibleNature, EtatJeu } from '../contrat';

/** Ce que l'interface dit de la nature sauvage et des lieux à découvrir. */

const ROCHES: Readonly<Record<string, { nom: string }>> = ROCHERS;

export interface DitNature {
  titre: string;
  phrase: string;
  /** Un buisson de chez soi : le joueur peut le couper lui-même. */
  buisson: boolean;
}

/** `visite` : en Regarder, rien ne se coupe ; on dit où le faire. */
export function direNature(etat: EtatJeu, c: CibleNature, visite = false): DitNature | null {
  if (c.genre === 'lieu') {
    const l = lieuxDe(etat).find((x) => x.id === c.lieuId);
    return l ? { titre: LIEUX[l.type].nom, phrase: 'Un lieu ancien : on ne bâtit pas dessus.', buisson: false } : null;
  }
  const s = sauvageDe(etat, c.sauvageId);
  if (!s) return null;
  const titre = ficheExterieur(s.type)?.nom ?? ROCHES[s.type]?.nom ?? { arbre: 'Arbre', rocher: 'Rocher', buisson: 'Buisson' }[s.sorte];
  if (s.sorte !== 'buisson' && recolteActive(etat)) return { titre, phrase: `En Agir, tiens le doigt sur ${s.sorte === 'arbre' ? 'cet arbre' : 'ce rocher'} pour savoir quoi en faire.`, buisson: false };
  if (s.sorte !== 'buisson') return { titre, phrase: PHRASES_SAUVAGES[s.sorte], buisson: false };
  if (!estBuisson(s)) return { titre, phrase: 'Ces herbes ne gênent pas : elles disparaissent quand on bâtit dessus.', buisson: false };
  if (visite && recolteActive(etat)) return { titre, phrase: 'En Agir, tiens le doigt sur ce buisson pour le cueillir ou le couper.', buisson: false };
  if (visite && estAMoi(etat, s.x, s.y)) return { titre, phrase: 'Ce buisson gêne pour bâtir : coupe-le dans Construire, Terrain, Défricher.', buisson: false };
  return estAMoi(etat, s.x, s.y) ? { titre, phrase: 'Ce buisson gêne pour bâtir : tu peux le couper à la serpe.', buisson: true } : { titre, phrase: 'Ce buisson n’est pas sur ton terrain.', buisson: false };
}

const ARTICLES: Record<TypeLieu, string> = {
  ruines: 'des ruines', vieux_pont: 'un vieux pont', cercle_pierres: 'un cercle de pierres', grotte: 'une grotte', cascade: 'une cascade', arbre_ancien: 'un arbre ancien', source: 'une source', tour_effondree: 'une tour effondrée',
};
/** « Tu as découvert des ruines et une source. » */
export function direDecouverte(types: readonly TypeLieu[]): string {
  const noms = types.map((t) => ARTICLES[t]);
  const der = noms.pop();
  return `Tu as découvert ${noms.length ? `${noms.join(', ')} et ` : ''}${der}.`;
}

const VENTS = ['l’est', 'le sud-est', 'le sud', 'le sud-ouest', 'l’ouest', 'le nord-ouest', 'le nord', 'le nord-est'] as const;
/** « le nord-est » : de quel côté se trouve un endroit. */
export const vent = (dx: number, dy: number): string => VENTS[(Math.round((Math.atan2(dy, dx) * 4) / Math.PI) + 8) % 8]!;
/** Lieux découverts, du plus proche au plus lointain de chez soi. */
export function decouvertes(etat: EtatJeu): { id: string; nom: string; ou: string; x: number; y: number; rayon: number }[] {
  const b = boiteTerrain(etat);
  const [cx, cy] = [(b.x0 + b.x1) / 2, (b.y0 + b.y1) / 2];
  return lieuxDecouverts(etat).map((l) => {
    const [dx, dy] = [l.x - cx, l.y - cy];
    const d = Math.hypot(dx, dy);
    return { d, id: l.id, nom: LIEUX[l.type].nom, ou: estAMoi(etat, l.x, l.y) ? 'Sur ton terrain' : `À ${Math.round(d / 10) * 10} m vers ${vent(dx, dy)}`, x: l.x, y: l.y, rayon: l.rayon };
  }).sort((p, q) => p.d - q.d);
}
