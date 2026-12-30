import { type IdRessource, RESSOURCES } from '../../../donnees/ressources';
import { pieces as enPiecesFines } from '../../../economie';
import type { EtatJeu } from '../../contrat';
import { bouton, h, presser } from '../dom';
import { icone } from '../icones';
import { type VueVillageMarche, acheterAuVillage, commanderMeuble, lireAuVillage, rappelerBras, reglerEtal, repondreBras } from '../lectures';
import { insecables } from '../mode';
import { iconeRoyaume } from './icones';
import type { Outils } from './outils';
import { cheminDe } from './rubriques';

/** « Au village », dans Commerce : qui vend quoi et à quel prix, ce que tu vends aux familles, et les meubles que l'on commande. Rien ne change avant de toucher un bouton. */
type Volet = 'acheter' | 'vendre' | 'commander';
const VOLETS: readonly (readonly [Volet, string])[] = [['acheter', 'Acheter'], ['vendre', 'Leur vendre'], ['commander', 'Commander']];
const PRIX: readonly (readonly [number, string])[] = [[0.8, 'Bas'], [1, 'Juste'], [1.25, 'Haut']];
const s = (n: number): string => (n > 1 ? 's' : '');
/** Tant de meubles à la fois : le reste vient en touchant « Plus ». */
const PAGE = 8;

/** Une ligne par chose : le moins cher qui en a encore, et combien d'autres en vendent. */
const moinsChers = (v: VueVillageMarche): { x: VueVillageMarche['offres'][number]; autres: number }[] => {
  const par = new Map<IdRessource, VueVillageMarche['offres'][number][]>();
  for (const x of v.offres) par.set(x.ressource, [...(par.get(x.ressource) ?? []), x]);
  return [...par.values()].map((l) => { const x = l.find((y) => y.quantite > 0) ?? l[0]!; return { x, autres: l.filter((y) => y !== x && y.quantite > 0).length }; });
};

export function creerAuVillage(o: Outils): { lire(e: EtatJeu): unknown; corps(): HTMLElement; ouvrir(): void; la(): boolean } {
  let vue: VueVillageMarche | null = null;
  let volet: Volet = 'acheter';
  let combien = PAGE;
  const voulu = new Map<string, number>();
  const enPieces = (x: number): string => `${x < 10 ? enPiecesFines(x) : o.nombre(Math.round(x))}\u00a0${x >= 2 ? 'pièces' : 'pièce'}`;
  const un = (r: IdRessource): string => RESSOURCES[r].compte[0].split(' ')[0]!;

  const acheter = (v: VueVillageMarche): HTMLElement => (v.offres.length ? o.cadre('offres-r', moinsChers(v).map(({ x, autres }) => {
    const cle = `${x.famille}/${x.ressource}`;
    const n = Math.min(voulu.get(cle) ?? 0, x.quantite);
    const total = Math.max(1, Math.round(n * x.prix));
    const b = bouton('plat-r', () => { if (o.agir((e) => acheterAuVillage(e, x.famille, x.ressource, n))?.ok) voulu.delete(cle); o.peindre(); }, n ? `Acheter, ${o.nombre(total)}` : 'Acheter');
    b.dataset.cle = `village/acheter/${cle}`;
    b.disabled = !n || !o.peutAgir;
    return h('div', 'ligne-r offre-r village-r', o.dessinRes('village', x.ressource), h('p', '', h('b', '', `${RESSOURCES[x.ressource].nom}, chez ${x.famille === 'boutique' ? (x.nom.startsWith('ton') ? x.nom : `${x.nom}, boutiquiers`) : `les ${x.nom}`}`), h('span', 'doux', `${enPieces(x.prix)} par ${un(x.ressource)}, ${x.dit}`), h('span', 'doux', x.famille === 'boutique' ? `Jusqu’à ${o.nombre(x.quantite)} à la fois` : x.quantite ? `Ils en ont ${o.nombre(x.quantite)}${autres ? ` ; ${autres} autre${s(autres)} famille${s(autres)} en vend${autres > 1 ? 'ent' : ''}` : ''}` : 'Ils n’en ont plus à vendre')),
      x.quantite ? o.compteur({ cle: `village/${cle}`, nom: RESSOURCES[x.ressource].nom, valeur: n, min: 0, max: x.quantite, regler: (k) => { voulu.set(cle, k); o.peindre(); } }) : null, x.quantite ? b : null);
  })) : o.vide('Personne ici n’a quelque chose à vendre.'));

  const vendre = (v: VueVillageMarche): HTMLElement => h('div', '', v.etal.length ? o.cadre('offres-r', v.etal.map((x) => {
    const nom = RESSOURCES[x.ressource].nom;
    const choix = h('div', 'segments prix-r', ...PRIX.map(([part, mot]) => {
      const b = bouton('', () => { o.agir((e) => reglerEtal(e, x.ressource, { prix: part, garde: x.garde })); o.peindre(); }, mot);
      b.dataset.cle = `etal/${x.ressource}/${mot}`;
      b.setAttribute('aria-label', `${nom} : prix ${mot.toLowerCase()}`);
      presser(b, x.actif && Math.abs(x.part - part) < 0.01);
      b.disabled = !o.peutAgir;
      return b;
    }));
    const non = bouton('plat-r', () => { o.agir((e) => reglerEtal(e, x.ressource, null)); o.peindre(); }, 'Ne plus vendre');
    non.dataset.cle = `etal/${x.ressource}/non`;
    const dit = !x.actif ? `Tu en as ${o.nombre(x.enReserve)}. ${x.voisin !== undefined ? `Au village : ${enPieces(x.voisin)}` : 'Personne d’autre n’en vend'}.`
      : `${enPieces(x.prix)} par ${un(x.ressource)}. ${x.voisin !== undefined ? (x.prix <= x.voisin ? 'Moins cher que le voisin.' : `Le voisin : ${enPieces(x.voisin)}.`) : 'Personne d’autre n’en vend.'}${x.vendu ? ` Déjà ${o.nombre(x.vendu)} vendu${s(x.vendu)}, ${enPieces(x.recu)}.` : ''}`;
    return h('div', 'ligne-r offre-r village-r', o.dessinRes('etal', x.ressource), h('p', '', h('b', '', nom), h('span', x.actif && x.voisin !== undefined && x.prix > x.voisin ? 'manque-r' : 'doux', insecables(dit))), choix,
      x.actif ? h('div', 'garde-r', h('span', 'doux', 'Garder pour toi'), o.compteur({ cle: `garde/${x.ressource}`, nom: `Garder : ${nom}`, valeur: x.garde, min: 0, max: 9999, regler: (k) => { o.agir((e) => reglerEtal(e, x.ressource, { prix: x.part, garde: k })); o.peindre(); } }), non) : null);
  })) : o.vide('Tu n’as rien que les familles achètent : du pain, des légumes, du bois, des pots, du tissu, de la farine, de la bière.'), h('p', 'doux note-r', insecables('Choisis un prix : elles viendront en chercher chez toi tous les six jours, si tu n’es pas plus cher que le voisin.')));

  const commander = (v: VueVillageMarche): HTMLElement => h('div', '',
    v.commandes.length ? o.section('En train de se faire', o.cadre('', v.commandes.map((c) => h('div', 'ligne-r', icone('marteau'), h('p', '', h('b', '', c.meuble), h('span', c.attend ? 'manque-r' : 'doux', c.attend ? 'Prêt, mais il n’y a plus de place sous ton toit' : `Chez les ${c.nom}, prêt dans ${c.jours} jour${s(c.jours)}`)))))) : null,
    v.meubles.length ? o.cadre('offres-r', v.meubles.slice(0, combien).map((x) => {
      const b = bouton('plat-r', () => { o.agir((e) => commanderMeuble(e, x.type)); o.peindre(); }, `Commander, ${o.nombre(x.prix)}`);
      b.dataset.cle = `commander/${x.type}`;
      b.disabled = !!x.raison || !o.peutAgir;
      return h('div', 'ligne-r offre-r village-r', icone('meubler'), h('p', '', h('b', '', x.nom), h('span', x.raison ? 'manque-r' : 'doux', x.raison ?? `Par les ${x.famille}, en ${x.jours} jour${s(x.jours)}`)), b);
    })) : o.vide(`Il faut un menuisier, un charpentier, un maçon ou un forgeron au village : fais-en venir un par une annonce, dans ${cheminDe('Familles')}.`),
    v.meubles.length > combien ? h('div', 'actions-r', ((b) => { b.dataset.cle = 'commander/plus'; return b; })(bouton('plat-r', () => { combien += PAGE; o.peindre(); }, 'En voir plus'))) : null,
    v.meubles.length ? h('p', 'doux note-r', 'Payé d’avance. Plus ton rang est haut, plus vite on s’y met. Le meuble arrive rangé sous ton toit.') : null);

  const bras = (b: NonNullable<VueVillageMarche['bras']>): HTMLElement => {
    const repondre = (oui: boolean, texte: string, classe: string): HTMLButtonElement => { const x = bouton(classe, () => { o.agir((e) => repondreBras(e, oui)); o.peindre(); }, texte); x.dataset.cle = `bras/${oui ? 'oui' : 'non'}`; return x; };
    if (b.etape === 'la') {
      const x = bouton('plat-r', () => { o.agir(rappelerBras); o.peindre(); }, 'Le rappeler');
      x.dataset.cle = 'bras/rappeler';
      return o.cadre('avis-r', [h('div', 'ligne-r', iconeRoyaume('gens'), h('p', '', `${b.personne} travaille chez les ${b.nom} encore ${b.jours} jour${s(b.jours)}.`), x)]);
    }
    return o.cadre('avis-r', [h('div', 'ligne-r', iconeRoyaume('gens'), h('p', '', insecables(`Les ${b.nom} ont trop d’ouvrage : ils voudraient ${b.personne} pendant ${b.jours} jours, pour ${b.prix} pièces.`))), h('div', 'actions-r', repondre(false, 'Refuser', 'plat-r'), repondre(true, 'Accepter', 'principal'))]);
  };
  return {
    la: () => !!vue && (vue.offres.length > 0 || vue.commandes.length > 0),
    lire(e) { return (vue = lireAuVillage(e)); },
    corps() {
      if (!vue || !this.la()) return o.vide(insecables(vue?.phrase ?? 'Les familles ne viennent pas encore ici.'));
      const choix = VOLETS.map(([id, nom]) => { const b = bouton('', () => { volet = id; o.peindre(); }, nom); b.dataset.cle = `volet/${id}`; presser(b, id === volet); return b; });
      return h('div', '', vue.bras ? bras(vue.bras) : null, h('div', 'segments choix-r', ...choix), vue.phrase ? h('p', 'manque-r note-r', insecables(vue.phrase)) : null, volet === 'acheter' ? acheter(vue) : volet === 'vendre' ? vendre(vue) : commander(vue));
    },
    ouvrir() { volet = 'acheter'; voulu.clear(); combien = PAGE; },
  };
}
