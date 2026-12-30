import type { PlanMaison } from '../../modele/plan';
import type { ObjetScene, Vec } from '../../rendu/contrat';
import { rendreScene } from '../../rendu/pipeline';
import { type EtatJeu, type ExterieurPose, type MeublePose, type TracePose, VERSION_ETAT } from '../contrat';
import { envDuJeu } from '../moteur/heure';
import { sceneReference } from '../moteur/scene';

/**
 * Les dessins de l'Aide, genre « la vraie carte » : un petit morceau du jeu, peint par son rendu de référence (2D, sans carte graphique) quand
 * on ouvre le geste ; par-dessus, toujours les mêmes signes. Aucun fichier image. Les scènes, une par geste, sont dans `scenesAide.ts`.
 */

/** 100 sur 70 ; la scène est peinte trois fois plus finement. */
const [LARGE, HAUT, FIN] = [100, 70, 3];
/** Un terrain tout en herbe, assez grand pour qu'on n'en voie jamais le bord. */
const COTE = 40;
export const C = COTE / 2;

export interface Scene {
  /** Mètres montrés sur la largeur : 8 pour une porte, 18 pour deux aires de dépôt. */
  large: number;
  maisons?: PlanMaison[];
  meubles?: MeublePose[];
  exterieurs?: ExterieurPose[];
  traces?: TracePose[];
  /** Ce que l'état seul ne montre pas : un champ, des bêtes. */
  plus?: ObjetScene[];
  toitOuvert?: boolean;
  /** Dessinés par-dessus, sur 100 × 70. */
  signes: string;
}

// ───────────── Les signes ─────────────
const MAIN = 'M0 0c-1.600-1-3.600.2-3.400 2.200L-1.800 13l-3-2.500c-1.700-1.200-3.800.8-2.600 2.600L-2 21.500c1.700 2.500 4 3.800 7 3.800 5 0 8.200-3.300 8.200-8.300V10.500c0-2.600-3.700-2.700-3.900-.3-.2-2.500-3.900-2.600-4.100-.2-.2-2.200-3.200-2.500-3.700-.4L.9 1.600C.8.900.500.300 0 0z';
/** Un doigt posé là : un rond clair, et la main. `miroir` : elle vient de la gauche. */
export const doigt = (x: number, y: number, miroir = false): string => `<circle cx="${x}" cy="${y}" r="6" class="onde-d"/><path d="${MAIN}" class="main-d" transform="translate(${x + (miroir ? -1.5 : 1.5)} ${y - 1}) scale(${miroir ? -0.92 : 0.92} .92)"/>`;
export const trait = (d: string): string => `<path d="${d}" class="trait-d"/>`;
export const aVenir = (d: string): string => `<path d="${d}" class="trait-d pointille-d"/>`;
export const coins = (...l: [number, number][]): string => l.map(([x, y]) => `<circle cx="${x}" cy="${y}" r="3" class="coin-d"/>`).join('');
/** Un trait fléché ; sa pointe est dans l'axe de son dernier morceau. */
export function fleche(x0: number, y0: number, x1: number, y1: number): string {
  const a = Math.atan2(y1 - y0, x1 - x0);
  const p = (d: number, b: number): string => `${(x1 - Math.cos(a + b) * d).toFixed(1)} ${(y1 - Math.sin(a + b) * d).toFixed(1)}`;
  return `<path d="M${x0} ${y0}L${x1} ${y1}M${p(7, 0.6)}L${x1} ${y1}L${p(7, -0.6)}" class="trait-d"/>`;
}
/** Un petit panneau de parchemin ; la ligne choisie est en rouge. */
export const menu = (x: number, y: number, l = 32): string => `<rect x="${x}" y="${y}" width="${l}" height="42" rx="4" class="papier-d"/><path d="M${x + 2} ${y + 14}h${l - 4}v13h-${l - 4}z" class="choix-d"/><path d="M${x + 6} ${y + 8}h${l - 12}M${x + 6} ${y + 34}h${l - 18}" class="ligne-d"/><path d="M${x + 6} ${y + 20.5}h${l - 12}" class="ligne-d claire-d"/>`;
export const compteur = (x: number, y: number, nombre: number): string => `<rect x="${x}" y="${y}" width="58" height="19" rx="4" class="papier-d"/><path d="M${x + 41} ${y + 1.5}h12.500a3 3 0 0 1 3 3v10a3 3 0 0 1-3 3h-12.500z" class="choix-d"/><path d="M${x + 17} ${y}v19M${x + 41} ${y}v19" class="bord-d"/><path d="M${x + 5.5} ${y + 9.5}h6" class="ligne-d encre-d"/><path d="M${x + 46} ${y + 9.5}h7M${x + 49.5} ${y + 6}v7" class="ligne-d claire-d"/><text x="${x + 29}" y="${y + 13.8}" class="nombre-d">${nombre}</text>`;

/** Un petit disque de parchemin, avec une icône du jeu. */
export const pastille = (x: number, y: number, trace: string, k = 1): string => `<circle cx="${x}" cy="${y}" r="${11 * k}" class="papier-d"/><path d="${trace}" class="icone-d" transform="translate(${x - 8 * k} ${y - 8 * k}) scale(${k * 0.667})"/>`;
/** Un panneau de parchemin vide, à remplir. */
export const panneau = (x: number, y: number, l: number, h: number, dedans = ''): string => `<rect x="${x}" y="${y}" width="${l}" height="${h}" rx="4" class="papier-d"/>${dedans}`;
export const icone = (x: number, y: number, trace: string, k = 0.6, classe = ''): string => `<path d="${trace}" class="icone-d ${classe}" transform="translate(${x - 12 * k} ${y - 12 * k}) scale(${k})"/>`;
/** Une jauge : `part` de 0 à 1. */
export const jauge = (x: number, y: number, l: number, part: number, teinte = '#6d8f3c'): string => `<path d="M${x} ${y}h${l}" stroke="#cdb385" class="jauge-d"/><path d="M${x} ${y}h${(l * part).toFixed(1)}" stroke="${teinte}" class="jauge-d"/>`;
/** Une surface à prendre : pointillés, et un voile clair. */
export const surface = (x: number, y: number, l: number, h: number): string => `<rect x="${x}" y="${y}" width="${l}" height="${h}" class="surface-d"/>`;

// ───────────── De quoi bâtir une scène ─────────────
export const ext = (type: string, x: number, y: number, o: Partial<ExterieurPose> = {}): ExterieurPose => ({ id: `${type}-${x}-${y}`, type, modele: 0, graine: 12, x: C + x, y: C + y, angle: 0, ...o });
export const v = (...l: [number, number][]): Vec[] => l.map(([x, y]) => ({ x, y }));
/** Une chaumière d'une pièce, son milieu en (x, y). */
export const chaumiere = (x: number, y: number, l = 6, p = 4.4): PlanMaison => ({
  id: 'maison', x: C + x - l / 2, y: C + y - p / 2, angle: 0, toit: 'chaume', graine: 12,
  pieces: [{ id: 'salle', contour: v([0, 0], [l, 0], [l, p], [0, p]), sol: 'bois', mur: 'bois' }],
  ouvertures: [{ id: 'porte', type: 'porte', pieceId: 'salle', cote: 2, position: 0.5, largeur: 1 }, { id: 'f', type: 'fenetre', pieceId: 'salle', cote: 0, position: 0.3, largeur: 0.9 }],
});
export const meuble = (type: string, x: number, y: number, angle = 0): MeublePose => ({ id: `${type}-${x}`, type, modele: 0, graine: 3, maisonId: 'maison', x, y, angle });
export const DEDANS = [meuble('lit_bois', 1, 1.2), meuble('table_bois', 3.6, 2.2), meuble('chaise', 3.1, 1.5, Math.PI), meuble('coffre', 5.3, 0.6), meuble('chaise', 4.1, 3, 0)];
export const cases = (x: number, y: number, l: number, h: number): Vec[] => Array.from({ length: l * h }, (_, i) => ({ x: C + x + (i % l), y: C + y + Math.floor(i / l) }));

/** Peint la scène : quelques dizaines de millisecondes, à faire quand le geste s'ouvre. */
export function peindreScene(canevas: HTMLCanvasElement, s: Scene): void {
  [canevas.width, canevas.height] = [LARGE * FIN, HAUT * FIN];
  const etat: EtatJeu = { version: VERSION_ETAT, terrain: { largeur: COTE, hauteur: COTE, graine: 2 }, maisons: s.maisons ?? [], meubles: s.meubles ?? [], exterieurs: s.exterieurs ?? [], traces: s.traces ?? [], horloge: { heure: 11, vitesse: 0 } };
  const echelle = (LARGE * FIN) / s.large;
  const objets = [...sceneReference(etat, () => (s.toitOuvert ? 0 : 1)), ...(s.plus ?? [])];
  rendreScene(canevas.getContext('2d')!, objets, envDuJeu(11, { pxParM: echelle }), { cx: C, cy: C, echelle, px: 0, py: 0, largeur: canevas.width, hauteur: canevas.height });
}
/** Déjà peints : un geste rouvert, ou retrouvé par la recherche, ne se repeint pas. */
const peints = new Map<string, HTMLCanvasElement>();
/** Le dessin d'un geste, prêt à poser. Le texte s'affiche d'abord ; la scène se peint juste après, et en attendant on voit l'herbe et les signes. */
export function dessinDuGeste(titre: string, scene: () => Scene): HTMLElement {
  const e = document.createElement('div');
  e.className = 'dessin-aide';
  const s = scene();
  e.innerHTML = `<svg viewBox="0 0 ${LARGE} ${HAUT}" aria-hidden="true">${s.signes}</svg>`;
  const deja = peints.get(titre);
  if (deja) {
    // Le même geste peut être montré deux fois : dans son sujet, et dans une recherche gardée.
    const copie = document.createElement('canvas');
    [copie.width, copie.height] = [deja.width, deja.height];
    copie.getContext('2d')!.drawImage(deja, 0, 0);
    e.prepend(copie);
    return e;
  }
  const peindre = (): void => {
    const canevas = document.createElement('canvas');
    try {
      peindreScene(canevas, s);
    } catch (faute) {
      // Un dessin manqué ne coûte que son image : le texte dit tout.
      return console.error('Dessin de l’Aide', titre, faute);
    }
    peints.set(titre, canevas);
    e.prepend(canevas);
  };
  requestAnimationFrame(() => setTimeout(peindre));
  return e;
}
