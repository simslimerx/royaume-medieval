import { bouton, h } from './dom';
import { icone } from './icones';

/** L'aide : les gestes, chacun avec un petit schéma. */
const doigt = (x: number, y: number): string => `<circle cx="${x}" cy="${y}" r="7" class="doigt"/><circle cx="${x}" cy="${y}" r="12" class="onde"/>`;
const fleche = (d: string): string => `<path d="${d}" class="fleche" marker-end="url(#pointe)"/>`;
const GESTES: readonly [string, string, string][] = [
  ['Bouger la carte', 'Glisse un doigt sur un endroit vide. En outil Bâtir, utilise deux doigts.', `<rect x="14" y="14" width="72" height="42" class="sol"/>${fleche('M34 44C44 36 54 32 70 28')}${doigt(32, 45)}`],
  ['Zoomer', 'Écarte ou rapproche deux doigts. Touche deux fois le vide pour revoir tout le terrain.', `${fleche('M44 40L26 52')}${fleche('M56 30L74 18')}${doigt(42, 41)}${doigt(58, 29)}`],
  ['Tracer une pièce', 'Outil Bâtir : pose le doigt et glisse. La pièce s’étire avec lui.', `<rect x="20" y="16" width="50" height="36" class="piece"/>${fleche('M20 16L62 46')}${doigt(70, 52)}`],
  ['Agrandir', 'Touche une pièce, puis tire un rond : au coin ou au milieu d’un mur.', `<rect x="18" y="16" width="44" height="38" class="piece"/><circle cx="18" cy="16" r="4" class="rond"/><circle cx="62" cy="54" r="4" class="rond"/><circle cx="18" cy="54" r="4" class="rond"/>${fleche('M62 35H84')}${doigt(62, 35)}`],
  ['Coller deux pièces', 'Trace la seconde contre la première : elles partagent leur mur.', `<rect x="14" y="16" width="34" height="38" class="piece"/><rect x="48" y="16" width="34" height="38" class="piece vive"/>${doigt(82, 54)}`],
  ['Porte ou fenêtre', 'Touche une pièce, choisis Porte ou Fenêtre, puis touche un mur. Elle glisse le long du mur.', `<rect x="18" y="16" width="64" height="38" class="piece"/><path d="M40 54h18" class="porte"/>${doigt(49, 54)}`],
  ['Poser un meuble', 'Touche son image puis la carte, ou tire l’image jusqu’à sa place.', `<rect x="10" y="48" width="80" height="18" class="sol"/><rect x="42" y="12" width="16" height="16" class="piece vive"/>${fleche('M50 56V34')}${doigt(50, 57)}`],
  ['Tourner', 'Chose choisie : tourne deux doigts, ou tire le rond au bout de sa tige.', `<rect x="36" y="26" width="28" height="22" class="piece" transform="rotate(18 50 37)"/>${fleche('M24 26A30 30 0 0 1 44 9')}${fleche('M76 48A30 30 0 0 1 56 65')}${doigt(22, 30)}${doigt(78, 44)}`],
  ['Tracer une clôture', 'Outil Jardin : choisis une clôture et dessine-la d’un trait.', `<path d="M14 48C30 20 50 62 82 26" class="cloture"/>${doigt(82, 26)}`],
  ['Écrire une pancarte', 'Outil Jardin, rayon Pancartes : pose-la, puis écris. Zoome pour lire les pancartes ; Écrire change le texte.', `<path d="M50 42v22" class="cloture"/><rect x="22" y="14" width="56" height="28" class="piece vive"/><path d="M30 24h40M30 32h26" class="fleche"/>${doigt(76, 40)}`],
  ['Prendre tout de suite', 'Garde le doigt posé sur une chose : tu peux la glisser, quel que soit l’outil.', `<rect x="38" y="24" width="24" height="24" class="piece vive"/><circle cx="50" cy="36" r="18" class="onde"/>${doigt(50, 36)}`],
];

export function creerAide(fermer: () => void): HTMLElement {
  const fiches = GESTES.map(([titre, texte, dessin]) => {
    const schema = h('div', 'schema');
    schema.innerHTML = `<svg viewBox="0 0 100 70" aria-hidden="true"><defs><marker id="pointe" viewBox="0 0 8 8" refX="5" refY="4" markerWidth="5" markerHeight="5" orient="auto"><path d="M0 0L8 4L0 8z" class="pointe"/></marker></defs>${dessin}</svg>`;
    return h('div', 'geste', schema, h('div', '', h('h2', '', titre), h('p', '', texte)));
  });
  const element = h('div', 'plein aide', h('header', '', bouton('retour', fermer, icone('retour'), h('span', '', 'Carte')), h('h1', '', 'Les gestes')),
    h('div', 'contenu', h('div', 'gestes', ...fiches), h('p', 'phrase', 'Tu peux toujours revenir en arrière avec Annuler. Ta partie s’enregistre toute seule.')));
  element.hidden = true;
  return element;
}
