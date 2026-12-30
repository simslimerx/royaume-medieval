import { h } from '../dom';
import { type VueRichesse, NIVEAUX_RICHESSE, RANGS, lireRichesse, rangDuNiveau } from '../lectures';
import type { Outils, Rubrique } from './outils';
import { AVANCE } from './rang';

/** L'échelle, du plus haut que l'on peut voir jusqu'au premier niveau, rang par rang. */
export function echelleVisible(niveau: number): { rang: number; nom: string; niveaux: (typeof NIVEAUX_RICHESSE)[number][] }[] {
  return [...RANGS].reverse().flatMap((r) => {
    const niveaux = NIVEAUX_RICHESSE.filter((n) => rangDuNiveau(n.niveau) === r.rang && n.niveau <= niveau + AVANCE).reverse();
    return niveaux.length ? [{ rang: r.rang, nom: r.nom, niveaux }] : [];
  });
}
export function creerNiveaux(o: Outils): Rubrique {
  let vue: VueRichesse | null = null;
  const { nombre } = o;
  const echelle = (v: VueRichesse): HTMLElement => h('div', 'une-r', h('div', 'cadre-r echelle-r', ...echelleVisible(v.niveau).flatMap((r) => [
    h('h2', `titre-rang-r rang-${r.rang}`, h('span', '', r.nom), h('span', '', `${(r.rang - 1) * 5 + 1} à ${r.rang * 5}`)),
    ...r.niveaux.map((n) => h('div', `ligne-r${n.niveau === v.niveau ? ' toi-r' : n.niveau > v.niveau ? ' apres-r' : ''}`, h('span', 'rond-r', String(n.niveau)), h('p', '', n.nom), h('b', '', `${nombre(n.seuil)}${n.niveau === v.niveau ? ' · toi' : ''}`))),
  ])), v.niveau + AVANCE < NIVEAUX_RICHESSE.length ? h('p', 'doux note-r', 'La suite se découvre en montant.') : null);
  return { lire: (e) => (vue = lireRichesse(e)), corps: () => (vue ? echelle(vue) : o.vide('Rien à montrer pour le moment.')), reculer: () => false, ouvrir() { /* Rien à refermer. */ } };
}
