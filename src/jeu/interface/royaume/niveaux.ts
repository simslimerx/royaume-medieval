import { nombre as enEntier } from '../../../economie';
import { h } from '../dom';
import { type VueRichesse, NIVEAUX_RICHESSE, RANGS, lireRichesse, rangDuNiveau } from '../lectures';
import type { Habitant } from './donnees';
import type { Outils, Rubrique } from './outils';
import { AVANCE, direProchain } from './rang';

/** « Niveaux » : un escalier, du plus haut niveau que l'on peut voir jusqu'au premier, et toi sur ta marche. */

/** L'échelle, du plus haut que l'on peut voir jusqu'au premier niveau, rang par rang. */
export function echelleVisible(niveau: number): { rang: number; nom: string; niveaux: (typeof NIVEAUX_RICHESSE)[number][] }[] {
  return [...RANGS].reverse().flatMap((r) => {
    const niveaux = NIVEAUX_RICHESSE.filter((n) => rangDuNiveau(n.niveau) === r.rang && n.niveau <= niveau + AVANCE).reverse();
    return niveaux.length ? [{ rang: r.rang, nom: r.nom, niveaux }] : [];
  });
}
/** La marche du bas fait un peu plus de la moitié de la largeur ; celle du haut, toute la largeur. */
const PLUS_COURTE = 58;
export const largeurDeMarche = (niveau: number, plusHaut: number): number => PLUS_COURTE + ((100 - PLUS_COURTE) * niveau) / plusHaut;

export function creerNiveaux(o: Outils, joueur: () => Habitant | undefined): Rubrique {
  let vue: VueRichesse | null = null;
  const { nombre, std } = o;
  const pieces = (n: number, ecrit = nombre(n)): string => `${ecrit} pièce${Math.abs(n) > 1 ? 's' : ''}`;
  function marche(v: VueRichesse, n: (typeof NIVEAUX_RICHESSE)[number], plusHaut: number): HTMLElement {
    const toi = n.niveau === v.niveau;
    const moi = toi ? joueur() : undefined;
    const m = h('div', toi ? 'toi-marche' : n.niveau > v.niveau ? 'apres-marche' : '', h('span', '', String(n.niveau)), h('b', '', n.nom), h('em', '', nombre(n.seuil)),
      toi ? h('p', '', moi ? o.dessinGens('niveaux', moi) : null, h('span', '', `Toi, ${pieces(v.avoir)}`)) : null);
    m.style.width = `${largeurDeMarche(n.niveau, plusHaut)}%`;
    m.setAttribute('role', 'listitem');
    if (toi) m.setAttribute('aria-current', 'true');
    return m;
  }
  return {
    lire: (e) => (vue = lireRichesse(e)),
    corps() {
      if (!vue) return o.vide('Rien à montrer pour le moment.');
      const v = vue;
      const apres = NIVEAUX_RICHESSE[v.niveau];
      const plusHaut = Math.min(NIVEAUX_RICHESSE.length, v.niveau + AVANCE);
      const rangs = echelleVisible(v.niveau).map((r) => {
        const l = h('div', `escalier-std rang-${r.rang}`, ...r.niveaux.map((n) => marche(v, n, plusHaut)));
        l.setAttribute('role', 'list');
        l.setAttribute('aria-label', r.nom);
        return h('section', '', h('h2', '', r.nom), l);
      });
      const moitie = Math.ceil(rangs.length / 2);
      return std.page('niveaux-std',
        h('div', 'cadre-r', std.ligne({ titre: `${v.nom}, niveau ${v.niveau}`, sous: v.prochain && v.prochain.manque <= 0 ? direProchain(v, nombre) : apres ? { court: `Ensuite, ${apres.nom} : ${pieces(apres.seuil)}`, entier: `Ensuite, ${apres.nom} : ${pieces(apres.seuil, enEntier(apres.seuil))}` } : 'Tu es tout en haut' })),
        std.colonnes(rangs.slice(0, moitie), rangs.slice(moitie)), plusHaut < NIVEAUX_RICHESSE.length ? h('p', 'doux note-r', 'La suite se découvre en montant.') : null);
    },
    reculer: () => false,
    ouvrir() { /* Rien à refermer. */ },
  };
}
