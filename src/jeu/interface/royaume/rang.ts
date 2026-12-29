import type { EtatJeu } from '../../contrat';
import { CACHES } from '../ajouts';
import { bouton, h } from '../dom';
import { type NomIcone, icone } from '../icones';
import { type FamilleAvoir, type FamilleObjet, type Ouverture, type VueRichesse, NIVEAUX_RICHESSE, RANGS, accepterRang, attelage, avoirDe, direTriche, lancerFete, lireRichesse, ouvertesAuNiveau, rangDuNiveau, refuserRang } from '../lectures';
import { insecables } from '../mode';
import type { Habitant } from './donnees';
import { type NomIconeRoyaume, iconeRoyaume } from './icones';
import type { Outils, Rubrique } from './outils';

/** « Mon rang » : son niveau, ce qu'il manque pour le suivant, son avoir, et l'échelle. Les règles sont dans `simulation/richesse.ts`. */

/** Au-dessus de soi, on ne montre que trois niveaux. */
const AVANCE = 3;
/** Jours pendant lesquels un niveau gagné ou perdu reste en haut de l'écran. */
const JOURS_ANNONCE = 4;
const s = (n: number): string => (n > 1 ? 's' : '');
/** Ce que l'on ne pose pas soi-même ne se liste pas : l'annonce du jeu fait de même. */
const TITRES: Readonly<Partial<Record<FamilleObjet, readonly [string, NomIcone]>>> = {
  meuble: ['Meubles', 'meubler'], dehors: ['Dehors', 'jardin'], cloture: ['Clôtures et portails', 'portail'], nature: ['Plantes', 'ble'], outil: ['Outils', 'marteau'], mur: ['Murs', 'mur'], sol: ['Sols', 'sol'], toit: ['Toits', 'toit'],
  ouverture: ['Portes et fenêtres', 'porte'], finition: ['Finitions', 'pinceau'], garniture: ['Garnitures', 'teinte'], prestige: ['Grands ornements', 'soleil'], bijou: ['Bijoux', 'commerce'],
};
export interface Lot { famille: FamilleObjet; titre: string; icone: NomIcone; noms: string[] }
/** Par sorte de choses, sans ce que le jeu ne montre pas encore (`CACHES`). */
export function parFamille(l: readonly Ouverture[]): Lot[] {
  return (Object.entries(TITRES) as [FamilleObjet, readonly [string, NomIcone]][]).flatMap(([famille, [titre, ic]]) => {
    const noms = l.filter((o) => o.famille === famille && !CACHES.has(o.id.slice(o.id.indexOf('/') + 1))).map((o) => o.nom);
    return noms.length ? [{ famille, titre, icone: ic, noms }] : [];
  });
}
/** Ce qu'un niveau vient de faire paraître ; tout en bas, où tout est libre, ce qui est de saison. */
export function ouvertPar(niveau: number): { neuf: boolean; lots: Lot[] } {
  const lots = parFamille(ouvertesAuNiveau(niveau + AVANCE).filter((o) => !o.conseil));
  return lots.length ? { neuf: true, lots } : { neuf: false, lots: parFamille(ouvertesAuNiveau(niveau)) };
}
/** Le même en une phrase : trois noms, et combien d'autres. Le détail est plus bas dans la page. */
export function direOuvert(niveau: number): string {
  const { neuf, lots } = ouvertPar(niveau);
  const noms = lots.flatMap((l) => l.noms);
  if (!noms.length) return '';
  const reste = noms.length - 3;
  return `${neuf ? 'Cela vient de s’ouvrir' : 'C’est le bon moment pour'} : ${noms.slice(0, 3).map((n) => n.charAt(0).toLowerCase() + n.slice(1)).join(', ')}${reste > 0 ? ` et ${reste} autre${s(reste)}` : ''}.`;
}
/** L'échelle, du plus haut que l'on peut voir jusqu'au premier niveau, rang par rang. */
export function echelleVisible(niveau: number): { rang: number; nom: string; niveaux: (typeof NIVEAUX_RICHESSE)[number][] }[] {
  return [...RANGS].reverse().flatMap((r) => {
    const niveaux = NIVEAUX_RICHESSE.filter((n) => rangDuNiveau(n.niveau) === r.rang && n.niveau <= niveau + AVANCE).reverse();
    return niveaux.length ? [{ rang: r.rang, nom: r.nom, niveaux }] : [];
  });
}
/** Ce qu'il manque pour le niveau d'après, en pièces ; assez riche, ce que l'on attend. */
export function direProchain(v: VueRichesse, nombre: (n: number) => string): string {
  const p = v.prochain;
  if (!p) return 'Tu es tout en haut de l’échelle.';
  if (p.manque > 0) return `Encore ${nombre(p.manque)} pièce${s(p.manque)} pour être ${p.nom}.`;
  if (v.rangPropose) return `Tu es assez riche pour être ${p.nom} : réponds au seigneur.`;
  if (v.rangRefuse) return `Tu es assez riche pour être ${p.nom}, mais tu as dit « plus tard » au seigneur.`;
  if (p.joursDeRattrapage) return `Tu es assez riche : tu seras ${p.nom} dans ${p.joursDeRattrapage} jour${s(p.joursDeRattrapage)}.`;
  return p.nouveauRang ? `Tu es assez riche pour être ${p.nom} : le messager du seigneur va venir.` : `Tu es assez riche : tu seras bientôt ${p.nom}.`;
}

const ICONES_AVOIR: Readonly<Record<FamilleAvoir, NomIcone>> = { maisons: 'maison', meubles: 'meubler', terres: 'terrain', betes: 'charrette', reserves: 'reserve', pieces: 'commerce' };
/** Ce qui compte dans chaque famille, d'après `simulation/avoir.ts`, et ce que l'usure ôte. */
export function detailAvoir(etat: EtatJeu, nombre: (n: number) => string): Record<FamilleAvoir, string[]> {
  const { use } = avoirDe(etat);
  const usure = (x: number, quoi: string): string[] => (x >= 1 ? [`L’usure ${quoi} t’ôte ${nombre(Math.round(x))} pièce${s(Math.round(x))} : répare, et tu les retrouves.`] : []);
  const terres = etat.simulation?.richesse?.terres;
  const recues = Math.round(terres?.recues.reduce((n, t) => n + t.surface, 0) ?? 0);
  const a = attelage(etat);
  const volailles = (etat.simulation?.elevage?.enclos ?? []).reduce((n, e) => n + e.troupes.reduce((k, t) => k + t.adultes, 0), 0);
  const [betes, charrettes, poses] = [(a?.betes.length ?? 0) + volailles, a?.charrettes.length ?? 0, etat.meubles.length];
  return {
    maisons: ['Tes maisons, tes demeures creusées, tes clôtures, tes ponts, tes sols, et tout ce que tu as posé dehors.', 'Une maison en chantier compte pour ce qui est déjà bâti. Une mine ou une carrière ne compte pas.', ...usure(use.toits, 'des toits'), ...usure(use.clotures, 'des clôtures')],
    meubles: [poses ? `${nombre(poses)} meuble${s(poses)} dans ton pays. Ceux que tu as rangés comptent aussi.` : 'Aucun meuble posé pour le moment.', 'Un meuble plus beau vaut plus.'],
    terres: [
      ...(terres ? [`Ta terre du départ : ${nombre(Math.round(terres.depart))} m².`] : []), ...(terres?.achetees.surface ? [`Achetée : ${nombre(Math.round(terres.achetees.surface))} m², au prix payé.`] : []),
      ...(recues ? [`Reçue par lettre : ${nombre(recues)} m². Elle compte peu à peu, en quatre ans.`] : []), 'Acheter une terre ne change pas ton avoir : ses pièces deviennent de la terre.',
    ],
    betes: [betes || charrettes ? `${nombre(betes)} bête${s(betes)} et ${nombre(charrettes)} charrette${s(charrettes)}.` : 'Ni bête ni charrette pour le moment.', 'Une bête fatiguée vaut moins : nourris-la et laisse-la se reposer.'],
    reserves: ['Outils, métaux, or et pierres : tout compte.', 'Matériaux : les trois quarts. Vivres qui se gardent : la moitié.', 'Le frais ne compte pas : il sera bientôt mangé.', 'Matériaux et vivres ne font jamais plus d’un cinquième de ton avoir.', ...usure(use.outils, 'des outils')],
    pieces: ['Les pièces de ta bourse, une par une.'],
  };
}

export function creerRang(o: Outils, joueur: () => Habitant | undefined): { rang: Rubrique; echelle: Rubrique } {
  let vue: VueRichesse | null = null;
  let detail: Record<FamilleAvoir, string[]> | null = null;
  let triche: string | null = null;
  const ouvertes = new Set<string>();
  const { nombre } = o;
  const enPieces = (n: number): string => `${nombre(n)} pièce${s(n)}`;

  /** Une ligne de résumé ; on la touche, et elle s'ouvre. */
  const ligne = (cle: string, ic: SVGElement, titre: string, valeur: string, dedans: () => HTMLElement): HTMLElement => {
    const la = ouvertes.has(cle);
    const b = bouton('ligne-r depliant-r', () => {
      if (!ouvertes.delete(cle)) ouvertes.add(cle);
      o.peindre();
    }, ic, h('span', 'texte-r', titre), h('b', '', valeur), icone('retour'));
    b.dataset.cle = `rang/${cle}`;
    b.setAttribute('aria-expanded', String(la));
    return h('div', 'pli-r', b, la ? dedans() : null);
  };
  const lots = (cle: string, l: readonly Lot[]): HTMLElement[] => l.map((x) => ligne(`${cle}/${x.famille}`, icone(x.icone), x.titre, nombre(x.noms.length), () => h('ul', 'noms-r', ...x.noms.map((n) => h('li', '', n)))));
  const avis = (ic: NomIconeRoyaume, titre: string, texte: string, ...plus: (HTMLElement | null)[]): HTMLElement =>
    h('div', 'cadre-r avis-r', h('div', 'ligne-r', iconeRoyaume(ic), h('p', '', h('b', '', insecables(titre)), h('span', '', insecables(texte)))), ...plus);
  const ordre = (cle: string, classe: string, texte: string, faire: () => void): HTMLButtonElement => {
    const b = bouton(classe, faire, texte);
    b.dataset.cle = cle;
    return b;
  };

  function carte(v: VueRichesse): HTMLElement {
    const [p, moi] = [v.prochain, joueur()];
    const plein = h('i', '');
    plein.style.width = `${Math.round((p ? p.part : 1) * 100)}%`;
    return h('div', 'cadre-r niveau-r', h('div', 'ligne-r', moi ? o.dessinGens('rang', moi) : null, h('p', '', h('b', '', v.nom), h('span', '', v.nomRang), h('span', 'doux', `Niveau ${v.niveau} sur ${NIVEAUX_RICHESSE.length}`))),
      h('span', 'jauge-r or-r', plein), h('div', 'bornes-r', h('span', '', enPieces(v.avoir)), p ? h('span', '', `${p.nom} : ${nombre(p.seuil)}`) : null), h('p', 'encore-r', insecables(direProchain(v, nombre))));
  }
  function aRepondre(v: VueRichesse): (HTMLElement | null)[] {
    const r = v.rangPropose;
    const f = v.feteDue;
    const a = v.annonce && v.annonce.jours < JOURS_ANNONCE && !v.sousLeSeuil ? v.annonce : null;
    const gagne = !!a && !a.baisse && !a.office;
    // Un niveau gagné et sa fête tiennent sur une seule carte.
    const ensemble = gagne && f?.niveau === a.niveau;
    const dites = gagne ? direOuvert(a.niveau) : '';
    const invite = f ? (f.seul ? 'Offre-toi un bon repas quand tu veux.' : 'Donne une fête quand tu veux : tout le monde mangera à sa faim.') : '';
    return [
      r && avis('lettre', `Le seigneur te propose un rang : ${r.nom}`, 'Rien ne presse. Si tu dis « plus tard », il te le proposera de nouveau dans un an.', ordre('rang/lettre', 'lien-r', 'Lire sa lettre', () => o.lire(r.lettreId)),
        o.peutAgir ? h('div', 'actions-r', ...reponsesAuRang(o.agir, r.nom).map(([texte, classe, faire]) => ordre(`rang/${classe}`, classe, texte, faire))) : null),
      v.sousLeSeuil && avis('baisse', 'Ta fortune baisse', `${v.sousLeSeuil.cause.charAt(0).toUpperCase()}${v.sousLeSeuil.cause.slice(1)}. Il te manque ${enPieces(v.sousLeSeuil.manque)} pour rester ${v.nom}. Sinon, dans ${v.sousLeSeuil.joursAvantDeDescendre} jour${s(v.sousLeSeuil.joursAvantDeDescendre)}, tu descends d’un niveau.`),
      gagne && !ensemble ? avis('valide', `Te voilà ${v.nom} !`, dites) : null,
      f && avis('fete', ensemble ? `Te voilà ${f.nom} !` : `Tu es devenu ${f.nom}`, ensemble ? `${dites} ${invite}` : invite,
        o.peutAgir ? h('div', 'actions-r', ordre('rang/fete', 'principal', f.seul ? 'M’offrir un bon repas' : 'Donner la fête', () => void o.agir(lancerFete, 'C’est la fête !'))) : null, f.nombre > 1 ? h('p', 'doux', `${nombre(f.nombre)} niveaux à fêter, l’un après l’autre.`) : null),
      a && !gagne ? avis(a.baisse ? 'baisse' : 'savoir', a.baisse ? 'Un niveau de moins' : 'Ton niveau', a.phrase) : null,
      v.rangRefuse && h('p', 'doux note-r', `Tu as dit « plus tard » au rang : ${v.rangRefuse.nom}. Le seigneur te le proposera de nouveau dans ${nombre(v.rangRefuse.jours)} jour${s(v.rangRefuse.jours)}. En attendant, ce que ton avoir permet s’ouvre quand même.`),
    ];
  }
  function monRang(v: VueRichesse): HTMLElement {
    const ici = ouvertPar(v.niveauDesChoses);
    const p = v.prochain;
    const bon = p ? parFamille(p.ouvre) : [];
    // Le compte est celui de la liste qui suit, rien d'autre.
    const neuf = bon.reduce((n, l) => n + l.noms.length, 0);
    return h('div', '', carte(v), triche === null ? null : h('p', 'doux note-r', triche), ...aRepondre(v), h('div', 'colonnes-r rang-colonnes',
      h('div', '', o.section('Ton avoir : ce qui compte', o.cadre('', v.familles.map((f) => ligne(`avoir/${f.id}`, icone(ICONES_AVOIR[f.id]), f.nom, nombre(f.valeur), () => h('div', 'dedans-r', ...(detail?.[f.id] ?? []).map((t) => h('p', 'doux', insecables(t))))))))),
      h('div', '', p ? o.section(`Ensuite, ${p.nom}`, o.cadre('', [
        ...(p.nouveauRang ? [h('div', 'ligne-r', icone('royaume'), h('p', '', h('b', '', `Un nouveau rang : ${p.nouveauRang}`), h('span', 'doux', 'Le seigneur te l’écrira. Tu pourras dire oui, ou plus tard.')))] : []),
        ...(neuf ? [h('div', 'ligne-r', iconeRoyaume('savoir'), h('p', '', `${nombre(neuf)} chose${s(neuf)} de ce niveau`))] : []), ...lots('ensuite', bon),
      ]), bon.length ? h('p', 'doux note-r', 'Tu peux déjà poser ces choses, si tu as de quoi les payer.') : null) : null),
      h('div', '', !ici.lots.length ? null : o.section(ici.neuf ? 'Ce que ton niveau a ouvert' : 'Le bon moment pour…', o.cadre('', lots('ici', ici.lots))))));
  }
  const echelle = (v: VueRichesse): HTMLElement => h('div', 'une-r', h('div', 'cadre-r echelle-r', ...echelleVisible(v.niveau).flatMap((r) => [
    h('h2', `titre-rang-r rang-${r.rang}`, h('span', '', r.nom), h('span', '', `${(r.rang - 1) * 5 + 1} à ${r.rang * 5}`)),
    ...r.niveaux.map((n) => h('div', `ligne-r${n.niveau === v.niveau ? ' toi-r' : n.niveau > v.niveau ? ' apres-r' : ''}`, h('span', 'rond-r', String(n.niveau)), h('p', '', n.nom), h('b', '', `${nombre(n.seuil)}${n.niveau === v.niveau ? ' · toi' : ''}`))),
  ])), v.niveau + AVANCE < NIVEAUX_RICHESSE.length ? h('p', 'doux note-r', 'La suite se découvre en montant.') : null);

  const lire = (etat: EtatJeu): unknown => {
    vue = lireRichesse(etat);
    detail = vue && detailAvoir(etat, nombre);
    triche = direTriche(etat.simulation);
    return [vue, detail, triche];
  };
  const faire = (corps: (v: VueRichesse) => HTMLElement): Rubrique => ({ lire, corps: () => (vue ? corps(vue) : o.vide('Rien à montrer pour le moment.')), reculer: () => false, ouvrir: () => ouvertes.clear() });
  return { rang: faire(monRang), echelle: faire(echelle) };
}

/** Les deux réponses au seigneur, les mêmes dans « Mon rang » et sur sa lettre. `agir` montre la phrase. */
export const reponsesAuRang = (agir: Outils['agir'], nom: string): readonly (readonly [texte: string, classe: string, faire: () => void])[] => [
  ['Plus tard', 'plat-r', () => void agir(refuserRang, 'C’est entendu. Le seigneur te le proposera de nouveau dans un an.')],
  ['J’accepte', 'principal', () => void agir(accepterRang, `C’est fait. Ton rang : ${nom}.`)],
];
