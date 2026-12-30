import type { IdMetier } from '../../../donnees/metiers';
import { h } from '../dom';
import { icone } from '../icones';
import { type VueMetier, type VueMetiers, lireMetiers } from '../lectures';
import { insecables } from '../mode';
import { accorder } from '../outillage';
import type { Outils, Rubrique } from './outils';
import type { CaseStandard } from './standard';

/** La page « Métiers » : à quoi ils servent, une rangée par besoin ; dedans, ceux que l'on a, ceux qui serviraient, puis les autres. En dernier, et en gris, ceux dont l'ouvrage n'existe pas encore. */

/** Un métier absent de ces listes va dans Fabriquer. */
const BESOINS: readonly (readonly [titre: string, metiers: readonly IdMetier[]])[] = [
  ['Nourrir', ['paysan', 'eleveur', 'pecheur', 'jardinier', 'apiculteur', 'meunier', 'boulanger', 'brasseur', 'vigneron', 'cuisinier', 'boucher', 'berger', 'fromager', 'chasseur', 'saunier']],
  ['Bâtir', ['bucheron', 'carrier', 'charpentier', 'couvreur', 'macon', 'tailleur_pierre', 'terrassier', 'puisatier', 'chaufournier', 'tuilier', 'verrier', 'marbrier', 'mineur']],
  ['Transporter', ['charretier', 'transporteur', 'marechal_ferrant', 'charron', 'bourrelier']],
  ['Soigner et servir', ['soigneur', 'herboriste', 'barbier', 'menestrel', 'intendant', 'boutiquier', 'banquier']],
  ['Fabriquer', ['vannier', 'tanneur', 'cirier', 'potier', 'tisserand', 'tailleur', 'menuisier', 'forgeron', 'tapissier', 'fondeur', 'copiste', 'ebeniste', 'brodeur', 'doreur', 'orfevre', 'charbonnier', 'tonnelier', 'cordier', 'fileuse', 'armurier']],
];
const RESTE = 'Fabriquer';

export interface GroupeMetiers { titre: string; metiers: VueMetier[]; gris?: true }
/** 0 : on l'a chez soi ; 1 : il servirait en ce moment ; 2 : les autres. */
const rang = (m: VueMetier): number => (m.gens.length ? 0 : m.utile ? 1 : 2);
export function rangerMetiers(l: readonly VueMetier[]): GroupeMetiers[] {
  const la = new Map(l.filter((m) => !m.grise).map((m) => [m.id, m]));
  const groupes: GroupeMetiers[] = BESOINS.map(([titre, ids]) => ({ titre, metiers: ids.flatMap((id) => { const m = la.get(id); la.delete(id); return m ?? []; }) }));
  groupes.find((g) => g.titre === RESTE)!.metiers.push(...la.values());
  for (const g of groupes) g.metiers.sort((a, b) => rang(a) - rang(b));
  return [...groupes, { titre: 'Plus tard', metiers: l.filter((m) => m.grise), gris: true as const }].filter((g) => g.metiers.length);
}
const majuscule = (t: string): string => t.charAt(0).toUpperCase() + t.slice(1);
const MAITRISES = ['maître', 'confirmé', 'débutant'];
/** Autant de noms, au plus, dans le détail d'un métier : les meilleurs. */
const NOMS = 12;
/** Dans une case : deux noms, puis le nombre des autres. */
const nommer = (noms: readonly string[]): string => (noms.length > 3 ? `${noms.slice(0, 2).join(', ')} et ${noms.length - 2} autres` : noms.join(', '));

/** « Toi, maître ; Colin, débutant » : les meilleurs d'abord. */
const chezToi = (m: VueMetier): string => {
  const l = [...m.gens].sort((a, b) => MAITRISES.indexOf(a.maitrise) - MAITRISES.indexOf(b.maitrise));
  const reste = l.length - NOMS;
  return `${l.slice(0, NOMS).map((g) => `${g.nom}, ${accorder(g.maitrise, g.femme)}`).join(' ; ')}${reste > 0 ? ` ; et ${reste} autre${reste > 1 ? 's' : ''}` : ''}`;
};

export function creerMetiers(o: Outils): Rubrique {
  const { std } = o;
  let vue: VueMetiers | null = null;
  const detail = (m: VueMetier): HTMLElement[] => [
    ...(m.dit ? [h('p', '', insecables(m.dit))] : []),
    ...(m.chiffre ? [h('p', 'doux', `${majuscule(m.chiffre)}.`)] : []),
    ...(m.gens.length ? [h('p', 'doux', insecables(`Chez toi : ${chezToi(m)}`))] : []),
    h('p', 'doux', insecables(`Salaire habituel : ${o.nombre(m.salaire)} pièce${m.salaire > 1 ? 's' : ''} par jour`)),
  ];
  const enCase = (m: VueMetier): CaseStandard => {
    const [nom, noms] = [majuscule(m.nom), m.gens.map((g) => g.nom)];
    const utile = !noms.length && m.utile;
    return { cle: `metier/${m.id}`, gros: nom, classe: `metier-std${noms.length ? ' ici-std' : ''}`, mal: utile, dit: noms.length ? `${nom}. Chez toi : ${nommer(noms)}` : utile ? `${nom}. Utile en ce moment` : nom, ...(noms.length ? { petit: nommer(noms) } : utile && { petit: 'Utile' }), detail: () => detail(m) };
  };
  return {
    lire(etat) { return (vue = lireMetiers(etat)); },
    corps() {
      if (!vue) return o.vide('Rien à montrer pour le moment.');
      const { intendant, metiers } = vue;
      return std.page('metiers-std', intendant ? std.section('Ton intendant', [std.ligne({ dessin: icone('moi'), titre: intendant.nom, sous: intendant.phrase })]) : null,
        h('section', '', h('h2', '', 'Pour quoi faire ?'), std.rangees(rangerMetiers(metiers).map((g, i) => {
          const [ici, utiles] = [g.metiers.filter((m) => rang(m) === 0).length, g.metiers.filter((m) => rang(m) === 1).length];
          return {
            cle: `besoin/${g.titre}`, titre: g.titre, dAvance: !i, droite: g.gris ? String(g.metiers.length) : `${ici} chez toi${utiles ? `, ${utiles} utile${utiles > 1 ? 's' : ''}` : ''}`,
            dedans: () => (g.gris ? g.metiers.map((m) => { const l = std.ligne({ titre: majuscule(m.nom), ...(m.raison && { sous: majuscule(m.raison) }) }); l.classList.add('plus-tard-std'); return l; }) : [std.cases('metier', g.metiers.map(enCase))]),
          };
        }))));
    },
    reculer: () => false,
    ouvrir() { /* Les plis se referment d'eux-mêmes. */ },
  };
}
