import { SAISONS } from '../carte/contrat';
import type { IdFinition } from '../donnees/finitions';
import { MEUBLES } from '../donnees/meubles';
import { NIVEAUX } from '../donnees/niveaux';
import { RESSOURCES, type IdRessource } from '../donnees/ressources';
import Ouvrier from './ouvrier?worker&inline';
import { type IdSerre, bilanSerre, nombre } from '../economie';
import { creerAtelier } from './atelier';
import { ALLURES, PHRASE_SOLS, allureSol } from './chemins';
import { catalogueComplet, explicationDe } from './complet';
import { ADRESSES } from './config';
import { type Addition, ameliorerOuAcheter, coutsDe, embellissementsDe, nomGarniture, prixEnClair, tarifsDe } from './couts';
import { type Demande, executer } from './demandes';
import { bouton, h, icone, lien, lienPage, pluriel } from './dom';
import { confierPastilles, encadreCout, jeton, mentionPrix, pastille } from './encadres';
import { creerOnglets, creerTitre } from './entete';
import { type EntreeFinition, TEMOIN, TEMOIN_GARNITURE, TEMOIN_PRIX, chercherFinitions, coutFinition, cransGarniture, listerFinitions, niveauxVisibles } from './finitions';
import {
  type EntreeCatalogue, type SectionCatalogue, allureMaison, chercher, ecritureDe, entreesDe, estAnimal, estDecor, estSerre, familleDe, filtrerCatalogue, memeNiveau, montrees, texteNiveau, texteTaille,
  catalogueEnLigne,
} from './index';
import { momentAffiche } from './moment';
import { accordsDe, recetteLisible } from './mots';
import { creerPeintre } from './peintre';
import { type EntreeRessource, capaciteDe, chercherRessources, fabricationsDe, indexerUsages, listerRessources, postesDe, postesEnClair, produitsDe, rangementsDe } from './ressources';
import { NOMS_SAISONS, changeAvecSaisons } from './saisons';
import { terrainDe } from './terrains';
import { preparerVignette } from './vignette';

/**
 * Page « Catalogue du royaume ». Une vue à la fois, choisie par l'ancre de l'adresse :
 * #accueil, #murs (une section), #finitions, #ressources, #niveaux, #niveau-3, #recherche,
 * et les fiches : #meuble-lit-bois, #ressource-planches, #finition-cire.
 * Options pour les captures : ?nuit ou ?jour, et ?tout (tout peindre d'emblée).
 */
const catalogue = catalogueEnLigne(catalogueComplet());
const entrees = catalogue.sections.flatMap(entreesDe);
const fiches = new Map(entrees.map((e) => [e.ancre, e]));
const finitions = listerFinitions();
const fichesFinitions = new Map(finitions.map((f) => [f.ancre, f]));
const groupesRessources = listerRessources();
const ressources = groupesRessources.flatMap((g) => g.entrees);
const fichesRessources = new Map(ressources.map((r) => [r.ancre, r]));
let index: ReturnType<typeof indexerUsages> | undefined;
/** Demande le coût de tout le catalogue : seulement à la première fiche de ressource. */
const usagesDe = (id: IdRessource): ReturnType<ReturnType<typeof indexerUsages>> => (index ??= indexerUsages(entrees, coutsConnus))(id);
/** Les prix d'une fiche ; aucun, et un mot pour le développeur, si sa recette n'est pas encore écrite. */
function coutsConnus(e: EntreeCatalogue): readonly Addition[] {
  return essayer(() => coutsDe(e)) ?? [];
}
function essayer<T>(calcul: () => T): T | undefined {
  try {
    return calcul();
  } catch (erreur) {
    signaler(String(erreur));
    return undefined;
  }
}
const capture = new URLSearchParams(location.search).has('tout');

const manques = h('aside', 'a-completer', h('h2', '', 'À compléter'));
manques.hidden = true;
const signales = new Set<string>();
function signaler(message: string): void {
  if (signales.has(message)) return;
  signales.add(message);
  console.error(message);
  manques.hidden = false;
  manques.append(h('p', '', message));
}
catalogue.signalements.forEach(signaler);
const peintre = creerPeintre(momentAffiche() === 'nuit', signaler, { avance: Infinity, atelier: capture ? undefined : creerAtelier<never>(() => new Ouvrier()) });

/** Dernier modèle regardé de chaque fiche, pour le retrouver au retour. */
const modeleVu = new Map<string, number>();

/** Confie un dessin au peintre ; deux demandes égales donnent la même image. */
const confier = (c: HTMLCanvasElement, nom: string, demande: Demande, o: { guet?: Element; preparer?: () => boolean } = {}): void =>
  peintre.poser(c, (canevas, nuit) => executer(canevas, demande, nuit), { nom, demande, cle: JSON.stringify(demande), ...o });

confierPastilles((c, id) => confier(c, id, { genre: 'ressource', id }));

function dessin(e: EntreeCatalogue, modele = 0, guet?: Element): HTMLCanvasElement {
  const c = h('canvas');
  c.setAttribute('aria-hidden', 'true');
  montrer(c, e, modele, guet);
  return c;
}
const montrer = (c: HTMLCanvasElement, e: EntreeCatalogue, modele: number, guet?: Element): void =>
  confier(c, `${e.nom}, ${e.modeles[modele]}`, { genre: 'vignette', cle: e.cle, modele }, { preparer: () => preparerVignette(e), guet });

function dessinFinition(f: EntreeFinition, guet?: Element): HTMLCanvasElement {
  const c = h('canvas');
  c.setAttribute('aria-hidden', 'true');
  confier(c, f.nom, { genre: 'finition', id: f.id }, { guet });
  return c;
}
/** Un meuble amélioré, dans une autre finition que la sienne. */
function dessinAmeliore(e: EntreeCatalogue, finition: IdFinition, modele = modeleVu.get(e.ancre) ?? 0, guet?: Element): HTMLCanvasElement {
  const c = h('canvas');
  c.setAttribute('aria-hidden', 'true');
  confier(c, `${e.nom}, ${finition}`, { genre: 'vignette', cle: e.cle, modele, finition }, { guet });
  return c;
}

// ── Morceaux de page ──
const niveauDe = (e: EntreeCatalogue): string => (e.niveau === undefined ? '' : texteNiveau(e.niveau));

function vignette(e: EntreeCatalogue, modele?: number): HTMLElement {
  const a = lien(`#${e.ancre}`, 'vignette', dessin(e, modele), h('b', '', e.nom), modele !== undefined && h('span', 'sous', e.modeles[modele]!), e.niveau !== undefined && h('span', 'sous', niveauDe(e)));
  if (modele !== undefined) a.dataset.modele = String(modele);
  return a;
}
const grille = (liste: readonly EntreeCatalogue[]): HTMLElement => h('div', 'grille', ...liste.map((e) => vignette(e)));
const petitLien = (e: EntreeCatalogue): HTMLElement =>
  lien(`#${e.ancre}`, 'lien', dessin(e), h('span', '', h('b', '', e.nom), h('span', 'sous', sectionDe(e).titre)));
const intro = (titre: string, texte: string): HTMLElement => h('div', 'intro', h('h1', '', titre), h('p', '', texte));
const groupe = (titre: string, liste: readonly EntreeCatalogue[]): HTMLElement =>
  h('section', 'groupe', h('h2', '', titre, h('small', '', String(liste.length))), grille(liste));

const ligneRessource = (r: EntreeRessource): HTMLElement =>
  lien(`#${r.ancre}`, 'ligne-ressource', pastille(r),
    h('span', '', h('b', '', r.nom), h('span', 'sous', `${r.origine} · ${texteNiveau(r.niveau)}`), r.depart && h('span', 'depart', 'Dès le départ')),
    h('span', 'valeur', h('b', '', prixEnClair(r.valeur)), h('span', 'sous', `par ${r.unite}`)));
const petitLienRessource = (r: EntreeRessource, nom = r.nom): HTMLElement =>
  lien(`#${r.ancre}`, 'lien', pastille(r), h('span', '', h('b', '', nom), h('span', 'sous', nom === r.nom ? r.origine : r.nom)));
const petitLienFinition = (f: EntreeFinition): HTMLElement =>
  lien(`#${f.ancre}`, 'lien', dessinFinition(f), h('span', '', h('b', '', f.nom), h('span', 'sous', 'Finition de meuble')));

function carteFinition(f: EntreeFinition): HTMLElement {
  const a = coutFinition(f.id);
  return lien(`#${f.ancre}`, 'carte-finition', dessinFinition(f), h('span', '', h('b', '', f.nom), h('span', 'sous', texteNiveau(f.niveau)),
    h('span', 'recette', a ? recetteLisible(a.recette) : 'Le point de départ : rien à payer.'), a && h('strong', '', prixEnClair(a.cout.total))));
}

const bloc = (titre: string, texte: string, ...contenu: (HTMLElement | null)[]): HTMLElement => h('section', 'bloc', h('h2', '', titre), texte && h('p', 'sous', texte), ...contenu);
const fait = (nom: string, valeur: string | HTMLElement): HTMLElement => h('div', '', h('dt', '', nom), h('dd', '', valeur));

const visibles = (s: SectionCatalogue): EntreeCatalogue[] => s.groupes.flatMap(montrees);

/** Trois dessins pris au début, au milieu et à la fin ; une petite section montre aussi ses autres modèles. */
function exemples(liste: readonly EntreeCatalogue[]): Element[] {
  const premiers = liste.map((e) => ({ e, modele: 0 }));
  const autres = liste.flatMap((e) => e.modeles.slice(1).map((_, i) => ({ e, modele: i + 1 })));
  const tous = premiers.length >= 3 ? premiers : [...premiers, ...autres];
  const choix = tous.length <= 3 ? tous : [0, 1, 2].map((i) => tous[Math.round((i * (tous.length - 1)) / 2)]!);
  return choix.map((x) => dessin(x.e, x.modele));
}
const carte = (ancre: string, titre: string, phrase: string, compte: string, images: readonly Element[]): HTMLElement =>
  lien(`#${ancre}`, 'categorie', h('span', 'exemples', ...images), h('b', '', titre), h('span', 'sous', phrase), h('small', '', compte));

// ── Vues ──
function accueil(): HTMLElement[] {
  return [
    intro('Tout ce qui fait un royaume', 'Touche une image pour voir sa fiche, puis suis les liens.'),
    h('div', 'categories',
      ...catalogue.sections.map((s) => carte(s.id, s.titre, s.phrase, pluriel(entreesDe(s).length, 'fiche'), exemples(visibles(s)))),
      carte('finitions', 'Finitions', 'Le même meuble, du bois brut aux pierres serties.', pluriel(finitions.length, 'finition'), extremes(finitions).map((f) => dessinFinition(f))),
      carte('ressources', 'Ressources', 'D’où elles viennent, comment on les fabrique, à quoi elles servent.', pluriel(ressources.length, 'ressource'), extremes(ressources).map((r) => pastille(r))),
      carte('niveaux', 'Niveaux', 'Du paysan au roi : ce que la richesse débloque.', `${NIVEAUX.length} niveaux`,
        exemples(NIVEAUX.flatMap((n) => entrees.filter((e) => e.niveau === n.numero && e.source === 'toit').slice(0, 1))))),
    ...(ADRESSES.style ? [lienPage(ADRESSES.style, 'vers-style', h('span', '', h('b', '', 'Planche de style'), h('span', 'sous', 'Un terrain entier, les maisons et les meubles qui s’enrichissent.')), icone('suite'))] : []),
    h('footer', 'pied', `${pluriel(catalogue.nbElements + finitions.length + ressources.length, 'fiche')} : ${pluriel(catalogue.nbElements, 'élément')} en ${pluriel(catalogue.nbModeles, 'modèle')} dessinés, ${pluriel(finitions.length, 'finition')} et ${pluriel(ressources.length, 'ressource')}`),
  ];
}
/** Le premier, celui du milieu et le dernier. */
const extremes = <T>(liste: readonly T[]): T[] => [liste[0]!, liste[liste.length >> 1]!, liste.at(-1)!];

function pageFinitions(): HTMLElement[] {
  const [de, a] = niveauxVisibles();
  return [
    intro('Les neuf finitions', 'Un meuble peut devenir plus beau sans changer de forme. Voici le même buffet et la même chaise, du bois brut aux pierres serties.'),
    mentionPrix(),
    monteeFinitions(),
    h('section', 'groupe', h('h2', '', 'Une par niveau'),
      h('p', 'sous', `Prix pour un meuble de taille moyenne, comme la fiche « ${MEUBLES[TEMOIN_PRIX]!.nom} », qui a déjà la finition d’avant. Pour en sauter une, on paie toutes les étapes.`),
      h('div', 'cartes-finitions', ...finitions.map(carteFinition))),
    h('p', 'sous mention', `Les meubles des niveaux ${de} à ${a} changent tous d’allure avec leur finition. Au-dessous, seuls certains le montrent.`),
    ...blocGarnitures(),
  ];
}

function pageRessources(): HTMLElement[] {
  return [
    intro(`Les ${ressources.length} ressources`, `Ce qu’on récolte, fabrique ou achète pour tout le reste. ${ressources.filter((r) => r.depart).length} sont disponibles dès le départ ; les autres se débloquent avec la richesse.`),
    mentionPrix(),
    ...groupesRessources.filter((g) => g.entrees.length).map((g) => h('section', 'groupe', h('h2', '', g.titre, h('small', '', String(g.entrees.length))), h('div', 'lignes', ...g.entrees.map(ligneRessource)))),
  ];
}

/** Rubriques de la carte : ni prix, ni niveau. */
const surLaCarte = (s: SectionCatalogue): boolean => s.id === 'nature' || s.id === 'terrains';
function pageSection(s: SectionCatalogue): HTMLElement[] {
  const groupes = s.groupes.filter((g) => montrees(g).length);
  const n = entreesDe(s).length;
  const ailleurs = visibles(s).length - n;
  return [
    intro(s.titre, `${s.id === 'sols' ? PHRASE_SOLS : s.phrase} ${pluriel(n, 'fiche')}${n > 1 && !surLaCarte(s) ? ', du plus modeste au plus riche' : ''}.${ailleurs ? ` En plus, ${pluriel(ailleurs, 'rappel')} d’objets rangés dans une autre rubrique.` : ''}`),
    ...(surLaCarte(s) ? [] : [s.id === 'meubles' ? h('p', 'sous mention', 'Prix, capacités et nombre de places proposés, à ajuster. Le prototype est en mode libre : tout y est gratuit.') : mentionPrix()]),
    ...(s.id === 'sols' ? [blocAllures(s)] : []),
    ...(groupes.length === 1 ? [h('section', 'groupe', grille(montrees(groupes[0]!)))] : groupes.map((g) => groupe(g.titre ?? s.titre, montrees(g)))),
  ];
}

/** Dehors, un sol fait gagner du temps : lesquels, du plus rapide au plus lent. */
function blocAllures(s: SectionCatalogue): HTMLElement {
  const sols = entreesDe(s);
  return bloc('Pour marcher dehors', 'Les gens prennent le chemin le plus rapide.', ...ALLURES.flatMap((a) => {
    const noms = sols.filter((e) => allureSol(e) === a);
    return noms.length ? [h('p', 'garde', h('b', '', `On y marche ${a}`), ' :'), h('div', 'jetons', ...noms.map((e) => lien(`#${e.ancre}`, 'jeton finition', h('span', '', e.nom))))] : [];
  }));
}

/** Tous les niveaux, ou un seul détaillé par section. */
function pageNiveaux(numero?: number): HTMLElement[] {
  const puces = h('nav', 'puces', ...[undefined, ...NIVEAUX].map((n) => {
    const a = lien(n ? `#niveau-${n.numero}` : '#niveaux', '', n ? `${n.numero} · ${n.nom}` : 'Tous');
    if (n?.numero === numero) a.setAttribute('aria-current', 'true');
    return a;
  }));
  puces.setAttribute('aria-label', 'Niveau de richesse');
  centrer(puces);
  const vide = (): HTMLElement => h('p', 'sous', 'Rien de nouveau à ce niveau.');
  if (numero === undefined) {
    return [
      intro('Les neuf niveaux de richesse', 'Plus une famille s’enrichit, plus elle a de choix. Voici ce que chaque niveau débloque.'), puces,
      ...NIVEAUX.map((n) => {
        const liste = entreesDuNiveau(n.numero);
        const total = liste.length + savoirDuNiveau(n.numero).length;
        return h('section', 'groupe', h('h2', '', lien(`#niveau-${n.numero}`, '', texteNiveau(n.numero), total > 0 && h('small', '', pluriel(total, 'fiche')))),
          h('div', 'jetons', ...savoirDuNiveau(n.numero)), liste.length ? grille(liste) : vide());
      }),
    ];
  }
  const { sections, nbElements } = filtrerCatalogue(catalogue, numero);
  const total = nbElements + savoirDuNiveau(numero).length;
  const finition = finitions.filter((f) => f.niveau === numero);
  const nouvelles = ressources.filter((r) => r.niveau === numero);
  const allure = allureMaison(numero);
  return [
    intro(texteNiveau(numero), `${allure ? `Maison prévue à ce niveau : ${allure[0]!.toLowerCase()}${allure.slice(1)} ` : ''}${total ? `Débloque ${pluriel(total, 'fiche')}.` : ''}`), puces,
    ...(finition.length ? [h('section', 'groupe', h('h2', '', 'Finition de meuble'), h('div', 'cartes-finitions', ...finition.map(carteFinition)))] : []),
    ...(nouvelles.length ? [h('section', 'groupe', h('h2', '', 'Ressources', h('small', '', String(nouvelles.length))), h('div', 'jetons', ...nouvelles.map(jeton)))] : []),
    ...(nbElements ? sections.map((s) => groupe(s.titre, entreesDe(s))) : [h('div', 'rien', vide())]),
  ];
}
/** La finition et les ressources qu'un niveau débloque, en petits boutons. */
const savoirDuNiveau = (numero: number): HTMLElement[] => [
  ...finitions.filter((f) => f.niveau === numero).map((f) => lien(`#${f.ancre}`, 'jeton finition', h('span', '', `Finition : ${f.nom[0]!.toLowerCase()}${f.nom.slice(1)}`))),
  ...ressources.filter((r) => r.niveau === numero).map(jeton),
];
const entreesDuNiveau = (numero: number): EntreeCatalogue[] => entrees.filter((e) => e.niveau === numero);

function pageRecherche(texte: string): HTMLElement[] {
  if (!texte.trim()) {
    return [intro('Chercher', 'Écris un mot dans la case du haut : lit, étain, marqueté. Ou choisis une rubrique.'),
      h('div', 'jetons rubriques', ...[...catalogue.sections, { id: 'finitions', titre: 'Finitions' }, { id: 'ressources', titre: 'Ressources' }].map((s) => lien(`#${s.id}`, 'jeton finition', h('span', '', s.titre))))];
  }
  const resultats = chercher(catalogue, texte);
  const matieres = chercherRessources(texte);
  const finis = chercherFinitions(texte);
  const n = resultats.reduce((s, r) => s + r.trouvailles.length, matieres.length + finis.length);
  if (!n) return [h('div', 'rien', h('h1', '', 'Rien trouvé'), h('p', '', 'Essaie un autre mot, par exemple : lit, étain, marqueté.'))];
  return [
    intro('Résultats', `${pluriel(n, 'fiche')}.`),
    ...(matieres.length ? [h('section', 'groupe', h('h2', '', 'Ressources', h('small', '', String(matieres.length))), h('div', 'lignes', ...matieres.map(ligneRessource)))] : []),
    ...(finis.length ? [h('section', 'groupe', h('h2', '', 'Finitions', h('small', '', String(finis.length))), h('div', 'cartes-finitions', ...finis.map(carteFinition)))] : []),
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

  const parente = familleDe(catalogue, e);
  const voisins = e.niveau === undefined ? [] : memeNiveau(catalogue, e);
  const explication = explicationDe(e);
  const allure = allureSol(e);
  const terrain = terrainDe(e);
  const trouvailles = terrain ? ressources.filter((r) => RESSOURCES[r.id].terrain === terrain) : [];
  const ecriture = ecritureDe(e);
  const postes = postesDe(e);
  const utilite = e.source === 'meuble' ? MEUBLES[e.id]?.utilite : undefined;
  return [h('article', 'fiche',
    h('div', 'grand', grand, legende),
    h('div', '',
      h('h1', '', e.nom),
      h('dl', 'faits',
        ...(e.niveau === undefined ? [] : [fait('Débloqué au', lien(`#niveau-${e.niveau}`, '', texteNiveau(e.niveau)))]),
        ...(e.taille ? [fait('Taille', texteTaille(e.taille))] : []),
        ...(allure ? [fait('Dehors', `On y marche ${allure}`)] : []),
        ...(e.contreMur ? [fait('Se place', 'Contre un mur')] : []),
        ...(e.eclaireLaNuit ? [fait('Lumière', 'Éclaire la nuit')] : []),
        fait('Rangé dans', lien(`#${section.id}`, '', famille ? `${section.titre} · ${famille}` : section.titre))),
      ...(ecriture ? [bloc('Ton texte', '', h('p', '', `Tu écris toi-même le texte (jusqu’à ${ecriture.longueurMax} caractères). Il s’affiche dans une bulle quand tu zoomes.`), h('p', 'bulle', ecriture.exemple))] : []),
      ...(explication ? [bloc('Ce que c’est', '', h('p', '', explication))] : []),
      ...(trouvailles.length ? [bloc('Ce que donne ce terrain', '', h('div', 'jetons', ...trouvailles.map(jeton)))] : []),
      ...(utilite ? [bloc('À quoi il sert', '', h('p', '', utilite))] : []),
      ...blocCapacite(e),
      ...(postes === undefined ? [] : [bloc('Usage', '', h('p', '', postesEnClair(postes)))]),
      ...blocUsage(e),
      ...blocCout(e),
      ...(boutons.length ? [bloc('Ses modèles', `Touche un modèle pour le voir en grand.${explication && e.niveau === undefined ? '' : ' Même prix, même taille : seule l’allure change.'}`, h('div', 'modeles', ...boutons))] : []),
      ...blocSaisons(e),
      parente.length > 1 ? bloc(estDecor(e) ? 'Dans le même rayon' : 'Même famille', explication && e.niveau === undefined ? '' : 'Du plus modeste au plus riche.', montee(parente, e)) : bloc('Même famille', 'Seul de sa famille pour l’instant.', null),
      ...blocChoix(e),
      ...blocRoyal(e),
      ...(voisins.length ? [bloc('Même niveau', `Ce que le ${texteNiveau(e.niveau!).replace('N', 'n')} débloque aussi.`, h('div', 'liens', ...echantillon(voisins, 6).map(petitLien),
        voisins.length > 6 && lien(`#niveau-${e.niveau}`, 'lien tout-voir', h('b', '', `Voir les ${voisins.length + 1 + savoirDuNiveau(e.niveau!).length} fiches de ce niveau`), icone('suite'))))] : [])))];
}

function blocCout(e: EntreeCatalogue): HTMLElement[] {
  const couts = coutsConnus(e);
  const t = essayer(() => tarifsDe(e));
  return couts.length ? [bloc(estAnimal(e) ? 'Pour l’adopter' : 'Ce que ça coûte', '', ...couts.map((a) => encadreCout(a)),
    ...(t ? [h('div', 'cout', h('h3', '', t.titre), h('p', 'sous', `${t.par[0]!.toUpperCase()}${t.par.slice(1)}.`), h('ul', '', ...t.lignes.map((l) => h('li', '', lien(`#${l.ancre}`, '', h('span', 'nom', l.nom), h('span', 'montant', prixEnClair(l.prix)))))))] : []))] : [];
}

const paniersDe = (e: EntreeCatalogue): string => `environ ${nombre(bilanSerre(e.id as IdSerre).paniers, 0)} paniers par an`;
const remboursee = (e: EntreeCatalogue): string => `remboursée en ${nombre(bilanSerre(e.id as IdSerre).annees, 1)} ans environ`;
const carteSerre = (e: EntreeCatalogue): HTMLElement =>
  lien(`#${e.ancre}`, 'option', dessin(e), h('span', '', e.nom), h('strong', '', prixEnClair(bilanSerre(e.id as IdSerre).construction)),
    h('span', 'sous', niveauDe(e)), h('span', 'sous', majuscule(paniersDe(e))), h('span', 'sous', majuscule(remboursee(e))));

/** Le même objet, le même modèle, du printemps à l'hiver. */
function blocSaisons(e: EntreeCatalogue): HTMLElement[] {
  if (!changeAvecSaisons(e)) return [];
  const modele = modeleVu.get(e.ancre) ?? 0;
  return [bloc('Au fil des saisons', '', h('div', 'saisons', ...SAISONS.map((saison) => {
    const c = h('canvas');
    c.setAttribute('role', 'img');
    c.setAttribute('aria-label', `${e.nom} : ${NOMS_SAISONS[saison]}`);
    confier(c, `${e.nom}, ${saison}`, { genre: 'vignette', cle: e.cle, modele, saison }, { preparer: () => preparerVignette(e) });
    return h('figure', '', c, h('figcaption', 'sous', NOMS_SAISONS[saison]));
  })))];
}

/** À quoi sert un objet de décor, une ruche ou une serre. */
function blocUsage(e: EntreeCatalogue): HTMLElement[] {
  if (estAnimal(e)) return [bloc('Usage', '', h('p', '', 'Un compagnon pour la maison : on ne le fabrique pas, on l’adopte.'))];
  if (estDecor(e)) return [bloc('Usage', '', h('p', '', 'Embellit la pièce où on le pose.'))];
  const produits = produitsDe(e);
  return produits.length ? [bloc('Usage', '', h('p', 'garde', 'Donne :'), h('div', 'jetons', ...produits.map(jeton)), estSerre(e) ? h('p', 'sous', `${majuscule(paniersDe(e))}, ${remboursee(e)}, tous frais payés.`) : null)] : [];
}

/** Ce qu'un trésor ou une réserve met à l'abri. */
function blocCapacite(e: EntreeCatalogue): HTMLElement[] {
  const c = capaciteDe(e);
  if (!c) return [];
  if ('or' in c) return [bloc('Ce qu’on y garde', '', h('p', '', 'Peut garder ', h('b', '', `${nombre(c.or)} pièces d’or`), '.'))];
  return [bloc('Ce qu’on y garde', '', h('p', 'garde', 'Peut garder ', h('b', '', `${nombre(c.quantite)} unités`), ' :'),
    h('div', 'jetons', ...c.groupes.map((g) => lien('#ressources', 'jeton finition', h('span', '', g))), ...c.ressources.map(jeton)))];
}

const majuscule = (t: string): string => t[0]!.toUpperCase() + t.slice(1);
const enMinuscule = (t: string): string => t[0]!.toLowerCase() + t.slice(1);
/** Une étape de rangée fléchée qui ne mène à aucune fiche. */
const marche = (image: HTMLElement, titre: string, sous: string): HTMLElement => h('div', 'marche', image, h('b', '', titre), h('span', 'sous', sous));

/** Un meuble royal est au sommet : il ne reste qu'à lui ajouter des accessoires. */
function blocRoyal(e: EntreeCatalogue): HTMLElement[] {
  const crans = essayer(() => embellissementsDe(e)) ?? [];
  if (!crans.length) return [];
  const rangee = h('div', 'montee');
  const modele = modeleVu.get(e.ancre) ?? 0;
  crans.forEach((c, i) => {
    if (i) rangee.append(h('span', 'fleche', icone('fleche')));
    const image = h('canvas');
    image.setAttribute('aria-hidden', 'true');
    confier(image, `${e.nom}, ${c.nom}`, { genre: 'vignette', cle: e.cle, modele, garniture: c.cran }, { guet: rangee });
    rangee.append(marche(image, c.nom, prixEnClair(c.prix)));
  });
  return [bloc('L’embellir encore', 'Déjà au plus haut niveau : on peut seulement lui ajouter des accessoires, l’un après l’autre.', rangee)];
}

/** Dans l'onglet Finitions : les meubles de pierre et de métal reçoivent des accessoires. */
function blocGarnitures(): HTMLElement[] {
  const temoin = entrees.find((e) => e.source === 'meuble' && e.id === TEMOIN_GARNITURE);
  if (!temoin) return [];
  const rangee = h('div', 'montee');
  rangee.append(marche(dessin(temoin, 0, rangee), 'À l’achat', `Niveau ${temoin.niveau}`));
  for (const f of cransGarniture()) rangee.append(h('span', 'fleche', icone('fleche')), marche(dessinAmeliore(temoin, f.id, 0, rangee), essayer(() => nomGarniture(temoin.id, f.id)) ?? 'Garniture', `Niveau ${f.niveau}`));
  return [bloc('Les garnitures', 'On ne change pas le bois d’un meuble de pierre ou de métal : on lui ajoute des accessoires, plus riches à chaque niveau.',
    rangee, lien(`#${temoin.ancre}`, 'lien voir-temoin', h('b', '', `Voir la fiche : ${temoin.nom.toLowerCase()}`), icone('suite')))];
}

/** Sous la famille d'un meuble : l'améliorer, ou acheter le suivant. */
function blocChoix(e: EntreeCatalogue): HTMLElement[] {
  const choix = essayer(() => ameliorerOuAcheter(catalogue, e));
  if (!choix) return [];
  const { ameliorer: a, acheter: b } = choix;
  const f = a && finitions.find((x) => x.id === a.finition)!;
  const option = (ancre: string, image: HTMLElement, titre: string, prix: number, detail: string): HTMLElement =>
    lien(`#${ancre}`, 'option', image, h('span', '', titre), h('strong', '', prixEnClair(prix)), h('span', 'sous', detail));
  return [h('div', 'choix', h('h3', '', a && b ? 'Améliorer ou acheter ?' : a ? 'L’améliorer' : 'Pour monter d’un niveau'),
    h('div', 'options',
      a && f && option(a.garniture ? 'finitions' : f.ancre, dessinAmeliore(e, a.finition), 'Améliorer celui-ci', a.prix, a.garniture ? `Garniture : ${enMinuscule(a.garniture)}` : `Finition : ${f.nom.toLowerCase()}`),
      b && option(b.e.ancre, dessin(b.e), 'Acheter le suivant', b.prix, b.e.nom)),
    a?.garniture && h('p', 'sous', 'Une garniture ajoute des accessoires au meuble.'),
    b && h('p', 'sous', a ? (a.prix < b.prix ? 'Améliorer coûte moins cher, mais compte un peu moins pour monter de niveau.' : 'Un meuble amélioré compte un peu moins pour monter de niveau.') : 'Ce meuble ne s’améliore pas.'))];
}

function pageFinition(f: EntreeFinition): HTMLElement[] {
  const a = coutFinition(f.id);
  const porteurs = entrees.filter((e) => e.source === 'meuble' && MEUBLES[e.id]!.finition === f.id && MEUBLES[e.id]!.amelioration !== 'garniture');
  const grand = dessinFinition(f);
  const temoin = MEUBLES[TEMOIN]!.nom.toLowerCase();
  return [h('article', 'fiche',
    h('div', 'grand', grand, h('p', '', `Un ${temoin} et une chaise dans cette finition`)),
    h('div', '',
      h('h1', '', f.nom),
      h('dl', 'faits', fait('Débloquée au', lien(`#niveau-${f.niveau}`, '', texteNiveau(f.niveau))), fait('Rangée dans', lien('#finitions', '', 'Finitions'))),
      a ? bloc('Ce que ça coûte', `Pour un meuble de taille moyenne, comme la fiche « ${MEUBLES[TEMOIN_PRIX]!.nom} », qui a déjà la finition d’avant. Un meuble plus grand en demande plus, un petit en demande moins.`, encadreCout(a))
        : bloc('Ce que ça coûte', 'Rien : c’est le point de départ de tous les meubles modestes.', null),
      bloc('Les neuf finitions', 'De la plus simple à la plus riche.', monteeFinitions(f)),
      ...(porteurs.length ? [bloc('Meubles vendus dans cette finition', '', ...listeRepliee(`${f.ancre}/porteurs`, porteurs.map((e) => () => petitLien(e))))] : [])))];
}

function pageRessource(r: EntreeRessource): HTMLElement[] {
  const fabrications = fabricationsDe(r.id);
  // Les serres qu'il faut poser d'abord, avec leur bilan ; les autres producteurs n'ont qu'un lien.
  const serres = entrees.filter((e) => estSerre(e) && fabrications.some((x) => x.objets?.includes(e.id)));
  const u = usagesDe(r.id);
  const rayons: [string, (() => HTMLElement)[]][] = [
    ['Ressources', u.ressources.map((x) => () => petitLienRessource(x.r))],
    ['Finitions', u.finitions.map((f) => () => petitLienFinition(f))],
    ['Meubles', u.meubles.map((e) => () => petitLien(e))],
    ['Murs, sols, toits, portes et fenêtres', u.construction.map((e) => () => petitLien(e))],
    ['Dehors', u.dehors.map((e) => () => petitLien(e))],
  ];
  const producteurs = entrees.filter((e) => !serres.includes(e) && produitsDe(e).includes(r));
  const rangements = rangementsDe(r.id, entrees);
  const pleins = rayons.filter(([, l]) => l.length);
  const { sujet, objet, utilise, pluriel: plusieurs, accorder } = accordsDe(r.id);
  const Sujet = majuscule(sujet);
  const provenance = r.metier ? `${Sujet} se ${plusieurs ? 'récoltent : leur' : 'récolte : sa'} valeur représente ce travail (${r.metier.toLowerCase()}).`
    : r.groupe === 'importee' ? 'Introuvable au village, où rien ne permet d’en fabriquer : il faut l’acheter aux caravanes. La valeur est ce prix d’achat.' : '';
  return [h('article', 'fiche fiche-ressource',
    h('div', 'grande-pastille', pastille(r), h('h1', '', r.nom), r.depart && h('span', 'depart', 'Dès le départ')),
    h('div', '',
      h('dl', 'faits',
        fait(`${majuscule(accorder('débloqué'))} au`, lien(`#niveau-${r.niveau}`, '', texteNiveau(r.niveau))),
        fait('Se compte', `Par ${r.unite}`),
        fait('Vient de', r.origine),
        ...(r.metier ? [fait('Métier', r.metier)] : []),
        fait('Valeur', `${prixEnClair(r.valeur)} par ${r.unite}`),
        fait(`${majuscule(accorder('rangé'))} dans`, lien('#ressources', '', `Ressources · ${groupesRessources.find((g) => g.id === r.groupe)!.titre.replace(/^Ressources (.)/, (_, c: string) => c.toUpperCase())}`))),
      bloc(fabrications.length ? `Comment on ${objet} fabrique` : `D’où ${sujet} ${plusieurs ? 'viennent' : 'vient'}`, fabrications.length ? `Lieu : ${[...new Set(fabrications.map((x) => x.lieu))].join(', ')}.` : provenance,
        ...fabrications.flatMap((x) => [encadreCout(x), x.aussi ? h('div', 'aussi', h('p', 'sous', 'On obtient en même temps :'), h('div', 'jetons', ...x.aussi.map(jeton))) : null])),
      ...(serres.length ? [bloc('Il faut d’abord une serre', 'Au choix, petite ou grande. Le temps pour la rembourser compte tous les frais.', h('div', 'options', ...serres.map(carteSerre)))] : []),
      ...(producteurs.length ? [bloc(`Où ${objet} produire`, '', h('div', 'liens', ...producteurs.map(petitLien)))] : []),
      ...(rangements.length ? [bloc(`Où ${objet} ranger`, '', ...listeRepliee(`${r.ancre}/ranger`, rangements.map((x) => () =>
        lien(`#${x.e.ancre}`, 'lien', dessin(x.e), h('span', '', h('b', '', x.e.nom), h('span', 'sous', `${nombre(x.quantite)} unités`))))))] : []),
      bloc(`À quoi ${sujet} ${plusieurs ? 'servent' : 'sert'}`, pleins.length ? '' : `Aucune recette ne ${utilise} pour l’instant.`,
        ...pleins.flatMap(([titre, liens]) => [h('h3', 'rayon', titre, h('small', '', String(liens.length))), ...listeRepliee(`${r.ancre}/${titre}`, liens)]))))];
}

/** Listes déjà dépliées, pour les retrouver ouvertes au retour. */
const depliees = new Set<string>();
/** Les premiers liens d'une longue liste, et un bouton pour voir tout. */
function listeRepliee(cle: string, liens: readonly (() => HTMLElement)[]): HTMLElement[] {
  const LIMITE = 6;
  const liste = h('div', 'liens');
  // Pour un seul lien de plus, le bouton n'épargnerait rien.
  if (depliees.has(cle) || liens.length <= LIMITE + 1) {
    liste.append(...liens.map((f) => f()));
    return [liste];
  }
  liste.append(...liens.slice(0, LIMITE).map((f) => f()));
  const plus = bouton('lien tout-voir', () => {
    depliees.add(cle);
    plus.remove();
    const suite = liens.slice(LIMITE).map((f) => f());
    liste.append(...suite);
    suite[0]!.focus({ preventScroll: true });
  }, h('b', '', `Voir tout (${liens.length})`), icone('suite'));
  liste.append(plus);
  return [liste];
}

/** Les neuf finitions côte à côte ; celle de la fiche ouverte est entourée. */
function monteeFinitions(ici?: EntreeFinition): HTMLElement {
  const rangee = h('div', 'montee');
  finitions.forEach((f, i) => {
    if (i) rangee.append(h('span', 'fleche', icone('fleche')));
    const a = lien(`#${f.ancre}`, 'marche', dessinFinition(f, rangee), h('b', '', f.nom), h('span', 'sous', `Niveau ${f.niveau}`));
    if (f === ici) a.setAttribute('aria-current', 'true');
    rangee.append(a);
  });
  if (ici) centrer(rangee);
  return rangee;
}

/** La famille sur une rangée qui défile de côté ; une flèche à chaque changement de niveau, la fiche ouverte est entourée. */
function montee(famille: readonly EntreeCatalogue[], ici: EntreeCatalogue): HTMLElement {
  const rangee = h('div', 'montee');
  famille.forEach((e, i) => {
    if (i && famille[i - 1]!.niveau !== e.niveau) rangee.append(h('span', 'fleche', icone('fleche')));
    const a = lien(`#${e.ancre}`, 'marche', dessin(e, 0, rangee), h('b', '', e.nom), e.niveau !== undefined && h('span', 'sous', `Niveau ${e.niveau}`));
    if (e === ici) a.setAttribute('aria-current', 'true');
    rangee.append(a);
  });
  centrer(rangee);
  return rangee;
}
/** Amène l'élément courant d'une rangée sous les yeux, une fois la page en place. */
const centrer = (rangee: HTMLElement): void => void requestAnimationFrame(() => {
  const a = rangee.querySelector<HTMLElement>('[aria-current]')!;
  rangee.scrollLeft = a.offsetLeft - (rangee.clientWidth - a.offsetWidth) / 2;
});

/** Quelques éléments pris à intervalles réguliers, pour un choix varié. */
const echantillon = (liste: readonly EntreeCatalogue[], n: number): EntreeCatalogue[] =>
  liste.length <= n ? [...liste] : Array.from({ length: n }, (_, i) => liste[Math.floor((i * liste.length) / n)]!);
const sectionDe = (e: EntreeCatalogue): SectionCatalogue => catalogue.sections.find((s) => entreesDe(s).includes(e))!;

// ── En-tête ──
const champ = h('input');
Object.assign(champ, { type: 'search', placeholder: 'Chercher : lit, étain, marqueté…', autocomplete: 'off', spellcheck: false, enterKeyHint: 'search' });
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

const onglets = creerOnglets('Catégories', [{ ancre: 'accueil', texte: 'Accueil' }, ...catalogue.sections.map((s) => ({ ancre: s.id, texte: s.titre })),
  { ancre: 'finitions', texte: 'Finitions' }, { ancre: 'ressources', texte: 'Ressources' }, { ancre: 'niveaux', texte: 'Niveaux' }]);
const nomSection = lien('#accueil', '');
const loupe = bouton('loupe', () => {
  aller('recherche');
  champ.focus();
}, icone('loupe'));
loupe.setAttribute('aria-label', 'Chercher dans le catalogue');
const entete = h('header', 'entete',
  creerTitre('Catalogue', [], (nuit) => peintre.changerNuit(nuit)),
  h('div', 'barre-fiche', bouton('', revenir, icone('retour'), 'Retour'), nomSection, loupe),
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

/** L'onglet d'où vient une fiche ; rien si la page n'est pas une fiche. */
function parentDe(ancre: string): { id: string; titre: string } | undefined {
  const e = fiches.get(ancre);
  if (e) return sectionDe(e);
  if (fichesFinitions.has(ancre)) return { id: 'finitions', titre: 'Finitions' };
  if (fichesRessources.has(ancre)) return { id: 'ressources', titre: 'Ressources' };
  return undefined;
}
const estConnue = (a: string): boolean => ['recherche', 'niveaux', 'finitions', 'ressources'].includes(a) || !!parentDe(a) || catalogue.sections.some((s) => s.id === a) || NIVEAUX.some((n) => a === `niveau-${n.numero}`);
const lireAncre = (): string => {
  const brut = location.hash.slice(1);
  // Un ancien lien vers une route mène à ce qui la remplace.
  const a = /^(routes|exterieur-route-.*)$/.test(brut) ? 'sols' : brut;
  return estConnue(a) ? a : 'accueil';
};

function construire(ancre: string): HTMLElement[] {
  const fiche = fiches.get(ancre);
  if (fiche) return pageFiche(fiche);
  const finition = fichesFinitions.get(ancre);
  if (finition) return pageFinition(finition);
  const ressource = fichesRessources.get(ancre);
  if (ressource) return pageRessource(ressource);
  if (ancre === 'finitions') return pageFinitions();
  if (ancre === 'ressources') return pageRessources();
  if (ancre === 'recherche') return pageRecherche(champ.value);
  if (ancre === 'niveaux') return pageNiveaux();
  if (ancre.startsWith('niveau-')) return pageNiveaux(Number(ancre.slice(7)));
  const section = catalogue.sections.find((s) => s.id === ancre);
  return section ? pageSection(section) : accueil();
}

function afficher(ancre: string, hautDePage: number): void {
  const parent = parentDe(ancre);
  if (vue && !gardees.has(courante)) peintre.oublier(vue);
  courante = ancre;
  vue = gardees.get(ancre) ?? h('div', '', ...construire(ancre));
  if (!parent && ancre !== 'recherche') {
    gardees.set(ancre, vue);
    champ.value = '';
  }
  vider.hidden = !champ.value;
  contenu.replaceChildren(vue);
  entete.classList.toggle('en-fiche', !!parent);
  if (parent) {
    nomSection.textContent = parent.titre;
    nomSection.href = `#${parent.id}`;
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
    return aller(parentDe(courante)?.id ?? 'accueil');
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
