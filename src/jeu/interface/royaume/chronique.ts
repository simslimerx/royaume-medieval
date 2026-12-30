import { bouton, h, presser } from '../dom';
import { type LigneChronique, type VueChronique, lireChronique, lireLignee } from '../lectures';
import { insecables } from '../mode';
import { type NomIconeRoyaume, iconeRoyaume } from './icones';
import type { Outils, Rubrique } from './outils';

/** « Chronique » : une rangée par année, la dernière ouverte, une ligne par grand moment, écrite toute seule. « Ma maison », ou « Le village ». */
const D_UN_COUP = 60;
const DESSINS: Readonly<Record<LigneChronique['sujet'], NomIconeRoyaume>> = { naissance: 'sante', mariage: 'anneaux', rang: 'couronne', maison: 'toit', personne: 'personne', deces: 'pierre', autre: 'plume' };

/** Les années où il s'est passé quelque chose, et leurs moments : le plus récent en haut. */
export function parAnnee(l: readonly LigneChronique[]): { an: number; moments: LigneChronique[] }[] {
  const ans = new Map<number, LigneChronique[]>();
  for (const x of l) { const la = ans.get(x.an); if (la) la.push(x); else ans.set(x.an, [x]); }
  return [...ans].sort((a, b) => b[0] - a[0]).map(([an, moments]) => ({ an, moments: moments.reverse() }));
}
/** La hauteur d'un moment, comptée en rangées d'année. */
const UN_MOMENT = 0.8;
/** Où couper en deux colonnes, la dernière année ouverte : jamais dans une année, et sans suivre ce que l'on replie, pour que rien ne saute de l'une à l'autre. */
export function couperAnnees(combien: readonly number[]): number {
  if (combien.length < 2) return combien.length;
  const total = combien.length + Math.min(D_UN_COUP, combien[0]!) * UN_MOMENT;
  return Math.min(combien.length - 1, Math.max(1, Math.ceil(total / 2 - Math.min(D_UN_COUP, combien[0]!) * UN_MOMENT)));
}
export function creerChronique(o: Outils): Rubrique {
  const { std } = o;
  let vue: VueChronique | null = null;
  let maison: string | null = null;
  let choix: 'maison' | 'village' = 'maison';
  /** Combien de moments on montre, dans une année qui en a trop. */
  const montres = new Map<string, number>();
  const onglet = (id: typeof choix, nom: string): HTMLElement => {
    const b = bouton('', () => { choix = id; o.peindre(); }, nom);
    b.dataset.cle = `chronique/${id}`;
    presser(b, choix === id);
    return b;
  };
  const moment = (x: LigneChronique): HTMLElement => h('div', 'ligne-r', iconeRoyaume(DESSINS[x.sujet]), h('p', '', insecables(x.texte.replace(/\.$/, ''))));
  function dedans(cle: string, moments: readonly LigneChronique[]): HTMLElement[] {
    const n = montres.get(cle) ?? D_UN_COUP;
    if (moments.length <= n) return moments.map(moment);
    const suite = std.bouton({ texte: `Plus loin dans le passé (${o.nombre(moments.length - n)})`, cle: `${cle}/suite`, dit: `Plus loin dans le passé : encore ${moments.length - n}`, clair: true, faire: () => { montres.set(cle, n + D_UN_COUP); o.peindre(); } });
    suite.classList.add('large');
    return [...moments.slice(0, n).map(moment), suite];
  }
  return {
    lire(e) { maison = lireLignee(e)?.maison ?? null; return [(vue = lireChronique(e)), maison]; },
    corps() {
      if (!vue) return o.vide('La chronique commence sur la carte.');
      const s = h('div', 'segments choix-r', onglet('maison', 'Ma maison'), onglet('village', 'Le village'));
      s.setAttribute('role', 'group');
      s.setAttribute('aria-label', 'De qui parle la chronique');
      const titre = choix === 'maison' ? (maison ?? 'Ma maison') : 'Le village';
      const ans = parAnnee(vue[choix]);
      if (!ans.length) return std.page('chronique-std', s, std.section(titre, [std.ligne({ titre: 'Rien encore', sous: 'Cela s’écrira tout seul' })]));
      const rangees = ans.map(({ an, moments }, i) => { const cle = `${choix}/${an}`; return { cle, titre: `An ${an}`, droite: o.nombre(moments.length), dAvance: !i, dedans: () => dedans(cle, moments) }; });
      const n = couperAnnees(ans.map((x) => x.moments.length));
      // Au téléphone, les deux moitiés se touchent et ne font qu'un cadre.
      return std.page('chronique-std', s, h('h2', '', titre), std.colonnes([std.rangees(rangees.slice(0, n))], [n < rangees.length ? std.rangees(rangees.slice(n)) : null]));
    },
    reculer: () => false,
    ouvrir() { choix = 'maison'; montres.clear(); },
  };
}
