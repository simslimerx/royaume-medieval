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

export type Groupe = 'Les cinq modes' | 'Le temps' | 'La carte' | 'Répondre et revenir' | 'Construire' | 'La chose choisie ou en main' | 'Sols et terrain' | 'Dans Royaume' | 'Dans un petit menu' | 'Aide';
/** Ce qu'il faut pour qu'une touche serve ; sinon elle passe à la ligne suivante de la table, ou reste au navigateur. */
export type Condition = 'modele' | 'peinture' | 'chose' | 'copiable';

export interface Raccourci {
  commande: string;
  libelle: string;
  /** Autre libellé, dans une partie sur la carte. */
  libelleCarte?: string;
  groupe: Groupe;
  /** Outil où il agit ; absent : partout. */
  outil?: NomOutil;
  /** Seulement là : la page Royaume, ou le petit menu d'une chose. Ailleurs, cette ligne n'existe pas. */
  ou?: 'royaume' | 'petitMenu';
  quand?: Condition;
  touches: readonly Touche[];
  /** Répond aussi quand Royaume, l'Aide ou le catalogue est ouvert à côté de la carte. */
  partout?: true;
  /** Seulement dans une partie sur la carte. */
  carte?: true;
  /** Se répète tant que la touche est tenue. Jamais sur ce qui bâtit, enlève ou répond. */
  repete?: boolean;
  /** Agit tant que la touche est tenue : la commande reçoit l'appui, puis le relâchement. */
  tenu?: boolean;
  /** Pas dans l'Aide : une variante d'une ligne déjà montrée. */
  discret?: boolean;
  /** Ce que montre l'Aide, si la touche seule ne le dit pas. */
  affiche?: string;
}

const c = (code: string, plus: Touche = {}): Touche => ({ code, ...plus });
const l = (cle: string, plus: Touche = {}): Touche => ({ cle, ...plus });
/** Le même chiffre, en haut du clavier ou sur le pavé. */
const chiffre = (n: number): readonly Touche[] => [c(`Digit${n}`), c(`Numpad${n}`)];
const fleche = (sens: string): Raccourci[] => [
  { commande: `decaler.${sens}`, libelle: 'Déplacer d’un demi-mètre', groupe: 'La chose choisie ou en main', quand: 'chose', touches: [c(`Arrow${sens}`, { maj: true })], repete: true, discret: sens !== 'Up', affiche: 'Maj + flèches' },
  { commande: `decalerFin.${sens}`, libelle: 'Déplacer de cinq centimètres', groupe: 'La chose choisie ou en main', quand: 'chose', touches: [c(`Arrow${sens}`, { ctrl: true, maj: true })], repete: true, discret: sens !== 'Up', affiche: 'Ctrl + Maj + flèches' },
];

/**
 * Comment les touches sont choisies :
 * - se déplacer, c'est une position (ZQSD ou WASD, les flèches) ; tout le reste, c'est la lettre écrite. A, D, Q, S, W et Z ne servent donc à rien d'autre ;
 * - une lettre rappelle son mot (C Construire, R Royaume, V Voir, T Tourner), et garde le même sens partout ;
 * - la rangée des chiffres : le temps à gauche, les sections de Construire à droite ;
 * - rien n'est pris au navigateur, et rien ne demande AltGr ni le pavé numérique (`tests/interface/clavier.test.ts`).
 */
export const RACCOURCIS: readonly Raccourci[] = [
  { commande: 'outil.agir', libelle: 'Agir : commander son personnage', groupe: 'Les cinq modes', touches: [l('e')], carte: true, partout: true },
  { commande: 'outil.regarder', libelle: 'Regarder (V comme voir)', groupe: 'Les cinq modes', touches: [l('v')], partout: true },
  { commande: 'construire', libelle: 'Construire', groupe: 'Les cinq modes', touches: [l('c')], partout: true },
  { commande: 'royaume', libelle: 'Royaume : réserves, travaux, habitants', groupe: 'Les cinq modes', touches: [l('r')], carte: true, partout: true },
  { commande: 'menu', libelle: 'Menu', groupe: 'Les cinq modes', touches: [l('m')], partout: true },

  { commande: 'pause', libelle: 'Pause, reprise', groupe: 'Le temps', touches: [c('Space')], tenu: true, partout: true },
  ...[1, 2, 3, 5, 10].map((v, i): Raccourci => ({ commande: `vitesse.${v}`, libelle: v === 1 ? 'Le temps ×1, ×2, ×3, ×5, ×10' : `Le temps ×${v}`, groupe: 'Le temps', touches: chiffre(i + 1), partout: true, discret: v !== 1, affiche: '1 à 5' })),
  { commande: 'ralentir', libelle: 'Ralentir le temps', groupe: 'Le temps', touches: [c('Comma')], partout: true },
  { commande: 'accelerer', libelle: 'Accélérer le temps', groupe: 'Le temps', touches: [c('Period')], partout: true },
  { commande: 'heure', libelle: 'Régler l’heure', libelleCarte: 'L’heure et le temps qu’il fait', groupe: 'Le temps', touches: [l('h')] },

  { commande: 'carte.haut', libelle: 'Monter', groupe: 'La carte', touches: [c('KeyW'), c('ArrowUp')], tenu: true, partout: true },
  { commande: 'carte.gauche', libelle: 'Aller à gauche', groupe: 'La carte', touches: [c('KeyA'), c('ArrowLeft')], tenu: true, partout: true },
  { commande: 'carte.bas', libelle: 'Descendre', groupe: 'La carte', touches: [c('KeyS'), c('ArrowDown')], tenu: true, partout: true },
  { commande: 'carte.droite', libelle: 'Aller à droite', groupe: 'La carte', touches: [c('KeyD'), c('ArrowRight')], tenu: true, partout: true },
  // Par position : sur un clavier français, le « - » du haut est la touche 6.
  { commande: 'zoom.plus', libelle: 'S’approcher', groupe: 'La carte', touches: [c('Equal'), c('NumpadAdd')], repete: true, partout: true },
  { commande: 'zoom.moins', libelle: 'S’éloigner', groupe: 'La carte', touches: [c('Minus'), c('NumpadSubtract')], repete: true, partout: true },
  { commande: 'moi', libelle: 'Retrouver mon personnage (J comme je)', groupe: 'La carte', touches: [l('j')], carte: true, partout: true },
  { commande: 'cadrer.terrain', libelle: 'Voir tout le terrain', libelleCarte: 'Revenir à la maison', groupe: 'La carte', touches: [l('j', { maj: true }), c('Home')], partout: true },
  { commande: 'cadrer.selection', libelle: 'Cadrer la chose choisie', groupe: 'La carte', touches: [l('f')] },
  { commande: 'carte', libelle: 'Grande carte du pays', groupe: 'La carte', touches: [l('g')], carte: true },
  { commande: 'voirToit', libelle: 'Voir l’intérieur : tous les toits ; en Construire, celui de la maison choisie', groupe: 'La carte', touches: [l('i')] },
  { commande: 'alerte', libelle: 'Aller voir l’alerte', groupe: 'La carte', touches: [l('v', { maj: true })], carte: true, partout: true },

  { commande: 'valider-zone', libelle: 'Valider la zone peinte', groupe: 'Répondre et revenir', outil: 'terrain', touches: [l('enter')], carte: true, discret: true },
  { commande: 'valider', libelle: 'Oui à une question ; Bâtir ou poser ce que l’on tient ; en Agir, choisir quoi faire de ce qui est sous la souris', groupe: 'Répondre et revenir', touches: [l('enter')] },
  { commande: 'echapper', libelle: 'Non à une question ; sinon, un cran en arrière, puis Menu', groupe: 'Répondre et revenir', touches: [l('escape')], partout: true },
  { commande: 'annuler', libelle: 'Annuler', groupe: 'Répondre et revenir', touches: [l('z', { ctrl: true })], repete: true },
  { commande: 'refaire', libelle: 'Refaire', groupe: 'Répondre et revenir', touches: [l('y', { ctrl: true }), l('z', { ctrl: true, maj: true })], repete: true },

  { commande: 'onglet.batir', libelle: 'Section Maison', groupe: 'Construire', touches: chiffre(6) },
  { commande: 'onglet.meubler', libelle: 'Les meubles ; encore : la section suivante', groupe: 'Construire', touches: chiffre(7) },
  { commande: 'onglet.jardin', libelle: 'Le dehors ; encore : la section suivante', groupe: 'Construire', touches: chiffre(8) },
  { commande: 'onglet.terrain', libelle: 'Zones, puis Terrain', groupe: 'Construire', touches: chiffre(9), carte: true },
  { commande: 'catalogue', libelle: 'Catalogue', groupe: 'Construire', touches: [l('c', { maj: true })], partout: true },
  { commande: 'outil.mur', libelle: 'Tracer des murs (B comme bâtir)', groupe: 'Construire', touches: [l('b')] },
  { commande: 'outil.sol', libelle: 'Peindre un sol ou un chemin', groupe: 'Construire', touches: [l('o')] },
  { commande: 'porte', libelle: 'Porte', groupe: 'Construire', outil: 'batir', touches: [l('p')] },
  { commande: 'fenetre', libelle: 'Fenêtre', groupe: 'Construire', outil: 'batir', touches: [l('n')] },
  { commande: 'couper', libelle: 'Plier le mur choisi (Y comme un pli)', groupe: 'Construire', outil: 'batir', touches: [l('y')] },
  { commande: 'entiere', libelle: 'Déplacer la maison choisie', groupe: 'Construire', outil: 'batir', touches: [l('y', { maj: true })] },
  { commande: 'aimant', libelle: 'Aimant : aligner, ou placer librement', groupe: 'Construire', touches: [l('k')] },

  { commande: 'tourner.cran', libelle: 'Tourner de 15°', groupe: 'La chose choisie ou en main', touches: [l('t')], repete: true },
  { commande: 'tourner.cranInverse', libelle: 'Tourner de 15° dans l’autre sens', groupe: 'La chose choisie ou en main', touches: [l('t', { maj: true })], repete: true },
  { commande: 'tourner', libelle: 'Tourner d’un quart de tour', groupe: 'La chose choisie ou en main', touches: [l('u')] },
  { commande: 'modele', libelle: 'Modèle suivant', groupe: 'La chose choisie ou en main', quand: 'modele', touches: [l('tab')] },
  { commande: 'modelePrecedent', libelle: 'Modèle précédent', groupe: 'La chose choisie ou en main', quand: 'modele', touches: [l('tab', { maj: true })] },
  { commande: 'dupliquer', libelle: 'Copier : la copie vient en main', groupe: 'La chose choisie ou en main', quand: 'copiable', touches: [l('c', { ctrl: true })] },
  { commande: 'supprimer', libelle: 'Enlever ; en traçant, reculer d’un coin', groupe: 'La chose choisie ou en main', touches: [l('delete'), l('backspace')] },
  ...['Up', 'Left', 'Down', 'Right'].flatMap(fleche),

  { commande: 'sol.travail', libelle: 'Peindre, gommer, remplir ; sur un terrain : agrandir, rendre, débroussailler, champ', groupe: 'Sols et terrain', outil: 'batir', quand: 'peinture', touches: [l('tab')] },
  { commande: 'travail', libelle: 'Agrandir, rendre, débroussailler, champ', groupe: 'Sols et terrain', outil: 'terrain', quand: 'peinture', touches: [l('tab')], carte: true, discret: true },
  { commande: 'largeur-sol', libelle: 'Largeur du pinceau', groupe: 'Sols et terrain', outil: 'batir', touches: [l('l')] },
  { commande: 'largeur', libelle: 'Largeur du pinceau', groupe: 'Sols et terrain', outil: 'terrain', touches: [l('l')], carte: true, discret: true },
  { commande: 'gommer', libelle: 'Gomme', groupe: 'Sols et terrain', outil: 'batir', touches: [l('x')] },
  { commande: 'gomme', libelle: 'Gomme', groupe: 'Sols et terrain', outil: 'terrain', touches: [l('x')], carte: true, discret: true },

  { commande: 'royaume.precedente', libelle: 'Page précédente', groupe: 'Dans Royaume', ou: 'royaume', touches: [c('ArrowLeft')], carte: true },
  { commande: 'royaume.suivante', libelle: 'Page suivante', groupe: 'Dans Royaume', ou: 'royaume', touches: [c('ArrowRight')], carte: true },
  { commande: 'choix.precedent', libelle: 'Choix précédent', groupe: 'Dans un petit menu', ou: 'petitMenu', touches: [c('ArrowUp'), c('ArrowLeft')], repete: true, carte: true },
  { commande: 'choix.suivant', libelle: 'Choix suivant', groupe: 'Dans un petit menu', ou: 'petitMenu', touches: [c('ArrowDown'), c('ArrowRight')], repete: true, carte: true },
  { commande: 'choix.faire', libelle: 'Faire ce choix ; s’il y a une question, Oui', groupe: 'Dans un petit menu', ou: 'petitMenu', touches: [l('enter')], carte: true },
  { commande: 'choix.fermer', libelle: 'Refermer', groupe: 'Dans un petit menu', ou: 'petitMenu', touches: [l('escape')], carte: true },

  { commande: 'aide', libelle: 'Toutes les touches', groupe: 'Aide', touches: [l('?'), l('f1')], partout: true },
  { commande: 'diagnostic', libelle: 'Mesures', groupe: 'Aide', touches: [l('f2')], discret: true },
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

/** `souple` : une touche de position sert aussi avec Maj, qui n'y change rien (Maj + Z monte encore la carte). */
function correspond(t: Touche, e: Appui, souple: boolean): boolean {
  if (!!t.ctrl !== (e.ctrlKey || e.metaKey) || !!t.alt !== e.altKey) return false;
  if (t.code) return t.code === e.code && (!!t.maj === e.shiftKey || (souple && !t.maj));
  const cle = e.key.toLowerCase();
  // « ? » demande Maj sur la plupart des claviers : là, Maj n'est pas un choix du joueur.
  return t.cle === cle && (!/^[a-z]/.test(cle) || /^f\d/.test(cle) || !!t.maj === e.shiftKey);
}

/** Tout ce que cet appui peut vouloir dire ici, du plus précis au plus général. Une ligne de Royaume ou d'un petit menu ne sort que si on la demande (`ou`). */
export function raccourcisDe(e: Appui, outil: NomOutil, carte = false, ou?: Raccourci['ou']): Raccourci[] {
  const ici = RACCOURCIS.filter((r) => r.ou === ou && (carte || !r.carte) && (!r.outil || r.outil === outil));
  const trouver = (souple: boolean): Raccourci[] => ici.filter((r) => r.touches.some((t) => correspond(t, e, souple)));
  const l = [...new Set([...trouver(false), ...trouver(true)])];
  return [...l.filter((r) => r.outil), ...l.filter((r) => !r.outil)];
}

/** Ce qui est gravé là où l'on ne peut pas le demander au navigateur : un clavier français, ou un clavier canadien-français ou anglais. */
export const AZERTY: ReadonlyMap<string, string> = new Map([['KeyW', 'z'], ['KeyA', 'q'], ['KeyS', 's'], ['KeyD', 'd'], ['KeyQ', 'a'], ['KeyZ', 'w'], ['Comma', ';'], ['Period', ':'], ['Minus', ')']]);
export const QWERTY: ReadonlyMap<string, string> = new Map([['KeyW', 'w'], ['KeyA', 'a'], ['KeyS', 's'], ['KeyD', 'd'], ['KeyQ', 'q'], ['KeyZ', 'z'], ['Comma', ','], ['Period', '.'], ['Minus', '-']]);
/** La disposition la plus probable, d'après la langue du navigateur : au Canada, un clavier français est un QWERTY. */
export const probable = (langue: string): ReadonlyMap<string, string> => (/^fr(?!-CA)/i.test(langue) ? AZERTY : QWERTY);
/** Ce qu'un appui prouve : la lettre écrite n'est pas celle que l'on croyait. Null : rien de nouveau. */
export function apprise(e: Appui, courante: Disposition): ReadonlyMap<string, string> | null {
  if (e.ctrlKey || e.metaKey || e.altKey || !/^Key[AQWZ]$/.test(e.code)) return null;
  const cle = e.key.toLowerCase();
  if (cle === courante.get(e.code)) return null;
  return [AZERTY, QWERTY].find((d) => d.get(e.code) === cle) ?? null;
}
const NOMS: Readonly<Record<string, string>> = {
  Space: 'Espace', Home: 'Début', Equal: '+', NumpadAdd: '+', NumpadSubtract: '-', ArrowUp: '↑', ArrowDown: '↓', ArrowLeft: '←', ArrowRight: '→', escape: 'Échap', enter: 'Entrée', delete: 'Suppr', backspace: '⌫', tab: 'Tab',
};

/** Lettre gravée sur une touche, d'après la disposition du clavier si le navigateur la donne. */
export type Disposition = { get(code: string): string | undefined };

export function nomTouche(t: Touche, disposition?: Disposition | null, mac = false): string {
  const { code, cle } = t;
  const chiffre = code && /^(?:Digit|Numpad)(\d)$/.exec(code)?.[1];
  const nom = code ? (NOMS[code] ?? chiffre ?? (disposition ?? AZERTY).get(code)?.toUpperCase() ?? AZERTY.get(code)?.toUpperCase() ?? code) : (NOMS[cle!] ?? cle!.toUpperCase());
  return [t.ctrl && (mac ? 'Cmd' : 'Ctrl'), t.maj && 'Maj', t.alt && 'Alt', nom].filter(Boolean).join('+');
}

/** Première touche d'une commande, celle que montre son bouton ; vide si elle n'en a pas. */
export function toucheDe(commande: string, disposition?: Disposition | null, mac = false): string {
  const t = RACCOURCIS.find((r) => r.commande === commande)?.touches[0];
  return t ? nomTouche(t, disposition, mac) : '';
}
