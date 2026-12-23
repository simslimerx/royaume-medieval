import { NIVEAUX } from '../donnees/niveaux';
import { ADRESSES } from './config';
import { bouton, h, icone, lien, pluriel } from './dom';
import { creerOnglets, creerTitre } from './entete';
import {
  type EntreeCatalogue, type SectionCatalogue, allureMaison, chercher, entreesDe, familleDe, filtrerCatalogue, listerCatalogue, memeNiveau, montrees, texteNiveau, texteTaille,
} from './index';
import { momentAffiche } from './moment';
import { creerPeintre } from './peintre';
import { dessinerVignette, preparerVignette } from './vignette';

/**
 * Page « Catalogue du royaume ». Une vue à la fois, choisie par l'ancre de l'adresse :
 * #accueil, #murs (une section), #niveaux, #niveau-3, #recherche, #meuble-lit-bois (une fiche).
 * Options pour les captures : ?nuit ou ?jour, et ?tout (tout peindre d'emblée).
 */
const catalogue = listerCatalogue();
const entrees = catalogue.sections.flatMap(entreesDe);
const fiches = new Map(entrees.map((e) => [e.ancre, e]));
const capture = new URLSearchParams(location.search).has('tout');

const manques = h('aside', 'a-completer', h('h2', '', 'À compléter'));
manques.hidden = true;
function signaler(message: string): void {
  console.error(message);
  manques.hidden = false;
  manques.append(h('p', '', message));
}
catalogue.signalements.forEach(signaler);
const peintre = creerPeintre(momentAffiche() === 'nuit', signaler);

/** Dernier modèle regardé de chaque fiche, pour le retrouver au retour. */
const modeleVu = new Map<string, number>();

function dessin(e: EntreeCatalogue, modele = 0, guet?: Element): HTMLCanvasElement {
  const c = h('canvas');
  c.setAttribute('aria-hidden', 'true');
  montrer(c, e, modele, guet);
  return c;
}
const montrer = (c: HTMLCanvasElement, e: EntreeCatalogue, modele: number, guet?: Element): void =>
  peintre.poser(c, (canevas, nuit) => dessinerVignette(canevas, e, modele, nuit), { nom: `${e.nom}, ${e.modeles[modele]}`, cle: `${e.cle}-${modele}`, preparer: () => preparerVignette(e), guet });

// ── Morceaux de page ──
const niveauDe = (e: EntreeCatalogue): string => (e.niveau === undefined ? '' : texteNiveau(e.niveau));

function vignette(e: EntreeCatalogue, modele?: number): HTMLElement {
  const a = lien(`#${e.ancre}`, 'vignette', dessin(e, modele), h('b', '', e.nom), modele !== undefined && h('span', 'sous', e.modeles[modele]!), h('span', 'sous', niveauDe(e)));
  if (modele !== undefined) a.dataset.modele = String(modele);
  return a;
}
const grille = (liste: readonly EntreeCatalogue[]): HTMLElement => h('div', 'grille', ...liste.map((e) => vignette(e)));
const petitLien = (e: EntreeCatalogue): HTMLElement =>
  lien(`#${e.ancre}`, 'lien', dessin(e), h('span', '', h('b', '', e.nom), h('span', 'sous', sectionDe(e).titre)));
const intro = (titre: string, texte: string): HTMLElement => h('div', 'intro', h('h1', '', titre), h('p', '', texte));
const groupe = (titre: string, liste: readonly EntreeCatalogue[]): HTMLElement =>
  h('section', 'groupe', h('h2', '', titre, h('small', '', String(liste.length))), grille(liste));

const visibles = (s: SectionCatalogue): EntreeCatalogue[] => s.groupes.flatMap(montrees);

/** Trois dessins pris au début, au milieu et à la fin ; une petite section montre aussi ses autres modèles. */
function exemples(liste: readonly EntreeCatalogue[]): HTMLElement {
  const premiers = liste.map((e) => ({ e, modele: 0 }));
  const autres = liste.flatMap((e) => e.modeles.slice(1).map((_, i) => ({ e, modele: i + 1 })));
  const tous = premiers.length >= 3 ? premiers : [...premiers, ...autres];
  const choix = tous.length <= 3 ? tous : [0, 1, 2].map((i) => tous[Math.round((i * (tous.length - 1)) / 2)]!);
  return h('span', 'exemples', ...choix.map((x) => dessin(x.e, x.modele)));
}
const carte = (ancre: string, titre: string, phrase: string, compte: string, liste: readonly EntreeCatalogue[]): HTMLElement =>
  lien(`#${ancre}`, 'categorie', exemples(liste), h('b', '', titre), h('span', 'sous', phrase), h('small', '', compte));

// ── Vues ──
function accueil(): HTMLElement[] {
  return [
    intro('Tout ce qui fait un royaume', 'Touche une image pour voir sa fiche, puis suis les liens.'),
    h('div', 'categories',
      ...catalogue.sections.map((s) => carte(s.id, s.titre, s.phrase, pluriel(visibles(s).length, 'fiche'), visibles(s))),
      carte('niveaux', 'Niveaux', 'Du paysan au roi : ce que la richesse débloque.', `${NIVEAUX.length} niveaux`,
        NIVEAUX.flatMap((n) => entrees.filter((e) => e.niveau === n.numero && e.source === 'toit').slice(0, 1)))),
    ...(ADRESSES.style ? [lien(ADRESSES.style, 'vers-style', h('span', '', h('b', '', 'Planche de style'), h('span', 'sous', 'Un terrain entier, les maisons et les meubles qui s’enrichissent.')), icone('suite'))] : []),
    h('footer', 'pied', `${pluriel(catalogue.nbElements, 'élément')}, ${pluriel(catalogue.nbModeles, 'modèle')} dessinés`),
  ];
}

function pageSection(s: SectionCatalogue): HTMLElement[] {
  const groupes = s.groupes.filter((g) => montrees(g).length);
  const n = visibles(s).length;
  return [
    intro(s.titre, `${s.phrase} ${pluriel(n, 'fiche')}${n > 1 ? ', du plus modeste au plus riche' : ''}.`),
    ...(groupes.length === 1 ? [h('section', 'groupe', grille(montrees(groupes[0]!)))] : groupes.map((g) => groupe(g.titre ?? s.titre, montrees(g)))),
  ];
}

/** Tous les niveaux, ou un seul détaillé par section. */
function pageNiveaux(numero?: number): HTMLElement[] {
  const puces = h('nav', 'puces', ...[undefined, ...NIVEAUX].map((n) => {
    const a = lien(n ? `#niveau-${n.numero}` : '#niveaux', '', n ? `${n.numero} · ${n.nom}` : 'Tous');
    if (n?.numero === numero) a.setAttribute('aria-current', 'true');
    return a;
  }));
  puces.setAttribute('aria-label', 'Niveau de richesse');
  // Le niveau choisi est amené sous les yeux une fois la page en place.
  requestAnimationFrame(() => {
    const a = puces.querySelector<HTMLElement>('[aria-current]')!;
    puces.scrollLeft = a.offsetLeft - (puces.clientWidth - a.offsetWidth) / 2;
  });
  const vide = (): HTMLElement => h('p', 'sous', 'Rien de dessiné à ce niveau pour l’instant : cela viendra aux prochaines étapes.');
  if (numero === undefined) {
    return [
      intro('Les neuf niveaux de richesse', 'Plus une famille s’enrichit, plus elle a de choix. Voici ce que chaque niveau débloque.'), puces,
      ...NIVEAUX.map((n) => {
        const liste = entreesDuNiveau(n.numero);
        return h('section', 'groupe', h('h2', '', lien(`#niveau-${n.numero}`, '', texteNiveau(n.numero), liste.length > 0 && h('small', '', pluriel(liste.length, 'fiche')))), liste.length ? grille(liste) : vide());
      }),
    ];
  }
  const { sections, nbElements } = filtrerCatalogue(catalogue, numero);
  const allure = allureMaison(numero);
  return [
    intro(texteNiveau(numero), `${allure ? `Maison prévue à ce niveau : ${allure[0]!.toLowerCase()}${allure.slice(1)} ` : ''}${nbElements ? `Débloque ${pluriel(nbElements, 'fiche')}.` : ''}`), puces,
    ...(nbElements ? sections.map((s) => groupe(s.titre, entreesDe(s))) : [h('div', 'rien', vide())]),
  ];
}
const entreesDuNiveau = (numero: number): EntreeCatalogue[] => entrees.filter((e) => e.niveau === numero);

function pageRecherche(texte: string): HTMLElement[] {
  const resultats = chercher(catalogue, texte);
  const n = resultats.reduce((s, r) => s + r.trouvailles.length, 0);
  if (!n) return [h('div', 'rien', h('h1', '', 'Rien trouvé'), h('p', '', 'Essaie un autre mot, par exemple : lit, chêne, tuiles.'))];
  return [
    intro(texte.trim() ? 'Résultats' : 'Tout le catalogue', `${pluriel(n, 'fiche')}.`),
    ...resultats.map((r) => h('section', 'groupe', h('h2', '', r.section.titre, h('small', '', String(r.trouvailles.length))),
      h('div', 'grille', ...r.trouvailles.map((t) => vignette(t.e, t.modele))))),
  ];
}

function pageFiche(e: EntreeCatalogue): HTMLElement[] {
  const section = sectionDe(e);
  const famille = section.groupes.find((g) => g.entrees.includes(e))?.titre;
  const grand = h('canvas');
  grand.setAttribute('role', 'img');
  const legende = h('p', '');
  legende.setAttribute('aria-live', 'polite');
  const boutons = e.modeles.length > 1 ? e.modeles.map((nom, i) => bouton('modele', () => choisir(i), dessin(e, i), h('span', '', nom))) : [];
  function choisir(i: number): void {
    modeleVu.set(e.ancre, i);
    montrer(grand, e, i);
    const nom = e.modeles[i]!;
    grand.setAttribute('aria-label', nom === e.nom ? nom : `${e.nom} : ${nom}`);
    legende.textContent = nom === e.nom ? '' : nom;
    boutons.forEach((b, j) => b.setAttribute('aria-pressed', String(i === j)));
  }
  choisir(modeleVu.get(e.ancre) ?? 0);

  const fait = (nom: string, valeur: string | HTMLElement): HTMLElement => h('div', '', h('dt', '', nom), h('dd', '', valeur));
  const parente = familleDe(catalogue, e);
  const voisins = memeNiveau(catalogue, e);
  const bloc = (titre: string, texte: string, contenu: HTMLElement | null): HTMLElement => h('section', 'bloc', h('h2', '', titre), texte && h('p', 'sous', texte), contenu);
  return [h('article', 'fiche',
    h('div', 'grand', grand, legende),
    h('div', '',
      h('h1', '', e.nom),
      h('dl', 'faits',
        ...(e.niveau === undefined ? [] : [fait('Débloqué au', lien(`#niveau-${e.niveau}`, '', texteNiveau(e.niveau)))]),
        ...(e.taille ? [fait('Taille', texteTaille(e.taille))] : []),
        ...(e.contreMur ? [fait('Se place', 'Contre un mur')] : []),
        ...(e.eclaireLaNuit ? [fait('Lumière', 'Éclaire la nuit')] : []),
        fait('Rangé dans', lien(`#${section.id}`, '', famille ? `${section.titre} · ${famille}` : section.titre))),
      ...(boutons.length ? [bloc('Ses modèles', 'Touche un modèle pour le voir en grand. Même prix, même taille : seule l’allure change.', h('div', 'modeles', ...boutons))] : []),
      parente.length > 1 ? bloc('Même famille', 'Du plus modeste au plus riche.', montee(parente, e)) : bloc('Même famille', 'Seul de sa famille pour l’instant.', null),
      ...(voisins.length ? [bloc('Même niveau', `Ce que le ${texteNiveau(e.niveau!).replace('N', 'n')} débloque aussi.`, h('div', 'liens', ...echantillon(voisins, 6).map(petitLien),
        voisins.length > 6 && lien(`#niveau-${e.niveau}`, 'lien tout-voir', h('b', '', `Voir les ${voisins.length + 1} fiches de ce niveau`), icone('suite'))))] : [])))];
}

/** La famille sur une rangée qui défile de côté ; une flèche à chaque changement de niveau, la fiche ouverte est entourée. */
function montee(famille: readonly EntreeCatalogue[], ici: EntreeCatalogue): HTMLElement {
  const rangee = h('div', 'montee');
  famille.forEach((e, i) => {
    if (i && famille[i - 1]!.niveau !== e.niveau) rangee.append(h('span', 'fleche', icone('fleche')));
    const a = lien(`#${e.ancre}`, 'marche', dessin(e, 0, rangee), h('b', '', e.nom), h('span', 'sous', `Niveau ${e.niveau ?? '?'}`));
    if (e === ici) a.setAttribute('aria-current', 'true');
    rangee.append(a);
  });
  requestAnimationFrame(() => {
    const a = rangee.querySelector<HTMLElement>('[aria-current]')!;
    rangee.scrollLeft = a.offsetLeft - (rangee.clientWidth - a.offsetWidth) / 2;
  });
  return rangee;
}

/** Quelques éléments pris à intervalles réguliers, pour un choix varié. */
const echantillon = (liste: readonly EntreeCatalogue[], n: number): EntreeCatalogue[] =>
  liste.length <= n ? [...liste] : Array.from({ length: n }, (_, i) => liste[Math.floor((i * liste.length) / n)]!);
const sectionDe = (e: EntreeCatalogue): SectionCatalogue => catalogue.sections.find((s) => entreesDe(s).includes(e))!;

// ── En-tête ──
const champ = h('input');
Object.assign(champ, { type: 'search', placeholder: 'Chercher : lit, chêne, tuiles…', autocomplete: 'off', spellcheck: false, enterKeyHint: 'search' });
champ.setAttribute('aria-label', 'Chercher dans le catalogue');
const vider = bouton('', () => {
  champ.value = '';
  ecrire();
  champ.focus();
}, icone('croix'));
vider.setAttribute('aria-label', 'Effacer la recherche');
vider.hidden = true;
const zoneRecherche = h('div', 'recherche', icone('loupe'), champ, vider);
zoneRecherche.setAttribute('role', 'search');

const onglets = creerOnglets('Catégories', [{ ancre: 'accueil', texte: 'Accueil' }, ...catalogue.sections.map((s) => ({ ancre: s.id, texte: s.titre })), { ancre: 'niveaux', texte: 'Niveaux' }]);
const nomSection = lien('#accueil', '');
const entete = h('header', 'entete',
  creerTitre('Catalogue', [], (nuit) => peintre.changerNuit(nuit)),
  h('div', 'barre-fiche', bouton('', revenir, icone('retour'), 'Retour'), nomSection),
  zoneRecherche, onglets.barre);
const contenu = h('main');
document.body.append(entete, contenu, manques);

// ── Navigation ──
/** Les listes sont gardées toutes prêtes ; fiches et recherches sont refaites à chaque fois. */
const gardees = new Map<string, HTMLElement>();
const defilements = new Map<string, number>();
/** Pages traversées avant celle-ci, comme dans l'historique du navigateur. */
const pile: string[] = [];
let courante = '';
let vue: HTMLElement | null = null;

const estConnue = (a: string): boolean => a === 'recherche' || a === 'niveaux' || fiches.has(a) || catalogue.sections.some((s) => s.id === a) || NIVEAUX.some((n) => a === `niveau-${n.numero}`);
const lireAncre = (): string => {
  const a = location.hash.slice(1);
  return estConnue(a) ? a : 'accueil';
};

function construire(ancre: string): HTMLElement[] {
  const fiche = fiches.get(ancre);
  if (fiche) return pageFiche(fiche);
  if (ancre === 'recherche') return pageRecherche(champ.value);
  if (ancre === 'niveaux') return pageNiveaux();
  if (ancre.startsWith('niveau-')) return pageNiveaux(Number(ancre.slice(7)));
  const section = catalogue.sections.find((s) => s.id === ancre);
  return section ? pageSection(section) : accueil();
}

function afficher(ancre: string, hautDePage: number): void {
  const fiche = fiches.get(ancre);
  if (vue && !gardees.has(courante)) peintre.oublier(vue);
  courante = ancre;
  vue = gardees.get(ancre) ?? h('div', '', ...construire(ancre));
  if (!fiche && ancre !== 'recherche') {
    gardees.set(ancre, vue);
    champ.value = '';
  }
  vider.hidden = !champ.value;
  contenu.replaceChildren(vue);
  entete.classList.toggle('en-fiche', !!fiche);
  if (fiche) {
    const s = sectionDe(fiche);
    nomSection.textContent = s.titre;
    nomSection.href = `#${s.id}`;
  }
  onglets.activer(ancre.startsWith('niveau-') ? 'niveaux' : ancre);
  const titre = contenu.querySelector('h1');
  document.title = ancre === 'accueil' || !titre ? 'Catalogue du royaume' : `${titre.textContent} – Catalogue du royaume`;
  scrollTo(0, hautDePage);
}

/** Va à une page en avançant dans l'historique. */
function aller(ancre: string): void {
  if (ancre === courante) return scrollTo(0, 0);
  defilements.set(courante, scrollY);
  pile.push(courante);
  afficher(ancre, 0);
  location.hash = ancre;
  if (ancre !== 'recherche') {
    const titre = contenu.querySelector('h1');
    titre?.setAttribute('tabindex', '-1');
    titre?.focus({ preventScroll: true });
  }
}

/** Même effet que le bouton Retour du téléphone. */
function revenir(): void {
  const avant = pile.at(-1);
  if (avant === undefined) {
    // Fiche ouverte directement par son adresse : on remonte à sa catégorie.
    const e = fiches.get(courante);
    return aller(e ? sectionDe(e).id : 'accueil');
  }
  const depart = courante;
  history.back();
  // Certains cadres n'ont pas d'historique à eux : la page revient alors d'elle-même.
  setTimeout(() => {
    if (courante !== depart || pile.at(-1) !== avant) return;
    pile.pop();
    afficher(avant, defilements.get(avant) ?? 0);
  }, 500);
}

window.addEventListener('hashchange', () => {
  const ancre = lireAncre();
  if (ancre === courante) return;
  if (pile.at(-1) === ancre) pile.pop();
  else {
    defilements.set(courante, scrollY);
    pile.push(courante);
  }
  afficher(ancre, defilements.get(ancre) ?? 0);
});

// Les liens internes sont suivis ici : dans un cadre, le navigateur ne le fait pas toujours.
document.addEventListener('click', (clic) => {
  const a = (clic.target as Element).closest<HTMLAnchorElement>('a[href^="#"]');
  if (!a || clic.ctrlKey || clic.metaKey || clic.shiftKey) return;
  clic.preventDefault();
  const ancre = a.getAttribute('href')!.slice(1);
  if (a.dataset.modele) modeleVu.set(ancre, Number(a.dataset.modele));
  aller(ancre);
});

function ecrire(): void {
  if (courante !== 'recherche') return aller('recherche');
  afficher('recherche', 0);
}
champ.addEventListener('input', ecrire);
champ.addEventListener('keydown', (t) => t.key === 'Enter' && champ.blur());

history.scrollRestoration = 'manual';
afficher(lireAncre(), 0);
if (capture) {
  document.body.classList.add('capture');
  peintre.toutPeindre();
  document.body.dataset.pret = 'oui';
}
