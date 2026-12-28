import { bouton, h } from './dom';
import { RACCOURCIS, SOURIS, type Touche, nomTouche } from './clavier';
import { icone } from './icones';
import { dispositionClavier, surMac } from './pastilles';

/** L'aide : les gestes, chacun avec un petit schéma. */
const doigt = (x: number, y: number): string => `<circle cx="${x}" cy="${y}" r="7" class="doigt"/><circle cx="${x}" cy="${y}" r="12" class="onde"/>`;
const fleche = (d: string): string => `<path d="${d}" class="fleche" marker-end="url(#pointe)"/>`;
const OUVRIERS: readonly [string, string, string][] = [
  ['Engager quelqu’un', 'Quand tu as une place où dormir de plus et des vivres, un journalier vient chercher du travail. En Agir, tiens le doigt sur lui, puis choisis L’engager : nourri et logé suffit pour commencer. « Lui montrer un travail » : tiens ensuite le doigt sur un arbre ou un chantier, ou touche le sol. « Ses travaux » : ce qu’il fait chaque jour, partout ou dans un coin choisi au doigt. De loin, il n’entend pas : ton personnage peut aller le lui dire.', `<circle cx="28" cy="32" r="9" class="piece vive"/><circle cx="70" cy="32" r="9" class="piece"/>${fleche('M40 32H58')}${doigt(70, 40)}`],
  ['Le babillard', 'Dans Construire, Jardin, Village, pose un babillard. En Agir, tiens le doigt dessus pour écrire un avis : un travail, une fois ou chaque jour. Une fois la feuille clouée, tes gens viennent la lire et s’en chargent.', `<rect x="26" y="18" width="48" height="28" class="piece vive"/><path d="M32 46v14M68 46v14" class="cloture"/><path d="M36 26h12v12H36zM54 26h12v8H54z" class="fleche"/>`],
  ['Vendre et acheter', 'Un marchand passe deux fois par saison, sauf l’hiver, de 9 h à 17 h. En Agir, tiens le doigt sur lui, puis choisis Aller le voir : la page Commerce s’ouvre quand ton personnage arrive. Tu peux aussi y lire quand il revient, et ce qu’il t’achèterait.', `<path d="M22 54h34l6-22H16z" class="piece vive"/><circle cx="30" cy="58" r="5" class="rond"/><circle cx="50" cy="58" r="5" class="rond"/>${doigt(60, 36)}`],
];
const GESTES: readonly [string, string, string][] = [
  ['Visiter une maison', 'En Regarder, touche une maison : son toit s’ouvre. Touche encore son sol ou ses murs : il se referme. Le Menu ouvre ou ferme tous les toits. En Regarder, tu te promènes partout sans donner d’ordre.', `<rect x="26" y="16" width="48" height="40" class="piece"/><path d="M26 16L50 36L74 16M26 56L50 36L74 56" class="fleche"/>${doigt(62, 46)}`],
  ['Portes et volets', 'En Regarder, touche une porte ou des volets : ils s’ouvrent ou se ferment. Une porte barrée de chez toi se débarre du même geste. Les habitudes de la maison se règlent dans Construire : choisis-la, puis Plus.', `<rect x="18" y="16" width="64" height="38" class="piece"/><path d="M40 54h18" class="porte"/><path d="M40 54L52 66" class="cloture"/>${doigt(52, 54)}`],
  ['Revenir en arrière', 'Chaque outil prend la place de la barre. Retour, tout au début, recule d’un cran ; le retour du téléphone aussi.', `<rect x="12" y="44" width="76" height="16" class="piece vive"/>${fleche('M34 52H20')}${doigt(30, 52)}`],
  ['Bouger la carte', 'Glisse un doigt sur un endroit vide. Quand tu traces ou poses quelque chose, utilise deux doigts.', `<rect x="14" y="14" width="72" height="42" class="sol"/>${fleche('M34 44C44 36 54 32 70 28')}${doigt(32, 45)}`],
  ['Zoomer', 'Écarte ou rapproche deux doigts. Touche deux fois le vide pour revoir tout le terrain.', `${fleche('M44 40L26 52')}${fleche('M56 30L74 18')}${doigt(42, 41)}${doigt(58, 29)}`],
  ['Tracer des murs', 'Construire, onglet Bâtir, bouton Mur : touche un coin, puis le suivant. Glisse pour viser plus finement. Terminer arrête, Annuler recule d’un mur. Annuler défait ce que tu as tracé ou posé, pas ce que tes gens ont fait.', `<path d="M20 54V18H60" class="piece"/><path d="M60 18V52" class="fleche"/><circle cx="20" cy="54" r="4" class="rond"/><circle cx="20" cy="18" r="4" class="rond"/><circle cx="60" cy="18" r="4" class="rond"/>${doigt(60, 52)}`],
  ['Fermer une maison', 'Retouche le premier coin : les murs se ferment, le toit et le sol se posent. Un muret, lui, ferme un enclos sans toit.', `<rect x="20" y="16" width="46" height="38" class="piece vive"/><circle cx="20" cy="16" r="6" class="rond"/>${doigt(24, 20)}`],
  ['Tirer un mur ou un coin', 'En Bâtir, touche une pièce, puis tire un coin ou un mur : ses voisins suivent. La longueur s’affiche.', `<rect x="18" y="16" width="44" height="38" class="piece"/><circle cx="18" cy="16" r="4" class="rond"/><circle cx="62" cy="54" r="4" class="rond"/><circle cx="18" cy="54" r="4" class="rond"/>${fleche('M62 35H84')}${doigt(62, 35)}`],
  ['Retoucher un mur', 'Touche un mur : Couper le plie en deux, avec un coin à tirer, Matériau le change seul ou avec toute la maison, Plus en fait un muret ou des poteaux. Supprimer un mur du dehors ouvre la maison : referme-la et tout revient.', `<path d="M16 48H48L58 26L86 48" class="piece"/><circle cx="58" cy="26" r="6" class="rond"/>${doigt(58, 26)}`],
  ['Halle, galerie, porche', 'Dans le tiroir de l’outil Mur, choisis Poteaux : une forme fermée en poteaux reçoit un toit, sans murs. Pars d’un mur de la maison et reviens dessus pour une galerie ou un porche. Dessous, on pose et on peint comme dehors.', `<path d="M16 28L50 10L84 28z" class="piece vive"/><path d="M20 28V60M50 28V60M80 28V60" class="cloture"/>${doigt(80, 58)}`],
  ['Peindre un sol', 'Construire, onglet Bâtir, bouton Sol : choisis une matière, puis glisse, dehors pour une terrasse, dedans pour un coin de pièce. Pour un chemin bien droit, touche point par point. Le pinceau s’arrête aux murs. Gommer rend l’herbe dehors, le sol d’origine dedans. Remplir couvre d’un toucher toute une pièce, ou une cour fermée.', `<path d="M16 52C30 30 52 60 82 28" class="cloture"/><rect x="18" y="14" width="24" height="18" class="piece"/>${doigt(82, 28)}`],
  ['Agrandir, couper en deux', 'Trace des murs qui partent d’une maison et y reviennent : une pièce s’ajoute. À l’intérieur, d’un mur à l’autre, un mur coupe la pièce en deux.', `<rect x="14" y="16" width="34" height="38" class="piece"/><path d="M48 16H82V54H48" class="piece vive"/><path d="M14 36H48" class="cloture"/>${doigt(50, 54)}`],
  ['Aimant', 'Il aide à tracer droit : angle droit, 45°, murs alignés, longueurs rondes. Coupe-le pour un angle libre : le bouton Aimant est dans « Type de mur ».', `<path d="M20 54V20H70" class="piece"/><path d="M20 30h10V20" class="fleche"/>${doigt(70, 20)}`],
  ['Porte ou fenêtre', 'Choisis Porte ou Fenêtre, puis touche un mur, même celui d’un enclos. Touche-la ensuite : son milieu la fait glisser, ses deux ronds règlent sa largeur. Sans porte, c’est un passage.', `<rect x="18" y="16" width="64" height="38" class="piece"/><path d="M40 54h18" class="porte"/>${doigt(49, 54)}`],
  ['Poser un meuble', 'Dans Construire, Meubler, touche une sorte de meuble, puis la version voulue : de la plus simple à la plus riche. Touche ensuite la carte ; Terminer pour finir. Touche un meuble déjà posé pour l’améliorer, le remplacer, changer son modèle ou l’enlever.', `<rect x="10" y="48" width="80" height="18" class="sol"/><rect x="42" y="12" width="16" height="16" class="piece vive"/>${fleche('M50 56V34')}${doigt(50, 57)}`],
  ['Bouger toute la maison', 'Touche une pièce, puis Plus, Déplacer, et glisse-la. Dans un pays, seule une maison pas encore bâtie se déplace ; bâtie, « Rebâtir la même ailleurs » en trace une copie. Un enclos se bouge pareil.', `<rect x="22" y="20" width="34" height="32" class="piece vive"/>${fleche('M46 36H80')}${doigt(42, 36)}`],
  ['Tourner', 'Touche une chose, puis tourne deux doigts autour : l’angle s’affiche. Si tu les écartes, c’est la carte qui zoome. Un seul doigt suffit sur le rond au bout de la tige.', `<rect x="36" y="26" width="28" height="22" class="piece" transform="rotate(18 50 37)"/>${fleche('M24 26A30 30 0 0 1 44 9')}${fleche('M76 48A30 30 0 0 1 56 65')}${doigt(22, 30)}${doigt(78, 44)}`],
  ['Tracer une clôture', 'Construire, onglet Jardin : choisis une clôture, puis touche ses coins l’un après l’autre. Pour une courbe, glisse le doigt sans le lever. Terminer arrête le tracé.', `<path d="M14 50L38 22L82 30" class="cloture"/><circle cx="38" cy="22" r="4" class="rond"/>${doigt(82, 30)}`],
  ['Portails', 'Un chemin qui traverse une clôture y ouvre un portail, et une clôture posée en travers d’un chemin reçoit le sien. Tu peux aussi toucher une clôture, au Jardin, puis Portail. En Regarder, touche un portail pour l’ouvrir ou le fermer.', `<path d="M12 36H38M62 36H88" class="cloture"/><path d="M38 36L46 54" class="porte"/><path d="M50 62V12" class="fleche"/>${doigt(46, 50)}`],
  ['Écrire une pancarte', 'Construire, Jardin, Village : pose une pancarte, puis écris. Zoome pour lire les pancartes ; Écrire change le texte.', `<path d="M50 42v22" class="cloture"/><rect x="22" y="14" width="56" height="28" class="piece vive"/><path d="M30 24h40M30 32h26" class="fleche"/>${doigt(76, 40)}`],
  ['Le temps', 'Il s’arrête tout seul quand tu construis, et repart ensuite. Règle l’heure dans le Menu.', `<circle cx="50" cy="35" r="22" class="piece vive"/><path d="M50 20v15l10 7" class="fleche"/>`],
['Modifier une chose', 'En Regarder, garde le doigt posé sur une maison, un meuble, un objet ou une clôture : Construire s’ouvre dessus. En Construire, tu peux aussitôt la glisser.', `<rect x="38" y="24" width="24" height="24" class="piece vive"/><circle cx="50" cy="36" r="18" class="onde"/>${doigt(50, 36)}`],
];

function schema(dessin: string): HTMLElement {
  const e = h('div', 'schema');
  e.innerHTML = `<svg viewBox="0 0 100 70" aria-hidden="true"><defs><marker id="pointe" viewBox="0 0 8 8" refX="5" refY="4" markerWidth="5" markerHeight="5" orient="auto"><path d="M0 0L8 4L0 8z" class="pointe"/></marker></defs>${dessin}</svg>`;
  return e;
}

/** Gestes propres à une partie sur la carte. */
const GESTES_CARTE: readonly [string, string, string][] = [
  ['Agrandir ton terrain', 'Construire, onglet Terrain : peins les cases à ajouter, en partant de chez toi, puis touche Valider. Un bon du seigneur les paie d’abord, tes pièces ensuite. La gomme efface, deux doigts bougent la carte.', `<rect x="16" y="18" width="34" height="34" class="piece"/><path d="M50 26h14v8h8v10H50z" class="piece vive"/>${doigt(70, 44)}`],
  ['Débroussailler', 'En Agir, tiens le doigt sur un buisson, puis choisis Débroussailler ; ou peins toute une zone dans Construire, onglet Terrain, bouton Défricher. Ton personnage ira les couper l’un après l’autre.', `<circle cx="36" cy="38" r="12" class="onde"/><circle cx="58" cy="30" r="12" class="onde"/>${doigt(48, 48)}`],
  ['Bâtir un pont', 'Avec l’outil Sol, peins d’une rive à l’autre : un pont se bâtit tout seul, de 30 m au plus. Les deux rives doivent être à toi. Pour l’enlever, gomme-le au-dessus de l’eau.', `<path d="M12 54L46 40L86 22" class="cloture"/><path d="M50 8v54" class="fleche"/>${doigt(86, 22)}`],
  ['Ta caravane', 'Tu arrives avec une maison en pièces : des murs, un plancher, un toit, une porte, deux fenêtres, et un lit déjà monté. « Monter ma maison » la pose d’un toucher ; tu peux aussi la tracer toi-même avec l’outil Mur. Un compteur dit ce que tu prends : au-delà, en rouge, le reste se paie en bûches et en paille. En deux ou trois jours, tu as un toit. En Agir, tiens le doigt sur la caravane pour voir ce qu’il y reste ou prendre le lit.', `<rect x="24" y="24" width="44" height="22" class="piece vive"/><circle cx="34" cy="52" r="7" class="rond"/><circle cx="58" cy="52" r="7" class="rond"/><path d="M68 36H88" class="cloture"/>`],
  ['Bâtir ta maison', 'Quand tu traces, le devis grandit avec les murs et dit ce qui manque. Si le mauvais temps te surprend, une hutte, dans Construire, Jardin, Abris, se fait en une journée et demie avec huit bûches. Une maison bâtie ne se déplace plus. En quittant Construire, ton personnage apporte les matériaux et bâtit, en dix étapes. En Agir, tiens le doigt sur un chantier pour voir où il en est, y travailler ou le mettre en priorité.', `<path d="M14 58L34 24L54 58z" class="piece"/><rect x="62" y="30" width="28" height="28" class="piece vive"/>${doigt(76, 44)}`],
  ['Manger, dormir, avoir chaud', 'Ton personnage s’en occupe tout seul tant qu’il a de quoi. Les petites barres, en haut à gauche, disent comment il va : touche-les pour voir ce qu’il fait, ce qui l’attend, et changer l’ordre de ses travaux. Un foyer cuit le blé et réchauffe : garde du bois à côté. Avant l’hiver, il te faut un toit, un feu et des réserves.', `<path d="M24 58V30M36 58V20M48 58V38" class="cloture"/><circle cx="76" cy="44" r="13" class="piece vive"/><path d="M76 34c5 6 7 9 7 13a7 7 0 0 1-14 0c0-4 4-6 7-13" class="fleche"/>${doigt(36, 52)}`],
  ['Cultiver un champ', 'Dans Construire, Jardin, Champs, choisis Légumes ou Blé, peins les cases, puis Valider. Ton personnage bêche, sème, désherbe et moissonne. Les légumes mûrissent en dix jours, le blé en dix-huit ; le gel tue ce qui reste dehors. Un épouvantail, dans la même rubrique, éloigne les oiseaux. En Agir, tiens le doigt sur un champ pour savoir quand il sera mûr.', `<rect x="18" y="16" width="64" height="40" class="piece vive"/><path d="M18 26H82M18 36H82M18 46H82" class="cloture"/>${doigt(62, 40)}`],
  ['Élever des poules', 'Ferme une clôture sur elle-même, avec un portail. En Agir, tiens le doigt sur l’herbe dedans, puis choisis « En faire un enclos ». Pose-y un poulailler : Construire, Jardin, Champs, Basse-cour. Le marchand vend des poules et des oies. Donne-leur du grain chaque jour : elles rendent des œufs et des plumes. Tes bêtes ne meurent jamais de faim ; mal soignées, elles ne donnent plus rien. Un renard rôde parfois : ferme bien, et loge-les toutes.', `<rect x="16" y="14" width="68" height="42" class="cloture"/><rect x="24" y="20" width="22" height="16" class="piece vive"/><circle cx="60" cy="42" r="4" class="rond"/><circle cx="72" cy="30" r="4" class="rond"/>${doigt(48, 46)}`],
  ['Faire du foin', 'Construire, onglet Terrain, bouton Pré à foin : peins de l’herbe sur ta terre. Quand elle est haute, ton personnage la fauche. Laisse-la sécher deux jours, puis il la met en bottes. La meule, ou une grange, garde le foin au sec pour l’hiver.', `<rect x="16" y="16" width="68" height="40" class="piece vive"/><path d="M20 26H80M20 36H80M20 46H80" class="cloture"/>${doigt(62, 40)}`],
  ['Agir : l’envoyer quelque part', 'Le bouton Agir commande ton personnage. Touche le sol : ton personnage s’y rend, et un petit anneau montre où il va. En marchant, il lève la brume autour de lui ; touche dans la brume pour aller voir plus loin. S’il ne peut pas y aller, il s’arrête au plus près et te dit pourquoi. S’il est sorti de l’écran, ou caché sous un toit, le bouton Moi te ramène à lui. Pour l’envoyer dans une maison, touche son toit, puis le sol ; un mur referme.', `<path d="M22 54C36 50 44 34 70 26" class="fleche"/><circle cx="22" cy="54" r="6" class="rond"/>${doigt(72, 25)}`],
  ['Agir : tenir le doigt', 'Tiens le doigt sur un arbre, un chantier, un champ, un feu : ses actions paraissent à côté. Glisse jusqu’à une ligne et lève le doigt, ou lève-le d’abord puis touche la ligne. Touche à côté pour refermer.', `<circle cx="30" cy="38" r="14" class="onde"/><rect x="54" y="12" width="36" height="48" rx="6" class="piece"/><rect x="54" y="28" width="36" height="16" class="piece vive"/>${doigt(30, 38)}`],
  ['Récolter et ranger', 'En Agir, tiens le doigt sur un arbre, un rocher ou un buisson, puis choisis Couper, Casser ou Ramasser : ton personnage y va et travaille. Il rapporte ce qu’il a pris à ta réserve : pose un bûcher ou un tas de pierres dans Construire, Jardin, Abris. Sans réserve, tout reste posé à terre, sans se perdre.', `<circle cx="28" cy="32" r="14" class="onde"/><rect x="66" y="26" width="22" height="20" class="piece vive"/>${fleche('M42 38H62')}${doigt(28, 34)}`],
  ['Paille, osier, argile, racines', 'En Agir, tiens le doigt sur des hautes herbes ou des roseaux pour les faucher : ils donnent la paille des toits. Une fougère a des racines qui se mangent, la berge de l’argile, du sable et de l’osier. Fais de même sur le sol nu pour voir ce qu’on y trouve.', `<path d="M20 58c0-14 4-22 8-30M30 58c0-12 2-20 0-34M40 58c0-14-4-20-8-28" class="cloture"/><path d="M56 58C66 50 78 52 92 46" class="fleche"/>${doigt(32, 34)}`],
  ['Pendant qu’il travaille', 'En Agir, touche le sol : il y va, y reste un moment, puis reprend son travail tout seul. Tiens de nouveau le doigt sur l’arbre pour voir où il en est, ou pour l’arrêter. Les travaux se font dans l’ordre où tu les demandes ; manger, dormir et aller quelque part passent tout de suite. Un endroit où il a tout ramassé se regarnit en quelques jours.', `<circle cx="30" cy="30" r="14" class="onde"/><path d="M30 18a12 12 0 1 1-12 12" class="fleche"/>${fleche('M44 40C54 52 66 54 78 52')}${doigt(80, 52)}`],
  ...OUVRIERS,
  ['Le royaume', 'En haut : ton bois, tes pierres, tes jours de nourriture et tes pièces. Le bouton Royaume montre tout ce que tu as, où c’est rangé et les travaux demandés. Le temps continue pendant que tu lis.', `<rect x="14" y="14" width="72" height="16" class="piece vive"/><path d="M30 58h40M30 52l-4-14 12 7 12-10 12 10 12-7-4 14" class="fleche"/>`],
  ['Se repérer', 'La petite carte ronde, en bas à gauche, montre les environs de ton personnage. Touche-la pour ouvrir la grande : touche un endroit pour t’y rendre, ou Maison pour rentrer chez toi.', `<rect x="28" y="12" width="44" height="46" class="piece vive"/>${fleche('M40 46L58 26')}${doigt(60, 24)}`],
];
/** Deux doigts qui glissent ensemble. */
export const schemaDeuxDoigts = (): HTMLElement => schema(`${fleche('M34 44L58 24')}${fleche('M52 54L76 34')}${doigt(32, 46)}${doigt(50, 56)}`);

/** Le panneau des touches, tiré de la table des raccourcis. */
function touches(carte: boolean): HTMLElement {
  const montres = RACCOURCIS.filter((r) => !r.discret && (carte || !r.carte));
  const groupes = [...new Set(montres.map((r) => r.groupe))];
  const nom = (t: Touche): string => nomTouche(t, dispositionClavier(), surMac());
  const ligne = (noms: string[], libelle: string): HTMLElement => h('div', 'raccourci', h('span', 'noms', ...noms.map((n) => h('kbd', '', n))), h('span', '', libelle));
  return h('div', 'groupes',
    ...groupes.map((g) => h('section', '', h('h2', '', g), ...montres.filter((r) => r.groupe === g).map((r) => ligne(r.affiche ? [r.affiche] : [...new Set(r.touches.map(nom))], (carte && r.libelleCarte) || r.libelle)))),
    h('section', '', h('h2', '', 'Souris'), ...SOURIS.map(([geste, effet]) => ligne([geste], effet))));
}

export interface Aide {
  element: HTMLElement;
  ouvrir(): void;
}

/** Au doigt, les gestes ; au clavier, les touches et la souris. */
export function creerAide(fermer: () => void, perdue: () => boolean, carte = false): Aide {
  const garde = h('p', 'phrase');
  const fiches = [...(carte ? GESTES_CARTE : []), ...GESTES].map(([titre, texte, dessin]) => h('div', 'geste', schema(dessin), h('div', '', h('h2', '', titre), h('p', '', texte))));
  const auClavier = h('div', 'si-clavier');
  const retour = bouton('retour', fermer, icone('retour'), h('span', '', 'Retour'));
  const element = h('div', 'plein aide',
    h('header', '', retour, h('h1', 'si-doigt', 'Les gestes'), h('h1', 'si-clavier', 'Clavier et souris')),
    h('div', 'contenu', h('div', 'si-doigt gestes', ...fiches), auClavier, garde));
  element.hidden = true;
  return {
    element,
    ouvrir() {
      // Refait à chaque fois : la disposition du clavier a pu être lue entre-temps.
      auClavier.replaceChildren(touches(carte));
      garde.textContent = `Tu peux toujours revenir en arrière avec Annuler. ${perdue() ? 'Ici, ta partie ne s’enregistre pas : avant de fermer la page, ouvre le Menu, puis « Sauvegarder ailleurs ».' : 'Ta partie s’enregistre toute seule.'}`;
      element.hidden = false;
      retour.focus({ preventScroll: true });
    },
  };
}
