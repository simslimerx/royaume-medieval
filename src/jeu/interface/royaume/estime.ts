import { h } from '../dom';
import { type LigneEstime, type VueEstime, lireEstime } from '../lectures';
import { insecables } from '../mode';
import { iconeRoyaume } from './icones';
import type { Outils, Rubrique } from './outils';
import type { EcranRoyaume } from './rubriques';
import type { Dit } from './standard';

/**
 * « Réputation » : deux notes, chacune dans son cadre, à ne jamais confondre. L'estime, c'est ce que pensent ceux qui vivent chez toi (la barre jaune, en haut du jeu) ;
 * la réputation, ce que l'on dit de toi au loin. Puis ce que les deux changent.
 */
const majuscule = (t: string): string => t.charAt(0).toUpperCase() + t.slice(1);
const sansPoint = (t: string): string => t.replace(/\.$/, '');
/** La note en un mot. Le même partage pour les deux. */
export const motDeNote = (n: number): string => (n >= 75 ? 'Très bonne' : n >= 55 ? 'Bonne' : n >= 45 ? 'Ordinaire' : n >= 25 ? 'Mauvaise' : 'Très mauvaise');
/** En dessous, la note est « Mauvaise » ou pire. */
const MAUVAISE = 45;
const quand = (j: number): string => (j < 1 ? 'aujourd’hui' : j < 2 ? 'hier' : `il y a ${j} jours`);
/** « +7 par saison », « −2 par saison », ou « +4, il y a 6 jours » pour un fait passé. */
export function direPoints(l: LigneEstime): string {
  const n = Math.abs(l.points);
  return `${l.points > 0 ? '+' : '−'}${n < 1 ? n.toLocaleString('fr-FR', { maximumFractionDigits: 1 }) : Math.round(n)}${l.parSaison ? ' par saison' : ''}${l.jours === undefined ? '' : `, ${quand(l.jours)}`}`;
}
/** « Les familles viennent plus vite : 9 % de plus. » : le titre, puis la suite. */
export function couperEffet(t: string): { titre: string; sous?: string } {
  const [titre, suite] = sansPoint(t).split(' : ');
  return { titre: titre!, ...(suite && { sous: majuscule(suite) }) };
}
/** Où l'on y peut quelque chose. */
const REMEDES: Readonly<Record<NonNullable<LigneEstime['sur']>, readonly [page: EcranRoyaume, dit: string]>> = { communs: ['Logements', 'Voir les lieux communs, dans Maisons'], impots: ['Impôts', 'Voir les impôts'] };

export function creerEstime(o: Outils): Rubrique {
  let vue: VueEstime | null = null;
  const { std } = o;
  function note(nom: string, qui: Dit, valeur: number): HTMLElement[] {
    const n = Math.round(valeur);
    const repere = h('i', '');
    repere.style.left = `${Math.max(1, Math.min(99, valeur))}%`;
    const bande = h('span', 'bande-std', repere);
    bande.setAttribute('aria-hidden', 'true');
    const chiffre = h('strong', '', String(n));
    chiffre.setAttribute('role', 'img');
    chiffre.setAttribute('aria-label', `${nom} : ${n} sur 100. 50 est ordinaire`);
    const l = std.ligne({ titre: motDeNote(n), sous: qui, boutons: [chiffre] });
    l.classList.add('note-std');
    return [l, bande];
  }
  /** Celles qui la montent d'abord ; sans cause, une ligne qui dit pourquoi. */
  function causes(cle: string, monte: readonly LigneEstime[], baisse: readonly LigneEstime[], sinon: string): HTMLElement[] {
    if (!monte.length && !baisse.length) return [std.ligne({ titre: 'Rien ne la fait bouger', sous: sinon })];
    return [...monte, ...baisse].map((x) => {
      const remede = x.sur && REMEDES[x.sur];
      const bien = x.points > 0;
      const l = std.ligne({ dessin: iconeRoyaume(bien ? 'valide' : 'baisse'), titre: x.quoi, sous: direPoints(x), mal: !bien, boutons: [remede ? std.bouton({ texte: 'Voir', cle: `${cle}/${x.sur}`, dit: `${remede[1]} : ${x.quoi}`, clair: true, faire: () => o.aller(remede[0]) }) : null] });
      if (bien) l.classList.add('bien-std');
      return l;
    });
  }
  return {
    lire: (e) => (vue = lireEstime(e)),
    corps() {
      if (!vue) return o.vide('Les familles ne viennent pas encore ici.');
      const v = vue;
      // Mauvaise, la phrase se montre : elle dit combien de temps il faudra. Sinon, elle est pour la voix.
      const mauvaise = Math.round(v.reputation) < MAUVAISE;
      return std.page('estime-std', h('div', 'deux-std',
        std.section('Estime', [...note('Estime', v.vit ? 'Ceux qui vivent chez toi : la barre jaune' : 'Ceux qui vivent chez toi', v.estime), ...causes('estime', v.monteEstime, v.baisseEstime, v.vit ? 'Pour le moment' : 'Elle bougera quand une famille vivra chez toi')]),
        std.section('Réputation', [...note('Réputation', mauvaise ? 'Ce qu’on dit au loin' : { court: 'Ce qu’on dit au loin', entier: `Ce qu’on dit au loin. ${v.phrase}` }, v.reputation), ...(mauvaise ? [h('p', 'mauvaise-std', insecables(v.phrase))] : []),
          ...causes('reputation', v.monteReputation, v.baisseReputation, mauvaise ? 'Pour le moment' : sansPoint(v.phrase))]),
        std.section('Ce que cela change', v.effets.map((t) => std.ligne({ dessin: iconeRoyaume('savoir'), ...couperEffet(t) })))));
    },
    reculer: () => false,
    ouvrir() { /* Rien à refermer. */ },
  };
}
