import { heureRonde } from '../fiches';
import { type IdRessource, RESSOURCES } from '../../../donnees/ressources';
import { pieces as enPiecesFines } from '../../../economie';
import { type OffreMarchand, type VueMarchand, MARCHAND, type ResultatTache, compter } from '../lectures';
import type { EtatJeu } from '../../contrat';
import { bouton, h, presser } from '../dom';
import { icone } from '../icones';
import { BETAIL, ELEVAGE, acheterBete, acheterCharrette, acheterVolaille, attelage, lireElevage } from '../lectures';
import { joursEnMots } from './donnees';
import { creerAuVillage } from './au-village';
import type { Outils, Rubrique } from './outils';

/** L'onglet Commerce : vendre et acheter au marchand ambulant. Le panier se prépare ici ; rien ne change avant « Conclure ». */

type Panier = Readonly<Partial<Record<IdRessource, number>>>;
/** Les lectures et la commande de la simulation ; sans elles, l'onglet dit que le commerce viendra plus tard. */
export interface SourceCommerce {
  lire(etat: EtatJeu): VueMarchand | null;
  /** Commande à passer à la simulation. */
  echanger(etat: EtatJeu, vendre: Panier, acheter: Panier): ResultatTache;
  /** Jours de nourriture après cet échange, pour prévenir. */
  nourriture?(etat: EtatJeu, vendre: Panier, acheter: Panier): number;
}

export function creerCommerce(o: Outils, source: SourceCommerce | undefined): Rubrique {
  const { nombre } = o;
  /** Une décimale sous 10 pièces : un prix se lit au plus juste. */
  const enPieces = (x: number): string => (x < 10 ? enPiecesFines(x) : nombre(Math.round(x)));
  let vue: VueMarchand | null = null;
  let etat: EtatJeu | null = null;
  let sens: 'vendre' | 'acheter' = 'vendre';
  const panier = { vendre: {} as Partial<Record<IdRessource, number>>, acheter: {} as Partial<Record<IdRessource, number>> };
  const village = creerAuVillage(o);
  let ou: 'marchand' | 'village' = 'marchand';
  const vider = (): void => { panier.vendre = {}; panier.acheter = {}; };

  /** Rien de plus que ce qu'il y a : les réserves bougent pendant qu'on prépare. */
  const borner = (): void => {
    for (const s of ['vendre', 'acheter'] as const) for (const r of Object.keys(panier[s]) as IdRessource[]) {
      const n = Math.min(panier[s][r]!, Math.floor(vue?.[s].find((x) => x.ressource === r)?.quantite ?? 0));
      if (n > 0) panier[s][r] = n;
      else delete panier[s][r];
    }
  };
  const prix = (x: number): string => `${enPieces(x)}\u00a0${x >= 2 ? 'pièces' : 'pièce'}`;
  const ligne = (x: OffreMarchand): HTMLElement => {
    const { nom, compte } = RESSOURCES[x.ressource];
    const n = panier[sens][x.ressource] ?? 0;
    const max = Math.floor(x.quantite + 1e-6);
    const regler = (v: number): void => { panier[sens][x.ressource] = v; borner(); o.peindre(); };
    return h('div', 'ligne-r offre-r', o.dessinRes(`commerce-${sens}`, x.ressource), h('p', '', h('b', '', nom), h('span', 'doux', `${prix(x.prix)} par ${compte[0].split(' ')[0]}`), h('span', 'doux', sens === 'vendre' ? `Tu en as ${nombre(max)}` : `Il en a ${nombre(max)}`)),
      o.compteur({ cle: `${sens}/${x.ressource}`, nom, valeur: n, min: 0, max, regler }));
  };

  function etal(v: VueMarchand): HTMLElement {
    const choix = (['vendre', 'acheter'] as const).map((s) => {
      const b = bouton('', () => { sens = s; o.peindre(); }, s === 'vendre' ? 'Vendre' : 'Acheter');
      b.dataset.cle = `sens/${s}`;
      presser(b, s === sens);
      return b;
    });
    const offres = v[sens];
    return h('div', '', h('div', 'segments choix-r', ...choix),
      offres.length ? o.cadre('offres-r', offres.map(ligne)) : o.vide(sens === 'vendre' ? 'Tu n’as rien qu’il achète pour le moment.' : 'Il n’a plus rien à vendre.'),
      sens === 'vendre' ? h('p', 'doux note-r', `Au-delà de ${MARCHAND.abondance} de la même chose, il paie moitié prix.`) : h('p', 'doux note-r', 'Ce que tu achètes est posé à ses pieds : tes gens le rangent.'));
  }
  /** Une bête ou une charrette : cela se paie tout de suite, à part du panier. */
  function betes(): HTMLElement | null {
    const a = etat && attelage(etat);
    if (!a) return null;
    const la = [['ane', 'Un âne', 'sabot'], ['cheval', 'Un cheval', 'selle'], ['charrette', 'Une charrette', 'charrette']] as const;
    return o.section('Bêtes et charrette', o.cadre('', la.map(([id, nom, ic]) => {
      const x = a.achats[id];
      const b = bouton('plat-r', () => {
        o.agir((e) => (id === 'charrette' ? acheterCharrette(e) : acheterBete(e, id)), `${nom} : c’est à toi.`);
        o.peindre();
      }, `Acheter, ${nombre(x.prix)}`);
      b.disabled = !x.possible || !o.peutAgir;
      b.dataset.cle = `bete/${id}`;
      return h('div', 'ligne-r', icone(ic), h('p', '', h('b', '', nom), h('span', x.possible ? 'doux' : 'manque-r', x.raison ?? `${nombre(x.prix)} pièces`)), b);
    })));
  }
  /** Ses cages, et le bétail qu'il mène derrière sa charrette. Livrés dans l'enclos. */
  function volailles(): HTMLElement | null {
    const v = etat && lireElevage(etat);
    if (!v) return null;
    const vendre = (titre: string, offres: typeof v.offres): HTMLElement => o.section(titre, o.cadre('', offres.map((x) => {
      const f = ELEVAGE[x.espece];
      const [nom, noms] = x.petit ? [f.petit, f.petits] : [f.nom, f.noms];
      const une = f.feminin && !x.petit ? 'Une' : 'Un';
      const lot = x.espece === 'vache' ? 0 : x.espece === 'poule' || x.espece === 'oie' ? 4 : 2;
      const acheter = (n: number, texte: string): HTMLButtonElement => {
        const b = bouton('plat-r', () => { o.agir((e) => acheterVolaille(e, x.espece, n, undefined, x.petit), n > 1 ? `${n} ${noms} de plus dans ton enclos.` : `${une} ${nom} de plus dans ton enclos.`); o.peindre(); }, texte);
        b.dataset.cle = `volaille/${x.espece}${x.petit ? '-petit' : ''}/${n}`;
        b.disabled = !o.peutAgir || !etat || !acheterVolaille(etat, x.espece, n, undefined, x.petit).ok;
        return b;
      };
      return h('div', 'ligne-r cage-r', icone(BETAIL.includes(x.espece) ? 'sabot' : 'poule'), h('p', '', h('b', '', x.nom), h('span', x.possible ? 'doux' : 'manque-r', x.raison ?? `${nombre(x.prix)} pièces. ${x.dit}`)), h('div', 'actions-r', acheter(1, `${une}, ${nombre(x.prix)}`), ...(lot ? [acheter(lot, `${lot === 4 ? 'Quatre' : 'Deux'}, ${nombre(lot * x.prix)}`)] : [])));
    })));
    return h('div', '', vendre('Dans ses cages', v.offres.filter((x) => !BETAIL.includes(x.espece))), vendre('Derrière sa charrette', v.offres.filter((x) => BETAIL.includes(x.espece))));
  }
  /** Le compte, toujours sous les yeux. */
  function compte(v: VueMarchand): HTMLElement {
    const { recu, paye } = compter(panier.vendre, panier.acheter, v.achetes, v.faveur);
    const solde = recu - paye;
    const rien = !Object.keys(panier.vendre).length && !Object.keys(panier.acheter).length;
    const refus = v.raison ?? (solde > v.bourse ? `Il n’a que ${nombre(v.bourse)} pièces dans sa bourse.` : v.pieces + solde < 0 ? `Il te manque ${nombre(-(v.pieces + solde))} pièces.` : undefined);
    const jours = !rien && source?.nourriture && etat ? source.nourriture(etat, panier.vendre, panier.acheter) : undefined;
    const maigre = jours !== undefined && jours < MARCHAND.vivres && Object.keys(panier.vendre).some((r) => RESSOURCES[r as IdRessource].groupe === 'nourriture' || ['legumes', 'fruits', 'ble', 'poisson', 'lait'].includes(r));
    const conclure = bouton('principal', () => {
      const [vendre, acheter] = [{ ...panier.vendre }, { ...panier.acheter }];
      const r = o.agir((e) => source!.echanger(e, vendre, acheter), solde >= 0 ? `Affaire conclue : tu reçois ${nombre(solde)} pièces.` : `Affaire conclue : tu paies ${nombre(-solde)} pièces.`);
      if (r?.ok) vider();
      o.peindre();
    }, 'Conclure');
    conclure.disabled = rien || !!refus;
    conclure.dataset.cle = 'conclure';
    const annuler = bouton('plat-r', () => { vider(); o.peindre(); }, 'Vider');
    annuler.dataset.cle = 'vider';
    annuler.disabled = rien;
    return h('footer', 'compte-r', h('p', '', h('b', '', rien ? 'Choisis ce que tu échanges' : solde >= 0 ? `Tu reçois ${nombre(solde)} pièces` : `Tu paies ${nombre(-solde)} pièces`),
      h('span', refus && !rien ? 'manque-r' : 'doux', refus && (!rien || v.raison) ? refus : rien ? `Tu as ${nombre(v.pieces)} pièces, lui ${nombre(v.bourse)}.` : maigre ? `Attention : il te resterait ${joursEnMots(jours!)} à manger.` : `Il t’en restera ${nombre(v.pieces + solde)}.`)), annuler, conclure);
  }
  function attente(v: VueMarchand): HTMLElement {
    const liste = v.vendre.slice(0, 12);
    return h('div', '', o.section('Ce qu’il t’achèterait', liste.length ? o.cadre('deux', liste.map((x) => h('div', 'stock-r', o.dessinRes('commerce-prix', x.ressource), h('span', '', RESSOURCES[x.ressource].nom), h('b', '', prix(x.prix))))) : o.vide('Rien de ce que tu as pour le moment.')),
      h('p', 'doux note-r', `Prix d’une unité. Il a ${nombre(v.bourse)} pièces à dépenser à chaque passage.`));
  }
  return {
    lire(e) {
      etat = e;
      vue = source?.lire(e) ?? null;
      if (vue) borner();
      return [vue, attelage(e)?.achats, village.lire(e)];
    },
    corps() {
      const choix = village.la() ? h('div', 'segments choix-r', ...(['marchand', 'village'] as const).map((x) => { const b = bouton('', () => { ou = x; o.peindre(); }, x === 'marchand' ? 'Le marchand' : 'Au village'); b.dataset.cle = `commerce/${x}`; presser(b, x === ou); return b; })) : null;
      if (choix && ou === 'village') return h('div', 'commerce-r', choix, village.corps());
      if (!vue) return h('div', 'une-r', o.vide('Rien à vendre ni à acheter pour le moment. Le commerce viendra plus tard.'));
      const quand = vue.la ? `Il est là jusqu’à ${heureRonde(vue.jusqua ?? MARCHAND.heures[1])} h` : vue.dans === 0 ? `Il arrive aujourd’hui à ${MARCHAND.heures[0]} h` : vue.dans === 1 ? 'Il passe demain' : `Il passe dans ${nombre(vue.dans)} jours`;
      return h('div', vue.la ? 'commerce-r ouvert' : 'commerce-r', choix, h('div', 'cadre-r marchand-r', h('div', 'ligne-r', o.marchand(), h('p', '', h('b', '', MARCHAND.nom), h('span', 'doux', vue.la ? quand : `${quand} : ${vue.date}`)))),
        vue.la ? etal(vue) : attente(vue), volailles(), betes(), vue.la ? compte(vue) : null);
    },
    reculer: () => false,
    ouvrir() { sens = 'vendre'; ou = 'marchand'; village.ouvrir(); vider(); },
  };
}
