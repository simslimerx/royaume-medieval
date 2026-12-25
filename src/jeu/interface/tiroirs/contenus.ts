import { OUVRIERS_ET_MARCHAND } from '../ajouts';
import { MARQUES_BABILLARD, marqueDe } from '../../../rendu/chantiers';
import { type EntreeCatalogue, entreesDe, listerCatalogue } from '../../../catalogue/index';
import type { Peintre } from '../../../catalogue/peintre';
import { ficheExterieur } from '../../../donnees/exterieur';
import { ficheMobilier } from '../../../donnees/mobilier';
import { SOLS } from '../../../donnees/materiaux';
import { MEUBLES } from '../../../donnees/meubles';
import { ABRIS } from '../../../simulation/donnees/chantiers';
import type { EtatJeu } from '../../contrat';
import { HABITUDES, HABITUDES_PORTAIL, HABITUDES_VOLETS, type ResultatDetaille, habitudePortail, reglerHabitudePortail, habitudeDe, habitudeVoletsDe, reglerHabitude, reglerHabitudeVolets, batiDe, changerMateriauMur, changerMeuble, changerMur, changerSol, changerStyleOuverture, changerToit, SANS_SOL, estHalle, estPortillon, longueurTexte, maisonDe, pieceDe, typeDuStyle } from '../../../modele';
import { contexte } from '../actions';
import { imageRessource } from '../royaume/images';
import { coutCourt, etatCarte } from '../devis';
import { indiquerSuite } from '../defilement';
import { bouton, boutonIcone, h, presser } from '../dom';
import { estEnSerie } from '../outils/poser';
import { marquer as attacher } from '../pastilles';
import type { Main } from '../outils/types';
import { portailDe } from '../selection';
import type { Session } from '../session';
import { type Carte, carte, etagere, niveauDe, onglets, vignette } from './etagere';

/** Ce que contiennent les tiroirs d'objets et de matériaux, tiré des données du jeu. */

const toutLeCatalogue = listerCatalogue();
/** Sans ce qui attend encore d'avoir un usage. */
export const catalogue: typeof toutLeCatalogue = OUVRIERS_ET_MARCHAND ? toutLeCatalogue : {
  ...toutLeCatalogue, sections: toutLeCatalogue.sections.map((s) => ({ ...s, groupes: s.groupes.map((g) => ({ ...g, entrees: g.entrees.filter((e) => e.id !== 'babillard') })) })),
};
export const entrees: readonly EntreeCatalogue[] = catalogue.sections.flatMap(entreesDe);

/** Transforme une fiche du catalogue en objet à prendre en main. */
/** Sans `modele`, il changera à chaque pose. */
export function enMain(e: EntreeCatalogue, modele?: number): Main {
  const choix = modele === undefined ? { modele: 0 } : { modele, fixe: true };
  switch (e.source) {
    case 'meuble': return { genre: 'meuble', type: e.id, ...choix };
    case 'sol': return { genre: 'sol' };
    case 'mur': case 'toit': return { genre: 'materiau', source: e.source, id: e.id };
    case 'ouverture': return { genre: 'ouverture', type: typeDuStyle(e.id) ?? 'porte', style: e.id };
    default: return { genre: e.taille?.forme === 'trace' ? 'trace' : 'exterieur', type: e.id, ...choix };
  }
}

/** Noms courts des onglets, dans l'ordre. Une famille nouvelle dans les données s'ajoute d'elle-même à la suite. */
const NOMS_RAYONS: Readonly<Record<string, string>> = {
  lit: 'Lits', rangement: 'Rangements', cuisson: 'Cuisson', preparation: 'Plans de travail', table: 'Tables', siege: 'Sièges', bureau: 'Bureaux', bain: 'Bain', lumiere: 'Lumière', decor: 'Décor', tresor: 'Trésor', reserve: 'Réserves',
};
export function rayonsMeubles(): [string, string][] {
  const presentes = new Set(Object.values(MEUBLES).map((f) => f.categorie as string));
  const ordre = [...Object.keys(NOMS_RAYONS).filter((x) => presentes.has(x)), ...[...presentes].filter((x) => !NOMS_RAYONS[x])];
  const titre = (cat: string): string => {
    const groupe = catalogue.sections.flatMap((s) => s.groupes).find((g) => g.entrees.some((e) => e.source === 'meuble' && MEUBLES[e.id]?.categorie === cat));
    return NOMS_RAYONS[cat] ?? groupe?.titre ?? `${cat[0]!.toUpperCase()}${cat.slice(1)}`;
  };
  return ordre.map((cat) => [cat, titre(cat)]);
}

type Rayon = { titre: string; prend(e: EntreeCatalogue): boolean };
const dehors = (e: EntreeCatalogue): string | null => (e.source === 'exterieur' || e.source === 'mobilier' ? (ficheExterieur(e.id)?.categorie ?? null) : null);
const trace = (e: EntreeCatalogue): boolean => e.taille?.forme === 'trace';
/** Ce sur quoi le joueur écrit ; montré aussi dans le rayon des tracés s'il se trace. */
const pancarte = (e: EntreeCatalogue): boolean => (e.source === 'exterieur' || e.source === 'mobilier') && longueurTexte(e.id) > 0;
/** Ce qui met des ressources à l'abri dehors : sa fiche porte une `capacite`. */
const reserve = (e: EntreeCatalogue): boolean => { const f = dehors(e) === 'mobilier' ? ficheMobilier(e.id) : undefined; return !!f && 'capacite' in f && !!f.capacite; };
/** Rien dans les fiches ne distingue ruches et serres du reste du mobilier : on les reconnaît à leur id. */
const eleve = (e: EntreeCatalogue): boolean => dehors(e) === 'mobilier' && /(^|_)(ruche|rucher|serre)(_|$)/.test(e.id);
/** Où dormir avant d'avoir une maison : ce que les règles comptent comme abri. Une fiche de plus dans `ABRIS` s'y range d'elle-même. */
const abri = (e: EntreeCatalogue): boolean => e.source === 'mobilier' && Object.hasOwn(ABRIS, e.id);
/** Les abris d'abord : c'est la première chose qu'il faut à un nouveau venu. */
export const RAYONS_JARDIN: readonly Rayon[] = [
  { titre: 'Abris', prend: abri },
  { titre: 'Arbres', prend: (e) => dehors(e) === 'arbre' },
  { titre: 'Végétation', prend: (e) => dehors(e) === 'vegetation' && !trace(e) },
  { titre: 'Fleurs', prend: (e) => dehors(e) === 'fleurs' && !trace(e) },
  { titre: 'Mobilier urbain', prend: (e) => dehors(e) === 'mobilier' && !trace(e) && !pancarte(e) && !eleve(e) && !reserve(e) && !abri(e) },
  { titre: 'Ruches et serres', prend: eleve },
  { titre: 'Réserves', prend: (e) => reserve(e) && !eleve(e) },
  { titre: 'Pancartes', prend: pancarte },
  { titre: 'Lumières', prend: (e) => dehors(e) === 'lumiere' },
  { titre: 'Clôtures et tracés', prend: (e) => !!dehors(e) && trace(e) },
];

/** Contenu d'un tiroir, et comment le remettre à jour quand la sélection change. */
export interface Contenu {
  titre: string;
  corps: HTMLElement;
  rafraichir(): void;
}

/** Relire si l'on a de quoi, sur des dizaines de cartes : pas plus souvent (ms). */
const RELIRE = 1500;
/** Le prix d'une fiche et si l'on peut s'y mettre, dans une partie où l'on bâtit pour de bon ; rien en Atelier. */
function chiffrage(s: Session): { cout(e: EntreeCatalogue): { cout?: string }; suivre(c: Carte, e: EntreeCatalogue): Carte; dire(e: EntreeCatalogue): void; rafraichir(): void } {
  const suivies: [Carte, EntreeCatalogue][] = [];
  let prochain = 0;
  const un = ([c, e]: [Carte, EntreeCatalogue]): void => {
    if (!c.etat) return;
    const x = etatCarte(s.partie.etat, e);
    c.etat.textContent = x.texte;
    c.etat.className = `dispo ${x.ton}`;
  };
  return {
    cout: (e) => (s.vit ? { cout: coutCourt(e) } : {}),
    suivre(c, e) {
      suivies.push([c, e]);
      un([c, e]);
      return c;
    },
    // On pose quand même ce que l'on veut : une phrase prévient seulement.
    dire(e) {
      const { raison } = s.vit ? etatCarte(s.partie.etat, e) : {};
      if (raison) s.avis(raison, 'info', true);
    },
    rafraichir() {
      if (!s.vit || performance.now() < prochain) return;
      prochain = performance.now() + RELIRE;
      suivies.forEach(un);
    },
  };
}

/** Marque la carte choisie. */
const marquer = (cartes: readonly Carte[], cle: string | null | undefined): void => cartes.forEach((c) => presser(c.element, c.cle === cle));

export function tiroirObjets(s: Session, peintre: Peintre, quoi: 'meubles' | 'jardin', tirer: (ev: PointerEvent, depart: { x: number; y: number }) => void): Contenu {
  const cartes: Carte[] = [];
  const prix = chiffrage(s);
  const faire = (e: EntreeCatalogue): Carte => {
    const c = carte({
      cle: e.id, nom: e.nom, sous: niveauDe(e), ...prix.cout(e), dessin: vignette(peintre, e),
      // Déjà en main : rien à faire, « Terminer » le lâche.
      choisir: () => {
        if (estEnSerie(s.main) && s.main.type === e.id) return;
        s.prendreDuTiroir(enMain(e));
        prix.dire(e);
      },
      tirer: (ev, d) => {
        s.prendre(enMain(e));
        tirer(ev, d);
      },
    });
    cartes.push(c);
    presser(c.element, false);
    return prix.suivre(c, e);
  };
  const rayons: readonly Rayon[] = quoi === 'jardin' ? RAYONS_JARDIN : rayonsMeubles().map(([cat, titre]) => ({ titre, prend: (e) => e.source === 'meuble' && MEUBLES[e.id]?.categorie === cat }));
  const cartesDe = (r: Rayon): Carte[] => entrees.filter((e) => r.prend(e)).sort((a, b) => (a.niveau ?? 0) - (b.niveau ?? 0)).map(faire);
  const champ = (culture: 'ble' | 'legumes', nom: string, sous: string): Carte =>
    carte({ cle: `champ/${culture}`, nom, sous, dessin: h('div', 'vignette champ-vignette', imageRessource(peintre, culture)), choisir: () => s.prendreChamp(culture) });
  const etageres = rayons.filter((r) => entrees.some((e) => r.prend(e))).map((r) => ({ titre: r.titre, cartes: () => cartesDe(r) }));
  // Un nouveau venu cherche où semer juste après avoir cherché où dormir.
  if (quoi === 'jardin' && s.vit) etageres.splice(1, 0, { titre: 'Champs', cartes: () => [champ('legumes', 'Légumes', 'Mûrs en 10 jours'), champ('ble', 'Blé', 'Mûr en 18 jours')] });
  const { element } = onglets(etageres);
  return {
    titre: { meubles: 'Meubles', jardin: 'Jardin' }[quoi],
    corps: element,
    rafraichir() {
      marquer(cartes, s.main && 'type' in s.main ? s.main.type : null);
      prix.rafraichir();
    },
  };
}

/** Sols, murs et toits : un toucher change ce qui est choisi, l'aperçu est la maison elle-même. Pour les murs, on dit lesquels. */
export function tiroirMateriaux(s: Session, peintre: Peintre, source: 'sol' | 'mur' | 'toit'): Contenu {
  const cible = (): { maisonId: string; pieceId?: string } | null => {
    const c = s.selection.cible;
    return c && 'maisonId' in c ? c : null;
  };
  /** Tous les murs de la maison, plutôt que le seul mur ou la seule pièce choisis. */
  let partout = false;
  const pan = () => (s.selection.partie?.genre === 'pan' ? s.selection.partie : null);
  const peindreMurs = (id: string): ResultatDetaille => {
    const { etat } = s.partie;
    const c = cible()!;
    const p = pan();
    if (!partout && p) return changerMateriauMur(etat, p.maisonId, id, p.murId);
    return !partout && c.pieceId ? changerMur(etat, c.maisonId, c.pieceId, id) : changerMateriauMur(etat, c.maisonId, id);
  };
  // Les sols du dehors conviennent aussi à une pièce, mais ils viennent en dernier.
  const dehors = (e: EntreeCatalogue): number => Number(source === 'sol' && !!SOLS[e.id]?.dehors);
  const prix = chiffrage(s);
  const cartes = entrees.filter((e) => e.source === source).sort((x, y) => dehors(x) - dehors(y)).map((e) => prix.suivre(carte({
    cle: e.id, nom: e.nom, sous: niveauDe(e), ...prix.cout(e), dessin: vignette(peintre, e),
    choisir() {
      const c = cible();
      if (!c) return source === 'sol' ? s.prendreSol(e.id) : s.prendre(enMain(e));
      const { etat } = s.partie;
      const r = source === 'toit' ? changerToit(etat, c.maisonId, e.id) : source === 'sol' ? changerSol(etat, c.maisonId, c.pieceId ?? '', e.id) : peindreMurs(e.id);
      if (!s.appliquer(r, false)) return;
      s.materiaux = { ...s.materiaux, [source]: e.id };
      prix.dire(e);
    },
  }), e));
  // Une halle n'a pas besoin de sol : on y marche sur l'herbe, ou sur ce qu'on y peint.
  const sansSol = source === 'sol' ? carte({
    cle: SANS_SOL, nom: 'Sans sol', sous: 'Comme dehors', dessin: h('div', 'vignette herbe'),
    choisir() {
      const c = cible();
      if (c?.pieceId) s.appliquer(changerSol(s.partie.etat, c.maisonId, c.pieceId, SANS_SOL), false);
    },
  }) : null;
  const portees = [false, true].map((tout) => bouton('', () => {
    partout = tout;
    s.version++;
  }, ''));
  const barre = h('div', 'onglets', ...portees);
  barre.setAttribute('role', 'group');
  barre.setAttribute('aria-label', 'Quels murs');
  return {
    titre: { sol: 'Sol de la pièce', mur: 'Matériau des murs', toit: 'Toit de la maison' }[source],
    corps: source === 'mur' ? h('div', 'avec-onglets', barre, h('div', 'rayon', etagere(cartes))) : etagere([...(sansSol ? [sansSol] : []), ...cartes]),
    rafraichir() {
      prix.rafraichir();
      const c = cible();
      const m = c && batiDe(s.partie.etat, c.maisonId);
      const p = c?.pieceId ? pieceDe(s.partie.etat, c.maisonId, c.pieceId) : null;
      if (sansSol) {
        sansSol.element.hidden = !(m && c?.pieceId && estHalle(m, c.pieceId));
        presser(sansSol.element, p?.sol === SANS_SOL);
      }
      if (source !== 'mur') return marquer(cartes, source === 'toit' ? m?.toit : p?.sol);
      const un = pan();
      const seul = un ? 'Ce mur' : c?.pieceId ? 'Cette pièce' : '';
      portees[0]!.textContent = seul;
      portees[0]!.hidden = !seul;
      portees[1]!.textContent = m?.pieces.length === 0 ? 'Tous ces murs' : 'Toute la maison';
      const tous = partout || !seul;
      portees.forEach((b, i) => presser(b, tous === (i === 1)));
      const murs = new Set((m?.murs ?? []).map((x) => x.materiau));
      marquer(cartes, !tous && un ? m?.murs?.find((x) => x.id === un.murId)?.materiau : !tous && p ? p.mur : murs.size === 1 ? [...murs][0] : null);
    },
  };
}

/** L'outil Sol : la matière à peindre, celles du dehors en tête. Le tiroir reste ouvert jusqu'au premier toucher sur la carte. */
export function tiroirOutilSol(s: Session, peintre: Peintre): Contenu {
  const cartes = entrees.filter((e) => e.source === 'sol').sort((x, y) => Number(!!SOLS[y.id]?.dehors) - Number(!!SOLS[x.id]?.dehors)).map((e) => carte({
    cle: e.id, nom: e.nom, sous: niveauDe(e), dessin: vignette(peintre, e),
    choisir() {
      s.brosse.sol = e.id;
      if (s.brosse.mode === 'gommer') s.choisirTravailSol('peindre');
      s.version++;
    },
  }));
  return { titre: 'Sol à peindre', corps: etagere(cartes), rafraichir: () => marquer(cartes, s.brosse.mode === 'gommer' ? null : s.brosse.sol) };
}

/** L'outil Mur : mur plein, muret ou poteaux, et son matériau. Le tiroir reste ouvert jusqu'au premier toucher sur la carte. */
export function tiroirOutilMur(s: Session, peintre: Peintre): Contenu {
  const prix = chiffrage(s);
  const cartes = entrees.filter((e) => e.source === 'mur').map((e) => prix.suivre(carte({
    cle: e.id, nom: e.nom, sous: niveauDe(e), ...prix.cout(e), dessin: vignette(peintre, e),
    choisir() {
      s.materiaux = { ...s.materiaux, mur: e.id };
      s.nouvelleAction();
      prix.dire(e);
      s.version++;
    },
  }), e));
  const hauteurs = ([['Mur plein', null], ['Muret', 'muret'], ['Poteaux', 'poteaux']] as const).map(([nom, genre]) => ({ genre, b: bouton('', () => {
    s.hauteur = genre;
    s.version++;
  }, nom) }));
  const barre = h('div', 'onglets', ...hauteurs.map((x) => x.b));
  barre.setAttribute('role', 'group');
  barre.setAttribute('aria-label', 'Hauteur');
  return {
    titre: 'Mur à tracer',
    corps: h('div', 'avec-onglets', barre, h('div', 'rayon', etagere(cartes))),
    rafraichir() {
      hauteurs.forEach(({ b, genre }) => presser(b, genre === s.hauteur));
      marquer(cartes, s.materiaux.mur ?? 'bois');
      prix.rafraichir();
    },
  };
}

/** Modèles de portes, ou de fenêtres, selon l'ouverture choisie. */
export function tiroirOuvertures(s: Session, peintre: Peintre): Contenu {
  const choisie = () => {
    const c = s.selection.cible;
    if (c?.genre !== 'ouverture') return null;
    const o = batiDe(s.partie.etat, c.maisonId)?.ouvertures.find((x) => x.id === c.ouvertureId);
    if (!o) return null;
    const muret = batiDe(s.partie.etat, c.maisonId)?.murs?.find((x) => x.id === o.murId)?.genre === 'muret';
    return { c, o, muret };
  };
  const prix = chiffrage(s);
  const faire = (type: 'porte' | 'fenetre'): { cartes: Carte[]; corps: HTMLElement } => {
    const cartes = entrees.filter((e) => e.source === 'ouverture' && typeDuStyle(e.id) === type).map((e) => prix.suivre(carte({
      cle: e.id, nom: e.nom, sous: niveauDe(e), ...prix.cout(e), dessin: vignette(peintre, e),
      choisir() {
        const x = choisie();
        if (!x || !s.appliquer(changerStyleOuverture(s.partie.etat, x.c, e.id))) return;
        if (estPortillon(e.id)) s.portillon = e.id;
        else s.styles[type] = e.id;
        prix.dire(e);
      },
    }), e));
    return { cartes, corps: etagere(cartes) };
  };
  const rayons = { porte: faire('porte'), fenetre: faire('fenetre') };
  const portillons = rayons.porte.cartes.filter((k) => estPortillon(k.cle));
  const corps = h('div', 'rayon');
  let muretVu = false;
  const contenu: Contenu = {
    titre: 'Modèle',
    corps,
    rafraichir() {
      const x = choisie();
      if (!x) return;
      prix.rafraichir();
      const r = rayons[x.o.type];
      contenu.titre = x.o.type === 'porte' ? 'Modèle de porte' : 'Modèle de fenêtre';
      if (corps.firstElementChild !== r.corps) corps.replaceChildren(r.corps);
      // Un portillon n'existe que dans un muret ; là, il vient en premier.
      for (const k of portillons) k.element.hidden = !x.muret;
      if (x.muret !== muretVu) {
        muretVu = x.muret;
        const { cartes } = rayons.porte;
        cartes[0]!.element.parentElement!.append(...(x.muret ? [...portillons, ...cartes.filter((k) => !portillons.includes(k))] : cartes).map((k) => k.element));
      }
      marquer(r.cartes, x.o.style);
    },
  };
  return contenu;
}

/** Une habitude à choisir parmi trois, avec sa phrase. */
function reglage<T extends string, X extends { id: string }>(s: Session, titre: string, choix: readonly { id: T; nom: string; phrase: string }[], chose: () => X | undefined, lire: (x: X) => T, regler: (etat: EtatJeu, id: string, h: T) => ResultatDetaille) {
  const phrase = h('p', 'sous');
  const boutons = choix.map((c) => bouton('', () => {
    const x = chose();
    if (!x) return;
    const { etat } = s.partie;
    const r = regler(etat, x.id, c.id);
    // Même habitude : rien à construire ni à annuler, mais ce qui a été fait à la main la suit de nouveau.
    if (r.ok && r.etat.maisons === etat.maisons && r.etat.traces === etat.traces) s.partie.vivre(r.etat);
    else s.appliquer(r, false);
  }, c.nom));
  const segments = h('div', 'segments', ...boutons);
  segments.setAttribute('role', 'group');
  segments.setAttribute('aria-label', titre);
  return {
    corps: h('div', 'habitude', h('h3', '', titre), segments, phrase),
    rafraichir(x: X) {
      const h1 = lire(x);
      boutons.forEach((b, i) => presser(b, choix[i]!.id === h1));
      phrase.textContent = choix.find((c) => c.id === h1)!.phrase;
    },
  };
}

/** Quand le portail choisi est ouvert. */
export function tiroirPortail(s: Session): Contenu {
  const portail = () => portailDe(s.partie.etat, s.selection.portail)?.portail;
  const habitude = reglage(s, 'Ce portail', HABITUDES_PORTAIL, portail, habitudePortail, reglerHabitudePortail);
  return {
    titre: 'Portail',
    corps: h('div', 'habitudes', habitude.corps),
    rafraichir() {
      const p = portail();
      if (p) habitude.rafraichir(p);
    },
  };
}

/** Habitudes de la maison choisie : quand ses gens barrent les portes, quand ils ferment les volets. */
export function tiroirBattants(s: Session): Contenu {
  const maison = () => {
    const c = s.selection.cible;
    return c && 'maisonId' in c ? maisonDe(s.partie.etat, c.maisonId) : undefined;
  };
  const portes = reglage(s, 'Barrer les portes', HABITUDES, maison, habitudeDe, reglerHabitude);
  const volets = reglage(s, 'Fermer les volets', HABITUDES_VOLETS, maison, habitudeVoletsDe, reglerHabitudeVolets);
  return {
    titre: 'Portes et volets',
    corps: h('div', 'habitudes', portes.corps, volets.corps),
    rafraichir() {
      const m = maison();
      if (!m) return;
      portes.rafraichir(m);
      volets.rafraichir(m);
    },
  };
}

/** Laines teintes pour les tapis. `undefined` : les couleurs d'origine du modèle. */
const TEINTES: readonly [string, string][] = [
  ['Garance', '#a8322a'], ['Brique', '#b9583a'], ['Safran', '#cf9a34'], ['Mousse', '#5f7d43'], ['Sapin', '#2f5d4c'], ['Pastel', '#5b86a8'], ['Nuit', '#2c3f6e'], ['Prune', '#6b3a5e'], ['Noix', '#7a5638'], ['Lin', '#c9b68c'],
];
/** Les couleurs qu'un babillard peut porter, pour reconnaître le sien. */
const NOMS_MARQUES = ['Garance', 'Pastel', 'Safran', 'Sapin', 'Prune', 'Canard', 'Rouille', 'Lin'];
/** La couleur d'un babillard vient de sa graine : on prend la première qui donne celle-là. */
export function peindreBabillard(etat: EtatJeu, id: string, couleur: string): EtatJeu {
  let graine = 0;
  while (marqueDe(graine) !== couleur && graine < 999) graine++;
  return { ...etat, exterieurs: etat.exterieurs.map((e) => (e.id === id && marqueDe(e.graine) !== couleur ? { ...e, graine } : e)) };
}
export function tiroirTeintes(s: Session): Contenu {
  const tapis = () => {
    const c = s.selection.cible;
    return c?.genre === 'meuble' ? s.partie.etat.meubles.find((m) => m.id === c.meubleId) : undefined;
  };
  const panneau = () => {
    const c = s.selection.cible;
    return c?.genre === 'exterieur' ? s.partie.etat.exterieurs.find((e) => e.id === c.exterieurId) : undefined;
  };
  const pastille = (nom: string, couleur: string, choisir: () => void): HTMLButtonElement => {
    const p = h('span', 'laine');
    p.style.background = couleur;
    return bouton('teinte', choisir, p, h('span', '', nom));
  };
  const laines = TEINTES.map(([nom, teinte]) => pastille(nom, teinte, () => {
    const m = tapis();
    if (m) s.appliquer(changerMeuble(s.partie.etat, m.id, { teinte }));
  }));
  const marques = MARQUES_BABILLARD.map((couleur, i) => pastille(NOMS_MARQUES[i]!, couleur, () => {
    const e = panneau();
    if (e && marqueDe(e.graine) !== couleur) s.appliquer({ ok: true, etat: peindreBabillard(s.partie.etat, e.id, couleur) }, false);
  }));
  const contenu: Contenu = {
    titre: '',
    corps: h('div', 'etagere teintes', ...laines, ...marques),
    rafraichir() {
      const e = panneau();
      contenu.titre = e ? 'Couleur du babillard' : 'Couleur du tapis';
      laines.forEach((b, i) => { b.hidden = !!e; presser(b, TEINTES[i]![1] === tapis()?.teinte); });
      marques.forEach((b, i) => { b.hidden = !e; presser(b, !!e && marqueDe(e.graine) === MARQUES_BABILLARD[i]); });
    },
  };
  return contenu;
}

/** Modèle de l'objet en main : toujours le même, ou un autre à chaque pose. */
export function tiroirModeles(s: Session, peintre: Peintre): Contenu {
  const corps = h('div', 'rayon');
  let type = '';
  let boutons: HTMLButtonElement[] = [];
  const contenu: Contenu = {
    titre: 'Modèle',
    corps,
    rafraichir() {
      const m = s.main;
      if (!estEnSerie(m)) return;
      const e = entrees.find((x) => x.id === m.type && (m.genre === 'meuble') === (x.source === 'meuble'));
      if (!e) return;
      if (type !== m.type) {
        type = m.type;
        const choisir = (modele: number, fixe: boolean) => (): void => {
          if (!estEnSerie(s.main)) return;
          s.main = { ...s.main, modele, fixe };
          s.version++;
        };
        const varie = carte({ cle: 'varie', nom: 'Varié', sous: 'À tour de rôle', dessin: h('div', 'vignette varie', ...e.modeles.slice(0, 3).map((_, i) => vignette(peintre, e, i))), choisir: choisir(0, false) });
        boutons = [varie, ...e.modeles.map((nom, i) => carte({ cle: String(i), nom, dessin: vignette(peintre, e, i), choisir: choisir(i, true) }))].map((c) => c.element);
        peintre.oublier(corps);
        corps.replaceChildren(h('div', 'etagere', ...boutons));
        indiquerSuite(corps.firstElementChild as HTMLElement);
      }
      contenu.titre = e.nom;
      boutons.forEach((b, i) => presser(b, m.fixe ? i === m.modele + 1 : i === 0));
    },
  };
  return contenu;
}

/** Actions rangées derrière « Plus ». */
export function tiroirPlus(s: Session): Contenu {
  const corps = h('div', 'grille-menu plus');
  let signature = '';
  return {
    titre: 'Autres actions',
    corps,
    rafraichir() {
      const actions = contexte(s).actions.filter((a) => a.second);
      const sig = actions.map((a) => a.id).join();
      if (sig === signature) return;
      signature = sig;
      corps.replaceChildren(...actions.map((a) => attacher(boutonIcone(a.danger ? 'danger' : '', a.icone, a.libelle, () => {
        s.arreterGeste();
        const { id } = a;
        s.ouvrir(null);
        // L'état a pu changer depuis que le bouton est là : on prend l'action du moment.
        contexte(s).actions.find((x) => x.id === id)?.faire();
        s.version++;
      }), a.id, a.libelle)));
    },
  };
}
