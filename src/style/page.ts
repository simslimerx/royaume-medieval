import { SAISONS } from '../carte/contrat';
import { type EntreeCatalogue, type GroupeCatalogue, listerCatalogue, rangerCatalogue, sansLesMaisons, texteNiveau } from '../catalogue';
import { MAISONS_BRANCHEES } from '../jeu/interface/ajouts';
import { ADRESSES } from '../catalogue/config';
import { creerAtelier } from '../catalogue/atelier';
import { h, icone, lien, lienPage, pluriel } from '../catalogue/dom';
import { creerOnglets, creerTitre } from '../catalogue/entete';
import { listerFinitions } from '../catalogue/finitions';
import { ajouterNature } from '../catalogue/nature';
import { NOMS_SAISONS, changeAvecSaisons } from '../catalogue/saisons';
import { listerRessources } from '../catalogue/ressources';
import { momentAffiche } from '../catalogue/moment';
import { creerPeintre } from '../catalogue/peintre';
import { hauteurCadre, placeReelle, preparerVignette } from '../catalogue/vignette';
import { type DemandeStyle, executerStyle } from './demandes';
import Ouvrier from './ouvrier?worker&inline';
import { CADRE_MAISON, type Maison, PIECE, type Source } from './scenes';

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
const catalogue = ajouterNature(rangerCatalogue(listerCatalogue(MAISONS_BRANCHEES ? undefined : sansLesMaisons())));
catalogue.signalements.forEach(signaler);
const capture = new URLSearchParams(location.search).has('tout');
const peintre = creerPeintre(momentAffiche() === 'nuit', signaler, { avance: 2000, atelier: capture ? undefined : creerAtelier<never>(() => new Ouvrier()) });

function toile(nom: string, demande: DemandeStyle, o: { rapport?: number; toujours?: 'jour' | 'nuit'; guet?: Element; preparer?: () => boolean } = {}): HTMLCanvasElement {
  const c = h('canvas');
  c.setAttribute('role', 'img');
  c.setAttribute('aria-label', nom);
  if (o.rapport) c.style.aspectRatio = String(o.rapport);
  peintre.poser(c, (canevas, nuit) => executerStyle(canevas, demande, nuit), { nom, demande, cle: JSON.stringify(demande), toujours: o.toujours, guet: o.guet, preparer: o.preparer });
  return c;
}
const legende = (titre: string, ...lignes: string[]): HTMLElement => h('figcaption', '', h('b', '', titre), ...lignes.map((l) => h('span', 'sous', l)));
/** Une carte : hors de l'écran, le navigateur la met de côté (voir `reserver`). */
function carte(titre: string, detail: string, contenu: (guet: HTMLElement) => HTMLElement[]): HTMLElement {
  const e = h('div', 'carte', titre && h('h3', '', titre, detail && h('small', '', detail)));
  e.append(...contenu(e));
  return e;
}
/**
 * Mesure des cartes tout juste dépliées, puis les laisse mettre de côté quand elles sont loin de l'écran : leur hauteur exacte
 * reste réservée, la page ne bouge pas.
 */
function reserver(racine: Element): void {
  const cartes = [...racine.querySelectorAll<HTMLElement>('.carte:not(.maisons)')];
  for (const c of cartes) c.classList.remove('de-cote');
  const hauteurs = cartes.map((c): number => {
    const s = getComputedStyle(c);
    return c.getBoundingClientRect().height - [s.paddingTop, s.paddingBottom, s.borderTopWidth, s.borderBottomWidth].reduce((t, v) => t + parseFloat(v), 0);
  });
  cartes.forEach((c, i) => {
    if (hauteurs[i]! <= 0) return;
    c.style.containIntrinsicBlockSize = `${hauteurs[i]}px`;
    c.classList.add('de-cote');
  });
}
const fleche = (): HTMLElement => h('span', 'fleche', icone('fleche'));

// ── Rangées tirées des données ──
/** Du plus modeste au plus riche ; une flèche à chaque changement de niveau. `reelle` : ajoute les deux tailles sur téléphone. */
function montee(liste: readonly EntreeCatalogue[], reelle: boolean, guet: HTMLElement): HTMLElement {
  const rangee = h('div', 'montee');
  // À mi-chemin entre la même échelle pour tous et un gros plan de chacun : le plus grand reste le plus grand, le plus petit reste lisible.
  const plusHaut = reelle ? Math.max(...liste.map(hauteurCadre)) : 0;
  liste.forEach((e, i) => {
    const precedent = liste[i - 1];
    if (precedent && precedent.niveau !== e.niveau) rangee.append(fleche());
    const hauteur = reelle ? Math.sqrt(plusHaut * hauteurCadre(e)) : undefined;
    const figure = h('figure', '', toile(e.nom, { genre: 'vignette', cle: e.cle, modele: 0, hauteur }, { guet }), legende(e.nom, `Niveau ${e.niveau ?? '?'}`));
    if (reelle) {
      const place = placeReelle(e);
      figure.append(h('div', 'reel', ...[40, 24].map((pxParM) => {
        const c = toile(`${e.nom}, taille sur téléphone`, { genre: 'vignette', cle: e.cle, modele: 0, hauteur: place.h }, { guet });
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
function monteeFinitions(guet: HTMLElement): HTMLElement {
  const rangee = h('div', 'montee finitions');
  listerFinitions().forEach((f, i) => {
    if (i) rangee.append(fleche());
    rangee.append(h('figure', '', toile(f.nom, { genre: 'finition', id: f.id }, { guet }), legende(f.nom, texteNiveau(f.niveau))));
  });
  return rangee;
}
const modeles = (e: EntreeCatalogue): HTMLElement =>
  carte(e.nom, e.niveau === undefined ? '' : texteNiveau(e.niveau), (guet) => [h('div', 'modeles', ...e.modeles.map((nom, i) =>
    h('figure', '', toile(`${e.nom} : ${nom}`, { genre: 'vignette', cle: e.cle, modele: i }, { guet, preparer: () => preparerVignette(e) }), h('figcaption', '', nom))))]);

const materiaux = catalogue.sections.filter((s) => s.groupes.some((g) => g.entrees.some((e) => ['mur', 'sol', 'toit', 'ouverture'].includes(e.source))));
const meubles = catalogue.sections.filter((s) => s.groupes.some((g) => g.entrees.some((e) => e.source === 'meuble'))).flatMap((s) => s.groupes);
const dehors = catalogue.sections.filter((s) => s.groupes.some((g) => g.entrees.some((e) => e.source === 'exterieur' || e.source === 'mobilier')));
const sauvages = catalogue.sections.find((s) => s.id === 'nature')!.groupes;
const titreDe = (s: { titre: string; groupes: readonly GroupeCatalogue[] }, g: GroupeCatalogue): string => (s.groupes.filter((x) => x.entrees.length).length > 1 && g.titre ? g.titre : s.titre);

/** Le même objet du printemps à l'hiver. */
const quatreSaisons = (e: EntreeCatalogue): HTMLElement =>
  carte(e.nom, '', (guet) => [h('div', 'saisons', ...SAISONS.map((saison) => h('figure', '',
    toile(`${e.nom} : ${NOMS_SAISONS[saison]}`, { genre: 'vignette', cle: e.cle, modele: 0, saison }, { guet, preparer: () => preparerVignette(e) }), h('figcaption', '', NOMS_SAISONS[saison]))))]);
const saisonnieres = catalogue.sections.map((s) => ({ s, entrees: s.groupes.flatMap((g) => g.entrees).filter(changeAvecSaisons) })).filter((x) => x.entrees.length);

/** Le plus haut niveau déjà dessiné. */
const sommet = (groupes: readonly GroupeCatalogue[]): number => Math.max(...groupes.flatMap((g) => g.entrees).map((e) => e.niveau ?? 1));

// ── Maisons ──
const maisonEtape = (nom: Maison, titre: string, niveau: string, texte: string): HTMLElement =>
  h('figure', '', ...(['ferme', 'ouvert'] as const).map((toit) =>
    toile(`${titre}, toit ${toit === 'ferme' ? 'fermé' : 'ouvert'}`, { genre: 'maison', nom, toit }, { rapport: CADRE_MAISON.l / CADRE_MAISON.h })),
  legende(titre, niveau, texte));

const piece = (source: Source, titre: string, texte: string): HTMLElement =>
  h('figure', '', toile(`Pièce éclairée : ${titre}`, { genre: 'piece', source }, { rapport: PIECE.l / PIECE.h, toujours: 'nuit' }), legende(titre, texte));

const terrain = (moment: 'jour' | 'nuit', titre: string): HTMLElement =>
  h('figure', `de-${moment}`, toile(titre, { genre: 'terrain' }, { toujours: moment }), legende(titre));

// ── Page ──
/** Partie repliable : son contenu n'est construit qu'à la première ouverture. */
interface Pli {
  element: HTMLDetailsElement;
  ouvrir(): void;
}
function plier(titre: HTMLElement, construire: () => (HTMLElement | string)[], classe = ''): Pli {
  const corps = h('div', 'corps');
  const element = h('details', classe, h('summary', '', titre, icone('suite')), corps);
  let vide = true;
  const remplir = (): void => {
    if (!vide) return;
    vide = false;
    corps.append(...construire().map((c) => (typeof c === 'string' ? h('p', '', c) : c)));
  };
  // Au clic, avant que le navigateur ne déplie : la partie s'ouvre déjà remplie.
  element.firstElementChild!.addEventListener('click', remplir);
  element.addEventListener('toggle', () => {
    if (!element.open) return;
    remplir();
    reserver(element);
  });
  return { element, ouvrir: () => { remplir(); element.open = true; } };
}
/** Une famille repliée dans une longue partie. */
const famille = (titre: string, nombre: number, construire: () => HTMLElement[]): HTMLElement => {
  const pli = plier(h('h3', '', titre, h('small', '', String(nombre))), construire, 'famille');
  if (capture) pli.ouvrir();
  return pli.element;
};
const niveauxAtteints = [sommet(materiaux.flatMap((s) => s.groupes)), sommet(meubles)] as const;

const SECTIONS: { id: string; onglet: string; titre: string; contenu: () => (HTMLElement | string)[] }[] = [
  { id: 'terrain', onglet: 'Terrain', titre: 'Un terrain, assemblé comme dans le jeu', contenu: () => [
    h('div', 'terrains', terrain('jour', 'De jour'), terrain('nuit', 'De nuit')),
    'Un carré de 20 mètres de côté. En haut à gauche, la maison d’artisan sans son toit, meublée ; en bas à droite, la chaumière sous son chaume. Entre les deux, un puits, un potager et un pommier ; au bord de la route, un étal et ses fanions. Tout est vu du dessus, le même terrain de jour et de nuit.',
  ] },
  { id: 'maisons', onglet: 'Maisons', titre: 'Les maisons, du paysan à l’artisan', contenu: () => [
    'Chaque maison avec son toit, puis toit ouvert. Même échelle : la seconde est vraiment plus grande.',
    h('div', 'carte maisons', maisonEtape('chaumiere', 'Chaumière', texteNiveau(1), 'Bois, terre battue et chaume. Une salle et une réserve.'), fleche(),
      maisonEtape('artisan', 'Maison d’artisan', texteNiveau(3), 'Pierre, plancher et tuiles. Salle, chambre et atelier.')),
    `Pour bâtir plus riche, tout est là : ${niveauxAtteints[0] === niveauxAtteints[1] ? `les murs, sols, toits, portes, fenêtres et meubles vont jusqu’au niveau ${niveauxAtteints[0]}` : `les murs, sols, toits, portes et fenêtres vont jusqu’au niveau ${niveauxAtteints[0]}, et les meubles jusqu’au niveau ${niveauxAtteints[1]}`}.`,
  ] },
  { id: 'meubles', onglet: 'Meubles', titre: 'Les meubles montent avec la richesse', contenu: () => [
    'Une ligne par famille, du plus modeste au plus riche ; une flèche marque chaque montée de niveau. En petit, la vraie taille sur ton téléphone, de près puis de loin (40 et 24 pixels par mètre).',
    h('div', 'cartes', ...meubles.map((g) => carte(g.titre ?? '', '', (guet) => [montee(g.entrees, true, guet)]))),
  ] },
  { id: 'finitions', onglet: 'Finitions', titre: 'Les finitions : du bois brut aux pierres serties', contenu: () => [
    'Un meuble peut aussi devenir plus beau sans changer de forme. Voici le même buffet et la même chaise dans les neuf finitions, une par niveau de richesse. La rangée défile de côté.',
    carte('', '', (guet) => [monteeFinitions(guet)]),
  ] },
  { id: 'modeles', onglet: 'Modèles', titre: 'Les modèles d’un même meuble', contenu: () => [
    'Même prix, même taille : seule l’allure change. De quoi rendre chaque maison différente.',
    ...meubles.map((g) => famille(g.titre ?? '', g.entrees.length, () => [h('div', 'cartes', ...g.entrees.map(modeles))])),
  ] },
  { id: 'materiaux', onglet: 'Matériaux', titre: 'Murs, sols, toits, portes et fenêtres', contenu: () => [
    'Du plus modeste au plus riche, de la chaumière au palais. Chaque rangée défile de côté.',
    ...materiaux.flatMap((s) => s.groupes.map((g) => carte(titreDe(s, g), pluriel(g.entrees.length, 'sorte'), (guet) => [montee(g.entrees, false, guet)]))),
  ] },
  { id: 'ressources', onglet: 'Ressources', titre: 'Les ressources, une image pour chacune', contenu: () => [
    'Ce qu’on récolte, fabrique ou achète. Les mêmes images servent dans les listes et dans les recettes.',
    ...listerRessources().filter((g) => g.entrees.length).map((g) => carte(g.titre, pluriel(g.entrees.length, 'image'), (guet) => [h('div', 'images', ...g.entrees.map((r) =>
      h('figure', '', toile(r.nom, { genre: 'ressource', id: r.id }, { guet }), h('figcaption', '', r.nom))))])),
  ] },
  { id: 'exterieur', onglet: 'Extérieur', titre: 'L’extérieur', contenu: () => [
    'Tout ce qui se pose ou se trace autour des maisons, dans tous ses modèles, famille par famille.',
    ...dehors.flatMap((s) => s.groupes.filter((g) => g.entrees.length).map((g) => famille(titreDe(s, g), g.entrees.length, () => [h('div', 'cartes', ...g.entrees.map(modeles))]))),
  ] },
  { id: 'saisons', onglet: 'Saisons', titre: 'Les saisons', contenu: () => [
    'Le même arbre, le même potager, le même toit, au cœur de chaque saison. Dans le jeu, une saison se fond dans la suivante en plusieurs jours.',
    ...saisonnieres.map(({ s, entrees }) => famille(s.titre, entrees.length, () => [h('div', 'cartes', ...entrees.map(quatreSaisons))])),
  ] },
  { id: 'nature', onglet: 'Nature sauvage', titre: 'La nature sauvage', contenu: () => [
    'Ce qu’on rencontre sur la carte en explorant : des lieux à découvrir, des animaux, des rochers. Rien de tout cela ne s’achète.',
    ...sauvages.map((g) => famille(g.titre ?? '', g.entrees.length, () => [h('div', 'cartes', ...g.entrees.map(modeles))])),
  ] },
  { id: 'nuit', onglet: 'Lumière de nuit', titre: 'La lumière de nuit', contenu: () => [
    'La même pièce, la même nuit : seule la source de lumière change. La clarté vient toujours des objets qui éclairent.',
    h('div', 'pieces', piece('bougie', 'Une bougie', 'Un petit rond chaud, le reste dans l’ombre.'), piece('torche', 'Une torche', 'Contre le mur, un halo qui danse.'), piece('lanterne', 'Une lanterne', 'La table et ses abords se voient bien.'), piece('chandelier', 'Un chandelier', 'Trois bougies : la lumière porte plus loin.'), piece('atre_pierre', 'Un âtre', 'Toute la pièce est dorée.')),
  ] },
];

const onglets = creerOnglets('Sections', SECTIONS.map((s) => ({ ancre: s.id, texte: s.onglet })));
const entete = h('header', 'entete', creerTitre('Planche de style', [{ texte: 'Catalogue', adresse: ADRESSES.catalogue }], (nuit) => peintre.changerNuit(nuit)), onglets.barre);
const plis = SECTIONS.map((s) => {
  const pli = plier(h('h2', '', s.titre), s.contenu, 'partie');
  pli.element.id = s.id;
  return pli;
});
const sections = plis.map((p) => p.element);
const ouvrir = new Map(plis.map((p) => [p.element.id, p.ouvrir]));
if (capture) plis.forEach((p) => p.ouvrir());
else plis[0]!.ouvrir();
const sommaire = h('nav', 'sommaire', ...SECTIONS.map((s) => lien(`#${s.id}`, '', s.onglet, icone('suite'))));
sommaire.setAttribute('aria-label', 'Sommaire');
const debut = h('div', 'debut', h('h1', '', 'Planche de style'), h('p', '', 'À quoi ressemble le royaume, et comment il s’embellit quand ses habitants s’enrichissent.'),
  sommaire);
debut.id = 'accueil';
document.body.append(entete, h('main', '', debut, ...sections,
  h('footer', 'pied', ADRESSES.catalogue ? lienPage(ADRESSES.catalogue, '', 'Voir toutes les fiches du catalogue') : 'Fin de la planche.')), manques);

const mesurerEntete = (): void => {
  for (const s of sections) s.style.scrollMarginTop = `${entete.offsetHeight}px`;
};
mesurerEntete();
window.addEventListener('resize', mesurerEntete);
// Une autre largeur change les hauteurs réservées ; la barre d'adresse qui se replie, non.
let largeur = innerWidth;
window.addEventListener('resize', () => {
  if (innerWidth === largeur) return;
  largeur = innerWidth;
  for (const s of sections) if (s.open) reserver(s);
});

/** L'onglet suit la section qui occupe le haut de l'écran. */
const suivre = (): void => {
  const passee = sections.filter((s) => s.getBoundingClientRect().top < entete.offsetHeight + 60).pop();
  onglets.activer(passee?.id ?? '');
};
// Quelques fois par seconde suffisent : mesurer la page à chaque image coûte cher.
let suivi = 0;
window.addEventListener('scroll', () => {
  suivi ||= window.setTimeout(() => {
    suivi = 0;
    suivre();
  }, 150);
}, { passive: true });

// Les liens internes sont suivis ici : dans un cadre, le navigateur ne le fait pas toujours.
document.addEventListener('click', (clic) => {
  const a = (clic.target as Element).closest<HTMLAnchorElement>('a[href^="#"]');
  if (!a) return;
  clic.preventDefault();
  aller(a.hash.slice(1));
});
/** Ouvre une partie et l'amène sous les yeux. */
function aller(ancre: string): void {
  if (ancre === 'accueil') return scrollTo(0, 0);
  ouvrir.get(ancre)?.();
  document.getElementById(ancre)?.scrollIntoView();
}
if (capture) {
  document.body.classList.add('capture');
  peintre.toutPeindre();
  document.body.dataset.pret = 'oui';
} else if (location.hash) aller(location.hash.slice(1));
suivre();
