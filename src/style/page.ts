import { type EntreeCatalogue, type GroupeCatalogue, listerCatalogue, texteNiveau } from '../catalogue';
import { ADRESSES } from '../catalogue/config';
import { h, icone, lien, pluriel } from '../catalogue/dom';
import { creerOnglets, creerTitre } from '../catalogue/entete';
import { listerFinitions } from '../catalogue/finitions';
import { momentAffiche } from '../catalogue/moment';
import { creerPeintre } from '../catalogue/peintre';
import { dessinerFinition, dessinerVignette, hauteurCadre, placeReelle, preparerVignette } from '../catalogue/vignette';
import { CADRE_MAISON, type Maison, PIECE, type Source, peindreMaison, peindrePiece, peindreTerrain } from './scenes';

/**
 * Planche de style : le jeu tel qu'il se verra, puis tout ce qui monte avec la richesse. Les rangées viennent des données.
 * Options pour les captures : ?nuit ou ?jour, et ?tout (tout peindre d'emblée).
 */
const manques = h('aside', 'a-completer', h('h2', '', 'À compléter'));
manques.hidden = true;
function signaler(message: string): void {
  console.error(message);
  manques.hidden = false;
  manques.append(h('p', '', message));
}
const catalogue = listerCatalogue();
catalogue.signalements.forEach(signaler);
const peintre = creerPeintre(momentAffiche() === 'nuit', signaler);

function toile(nom: string, peindre: (c: HTMLCanvasElement, nuit: boolean) => void, o: { rapport?: number; toujours?: 'jour' | 'nuit'; guet?: Element; cle?: string; preparer?: () => boolean } = {}): HTMLCanvasElement {
  const c = h('canvas');
  c.setAttribute('role', 'img');
  c.setAttribute('aria-label', nom);
  if (o.rapport) c.style.aspectRatio = String(o.rapport);
  peintre.poser(c, peindre, { nom, toujours: o.toujours, guet: o.guet, cle: o.cle, preparer: o.preparer });
  return c;
}
const legende = (titre: string, ...lignes: string[]): HTMLElement => h('figcaption', '', h('b', '', titre), ...lignes.map((l) => h('span', 'sous', l)));
const carte = (titre: string, detail: string, ...contenu: HTMLElement[]): HTMLElement => h('div', 'carte', h('h3', '', titre, detail && h('small', '', detail)), ...contenu);
const fleche = (): HTMLElement => h('span', 'fleche', icone('fleche'));

// ── Rangées tirées des données ──
/** Du plus modeste au plus riche ; une flèche à chaque changement de niveau. `reelle` : ajoute les deux tailles sur téléphone. */
function montee(liste: readonly EntreeCatalogue[], reelle: boolean): HTMLElement {
  const rangee = h('div', 'montee');
  // À mi-chemin entre la même échelle pour tous et un gros plan de chacun : le plus grand reste le plus grand, le plus petit reste lisible.
  const plusHaut = reelle ? Math.max(...liste.map(hauteurCadre)) : 0;
  liste.forEach((e, i) => {
    const precedent = liste[i - 1];
    if (precedent && precedent.niveau !== e.niveau) rangee.append(fleche());
    const hauteur = reelle ? Math.sqrt(plusHaut * hauteurCadre(e)) : undefined;
    const dessin = (c: HTMLCanvasElement, nuit: boolean): void => dessinerVignette(c, e, 0, nuit, hauteur);
    const figure = h('figure', '', toile(e.nom, dessin, { guet: rangee, cle: `${e.cle}-0-${hauteur ?? ''}` }), legende(e.nom, `Niveau ${e.niveau ?? '?'}`));
    if (reelle) {
      const place = placeReelle(e);
      figure.append(h('div', 'reel', ...[40, 24].map((pxParM) => {
        const c = toile(`${e.nom}, taille sur téléphone`, (x, nuit) => dessinerVignette(x, e, 0, nuit, place.h), { guet: rangee });
        c.style.width = `${Math.round(place.l * pxParM)}px`;
        c.style.height = `${Math.round(place.h * pxParM)}px`;
        return c;
      })));
    }
    rangee.append(figure);
  });
  return rangee;
}
/** Le même buffet et la même chaise, du bois brut aux pierres serties. */
function monteeFinitions(): HTMLElement {
  const rangee = h('div', 'montee finitions');
  listerFinitions().forEach((f, i) => {
    if (i) rangee.append(fleche());
    rangee.append(h('figure', '', toile(f.nom, (c, nuit) => dessinerFinition(c, f.id, nuit), { guet: rangee, cle: f.ancre }), legende(f.nom, texteNiveau(f.niveau))));
  });
  return rangee;
}
const modeles = (e: EntreeCatalogue): HTMLElement =>
  carte(e.nom, e.niveau === undefined ? '' : texteNiveau(e.niveau), h('div', 'modeles', ...e.modeles.map((nom, i) =>
    h('figure', '', toile(`${e.nom} : ${nom}`, (c, nuit) => dessinerVignette(c, e, i, nuit), { cle: `${e.cle}-${i}-`, preparer: () => preparerVignette(e) }), h('figcaption', '', nom)))));

const materiaux = catalogue.sections.filter((s) => s.groupes.some((g) => g.entrees.some((e) => ['mur', 'sol', 'toit', 'ouverture'].includes(e.source))));
const meubles = catalogue.sections.filter((s) => s.groupes.some((g) => g.entrees.some((e) => e.source === 'meuble'))).flatMap((s) => s.groupes);
const dehors = catalogue.sections.filter((s) => s.groupes.some((g) => g.entrees.some((e) => e.source === 'exterieur' || e.source === 'mobilier')));
const titreDe = (s: { titre: string; groupes: readonly GroupeCatalogue[] }, g: GroupeCatalogue): string => (s.groupes.filter((x) => x.entrees.length).length > 1 && g.titre ? g.titre : s.titre);

/** Le plus haut niveau déjà dessiné. */
const sommet = (groupes: readonly GroupeCatalogue[]): number => Math.max(...groupes.flatMap((g) => g.entrees).map((e) => e.niveau ?? 1));

// ── Maisons ──
const maisonEtape = (nom: Maison, titre: string, niveau: string, texte: string): HTMLElement =>
  h('figure', '', ...(['ferme', 'ouvert'] as const).map((toit) =>
    toile(`${titre}, toit ${toit === 'ferme' ? 'fermé' : 'ouvert'}`, (c, nuit) => peindreMaison(c, nom, toit, nuit), { rapport: CADRE_MAISON.l / CADRE_MAISON.h })),
  legende(titre, niveau, texte));

const piece = (source: Source, titre: string, texte: string): HTMLElement =>
  h('figure', '', toile(`Pièce éclairée : ${titre}`, (c) => peindrePiece(c, source), { rapport: PIECE.l / PIECE.h, toujours: 'nuit' }), legende(titre, texte));

const terrain = (moment: 'jour' | 'nuit', titre: string): HTMLElement =>
  h('figure', `de-${moment}`, toile(titre, peindreTerrain, { toujours: moment }), legende(titre));

// ── Page ──
const SECTIONS: { id: string; onglet: string; titre: string; contenu: (HTMLElement | string)[] }[] = [
  { id: 'terrain', onglet: 'Terrain', titre: 'Un terrain, assemblé comme dans le jeu', contenu: [
    'Un carré de 20 mètres de côté. En haut à gauche, la maison d’artisan sans son toit, meublée ; en bas à droite, la chaumière sous son chaume. Entre les deux, un puits, un potager et un pommier ; au bord de la route, un étal et ses fanions. Tout est vu du dessus, le même terrain de jour et de nuit.',
    h('div', 'terrains', terrain('jour', 'De jour'), terrain('nuit', 'De nuit')),
  ] },
  { id: 'maisons', onglet: 'Maisons', titre: 'Les maisons, du paysan à l’artisan', contenu: [
    'Chaque maison avec son toit, puis toit ouvert. Même échelle : la seconde est vraiment plus grande.',
    h('div', 'carte maisons', maisonEtape('chaumiere', 'Chaumière', texteNiveau(1), 'Bois, terre battue et chaume. Une salle et une réserve.'), fleche(),
      maisonEtape('artisan', 'Maison d’artisan', texteNiveau(3), 'Pierre, plancher et tuiles. Salle, chambre et atelier.')),
    `Les maisons plus riches viendront aux prochaines étapes. De quoi les bâtir est déjà dessiné : les murs, sols, toits, portes et fenêtres vont jusqu’au niveau ${sommet(materiaux.flatMap((s) => s.groupes))}, les meubles jusqu’au niveau ${sommet(meubles)}.`,
  ] },
  { id: 'meubles', onglet: 'Meubles', titre: 'Les meubles montent avec la richesse', contenu: [
    'Une ligne par famille, du plus modeste au plus riche ; une flèche marque chaque montée de niveau. En petit, la vraie taille sur ton téléphone, de près puis de loin (40 et 24 pixels par mètre).',
    h('div', 'cartes', ...meubles.map((g) => carte(g.titre ?? '', '', montee(g.entrees, true)))),
  ] },
  { id: 'finitions', onglet: 'Finitions', titre: 'Les finitions : du bois brut aux pierres serties', contenu: [
    'Un meuble peut aussi devenir plus beau sans changer de forme. Voici le même buffet et la même chaise dans les neuf finitions, une par niveau de richesse. La rangée défile de côté.',
    h('div', 'carte', monteeFinitions()),
  ] },
  { id: 'modeles', onglet: 'Modèles', titre: 'Les modèles d’un même meuble', contenu: [
    'Même prix, même taille : seule l’allure change. De quoi rendre chaque maison différente.',
    h('div', 'cartes', ...meubles.flatMap((g) => g.entrees).map(modeles)),
  ] },
  { id: 'materiaux', onglet: 'Matériaux', titre: 'Murs, sols, toits, portes et fenêtres', contenu: [
    'Du plus modeste au plus riche, de la chaumière au palais. Chaque rangée défile de côté.',
    ...materiaux.flatMap((s) => s.groupes.map((g) => carte(titreDe(s, g), pluriel(g.entrees.length, 'sorte'), montee(g.entrees, false)))),
  ] },
  { id: 'exterieur', onglet: 'Extérieur', titre: 'L’extérieur', contenu: [
    'Tout ce qui se pose ou se trace autour des maisons, dans tous ses modèles, famille par famille.',
    ...dehors.flatMap((s) => s.groupes.filter((g) => g.entrees.length).flatMap((g) => [h('h3', 'sous-titre', titreDe(s, g)), h('div', 'cartes', ...g.entrees.map(modeles))])),
  ] },
  { id: 'nuit', onglet: 'Lumière de nuit', titre: 'La lumière de nuit', contenu: [
    'La même pièce, la même nuit : seule la source de lumière change. La clarté vient toujours des objets qui éclairent.',
    h('div', 'pieces', piece('bougie', 'Une bougie', 'Un petit rond chaud, le reste dans l’ombre.'), piece('torche', 'Une torche', 'Contre le mur, un halo qui danse.'), piece('lanterne', 'Une lanterne', 'La table et ses abords se voient bien.'), piece('chandelier', 'Un chandelier', 'Trois bougies : la lumière porte plus loin.'), piece('atre_pierre', 'Un âtre', 'Toute la pièce est dorée.')),
  ] },
];

const onglets = creerOnglets('Sections', SECTIONS.map((s) => ({ ancre: s.id, texte: s.onglet })));
const entete = h('header', 'entete', creerTitre('Planche de style', [{ texte: 'Catalogue', adresse: ADRESSES.catalogue }], (nuit) => peintre.changerNuit(nuit)), onglets.barre);
const sections = SECTIONS.map((s) => {
  const e = h('section', '', h('h2', '', s.titre), ...s.contenu.map((c) => (typeof c === 'string' ? h('p', '', c) : c)));
  e.id = s.id;
  return e;
});
const debut = h('div', 'debut', h('h1', '', 'Planche de style'), h('p', '', 'À quoi ressemble le royaume, et comment il s’embellit quand ses habitants s’enrichissent.'));
debut.id = 'accueil';
document.body.append(entete, h('main', '', debut, ...sections,
  h('footer', 'pied', ADRESSES.catalogue ? lien(ADRESSES.catalogue, '', 'Voir toutes les fiches du catalogue') : 'Fin de la planche.')), manques);

const mesurerEntete = (): void => {
  for (const s of sections) s.style.scrollMarginTop = `${entete.offsetHeight - 14}px`;
};
mesurerEntete();
window.addEventListener('resize', mesurerEntete);

/** L'onglet suit la section qui occupe le haut de l'écran. */
const suivre = (): void => {
  const passee = sections.filter((s) => s.getBoundingClientRect().top < entete.offsetHeight + 60).pop();
  onglets.activer(passee?.id ?? '');
};
window.addEventListener('scroll', suivre, { passive: true });

// Les liens internes sont suivis ici : dans un cadre, le navigateur ne le fait pas toujours.
document.addEventListener('click', (clic) => {
  const a = (clic.target as Element).closest<HTMLAnchorElement>('a[href^="#"]');
  if (!a) return;
  clic.preventDefault();
  if (a.hash === '#accueil') scrollTo(0, 0);
  else document.getElementById(a.hash.slice(1))?.scrollIntoView();
});

if (new URLSearchParams(location.search).has('tout')) {
  document.body.classList.add('capture');
  peintre.toutPeindre();
  document.body.dataset.pret = 'oui';
} else if (location.hash) document.getElementById(location.hash.slice(1))?.scrollIntoView();
suivre();
