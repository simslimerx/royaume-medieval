import { type IdRessource, RESSOURCES } from '../../../donnees/ressources';
import { pieces as enPiecesFines } from '../../../economie';
import type { EtatJeu } from '../../contrat';
import { bouton, h, presser } from '../dom';
import { icone } from '../icones';
import { type VueVillageMarche, acheterAuVillage, commanderMeuble, lireAuVillage, pieces as mesPieces, rappelerBras, reglerEtal, repondreBras } from '../lectures';
import { insecables } from '../mode';
import { iconeRoyaume } from './icones';
import type { Outils } from './outils';
import { cheminDe } from './rubriques';

/** « Au village », dans Commerce : ce qui attend une réponse, qui vend quoi et à quel prix, ce que tu vends aux familles, et les meubles que l'on commande. Rien ne change avant de toucher un bouton. */
type Volet = 'acheter' | 'vendre' | 'commander';
const VOLETS: readonly (readonly [Volet, string])[] = [['acheter', 'Acheter'], ['vendre', 'Leur vendre'], ['commander', 'Commander']];
const PRIX: readonly (readonly [number, string])[] = [[0.8, 'Bas'], [1, 'Juste'], [1.25, 'Haut']];
const s = (n: number): string => (n > 1 ? 's' : '');
/** Tant de meubles à la fois : le reste vient en touchant « En voir plus ». */
const PAGE = 8;

/** Deux boutons ou plus côte à côte, un seul enfoncé. `aFaire` : tant de choses attendent de ce côté-là, un point rouge le dit. */
export function onglets(cles: readonly (readonly [cle: string, nom: string, aFaire?: number])[], ici: string, choisir: (cle: string) => void): HTMLElement {
  return h('div', 'segments choix-r', ...cles.map(([cle, nom, n]) => {
    const b = bouton('', () => choisir(cle), nom, n ? h('i', 'point-ici') : null);
    if (n) b.setAttribute('aria-label', `${nom}. ${n} chose${s(n)} à faire`);
    b.dataset.cle = cle;
    presser(b, cle === ici);
    return b;
  }));
}

/** Une ligne par chose : le moins cher qui en a encore, et combien d'autres en vendent. */
const moinsChers = (v: VueVillageMarche): { x: VueVillageMarche['offres'][number]; autres: number }[] => {
  const par = new Map<IdRessource, VueVillageMarche['offres'][number][]>();
  for (const x of v.offres) par.set(x.ressource, [...(par.get(x.ressource) ?? []), x]);
  return [...par.values()].map((l) => { const x = l.find((y) => y.quantite > 0) ?? l[0]!; return { x, autres: l.filter((y) => y !== x && y.quantite > 0).length }; });
};

export function creerAuVillage(o: Outils): { lire(e: EtatJeu): unknown; corps(): (HTMLElement | null)[]; ouvrir(): void; la(): boolean; /** Combien de lignes dans « À faire ». */ aFaire(): number } {
  const { std } = o;
  let vue: VueVillageMarche | null = null;
  let bourse = 0;
  let volet: Volet = 'acheter';
  let combien = PAGE;
  const voulu = new Map<string, number>();
  const enPieces = (x: number): string => `${x < 10 ? enPiecesFines(x) : o.nombre(Math.round(x))}\u00a0${x >= 2 ? 'pièces' : 'pièce'}`;
  const un = (r: IdRessource): string => RESSOURCES[r].compte[0].split(' ')[0]!;
  const note = (texte: string, classe = 'doux'): HTMLElement => h('p', `${classe} note-r`, insecables(texte));
  const cadre = (lignes: readonly HTMLElement[]): HTMLElement => h('div', 'cadre-r deux-lignes', ...lignes);
  const chez = (x: VueVillageMarche['offres'][number]): string => (x.famille === 'boutique' ? (x.nom.startsWith('ton') ? x.nom : `${x.nom}, boutiquiers`) : `les ${x.nom}`);

  const acheter = (v: VueVillageMarche): HTMLElement => (v.offres.length ? cadre(moinsChers(v).map(({ x, autres }) => {
    const cle = `${x.famille}/${x.ressource}`;
    const n = Math.min(voulu.get(cle) ?? 0, x.quantite);
    const total = Math.max(1, Math.round(n * x.prix));
    const nom = RESSOURCES[x.ressource].nom;
    const boutique = x.famille === 'boutique';
    const reste = !x.quantite ? 'ils n’en ont plus' : boutique ? `${o.nombre(x.quantite)} à la fois` : `ils en ont ${o.nombre(x.quantite)}`;
    const payer = std.demanderOui({ question: `Acheter ${o.nombre(n)} : ${nom} ?`, cout: total, bouton: { inactif: total > bourse, texte: `Payer ${o.nombre(total)}`, cle: `village/acheter/${cle}`, dit: `Acheter ${o.nombre(n)} : ${nom}, ${o.nombre(total)} pièce${s(total)}`, faire: () => { if (o.agir((e) => acheterAuVillage(e, x.famille, x.ressource, n))?.ok) voulu.delete(cle); o.peindre(); } } });
    return h('div', 'bloc-r', std.ligne({
      dessin: o.dessinRes('village', x.ressource), titre: `${nom}, chez ${chez(x)}`,
      sous: { court: `${enPieces(x.prix)}, ${reste}`, entier: `${enPieces(x.prix)} par ${un(x.ressource)}, ${x.dit}. ${!x.quantite ? 'Ils n’en ont plus à vendre' : boutique ? `Jusqu’à ${o.nombre(x.quantite)} à la fois` : `Ils en ont ${o.nombre(x.quantite)}${autres ? ` ; ${autres} autre${s(autres)} famille${s(autres)} en vend${autres > 1 ? 'ent' : ''}` : ''}`}.` },
      boutons: [x.quantite ? o.compteur({ cle: `village/${cle}`, nom, valeur: n, min: 0, max: x.quantite, regler: (k) => { voulu.set(cle, k); o.peindre(); } }) : null],
    }), n && o.peutAgir ? h('div', 'dessous-r', total > bourse ? std.quantite('Tes pièces', { a: bourse, faut: total }) : null, payer.bouton) : null, ...(n && o.peutAgir ? payer.question : []));
  })) : o.vide('Personne ici n’a quelque chose à vendre.'));

  const vendre = (v: VueVillageMarche): (HTMLElement | null)[] => [v.etal.length ? cadre(v.etal.map((x) => {
    const nom = RESSOURCES[x.ressource].nom;
    const seg = (mot: string, dit: string, ici: boolean, faire: () => void): HTMLButtonElement => {
      const b = bouton('', () => { if (!ici) { faire(); o.peindre(); } }, mot);
      b.dataset.cle = `etal/${x.ressource}/${mot}`;
      b.setAttribute('aria-label', `${nom} : ${dit}`);
      presser(b, ici);
      b.disabled = !o.peutAgir;
      return b;
    };
    const voisin = v.offres.filter((y) => y.ressource === x.ressource && y.quantite > 0).sort((a, b) => a.prix - b.prix)[0];
    const cher = x.actif && x.voisin !== undefined && x.prix > x.voisin;
    const dit = !x.actif ? { court: `Tu en as ${o.nombre(x.enReserve)}, ${voisin ? `chez ${chez(voisin)} : ${enPieces(voisin.prix)}` : 'personne d’autre n’en vend'}`, entier: `Tu en as ${o.nombre(x.enReserve)}. ${x.voisin !== undefined ? `Au village : ${enPieces(x.voisin)}` : 'Personne d’autre n’en vend'}.` }
      : `${enPieces(x.prix)} par ${un(x.ressource)}. ${x.voisin !== undefined ? (cher ? `Le voisin : ${enPieces(x.voisin)}.` : 'Moins cher que le voisin.') : 'Personne d’autre n’en vend.'}${x.vendu ? ` Déjà ${o.nombre(x.vendu)} vendu${s(x.vendu)}, ${enPieces(x.recu)}.` : ''}`;
    return h('div', 'bloc-r', std.ligne({ dessin: o.dessinRes('etal', x.ressource), titre: nom, sous: dit, mal: cher }),
      h('div', 'segments prix-r', seg('Non', 'ne pas en vendre', !x.actif, () => void o.agir((e) => reglerEtal(e, x.ressource, null))),
        ...PRIX.map(([part, mot]) => seg(mot, `prix ${mot.toLowerCase()}`, x.actif && Math.abs(x.part - part) < 0.01, () => void o.agir((e) => reglerEtal(e, x.ressource, { prix: part, garde: x.garde }))))),
      x.actif ? h('div', 'dessous-r', h('span', 'doux', 'Garder pour toi'), o.compteur({ cle: `garde/${x.ressource}`, nom: `Garder : ${nom}`, valeur: x.garde, min: 0, max: 9999, regler: (k) => { o.agir((e) => reglerEtal(e, x.ressource, { prix: x.part, garde: k })); o.peindre(); } })) : null);
  })) : o.vide('Tu n’as rien que les familles achètent : du pain, des légumes, du bois, des pots, du tissu, de la farine, de la bière.'),
  note('Choisis un prix : elles viendront en chercher tous les six jours, si tu n’es pas plus cher que le voisin.')];

  const commander = (v: VueVillageMarche): (HTMLElement | null)[] => {
    if (!v.meubles.length && !v.commandes.length) return [cadre([std.ligne({ dessin: icone('marteau'), titre: 'Personne ne fait de meubles ici', sous: { court: 'Il faut un menuisier ou un forgeron', entier: `Il faut un menuisier, un charpentier, un maçon ou un forgeron au village : fais-en venir un par une annonce, dans ${cheminDe('Familles')}.` },
      boutons: [std.bouton({ texte: 'Chercher', cle: 'commander/chercher', dit: 'Chercher un artisan, dans Voisins', faire: () => o.aller('Familles') })] })])];
    return [
      cadre([
        ...v.commandes.map((c) => std.ligne({ dessin: icone('marteau'), titre: c.meuble, mal: c.attend, sous: c.attend ? 'Prêt, mais il n’y a plus de place sous ton toit' : `Chez les ${c.nom}, prêt dans ${c.jours} jour${s(c.jours)}` })),
        ...v.meubles.slice(0, combien).map((x) => {
          // Il ne manque que des pièces : « 9 / 21 », comme partout.
          const court = !!x.raison && /^Il te manque/.test(x.raison) && bourse < x.prix;
          const { bouton: b, question } = std.demanderOui({ question: `Commander : ${x.nom} ?`, sous: 'Payé d’avance', cout: x.prix, bouton: { texte: '', cle: `commander/${x.type}`, dit: `Commander : ${x.nom}, ${o.nombre(x.prix)} pièces, payées d’avance`, clair: true, inactif: !!x.raison || !o.peutAgir, faire: () => { o.agir((e) => commanderMeuble(e, x.type)); o.peindre(); } } });
          b.classList.add('prix-dessous');
          b.replaceChildren(h('span', '', 'Commander'), h('b', '', o.nombre(x.prix)));
          return h('div', 'bloc-r', std.ligne({ dessin: icone('meubler'), titre: x.nom, mal: !!x.raison && !court, sous: (!court && x.raison ? x.raison : `Par les ${x.famille}, en ${x.jours} jour${s(x.jours)}`).replace(/\.$/, ''), boutons: [court ? std.quantite('Tes pièces', { a: bourse, faut: x.prix }) : null, b] }), ...question);
        }),
      ]),
      v.meubles.length > combien ? large('En voir plus', 'commander/plus', () => { combien += PAGE; o.peindre(); }) : null,
      v.meubles.length ? note('Payé d’avance. Plus ton rang est haut, plus vite on s’y met. Le meuble arrive rangé sous ton toit.') : null,
    ];
  };
  const large = (texte: string, cle: string, faire: () => void): HTMLElement => { const b = std.bouton({ texte, cle, dit: texte, clair: true, faire }); b.classList.add('large'); return h('div', 'suite-r', b); };

  /** Une famille voudrait un ouvrier : on répond ici. */
  function demandes(): HTMLElement[] {
    const b = vue?.bras;
    if (b?.etape !== 'demande') return [];
    const repondre = (oui: boolean): HTMLElement | null => {
      if (!o.peutAgir) return null;
      const x = std.bouton({ texte: oui ? 'Oui' : 'Non', cle: `bras/${oui ? 'oui' : 'non'}`, dit: oui ? `Oui : ${b.personne} va chez les ${b.nom}, pour ${o.nombre(b.prix)} pièces` : `Non : ${b.personne} reste`, clair: !oui, faire: () => { o.agir((e) => repondreBras(e, oui)); o.peindre(); } });
      x.classList.add('court');
      return x;
    };
    return [std.ligne({ dessin: iconeRoyaume('gens'), titre: `Les ${b.nom} veulent ${b.personne}`, sous: { court: `${b.jours} jours, pour ${o.nombre(b.prix)} pièces`, entier: `Les ${b.nom} ont trop d’ouvrage : ils voudraient ${b.personne} pendant ${b.jours} jours, pour ${o.nombre(b.prix)} pièces.` }, boutons: [repondre(false), repondre(true)] })];
  }
  function parti(): HTMLElement | null {
    const b = vue?.bras;
    return b?.etape !== 'la' ? null : h('div', 'cadre-r', std.ligne({ dessin: iconeRoyaume('gens'), titre: `${b.personne} est chez les ${b.nom}`, sous: `Encore ${b.jours} jour${s(b.jours)}`,
      boutons: [o.peutAgir ? std.bouton({ texte: 'Rappeler', cle: 'bras/rappeler', dit: `Rappeler ${b.personne} avant la fin`, clair: true, faire: () => { o.agir(rappelerBras); o.peindre(); } }) : null] }));
  }
  const la = (): boolean => !!vue && (vue.offres.length > 0 || vue.commandes.length > 0 || !!vue.bras);
  return {
    la, aFaire: () => (la() ? demandes().length : 0),
    lire(e) { bourse = Math.floor(mesPieces(e)); return [(vue = lireAuVillage(e)), bourse]; },
    corps() {
      if (!vue || !la()) return [o.vide(insecables(vue?.phrase ?? 'Les familles ne viennent pas encore ici.'))];
      return [std.aFaire(demandes()), parti(), onglets(VOLETS.map(([id, nom]) => [`volet/${id}`, nom] as const), `volet/${volet}`, (c) => { volet = c.slice(6) as Volet; o.peindre(); }),
        vue.phrase ? note(vue.phrase, 'manque-r') : null, ...(volet === 'acheter' ? [acheter(vue)] : volet === 'vendre' ? vendre(vue) : commander(vue))];
    },
    ouvrir() { volet = 'acheter'; voulu.clear(); combien = PAGE; },
  };
}
