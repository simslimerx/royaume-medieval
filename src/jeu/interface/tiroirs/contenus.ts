import { type EntreeCatalogue, entreesDe, listerCatalogue } from '../../../catalogue/index';
import type { Peintre } from '../../../catalogue/peintre';
import { ficheExterieur } from '../../../donnees/exterieur';
import { type CategorieMeuble, MEUBLES } from '../../../donnees/meubles';
import { changerMeuble, changerMur, changerSol, changerStyleOuverture, changerToit, longueurTexte, maisonDe, pieceDe, typeDuStyle } from '../../../modele';
import { bouton, h, presser } from '../dom';
import type { Main } from '../outils/types';
import type { Session } from '../session';
import { type Carte, carte, etagere, niveauDe, onglets, vignette } from './etagere';

/** Ce que contiennent les tiroirs d'objets et de matériaux, tiré des données du jeu. */

export const catalogue = listerCatalogue();
export const entrees: readonly EntreeCatalogue[] = catalogue.sections.flatMap(entreesDe);

/** Transforme une fiche du catalogue en objet à prendre en main. */
export function enMain(e: EntreeCatalogue, modele = 0): Main {
  switch (e.source) {
    case 'meuble': return { genre: 'meuble', type: e.id, modele };
    case 'sol': case 'mur': case 'toit': return { genre: 'materiau', source: e.source, id: e.id };
    case 'ouverture': return { genre: 'ouverture', type: typeDuStyle(e.id) ?? 'porte', style: e.id };
    default: return { genre: e.taille?.forme === 'trace' ? 'trace' : 'exterieur', type: e.id, modele };
  }
}

const RAYONS_MEUBLES: readonly [CategorieMeuble, string][] = [
  ['lit', 'Lits'], ['rangement', 'Rangements'], ['cuisson', 'Cuisson'], ['table', 'Tables'], ['siege', 'Sièges'], ['bureau', 'Bureaux'], ['bain', 'Bain'], ['lumiere', 'Lumière'], ['decor', 'Décor'],
];

type Rayon = { titre: string; prend(e: EntreeCatalogue): boolean };
const dehors = (e: EntreeCatalogue): string | null => (e.source === 'exterieur' || e.source === 'mobilier' ? (ficheExterieur(e.id)?.categorie ?? null) : null);
const trace = (e: EntreeCatalogue): boolean => e.taille?.forme === 'trace';
/** Ce sur quoi le joueur écrit ; montré aussi dans le rayon des tracés s'il se trace. */
const pancarte = (e: EntreeCatalogue): boolean => (e.source === 'exterieur' || e.source === 'mobilier') && longueurTexte(e.id) > 0;
const RAYONS_JARDIN: readonly Rayon[] = [
  { titre: 'Arbres', prend: (e) => dehors(e) === 'arbre' },
  { titre: 'Végétation', prend: (e) => dehors(e) === 'vegetation' && !trace(e) },
  { titre: 'Fleurs', prend: (e) => dehors(e) === 'fleurs' && !trace(e) },
  { titre: 'Mobilier urbain', prend: (e) => dehors(e) === 'mobilier' && !trace(e) && !pancarte(e) },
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

/** Marque la carte choisie. */
const marquer = (cartes: readonly Carte[], cle: string | null | undefined): void => cartes.forEach((c) => presser(c.element, c.cle === cle));

export function tiroirObjets(s: Session, peintre: Peintre, quoi: 'meubles' | 'jardin', tirer: (ev: PointerEvent, depart: { x: number; y: number }) => void): Contenu {
  const cartes: Carte[] = [];
  const faire = (e: EntreeCatalogue): Carte => {
    const c = carte({
      cle: e.id, nom: e.nom, sous: niveauDe(e), dessin: vignette(peintre, e),
      choisir: () => s.prendre(s.main && 'type' in s.main && s.main.type === e.id ? null : enMain(e)),
      tirer: (ev, d) => {
        s.prendre(enMain(e));
        tirer(ev, d);
      },
    });
    cartes.push(c);
    presser(c.element, false);
    return c;
  };
  const rayons: readonly Rayon[] = quoi === 'jardin' ? RAYONS_JARDIN : RAYONS_MEUBLES.map(([cat, titre]) => ({ titre, prend: (e) => e.source === 'meuble' && MEUBLES[e.id]?.categorie === cat }));
  const { element } = onglets(rayons.filter((r) => entrees.some((e) => r.prend(e))).map((r) => ({ titre: r.titre, cartes: () => entrees.filter((e) => r.prend(e)).sort((a, b) => (a.niveau ?? 0) - (b.niveau ?? 0)).map(faire) })));
  return {
    titre: quoi === 'jardin' ? 'Jardin' : 'Meubles',
    corps: element,
    rafraichir: () => marquer(cartes, s.main && 'type' in s.main ? s.main.type : null),
  };
}

/** Sols, murs et toits : un toucher change la pièce (ou la maison) choisie, l'aperçu est la maison elle-même. */
export function tiroirMateriaux(s: Session, peintre: Peintre, source: 'sol' | 'mur' | 'toit'): Contenu {
  const cible = (): { maisonId: string; pieceId?: string } | null => {
    const c = s.selection.cible;
    return c && 'maisonId' in c ? c : null;
  };
  const cartes = entrees.filter((e) => e.source === source).map((e) => carte({
    cle: e.id, nom: e.nom, sous: niveauDe(e), dessin: vignette(peintre, e),
    choisir() {
      const c = cible();
      if (!c) return s.prendre(enMain(e));
      const { etat } = s.partie;
      const r = source === 'toit' ? changerToit(etat, c.maisonId, e.id) : source === 'sol' ? changerSol(etat, c.maisonId, c.pieceId ?? '', e.id) : changerMur(etat, c.maisonId, c.pieceId ?? '', e.id);
      if (s.appliquer(r, false)) s.materiaux = { ...s.materiaux, [source]: e.id };
    },
  }));
  return {
    titre: { sol: 'Sol de la pièce', mur: 'Murs de la pièce', toit: 'Toit de la maison' }[source],
    corps: etagere(cartes),
    rafraichir() {
      const c = cible();
      const m = c && maisonDe(s.partie.etat, c.maisonId);
      const p = c?.pieceId ? pieceDe(s.partie.etat, c.maisonId, c.pieceId) : null;
      marquer(cartes, source === 'toit' ? m?.toit : source === 'sol' ? p?.sol : p?.mur);
    },
  };
}

/** Modèles de portes, ou de fenêtres, selon l'ouverture choisie. */
export function tiroirOuvertures(s: Session, peintre: Peintre): Contenu {
  const choisie = () => {
    const c = s.selection.cible;
    if (c?.genre !== 'ouverture') return null;
    const o = maisonDe(s.partie.etat, c.maisonId)?.ouvertures.find((x) => x.id === c.ouvertureId);
    return o ? { c, o } : null;
  };
  const faire = (type: 'porte' | 'fenetre'): { cartes: Carte[]; corps: HTMLElement } => {
    const cartes = entrees.filter((e) => e.source === 'ouverture' && typeDuStyle(e.id) === type).map((e) => carte({
      cle: e.id, nom: e.nom, sous: niveauDe(e), dessin: vignette(peintre, e),
      choisir() {
        const x = choisie();
        if (x) s.appliquer(changerStyleOuverture(s.partie.etat, x.c, e.id));
      },
    }));
    return { cartes, corps: etagere(cartes) };
  };
  const rayons = { porte: faire('porte'), fenetre: faire('fenetre') };
  const corps = h('div', 'rayon');
  const contenu: Contenu = {
    titre: 'Modèle',
    corps,
    rafraichir() {
      const x = choisie();
      if (!x) return;
      const r = rayons[x.o.type];
      contenu.titre = x.o.type === 'porte' ? 'Modèle de porte' : 'Modèle de fenêtre';
      if (corps.firstElementChild !== r.corps) corps.replaceChildren(r.corps);
      marquer(r.cartes, x.o.style);
    },
  };
  return contenu;
}

/** Laines teintes pour les tapis. `undefined` : les couleurs d'origine du modèle. */
const TEINTES: readonly [string, string][] = [
  ['Garance', '#a8322a'], ['Brique', '#b9583a'], ['Safran', '#cf9a34'], ['Mousse', '#5f7d43'], ['Sapin', '#2f5d4c'], ['Pastel', '#5b86a8'], ['Nuit', '#2c3f6e'], ['Prune', '#6b3a5e'], ['Noix', '#7a5638'], ['Lin', '#c9b68c'],
];
export function tiroirTeintes(s: Session): Contenu {
  const tapis = () => {
    const c = s.selection.cible;
    return c?.genre === 'meuble' ? s.partie.etat.meubles.find((m) => m.id === c.meubleId) : undefined;
  };
  const boutons = TEINTES.map(([nom, teinte]) => {
    const pastille = h('span', 'pastille');
    pastille.style.background = teinte;
    return bouton('teinte', () => {
      const m = tapis();
      if (m) s.appliquer(changerMeuble(s.partie.etat, m.id, { teinte }));
    }, pastille, h('span', '', nom));
  });
  return {
    titre: 'Couleur du tapis',
    corps: h('div', 'etagere teintes', ...boutons),
    rafraichir: () => boutons.forEach((b, i) => presser(b, TEINTES[i]![1] === tapis()?.teinte)),
  };
}
