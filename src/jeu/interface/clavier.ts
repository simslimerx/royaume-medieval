import type { NomOutil } from './outils/types';

/**
 * Tous les raccourcis, en données : cette table alimente l'écoute du clavier, les pastilles des boutons et le panneau
 * des touches. Un raccourci appelle la même commande (`commandes.ts`) que le bouton. Aucun élément de page ici.
 */

/** `code` : position sur le clavier (la même main sur AZERTY et QWERTY). `cle` : ce que la touche écrit. */
export interface Touche {
  code?: string;
  cle?: string;
  /** Ctrl, ou Cmd sur Mac. */
  ctrl?: boolean;
  maj?: boolean;
  alt?: boolean;
}

export type Groupe = 'Outils' | 'Carte' | 'La chose choisie ou en main' | 'Bâtir' | 'Terrain' | 'Temps et aides';

export interface Raccourci {
  commande: string;
  libelle: string;
  /** Autre libellé, dans une partie sur la carte. */
  libelleCarte?: string;
  groupe: Groupe;
  /** Outil où il agit ; absent : partout. */
  outil?: NomOutil;
  touches: readonly Touche[];
  /** Seulement dans une partie sur la carte. */
  carte?: true;
  /** Se répète tant que la touche est tenue. */
  repete?: boolean;
  /** Agit tant que la touche est tenue : la commande reçoit l'appui, puis le relâchement. */
  tenu?: boolean;
  /** Pas dans le panneau : une variante d'une ligne déjà montrée. */
  discret?: boolean;
  /** Ce que montre le panneau, si la touche seule ne le dit pas. */
  affiche?: string;
}

const c = (code: string, plus: Touche = {}): Touche => ({ code, ...plus });
const l = (cle: string, plus: Touche = {}): Touche => ({ cle, ...plus });
const fleche = (sens: string): Raccourci[] => [
  { commande: `decaler.${sens}`, libelle: 'Déplacer finement', groupe: 'La chose choisie ou en main', touches: [c(`Arrow${sens}`, { alt: true })], repete: true, discret: sens !== 'Up', affiche: 'Alt + flèches' },
  { commande: `decalerFin.${sens}`, libelle: 'Déplacer très finement', groupe: 'La chose choisie ou en main', touches: [c(`Arrow${sens}`, { alt: true, maj: true })], repete: true, discret: sens !== 'Up', affiche: 'Alt + Maj + flèches' },
];

export const RACCOURCIS: readonly Raccourci[] = [
  { commande: 'outil.regarder', libelle: 'Regarder', groupe: 'Outils', touches: [c('Digit1'), c('Numpad1')] },
  { commande: 'outil.agir', libelle: 'Agir : commander son personnage', groupe: 'Outils', touches: [c('Digit9'), c('Numpad9')], carte: true },
  { commande: 'construire', libelle: 'Construire', groupe: 'Outils', touches: [c('Digit2'), c('Numpad2')] },
  { commande: 'onglet.batir', libelle: 'Construire : Maison', groupe: 'Outils', touches: [c('Digit3'), c('Numpad3')] },
  { commande: 'onglet.meubler', libelle: 'Construire : les meubles, une section après l’autre', groupe: 'Outils', touches: [c('Digit4'), c('Numpad4')] },
  { commande: 'onglet.jardin', libelle: 'Construire : le dehors, une section après l’autre', groupe: 'Outils', touches: [c('Digit5'), c('Numpad5')] },
  { commande: 'onglet.terrain', libelle: 'Construire : Terrain, puis Zones', groupe: 'Outils', touches: [c('Digit6'), c('Numpad6')], carte: true },
  { commande: 'royaume', libelle: 'Royaume : réserves, travaux, habitants', groupe: 'Outils', touches: [c('Digit7'), c('Numpad7')], carte: true },
  { commande: 'catalogue', libelle: 'Catalogue', groupe: 'Outils', touches: [c('Digit8'), c('Numpad8')] },
  { commande: 'carte', libelle: 'Carte du pays', groupe: 'Outils', touches: [l('c')], carte: true },
  { commande: 'menu', libelle: 'Menu', groupe: 'Outils', touches: [l('m')] },
  { commande: 'echapper', libelle: 'Retour : effacer le tracé, un cran en arrière ; puis Menu', groupe: 'Outils', touches: [l('escape')] },

  { commande: 'carte.haut', libelle: 'Monter', groupe: 'Carte', touches: [c('KeyW'), c('ArrowUp')], tenu: true },
  { commande: 'carte.gauche', libelle: 'Aller à gauche', groupe: 'Carte', touches: [c('KeyA'), c('ArrowLeft')], tenu: true },
  { commande: 'carte.bas', libelle: 'Descendre', groupe: 'Carte', touches: [c('KeyS'), c('ArrowDown')], tenu: true },
  { commande: 'carte.droite', libelle: 'Aller à droite', groupe: 'Carte', touches: [c('KeyD'), c('ArrowRight')], tenu: true },
  { commande: 'zoom.plus', libelle: 'S’approcher', groupe: 'Carte', touches: [l('+'), l('=')], repete: true },
  { commande: 'zoom.moins', libelle: 'S’éloigner', groupe: 'Carte', touches: [l('-')], repete: true },
  { commande: 'cadrer.terrain', libelle: 'Voir tout le terrain', groupe: 'Carte', touches: [c('Digit0'), c('Numpad0'), c('Home')], libelleCarte: 'Revenir à la maison' },
  { commande: 'moi', libelle: 'Retrouver mon personnage', groupe: 'Carte', touches: [l('j')], carte: true },
  { commande: 'cadrer.selection', libelle: 'Cadrer la chose choisie', groupe: 'Carte', touches: [l('f')] },

  { commande: 'annuler', libelle: 'Annuler', groupe: 'La chose choisie ou en main', touches: [l('z', { ctrl: true })], repete: true },
  { commande: 'refaire', libelle: 'Refaire', groupe: 'La chose choisie ou en main', touches: [l('y', { ctrl: true }), l('z', { ctrl: true, maj: true })], repete: true },
  { commande: 'valider', libelle: 'En Regarder, modifier ce qui est sous la souris ; en Agir, choisir quoi y faire ; sinon poser l’objet en main, ou écrire sur une pancarte', groupe: 'La chose choisie ou en main', touches: [l('enter')] },
  { commande: 'supprimer', libelle: 'Supprimer ; en traçant, reculer d’un coin', groupe: 'La chose choisie ou en main', touches: [l('delete'), l('backspace')] },
  { commande: 'dupliquer', libelle: 'Dupliquer', groupe: 'La chose choisie ou en main', touches: [l('d', { ctrl: true })] },
  { commande: 'tourner.cran', libelle: 'Tourner de 15°', groupe: 'La chose choisie ou en main', touches: [l('r')], repete: true },
  { commande: 'tourner.cranInverse', libelle: 'Tourner de 15° dans l’autre sens', groupe: 'La chose choisie ou en main', touches: [l('r', { maj: true })], repete: true },
  { commande: 'tourner', libelle: 'Tourner d’un quart de tour', groupe: 'La chose choisie ou en main', touches: [l('e')] },
  { commande: 'modele', libelle: 'Modèle suivant', groupe: 'La chose choisie ou en main', touches: [l('tab')] },
  { commande: 'modelePrecedent', libelle: 'Modèle précédent', groupe: 'La chose choisie ou en main', touches: [l('tab', { maj: true })] },
  ...['Up', 'Left', 'Down', 'Right'].flatMap(fleche),

  { commande: 'porte', libelle: 'Porte', groupe: 'Bâtir', outil: 'batir', touches: [l('p')] },
  { commande: 'fenetre', libelle: 'Fenêtre', groupe: 'Bâtir', outil: 'batir', touches: [l('n')] },
  { commande: 'couper', libelle: 'Plier le mur choisi', groupe: 'Bâtir', outil: 'batir', touches: [l('k')] },
  { commande: 'outil.mur', libelle: 'Tracer des murs', groupe: 'Bâtir', touches: [l('b')] },
  { commande: 'outil.sol', libelle: 'Peindre un sol ou un chemin, dehors ou dedans', groupe: 'Bâtir', touches: [l('o')] },
  { commande: 'sol.travail', libelle: 'Sol : peindre, gommer, remplir', groupe: 'Bâtir', outil: 'batir', touches: [l('v')] },
  { commande: 'largeur-sol', libelle: 'Sol : largeur du pinceau', groupe: 'Bâtir', outil: 'batir', touches: [l('l')] },
  { commande: 'gommer', libelle: 'Sol : gommer', groupe: 'Bâtir', outil: 'batir', touches: [l('x')] },
  { commande: 'entiere', libelle: 'Déplacer la maison choisie', groupe: 'Bâtir', outil: 'batir', touches: [l('i')] },
  { commande: 'voirToit', libelle: 'Tous les toits en Regarder ; celui de la maison choisie en Bâtir', groupe: 'Temps et aides', touches: [l('t')] },

  { commande: 'travail', libelle: 'Agrandir, rendre, débroussailler, champ', groupe: 'Terrain', outil: 'terrain', touches: [l('v')], carte: true },
  { commande: 'largeur', libelle: 'Largeur du pinceau', groupe: 'Terrain', outil: 'terrain', touches: [l('l')], carte: true },
  { commande: 'gomme', libelle: 'Gomme', groupe: 'Terrain', outil: 'terrain', touches: [l('x')], carte: true },
  { commande: 'valider-zone', libelle: 'Valider la zone peinte', groupe: 'Terrain', outil: 'terrain', touches: [l('enter')], carte: true },

  { commande: 'pause', libelle: 'Pause, reprise', groupe: 'Temps et aides', touches: [c('Space')], tenu: true },
  { commande: 'ralentir', libelle: 'Ralentir le temps', groupe: 'Temps et aides', touches: [c('Comma')] },
  { commande: 'accelerer', libelle: 'Accélérer le temps', groupe: 'Temps et aides', touches: [c('Period')] },
  { commande: 'heure', libelle: 'Régler l’heure', groupe: 'Temps et aides', touches: [l('h')] },
  { commande: 'aimant', libelle: 'Aimant', groupe: 'Temps et aides', touches: [l('g')] },
  { commande: 'diagnostic', libelle: 'Mesures', groupe: 'Temps et aides', touches: [l('f2')], discret: true },
  { commande: 'aide', libelle: 'Panneau des touches', groupe: 'Temps et aides', touches: [l('?'), l('f1')] },
];

/** Ce que fait la souris, pour le panneau des touches. */
export const SOURIS: readonly [string, string][] = [
  ['Clic', 'Choisir, poser, tracer de coin en coin ; en Regarder ou en Agir, ouvrir un toit, une porte, un portail ou des volets'],
  ['Clic, en Agir', 'Sur le sol, y envoyer son personnage ; sur une personne, un arbre, un champ, un chantier, ouvrir sa fenêtre ; sur un mur, refermer le toit'],
  ['Clic droit ou long, en Agir', 'Ce que l’on peut y faire : molette ou flèches pour choisir, clic ou Entrée pour valider, Échap pour renoncer'],
  ['Glisser', 'Bouger la carte ; tirer un coin, un mur, un bord ; déplacer la chose choisie ; avec une clôture, dessiner à main levée ; avec un sol, peindre'],
  ['Glisser, bouton droit ou du milieu', 'Bouger la carte'],
  ['Espace + glisser', 'Bouger la carte'],
  ['Molette', 'Zoomer autour du pointeur'],
  ['Maj + molette', 'Tourner la chose choisie de 15°'],
  ['Maj + Alt + molette', 'La tourner de 1°'],
  ['Double clic', 'En Regarder, modifier une chose ; sur le vide, revoir tout le terrain'],
  ['Pavé tactile, deux doigts', 'Bouger la carte ; pincer : zoomer'],
];

export interface Appui {
  code: string;
  key: string;
  ctrlKey: boolean;
  metaKey: boolean;
  shiftKey: boolean;
  altKey: boolean;
}

function correspond(t: Touche, e: Appui): boolean {
  if (!!t.ctrl !== (e.ctrlKey || e.metaKey) || !!t.alt !== e.altKey) return false;
  if (t.code) return t.code === e.code && (!t.alt || !!t.maj === e.shiftKey);
  const cle = e.key.toLowerCase();
  // « ? » et « + » demandent Maj sur certains claviers : là, Maj n'est pas un choix du joueur.
  return t.cle === cle && (!/^[a-z]/.test(cle) || /^f\d/.test(cle) || !!t.maj === e.shiftKey);
}

/** Raccourci de cet appui dans cet outil, ou null. Celui d'un outil passe avant celui de tout le jeu. */
export const trouverRaccourci = (e: Appui, outil: NomOutil, carte = false): Raccourci | null =>
  [...RACCOURCIS.filter((r) => r.outil === outil), ...RACCOURCIS.filter((r) => !r.outil)].find((r) => (carte || !r.carte) && r.touches.some((t) => correspond(t, e))) ?? null;

const GRAVEES: Readonly<Record<string, string>> = { KeyW: 'Z', KeyA: 'Q', KeyS: 'S', KeyD: 'D', Comma: ';', Period: ':' };
const NOMS: Readonly<Record<string, string>> = {
  Space: 'Espace', Home: 'Début', ArrowUp: '↑', ArrowDown: '↓', ArrowLeft: '←', ArrowRight: '→', escape: 'Échap', enter: 'Entrée', delete: 'Suppr', backspace: '⌫', tab: 'Tab',
};

/** Lettre gravée sur une touche, d'après la disposition du clavier si le navigateur la donne. */
export type Disposition = { get(code: string): string | undefined };

export function nomTouche(t: Touche, disposition?: Disposition | null, mac = false): string {
  const { code, cle } = t;
  const chiffre = code && /^(?:Digit|Numpad)(\d)$/.exec(code)?.[1];
  const nom = code ? (NOMS[code] ?? chiffre ?? disposition?.get(code)?.toUpperCase() ?? GRAVEES[code] ?? code) : (NOMS[cle!] ?? cle!.toUpperCase());
  return [t.ctrl && (mac ? 'Cmd' : 'Ctrl'), t.maj && 'Maj', t.alt && 'Alt', nom].filter(Boolean).join('+');
}

/** Première touche d'une commande, celle que montre son bouton ; vide si elle n'en a pas. */
export function toucheDe(commande: string, disposition?: Disposition | null, mac = false): string {
  const t = RACCOURCIS.find((r) => r.commande === commande)?.touches[0];
  return t ? nomTouche(t, disposition, mac) : '';
}
