import { heureRonde } from '../fiches';
import { type IdRessource, PIECES_DU_LINGOT, RESSOURCES } from '../../../donnees/ressources';
import { pieces as enPiecesFines } from '../../../economie';
import { type OffreMarchand, type VueMarchand, MARCHAND, type ResultatTache, compter, direDette, peutPayer } from '../lectures';
import type { EtatJeu } from '../../contrat';
import { SEUIL_OUI } from '../demander';
import { h } from '../dom';
import { icone } from '../icones';
import { insecables } from '../mode';
import { BETAIL, ELEVAGE, acheterBete, acheterCharrette, acheterVolaille, attelage, conclureMarche, lireElevage, type MeubleAVendre } from '../lectures';
import { joursEnMots } from './donnees';
import { creerAuVillage, onglets } from './au-village';
import type { Commande, Outils, Rubrique } from './outils';
import { type CaseStandard, type LigneStandard, dire } from './standard';

/** La page « Commerce » : le marchand ambulant (vendre, acheter, ses bêtes), et « Au village » (`au-village.ts`). Le panier se prépare ici ; rien ne change avant « Conclure ». Tes meubles qui se vendent sont tout en bas de « Vendre », dans le même panier. Une bête se paie tout de suite. */

type Panier = Readonly<Partial<Record<IdRessource, number>>>;
/** Les lectures et la commande de la simulation ; sans elles, l'onglet dit que le commerce viendra plus tard. */
export interface SourceCommerce {
  lire(etat: EtatJeu): VueMarchand | null;
  /** Commande à passer à la simulation. */
  echanger(etat: EtatJeu, vendre: Panier, acheter: Panier): ResultatTache;
  /** Jours de nourriture après cet échange, pour prévenir. */
  nourriture?(etat: EtatJeu, vendre: Panier, acheter: Panier): number;
}

type Sens = 'vendre' | 'acheter' | 'betes';
const SENS: readonly (readonly [Sens, string])[] = [['vendre', 'Vendre'], ['acheter', 'Acheter'], ['betes', 'Bêtes']];
const LOIN = 'Approche-toi pour échanger';
const majuscule = (t: string): string => t.charAt(0).toUpperCase() + t.slice(1);
/** Pourquoi cette bête ne s'achète pas, en quelques mots ; '' : il est trop loin, c'est déjà dit en haut. La voix garde la phrase entière. */
export function raisonCourte(raison: string): string {
  if (/^Approche-toi/.test(raison)) return '';
  if (/d’abord un enclos/.test(raison)) return 'Il faut un enclos';
  if (/^Plus de place/.test(raison)) return 'Plus de place dans l’enclos';
  const bottes = /garde au moins (\d+) bottes de fourrage/.exec(raison)?.[1];
  if (bottes) return `Garde d’abord ${bottes} bottes de fourrage`;
  return raison.replace(/, pas davantage : .*$/, '').replace(/ : .*$/, '').replace(/\.$/, '');
}
export function creerCommerce(o: Outils, source: SourceCommerce | undefined): Rubrique {
  const { nombre, std } = o;
  /** Une décimale sous 10 pièces : un prix se lit au plus juste. */
  const enPieces = (x: number): string => (x < 10 ? enPiecesFines(x) : nombre(Math.round(x)));
  let vue: VueMarchand | null = null;
  let etat: EtatJeu | null = null;
  let sens: Sens = 'vendre';
  const panier = { vendre: {} as Partial<Record<IdRessource, number>>, acheter: {} as Partial<Record<IdRessource, number>>, meubles: new Set<string>() };
  const village = creerAuVillage(o);
  let ou: 'marchand' | 'village' = 'marchand';
  const vider = (): void => { panier.vendre = {}; panier.acheter = {}; panier.meubles.clear(); };
  const vide = (): boolean => !Object.keys(panier.vendre).length && !Object.keys(panier.acheter).length && !panier.meubles.size;

  /** Combien on peut en mettre : ce que l'on a, ou ce qu'il en prend encore à ce passage. */
  const preneur = (x: OffreMarchand | undefined): number => (x ? Math.floor(Math.min(x.quantite, x.auPlus ?? Infinity) + 1e-6) : 0);
  /** Rien de plus que ce qu'il y a : les réserves bougent pendant qu'on prépare. */
  const borner = (): void => {
    for (const s of ['vendre', 'acheter'] as const) for (const r of Object.keys(panier[s]) as IdRessource[]) {
      const n = Math.min(panier[s][r]!, preneur(vue?.[s].find((x) => x.ressource === r)));
      if (n > 0) panier[s][r] = n;
      else delete panier[s][r];
    }
    for (const id of panier.meubles) if (!vue?.aVendre.some((x) => x.id === id && !x.raison)) panier.meubles.delete(id);
  };
  const prix = (x: number): string => `${enPieces(x)}\u00a0${x >= 2 ? 'pièces' : 'pièce'}`;
  /** « 1 000 pièces » passe à la ligne entre les deux mots : d'un seul tenant, la plus petite case couperait le second. */
  const dansSaCase = (x: OffreMarchand): string => (x.ressource === 'lingot_or' ? prix(x.prix).replace(/\u00a0(?=pièce)/, ' ') : prix(x.prix));
  const note = (texte: string): HTMLElement => h('p', 'doux note-r', insecables(texte));

  /** Une chose à vendre ou à acheter ; la toucher ouvre son compteur dessous. */
  const offre = (s: 'vendre' | 'acheter') => (x: OffreMarchand): CaseStandard => {
    const { nom, compte: [un] } = RESSOURCES[x.ressource];
    const n = panier[s][x.ressource] ?? 0;
    const max = preneur(x);
    const regler = (v: number): void => { panier[s][x.ressource] = Math.max(0, Math.min(max, v)); borner(); o.peindre(); };
    const combien = s === 'vendre' ? `Tu en as ${nombre(Math.floor(x.quantite + 1e-6))}${x.regle ? `. ${x.regle}${max ? '' : ' : c’est fait pour aujourd’hui'}` : ''}` : `Il en a ${nombre(max)}`;
    return {
      cle: `offre/${s}/${x.ressource}`, dessin: o.dessinRes(`commerce-${s}`, x.ressource), gros: nom, petit: dansSaCase(x), classe: 'vente-std', pale: !max, ...(n && { pastille: nombre(n) }),
      dit: `${nom}, ${prix(x.prix)} par ${un.split(' ')[0]}. ${combien}.${n ? ` Dans ton panier : ${nombre(n)}.` : ''}`,
      detail: () => [std.ligne({ titre: `${prix(x.prix)} par ${un.split(' ')[0]}`, sous: combien, boutons: [o.compteur({ cle: `${s}/${x.ressource}`, nom, valeur: n, min: 0, max, regler }), x.auPlus !== undefined ? null : std.bouton({ texte: '+ 10', cle: `${s}/${x.ressource}/dix`, dit: `${nom} : 10 de plus`, clair: true, inactif: n >= max, faire: () => regler(n + 10) })] })],
    };
  };
  /** Un mot trop long pour la case serait coupé en deux : « Horloge astronomique » s'y lit « Horloge ». La voix garde le nom entier. */
  const nomCourt = (nom: string): string => { const l = nom.split(' ').filter((x) => x.length <= 11); return l.length ? l.join(' ') : nom; };
  /** Un meuble se vend comme une ressource : même case, même compteur, même panier. */
  const meuble = (x: MeubleAVendre): CaseStandard => {
    const n = panier.meubles.has(x.id) ? 1 : 0;
    const paie = x.credit ? `${nombre(x.credit.comptant)} aujourd’hui, le reste en six passages` : prix(x.prix);
    const ou = x.range ? 'Rangé sous ton toit' : 'Posé chez toi';
    const regler = (v: number): void => { if (v > 0) panier.meubles.add(x.id); else panier.meubles.delete(x.id); borner(); o.peindre(); };
    return {
      cle: `offre/meuble/${x.id}`, dessin: o.dessinMeuble(`meuble/${x.id}`, x) ?? icone('meubler'), gros: nomCourt(x.nom), petit: prix(x.prix), classe: 'vente-std', pale: !!x.raison, ...(n && { pastille: '1' }),
      dit: `${x.nom}, ${prix(x.prix)}. ${x.credit ? `${paie}. ` : ''}${ou}.${x.raison ? ` ${x.raison}.` : n ? ' Dans ton panier.' : ''}`,
      detail: () => [std.ligne({ titre: paie, sous: ou, ...(x.raison && { note: x.raison }), boutons: x.raison ? [] : [o.compteur({ cle: `meuble/${x.id}`, nom: x.nom, valeur: n, min: 0, max: 1, regler })] })],
    };
  };
  function etal(v: VueMarchand, s: 'vendre' | 'acheter'): (HTMLElement | null)[] {
    const offres = v[s];
    return [
      offres.length ? std.cases(s, offres.map(offre(s))) : o.vide(s === 'vendre' ? 'Tu n’as rien qu’il achète pour le moment.' : 'Il n’a plus rien à vendre.'),
      s === 'vendre' && v.vendre.some((x) => x.ressource === 'lingot_or') ? note(`Un lingot : ${nombre(PIECES_DU_LINGOT)} pièces, payées en plus de sa bourse. Il en prend un à chaque passage.`) : null,
      ...(s === 'vendre' ? v.gardes ?? [] : []).map(note),
      note(s === 'vendre' ? `Plus de ${MARCHAND.abondance} de la même chose : moitié prix.` : 'Ce que tu achètes est posé à ses pieds : tes gens le rangent.'),
      s === 'vendre' && v.aVendre.length ? h('section', '', h('h2', '', 'Tes meubles'), std.cases('meubles', v.aVendre.map(meuble))) : null,
    ];
  }

  /** Ses cages, ce qu'il mène derrière sa charrette, l'âne, le cheval et la charrette : une ligne chacun. Cela se paie tout de suite, à part du panier. */
  function betes(la: boolean): HTMLElement[] {
    const [elevage, a] = [etat && lireElevage(etat), etat && attelage(etat)];
    const ligne = (dessin: SVGElement, nom: string, cout: number, dit: string, raison: string | undefined, achats: readonly { bouton: HTMLButtonElement; question: HTMLElement[] }[], lot = ''): HTMLElement => {
      const court = raison ? raisonCourte(raison) : '';
      // Quand il n'est pas là, on ne dit que ce que l'on peut préparer : un enclos, de la place, du foin.
      const pauvre = /^Il te manque/.test(raison ?? '');
      const mal = !!court && !pauvre && (la || !/marchand/.test(raison!));
      const l: LigneStandard = { dessin, titre: nom, mal, sous: { court: `${nombre(cout)} pièces${mal ? `. ${court}` : la && !raison ? lot : ''}`, entier: `${nombre(cout)} pièces. ${mal ? raison! : dit}` }, boutons: la ? [pauvre ? std.quantite('Tes pièces', { a: Math.floor(vue!.pieces), faut: cout }) : null, ...achats.map((x) => x.bouton)] : [] };
      return h('div', 'bloc-r', std.ligne(l), ...achats.flatMap((x) => x.question));
    };
    /** `quoi` : « le cheval », « 4 poules ». Dès cent pièces, on demande « Oui » dessous. */
    const acheter = (texte: string, cle: string, quoi: string, cout: number, possible: boolean, commande: Commande, dit: string): { bouton: HTMLButtonElement; question: HTMLElement[] } => {
      const q = std.demanderOui({ question: `Acheter ${quoi} ?`, cout, bouton: { texte, cle, dit: `Acheter ${quoi}, ${nombre(cout)} pièces`, clair: true, inactif: !possible || !o.peutAgir, faire: () => { o.agir(commande, dit); o.peindre(); } } });
      q.bouton.classList.toggle('court', texte !== 'Acheter');
      return q;
    };
    return [
      ...(elevage?.offres ?? []).map((x) => {
        const f = ELEVAGE[x.espece];
        const [nom, noms] = x.petit ? [f.petit, f.petits] : [f.nom, f.noms];
        const une = f.feminin && !x.petit ? 'Une' : 'Un';
        const lot = x.espece === 'vache' ? 0 : x.espece === 'poule' || x.espece === 'oie' ? 4 : 2;
        const bouton1 = (n: number, texte: string): ReturnType<typeof acheter> => acheter(texte, `volaille/${x.espece}${x.petit ? '-petit' : ''}/${n}`, n > 1 ? `${n} ${noms}` : `${une.toLowerCase()} ${nom}`, n * x.prix, !!etat && acheterVolaille(etat, x.espece, n, undefined, x.petit).ok,
          (e) => acheterVolaille(e, x.espece, n, undefined, x.petit), n > 1 ? `${n} ${noms} de plus dans ton enclos.` : `${une} ${nom} de plus dans ton enclos.`);
        return ligne(icone(BETAIL.includes(x.espece) ? 'sabot' : 'poule'), majuscule(nom), x.prix, x.dit, x.raison, [...(lot ? [bouton1(lot, `Par ${lot}`)] : []), bouton1(1, 'Acheter')], lot ? `, les ${lot} : ${nombre(lot * x.prix)}` : '');
      }),
      ...(a ? ([['ane', 'Un âne', 'sabot'], ['cheval', 'Un cheval', 'selle'], ['charrette', 'Une charrette', 'charrette']] as const).map(([id, nom, ic]) => {
        const x = a.achats[id];
        return ligne(icone(ic), majuscule(nom.replace(/^Une? /, '')), x.prix, '', x.raison, [acheter('Acheter', `bete/${id}`, nom.toLowerCase(), x.prix, x.possible, (e) => (id === 'charrette' ? acheterCharrette(e) : acheterBete(e, id)), `${nom} : c’est à toi.`)]);
      }) : []),
    ];
  }

  /** Le compte, toujours collé en bas. */
  function compte(v: VueMarchand): HTMLElement {
    const { recu, paye } = compter(panier.vendre, panier.acheter, v.achetes, v.faveur);
    const max = peutPayer(v.bourse, panier.vendre, v.achetes, v.faveur);
    // Avec un meuble, ou plus que sa bourse, on essaie l'échange entier : ce qu'il donne aujourd'hui dépend de ce qui y reste, et un habit se paie en plusieurs fois.
    const meubles = v.aVendre.filter((x) => panier.meubles.has(x.id));
    const essai = (meubles.length || recu - paye > max) && etat && !v.raison ? conclureMarche(etat, { ...panier.vendre }, { ...panier.acheter }, meubles.map((x) => x.id)) : null;
    const solde = essai?.ok ? essai.etat.simulation!.pieces - etat!.simulation!.pieces : recu - paye;
    /** Ce qu'il devra encore. */
    const du = essai?.ok ? (essai.etat.simulation!.marchandDoit?.reste ?? 0) - (v.doit?.reste ?? 0) : 0;
    const rien = vide();
    const reste = v.pieces + solde;
    const refus = rien ? undefined : v.raison ?? (essai ? (essai.ok ? undefined : essai.raison) : solde > max ? `Il n’a que ${nombre(max)} pièces` : undefined);
    /** Mes pièces n'y suffisent pas : « 9 / 21 ». */
    const court = !refus && reste < 0;
    const jours = !rien && source?.nourriture && etat ? source.nourriture(etat, panier.vendre, panier.acheter) : undefined;
    const maigre = jours !== undefined && jours < MARCHAND.vivres && Object.keys(panier.vendre).some((r) => RESSOURCES[r as IdRessource].groupe === 'nourriture' || ['legumes', 'fruits', 'ble', 'poisson', 'lait'].includes(r));
    const choses = [...Object.entries(panier.vendre), ...Object.entries(panier.acheter)].map(([r, n]) => `${nombre(n)} ${r === 'lingot_or' && n < 2 ? RESSOURCES[r].compte[0] : RESSOURCES[r as IdRessource].nom.toLowerCase()}`).concat(meubles.map((x) => x.nom.toLowerCase())).join(', ');
    const alerte = refus ?? (maigre ? `Attention : il te resterait ${joursEnMots(jours!)} à manger` : undefined);
    const { bouton: conclure, question } = std.demanderOui({ question: 'Conclure l’échange ?', cout: Math.max(0, -solde), ...(meubles.some((x) => x.prix >= SEUIL_OUI) && { sansRetour: true, sous: `Il emporte ${meubles.length > 1 ? 'tes meubles' : 'ton meuble'} : ${meubles.map((x) => x.nom.toLowerCase()).join(', ')}` }), bouton: { texte: 'Conclure', cle: 'conclure', dit: rien ? 'Conclure' : `Conclure : ${solde >= 0 ? 'tu reçois' : 'tu paies'} ${nombre(Math.abs(solde))} pièces`, inactif: rien || !!refus || court || !o.peutAgir, faire: () => {
      const [vendre, acheter, ids] = [{ ...panier.vendre }, { ...panier.acheter }, meubles.map((x) => x.id)];
      const r = o.agir((e) => (ids.length ? conclureMarche(e, vendre, acheter, ids) : source!.echanger(e, vendre, acheter)), solde >= 0 ? `Affaire conclue : tu reçois ${nombre(solde)} pièces.` : `Affaire conclue : tu paies ${nombre(-solde)} pièces.`);
      if (r?.ok) vider();
      o.peindre();
    } } });
    return h('footer', 'total-r', h('p', '', h('b', '', rien ? 'Ton panier est vide' : solde >= 0 ? `Tu reçois ${nombre(solde)} pièces` : `Tu paies ${nombre(-solde)} pièces`),
      h('span', 'doux', ...dire(rien ? { court: 'Touche ce que tu veux échanger', entier: `Touche ce que tu veux échanger. Tu as ${nombre(v.pieces)} pièces, lui ${nombre(v.bourse)}.` } : { court: choses, entier: `${choses}. ${reste >= 0 ? `Il t’en restera ${nombre(reste)}.` : ''}` })),
      du > 0 ? h('span', 'doux', insecables(`Et ${nombre(du)} de plus en six passages`)) : null, court ? std.quantite('Tes pièces', { a: Math.floor(v.pieces), faut: -solde }) : null, alerte ? h('span', 'manque-r', insecables(alerte.replace(/\.$/, ''))) : null),
    std.bouton({ texte: 'Vider', cle: 'vider', dit: 'Vider le panier', clair: true, inactif: rien, faire: () => { vider(); o.peindre(); } }), conclure, ...question);
  }

  const dette = (v: VueMarchand): HTMLElement | null => (v.doit || v.rendu ? note(`${majuscule(direDette(v.doit, v.rendu))}.`) : null);
  function present(v: VueMarchand): (HTMLElement | null)[] {
    const l = betes(true);
    const ici = sens === 'betes' && !l.length ? 'vendre' : sens;
    return [
      h('div', 'cadre-r', std.ligne({ dessin: o.marchand(), titre: 'Le marchand est là', sous: `Il reste jusqu’à ${heureRonde(v.jusqua ?? MARCHAND.heures[1])} h, avec ${nombre(v.bourse)} pièces`, ...(v.raison && { note: LOIN }),
        boutons: [v.raison && o.versMarchand ? std.bouton({ texte: 'Y aller', cle: 'marchand/aller', dit: 'Aller voir le marchand : son étal s’ouvre quand ton personnage arrive', faire: () => o.versMarchand!() }) : null] })),
      dette(v),
      onglets(SENS.filter(([x]) => x !== 'betes' || l.length).map(([x, nom]) => [`sens/${x}`, nom] as const), `sens/${ici}`, (c) => { sens = c.slice(5) as Sens; o.peindre(); }),
      ...(ici === 'betes' ? [h('div', 'cadre-r deux-lignes', ...l)] : etal(v, ici)),
      ici !== 'betes' || !vide() ? compte(v) : null,
    ];
  }
  function attente(v: VueMarchand): (HTMLElement | null)[] {
    const quand = v.dans === 0 ? `Il arrive aujourd’hui à ${MARCHAND.heures[0]} h` : !Number.isFinite(v.dans) ? 'Il ne passera pas cette année' : `${v.dans === 1 ? 'Il passe demain' : `Il passe dans ${nombre(v.dans)} jours`}, ${v.date}`;
    const liste = v.vendre.slice(0, 12);
    const l = betes(false);
    return [
      h('div', 'cadre-r', std.ligne({ dessin: o.marchand(), titre: 'Le marchand est en route', sous: quand })),
      h('section', '', h('h2', '', 'Il t’achèterait'), liste.length ? std.cases('prix', liste.map((x) => ({ cle: `prix/${x.ressource}`, dessin: o.dessinRes('commerce-prix', x.ressource), gros: RESSOURCES[x.ressource].nom, petit: dansSaCase(x), dit: `${RESSOURCES[x.ressource].nom}, ${prix(x.prix)}`, classe: 'vente-std' }))) : o.vide('Rien de ce que tu as pour le moment.'),
        note(`Il a ${nombre(v.bourse)} pièces à dépenser à chaque passage.`), dette(v)),
      l.length ? h('section', '', h('h2', '', 'Il vendra'), std.rangees([{ cle: 'il-vendra', titre: 'Des bêtes et une charrette', dedans: () => l }])) : null,
    ];
  }
  const relire = (e: EtatJeu): unknown => {
    etat = e;
    vue = source?.lire(e) ?? null;
    if (vue) borner();
    return [vue, attelage(e)?.achats, lireElevage(e)?.offres, village.lire(e)];
  };
  return {
    lire: relire,
    presse: (e) => { village.lire(e); return village.aFaire(); },
    corps() {
      // Le point rouge de la bulle mène à cette page : il se retrouve sur le bouton où est la chose à faire.
      const choix = village.la() ? onglets([['commerce/marchand', 'Le marchand'], ['commerce/village', 'Au village', ou === 'marchand' ? village.aFaire() : 0]], `commerce/${ou}`, (c) => { ou = c.slice(9) as typeof ou; o.peindre(); }) : null;
      if (choix && ou === 'village') return std.page('argent-r', choix, ...village.corps());
      if (!vue) return std.page('argent-r', o.vide('Rien à vendre ni à acheter pour le moment. Le commerce viendra plus tard.'));
      return std.page('argent-r', choix, ...(vue.la ? present(vue) : attente(vue)));
    },
    reculer: () => false,
    ouvrir() { sens = 'vendre'; ou = 'marchand'; village.ouvrir(); vider(); },
  };
}
