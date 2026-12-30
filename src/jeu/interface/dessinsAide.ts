import type { PlanMaison } from '../../modele/plan';
import type { ObjetScene, Vec } from '../../rendu/contrat';
import { creerChamp } from '../../rendu/chantiers';
import { creerVolaille } from '../../rendu/elevage/volailles';
import { rendreScene } from '../../rendu/pipeline';
import { type EtatJeu, type ExterieurPose, type MeublePose, type TracePose, VERSION_ETAT } from '../contrat';
import { envDuJeu } from '../moteur/heure';
import { sceneReference } from '../moteur/scene';

/**
 * Les dessins de l'Aide, genre « la vraie carte » : un petit morceau du jeu, peint par son rendu de référence (2D, sans carte graphique) quand
 * on ouvre le geste ; par-dessus, toujours les mêmes signes. Aucun fichier image. PROPOSITION : dix gestes, pas encore branchés dans `aide.ts`.
 */

/** 100 sur 70 ; la scène est peinte trois fois plus finement. */
const [LARGE, HAUT, FIN] = [100, 70, 3];
/** Un terrain tout en herbe, assez grand pour qu'on n'en voie jamais le bord. */
const COTE = 40;
const C = COTE / 2;

interface Scene {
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
const doigt = (x: number, y: number, miroir = false): string => `<circle cx="${x}" cy="${y}" r="6" class="onde-d"/><path d="${MAIN}" class="main-d" transform="translate(${x + (miroir ? -1.5 : 1.5)} ${y - 1}) scale(${miroir ? -0.92 : 0.92} .92)"/>`;
const trait = (d: string): string => `<path d="${d}" class="trait-d"/>`;
const aVenir = (d: string): string => `<path d="${d}" class="trait-d pointille-d"/>`;
const coins = (...l: [number, number][]): string => l.map(([x, y]) => `<circle cx="${x}" cy="${y}" r="3" class="coin-d"/>`).join('');
/** Un trait fléché ; sa pointe est dans l'axe de son dernier morceau. */
function fleche(x0: number, y0: number, x1: number, y1: number): string {
  const a = Math.atan2(y1 - y0, x1 - x0);
  const p = (d: number, b: number): string => `${(x1 - Math.cos(a + b) * d).toFixed(1)} ${(y1 - Math.sin(a + b) * d).toFixed(1)}`;
  return `<path d="M${x0} ${y0}L${x1} ${y1}M${p(7, 0.6)}L${x1} ${y1}L${p(7, -0.6)}" class="trait-d"/>`;
}
/** Un petit panneau de parchemin ; la ligne choisie est en rouge. */
const menu = (x: number, y: number, l = 32): string => `<rect x="${x}" y="${y}" width="${l}" height="42" rx="4" class="papier-d"/><path d="M${x + 2} ${y + 14}h${l - 4}v13h-${l - 4}z" class="choix-d"/><path d="M${x + 6} ${y + 8}h${l - 12}M${x + 6} ${y + 34}h${l - 18}" class="ligne-d"/><path d="M${x + 6} ${y + 20.5}h${l - 12}" class="ligne-d claire-d"/>`;
const compteur = (x: number, y: number, nombre: number): string => `<rect x="${x}" y="${y}" width="58" height="19" rx="4" class="papier-d"/><path d="M${x + 41} ${y + 1.5}h12.500a3 3 0 0 1 3 3v10a3 3 0 0 1-3 3h-12.500z" class="choix-d"/><path d="M${x + 17} ${y}v19M${x + 41} ${y}v19" class="bord-d"/><path d="M${x + 5.5} ${y + 9.5}h6" class="ligne-d encre-d"/><path d="M${x + 46} ${y + 9.5}h7M${x + 49.5} ${y + 6}v7" class="ligne-d claire-d"/><text x="${x + 29}" y="${y + 13.8}" class="nombre-d">${nombre}</text>`;

// ───────────── De quoi bâtir une scène ─────────────
const ext = (type: string, x: number, y: number, o: Partial<ExterieurPose> = {}): ExterieurPose => ({ id: `${type}-${x}-${y}`, type, modele: 0, graine: 12, x: C + x, y: C + y, angle: 0, ...o });
const v = (...l: [number, number][]): Vec[] => l.map(([x, y]) => ({ x, y }));
/** Une chaumière d'une pièce, son milieu en (x, y). */
const chaumiere = (x: number, y: number, l = 6, p = 4.4): PlanMaison => ({
  id: 'maison', x: C + x - l / 2, y: C + y - p / 2, angle: 0, toit: 'chaume', graine: 12,
  pieces: [{ id: 'salle', contour: v([0, 0], [l, 0], [l, p], [0, p]), sol: 'bois', mur: 'bois' }],
  ouvertures: [{ id: 'porte', type: 'porte', pieceId: 'salle', cote: 2, position: 0.5, largeur: 1 }, { id: 'f', type: 'fenetre', pieceId: 'salle', cote: 0, position: 0.3, largeur: 0.9 }],
});
const meuble = (type: string, x: number, y: number, angle = 0): MeublePose => ({ id: `${type}-${x}`, type, modele: 0, graine: 3, maisonId: 'maison', x, y, angle });
const DEDANS = [meuble('lit_bois', 1, 1.2), meuble('table_bois', 3.6, 2.2), meuble('chaise', 3.1, 1.5, Math.PI), meuble('coffre', 5.3, 0.6), meuble('chaise', 4.1, 3, 0)];
const cases = (x: number, y: number, l: number, h: number): Vec[] => Array.from({ length: l * h }, (_, i) => ({ x: C + x + (i % l), y: C + y + Math.floor(i / l) }));

/** Par titre de geste. */
export const DESSINS: Readonly<Record<string, Scene>> = {
  'Tracer des murs': { large: 11, exterieurs: [ext('chene', -5, -2.9, { echelle: 0.7 }), ext('buisson', -0.4, 1.6)], signes: `${trait('M22 60V14H72')}${aVenir('M72 14V44')}${coins([22, 60], [22, 14], [72, 14])}${doigt(72, 42)}` },
  'Tirer un mur ou un coin': { large: 11, maisons: [chaumiere(-1, -0.4, 6, 4.4)], meubles: DEDANS, toitOuvert: true, signes: `${trait('M13.600 11.400H68.200V51.400H13.600z')}${fleche(76, 31, 94, 31)}${coins([13.6, 11.4], [68.2, 11.4], [13.6, 51.4], [68.2, 51.4])}${doigt(68.2, 31)}` },
  'Visiter une maison': { large: 9.5, maisons: [chaumiere(0, 0, 7, 4.6)], meubles: DEDANS, toitOuvert: true, signes: doigt(56, 34) },
  Zoomer: { large: 13, maisons: [chaumiere(0, -0.2, 6, 4.4)], signes: `${fleche(28, 30, 8, 30)}${fleche(72, 30, 92, 30)}${doigt(37, 30, true)}${doigt(63, 30)}` },
  'Agir : tenir le doigt': { large: 8, exterieurs: [ext('chene', -1.7, -0.2)], signes: `${menu(64, 8)}${doigt(30, 33)}` },
  'Cultiver un champ': { large: 10, plus: creerChamp(cases(-4, -3, 8, 5), { culture: 'legumes', phase: 'pousse', croissance: 0.8 }, 4), signes: doigt(52, 36) },
  'Élever des poules': {
    large: 6,
    traces: [{ id: 'clos', type: 'cloture_piquets', modele: 0, graine: 4, ferme: true, trace: [[-2.6, -1.7], [5, -1.7], [5, 4], [-2.6, 4]].map(([x, y]) => ({ x: C + x!, y: C + y! })) }],
    plus: ([[-1.8, -0.7, 0.4], [-1.5, 1.2, 5.6], [0.1, -0.9, 2.6], [1.9, -0.8, 3.6], [-0.4, 1.5, 3.4], [2.3, 1.1, 2.2]] as const).map(([x, y, a], i) => creerVolaille('poule', C + x, C + y, a, { graine: i + 1, pose: { broute: i % 2 } })),
    signes: doigt(56, 32),
  },
  'Un entrepôt': { large: 5, exterieurs: [ext('bucher', 0, -0.7)], signes: `${compteur(21, 44, 20)}${doigt(70, 53)}` },
  'Écarter une alerte': { large: 12, maisons: [chaumiere(-2.4, 1.4, 5, 3.6)], signes: `<rect x="6" y="10" width="62" height="25" rx="4" class="papier-d fantome-d"/><g transform="rotate(3 62 22)"><rect x="28" y="10" width="62" height="25" rx="4" class="papier-d"/><path d="M38 15.500l6 11.500h-12z" class="alerte-d"/><path d="M50 19h32M50 26.500h20" class="ligne-d encre-d"/></g>${fleche(18, 48, 46, 48)}${doigt(62, 31)}` },
  'Améliorer une aire de dépôt': { large: 15.5, exterieurs: [ext('aire_depot', -3.7, 1.9), ext('aire_couverte', 3.8, -2.4)], signes: `${fleche(24, 27, 44, 17)}${doigt(27, 47)}` },
};

const cadre = (signes: string): string => `<svg viewBox="0 0 ${LARGE} ${HAUT}" aria-hidden="true">${signes}</svg>`;
/** Peint la scène : quelques dizaines de millisecondes, à faire quand le geste s'ouvre. */
export function peindreScene(canevas: HTMLCanvasElement, s: Scene): void {
  [canevas.width, canevas.height] = [LARGE * FIN, HAUT * FIN];
  const etat: EtatJeu = { version: VERSION_ETAT, terrain: { largeur: COTE, hauteur: COTE, graine: 2 }, maisons: s.maisons ?? [], meubles: s.meubles ?? [], exterieurs: s.exterieurs ?? [], traces: s.traces ?? [], horloge: { heure: 11, vitesse: 0 } };
  const echelle = (LARGE * FIN) / s.large;
  const objets = [...sceneReference(etat, () => (s.toitOuvert ? 0 : 1)), ...(s.plus ?? [])];
  rendreScene(canevas.getContext('2d')!, objets, envDuJeu(11, { pxParM: echelle }), { cx: C, cy: C, echelle, px: 0, py: 0, largeur: canevas.width, hauteur: canevas.height });
}
/** Le dessin d'un geste, ou null s'il n'a pas encore le sien. */
export function dessinDuGeste(titre: string): HTMLElement | null {
  const s = DESSINS[titre];
  if (!s) return null;
  const e = document.createElement('div');
  e.className = 'dessin-aide';
  const canevas = document.createElement('canvas');
  e.innerHTML = cadre(s.signes);
  e.prepend(canevas);
  peindreScene(canevas, s);
  return e;
}
/** À joindre à la feuille de l'Aide le jour où ces dessins sont acceptés. */
export const STYLE_DESSINS = `
.dessin-aide { position: relative; width: 92px; aspect-ratio: 100 / 70; border-radius: 8px; overflow: hidden; box-shadow: 0 0 0 1px #2a1a16; }
.dessin-aide > * { position: absolute; inset: 0; display: block; width: 100%; height: 100%; }
.dessin-aide canvas { filter: brightness(1.12) saturate(0.92); }
:root[data-moment='nuit'] .dessin-aide { filter: brightness(0.78); }
.main-d { fill: #fdf6e3; stroke: #2a1a16; stroke-width: 1.9; stroke-linejoin: round; }
.onde-d { fill: rgb(255 246 222 / 0.25); stroke: #fff6de; stroke-width: 1.9; }
.trait-d { fill: none; stroke: #fff6de; stroke-width: 3; stroke-linecap: round; stroke-linejoin: round; filter: drop-shadow(0 0 0.8px #2a1a16) drop-shadow(0 0 0.8px #2a1a16); }
.pointille-d { stroke-dasharray: 0.1 6; stroke-width: 3.4; }
.coin-d { fill: #a5301f; stroke: #fff6de; stroke-width: 1.4; }
.papier-d { fill: #f8eed3; stroke: #2a1a16; stroke-width: 1.4; }
.fantome-d { opacity: 0.4; }
.choix-d { fill: #963a26; }
.bord-d { fill: none; stroke: #2a1a16; stroke-width: 1; }
.ligne-d { fill: none; stroke: #8b6d50; stroke-width: 2.4; stroke-linecap: round; }
.encre-d { stroke: #5b3d2f; }
.claire-d { stroke: #fff6de; }
.alerte-d { fill: #a5301f; stroke: #a5301f; stroke-width: 1.5; stroke-linejoin: round; }
.nombre-d { font: 700 12px system-ui, sans-serif; text-anchor: middle; fill: #2a1a16; }
`;
