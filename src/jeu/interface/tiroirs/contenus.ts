import { CACHES } from '../ajouts';
import { RUBRIQUES_JARDIN, sortesDe, versionsDe } from '../meubler/rubriques';
import { tamiser } from './offre';
import { type EntreeCatalogue, entreesDe, listerCatalogue } from '../../../catalogue/index';
import { MEUBLES } from '../../../donnees/meubles';
import type { EtatJeu } from '../../contrat';
import { HABITUDES, HABITUDES_PORTAIL, HABITUDES_VOLETS, type ResultatDetaille, habitudePortail, reglerHabitudePortail, habitudeDe, habitudeVoletsDe, reglerHabitude, reglerHabitudeVolets, changerMeuble, maisonDe } from '../../../modele';
import { bouton, h, presser } from '../dom';
import { portailDe } from '../selection';
import type { Session } from '../session';

/** Les réglages d'une chose choisie, et les fiches que le jeu propose, tirées de ses données. */

const tout = listerCatalogue();
const montre = (e: EntreeCatalogue): boolean => !CACHES.has(e.id);
export const catalogue: typeof tout = tamiser(tout, montre);
export const entrees: readonly EntreeCatalogue[] = catalogue.sections.flatMap(entreesDe);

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

/** Les rubriques du Jardin, vues d'une fiche du catalogue. */
export const RAYONS_JARDIN: readonly { titre: string; prend(e: EntreeCatalogue): boolean }[] = RUBRIQUES_JARDIN.map((r) => ({ titre: r.nom, prend: (e) => e.source !== 'meuble' && sortesDe(r).some((s) => versionsDe(s).some((x) => x.id === e.id)) }));

/** Contenu d'un tiroir, et comment le remettre à jour quand la sélection change. */
export interface Contenu {
  titre: string;
  corps: HTMLElement;
  rafraichir(): void;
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
export function tiroirTeintes(s: Session): Contenu {
  const tapis = () => {
    const c = s.selection.cible;
    return c?.genre === 'meuble' ? s.partie.etat.meubles.find((m) => m.id === c.meubleId) : undefined;
  };
  const boutons = TEINTES.map(([nom, teinte]) => {
    const pastille = h('span', 'laine');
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
