import type { EtatJeu } from '../../contrat';
import { bouton, h } from '../dom';
import { icone } from '../icones';
import { type VueGage, type VuePret, type VuePreteur, type VuePrets, type VueVillageMarche, devisPret, effacerDette, emprunter, lireAuVillage, lirePrets, prolongerPret, rendrePret, repondreEmprunt } from '../lectures';
import { insecables } from '../mode';
import { iconeRoyaume } from './icones';
import type { Outils, Rubrique } from './outils';
import { dire } from './standard';

/** La page « Prêts » : ce que tu dois, à qui emprunter, ce que tes voisins te doivent. Rien ne part avant « Emprunter » ou « Écrire ». Les règles : `simulation/prets.ts`. */
const s = (n: number): string => (n > 1 ? 's' : '');
/** Ce qu'il prend, dans l'ordre. */
const DABORD = 'Si tu ne rends pas : d’abord les pièces de ta bourse (pas le coffre)';
/** Avant d'emprunter, en rouge au-dessus du bouton : la phrase courte (décision du créateur, G7). La voix et la dette en cours gardent le détail (`AUSSI`). */
const PEUT = 'Il peut aussi prendre des marchandises.';
const AUSSI = 'Si elle ne suffit pas, il prendra aussi des marchandises, les moins chères d’abord : jamais tes vivres, tes outils ni ton bois, ni ce que garde un coffre. Il rend ce qu’il a pris de trop.';
const liste = (l: readonly string[]): string => (l.length > 1 ? `${l.slice(0, -1).join(', ')} et ${l.at(-1)}` : (l[0] ?? ''));
/** Tant de garanties à la fois : le reste vient en touchant « Voir plus ». */
const PAGE = 6;
/** À tant de jours de l'échéance, la dette vient dans « À faire ». */
const PRES = 12;
const minuscule = (t: string): string => t.charAt(0).toLowerCase() + t.slice(1);

export function creerPrets(o: Outils): Rubrique {
  const { std } = o;
  let vue: VuePrets | null = null;
  let village: VueVillageMarche | null = null;
  let etat: EtatJeu | null = null;
  let somme = 100;
  let gages = new Set<string>();
  let combien = PAGE;
  const rend = new Map<string, number>();
  const enPieces = (n: number): string => `${o.nombre(Math.round(n))} pièce${s(Math.round(n))}`;
  /** Une commande, puis la page se relit. */
  const acte = (texte: string, cle: string, dit: string, faire: () => void, plus: { clair?: boolean; inactif?: boolean; court?: boolean } = {}): HTMLButtonElement => {
    const b = std.bouton({ texte, cle, dit, clair: !!plus.clair, inactif: !o.peutAgir || !!plus.inactif, faire: () => { faire(); o.peindre(); } });
    if (plus.court) b.classList.add('court');
    return b;
  };
  /** Cinq chiffres ou plus : le nombre a la place de s'écrire en entier. */
  const compteur = (c: Parameters<Outils['compteur']>[0]): HTMLElement => { const e = o.compteur(c); e.classList.toggle('long-r', c.max > 9999); return e; };
  const rendre = (p: VuePret, n: number): void => { if (o.agir((e) => rendrePret(e, p.id, n))?.ok) rend.delete(p.id); };
  /** Rendre, dès cent pièces, demande « Oui » dessous. */
  const rembourser = (p: VuePret, n: number, cle: string, inactif = false): { bouton: HTMLButtonElement; question: HTMLElement[] } => std.demanderOui({ question: n < p.du ? 'Rendre une partie ?' : 'Rendre toute ta dette ?', cout: n,
    bouton: { texte: 'Rendre', cle, dit: `Rendre ${n < p.du ? `une partie : ${enPieces(n)}` : `toute ta dette : ${enPieces(n)}`}. ${p.nom}`, inactif: !o.peutAgir || inactif, faire: () => { rendre(p, n); o.peindre(); } } });
  /** « Dans 6 jours » ; le dernier jour, l'heure où l'on fait les comptes. */
  const quand = (p: VuePret): string => (p.jours ? `Dans ${p.jours} jour${s(p.jours)}` : 'Aujourd’hui, avant 18 h');

  const pressantes = (): readonly VuePret[] => (vue?.prets ?? []).filter((p) => !p.attend && p.jours <= PRES);
  function aFaire(): HTMLElement[] {
    const e = village?.emprunt;
    return [
      ...pressantes().map((p) => { const q = rembourser(p, p.du, `faire/rendre/${p.id}`, p.manque > 0); return h('div', 'bloc-r', std.ligne({ dessin: iconeRoyaume('alerte'), titre: `Rends ${enPieces(p.du)}`, mal: true, sous: { court: quand(p), entier: `${quand(p)}. ${p.nom}.` },
        boutons: [p.manque ? std.quantite('Tes pièces', { a: vue!.pieces, faut: p.du }) : null, q.bouton] }), ...q.question); }),
      ...(e ? [h('div', 'bloc-r', std.ligne({ dessin: iconeRoyaume('gens'), titre: `Les ${e.nom} veulent ${enPieces(e.somme)}`, mal: true, sous: { court: 'Ils n’ont presque plus rien', entier: `Les ${e.nom} n’ont presque plus rien. Ils voudraient t’emprunter ${enPieces(e.somme)}, et te les rendre peu à peu, avec un dixième de plus par an.` },
        boutons: [acte('Non', 'emprunt/non', `Refuser de prêter aux ${e.nom}`, () => void o.agir((x) => repondreEmprunt(x, false)), { clair: true, court: true }), acte('Oui', 'emprunt/oui', `Prêter ${enPieces(e.somme)} aux ${e.nom}`, () => void o.agir((x) => repondreEmprunt(x, true)), { court: true, inactif: !!vue && vue.pieces < e.somme })] }),
        // Dessous : à côté de « Non » et « Oui », un nom long n'aurait plus de place.
        vue && vue.pieces < e.somme ? h('div', 'dessous-r', h('span', 'doux', 'Tes pièces'), std.quantite('Tes pièces', { a: vue.pieces, faut: e.somme })) : null)] : []),
    ];
  }

  function dette(p: VuePret): HTMLElement {
    const titre = `${p.nom} : ${enPieces(p.attend ? p.prete : p.du)}`;
    if (p.attend) return h('div', 'cadre-r', std.ligne({ dessin: icone('heure'), titre, sous: `Réponse dans ${p.attend} jour${s(p.attend)}. En garantie : ${liste(p.gages)}` }));
    const peut = Math.min(p.du, vue!.pieces);
    const n = Math.min(rend.get(p.id) ?? peut, peut);
    const pres = p.jours <= PRES;
    const q = rembourser(p, n, `rendre/${p.id}`);
    const delai = p.delai === undefined ? null : std.demanderOui({ question: 'Demander 12 jours de plus ?', cout: p.delai, sous: 'Ajoutées à ta dette', bouton: { texte: 'Demander', cle: `delai/${p.id}`, dit: `Demander douze jours de plus : ta dette monte de ${enPieces(p.delai)}`, clair: true, inactif: !o.peutAgir, faire: () => { o.agir((e) => prolongerPret(e, p.id)); o.peindre(); } } });
    return h('div', 'cadre-r',
      std.ligne({ dessin: iconeRoyaume(pres ? 'alerte' : 'savoir'), titre, mal: pres, sous: `À rendre ${minuscule(quand(p))}`, boutons: [p.manque ? std.quantite('Tes pièces', { a: vue!.pieces, faut: p.du }) : null] }),
      o.peutAgir && peut >= 1 ? std.ligne({ titre: 'Combien ?', sous: 'Tout, ou une partie', boutons: [compteur({ cle: `rendre/${p.id}`, nom: 'Combien rendre', valeur: n, min: 1, max: peut, regler: (k) => { rend.set(p.id, k); o.peindre(); } }), q.bouton] }) : null, ...(peut >= 1 ? q.question : []),
      p.delai !== undefined && delai ? std.ligne({ titre: '12 jours de plus', sous: { court: `${enPieces(p.delai)} de plus à rendre`, entier: `${enPieces(p.delai)} de plus à rendre. Deux fois au plus.` }, boutons: [delai.bouton] }) : null, ...(delai?.question ?? []),
      std.ligne({ titre: `En garantie : ${liste(p.gages)}`, sous: `${DABORD}, puis ta garantie, et il ne te prête plus pendant un an.${p.marchandises ? ` ${AUSSI}` : ''}` }));
  }

  /** Ce que l'on met en jeu, combien, et ce que l'on rendra : sous le prêteur que l'on a touché. */
  function demande(v: VuePrets, p: VuePreteur): (HTMLElement | null)[] {
    gages = new Set([...gages].filter((c) => v.gages.some((g) => g.cle === c)));
    const max = Math.max(20, Math.min(p.reste ?? Infinity, v.gages.reduce((n, g) => n + g.valeur, 0)));
    // Ce qui est écrit est ce que l'on demande.
    const voulue = Math.min(somme, max);
    const d = devisPret(etat!, p.id, voulue, [...gages]);
    const choisies = v.gages.filter((g) => gages.has(g.cle));
    // Ce qui est choisi reste en vue, même replié.
    const montrees = v.gages.filter((g, i) => i < combien || gages.has(g.cle));
    const court = d ? voulue - d.valeur : 0;
    const refus = court > 0 ? `Il manque ${enPieces(court)} de garantie` : d?.raison;
    const prend = `${DABORD}, puis ta garantie : ${liste(choisies.map((g) => (g.genre === 'bete' ? g.nom : minuscule(g.nom))))}`;
    return [
      std.ligne({ titre: 'Tu reçois', boutons: [compteur({ cle: 'pret/somme', nom: 'Somme', valeur: voulue, min: 20, max, regler: (n) => { somme = n; o.peindre(); } })] }),
      ...(v.gages.length ? [
        std.ligne({ titre: 'Ta garantie', sous: 'Touche ce que tu mets en jeu', boutons: [std.quantite('Ta garantie', { a: d?.valeur ?? 0, faut: voulue })] }),
        std.cases('gages', montrees.map((g: VueGage) => ({ cle: `gage/${g.cle}`, gros: g.nom, petit: enPieces(g.valeur), prise: gages.has(g.cle), classe: 'gage-std', dit: `${g.nom}, ${enPieces(g.valeur)}`, faire: () => { if (!gages.delete(g.cle)) gages.add(g.cle); o.peindre(); } })), 'gages-r'),
        v.gages.length > combien ? h('div', 'suite-r', ((b) => { b.classList.add('large'); return b; })(std.bouton({ texte: 'Voir plus', cle: 'gages/plus', dit: 'Voir plus de garanties', clair: true, faire: () => { combien += PAGE; o.peindre(); } }))) : null,
        // Deux terres ont le même nom : on va voir laquelle.
        ...choisies.flatMap((g) => (g.ou ? [std.ligne({ titre: g.nom, sous: 'En garantie', boutons: [std.voir(`gage-voir/${g.cle}`, g.nom, g.ou)] })] : [])),
      ] : [o.vide('Tu n’as rien à mettre en garantie pour le moment.')]),
      choisies.some((g) => g.genre === 'terre') ? h('p', 'doux note-r', insecables('Tu ne pourras pas bâtir sur cette terre avant d’avoir rendu.')) : null,
      choisies.length ? h('p', 'manque-r note-r', ...dire({ court: `${prend}. ${v.marchandises ? PEUT : 'Et rien d’autre.'}`, entier: `${prend}. ${v.marchandises ? AUSSI : 'Et rien d’autre.'}` })) : null,
      std.ligne({ titre: `Tu rendras ${enPieces(d?.total ?? voulue)}`, mal: !!refus, sous: refus?.replace(/\.$/, '') ?? { court: 'Dans un an ; moins si tu rends plus tôt', entier: `Dans un an, dont ${enPieces(d?.interets ?? 0)} d’intérêts, un dixième. Moins si tu rends plus tôt.` },
        boutons: [acte(p.lettre ? 'Écrire' : 'Emprunter', 'pret/emprunter', p.lettre ? `Écrire pour ${enPieces(voulue)} : réponse en ${p.lettre} jours` : `Emprunter ${enPieces(voulue)}`, () => { if (o.agir((e) => emprunter(e, p.id, voulue, [...gages]))?.ok) { gages.clear(); if (std.plis.choisi('preteur') === p.id) std.plis.choisir('preteur', p.id); } }, { inactif: !d || !!d.raison })] }),
      h('p', 'doux note-r', insecables('Ce qui est en garantie reste chez toi : tu t’en sers, mais tu ne peux ni le vendre ni le démolir.')),
    ];
  }
  function emprunts(v: VuePrets): HTMLElement {
    const lignes = v.preteurs.flatMap((p) => {
      const la = !p.raison && std.plis.choisi('preteur') === p.id;
      const dit = insecables((p.raison ?? (p.lettre ? `Par lettre, réponse en ${p.lettre} jours` : 'Tout de suite')).replace(/\.$/, ''));
      const b = bouton('rangee-r preteur-r', () => { std.plis.choisir('preteur', p.id); o.peindre(); }, icone(p.id === 'marchand' ? 'commerce' : p.id === 'suzerain' ? 'royaume' : 'maison'), h('span', 'qui-r', h('b', '', p.nom), h('em', '', dit)), h('b', 'jusqua-r', p.reste === null ? 'selon ta garantie' : `jusqu’à ${o.nombre(p.reste)}`));
      b.dataset.cle = `preteur/${p.id}`;
      b.disabled = !!p.raison;
      b.setAttribute('aria-expanded', String(la));
      return [b, ...(la ? [h('div', 'dedans-std demande-r', ...demande(v, p))] : [])];
    });
    return h('section', '', h('h2', '', 'Emprunter'), h('div', 'cadre-r rangees-r', ...lignes));
  }
  /** Tes voisins : seulement ceux qui te doivent quelque chose. */
  const voisins = (v: VueVillageMarche): HTMLElement | null => std.section('Tes voisins', v.dettes.filter((x) => x.a === 'toi').flatMap((x) => {
    const q = std.demanderOui({ question: `Effacer la dette des ${x.nom} ?`, sous: `Ils ne te devront plus ${enPieces(x.du)}`, sansRetour: true, bouton: { texte: 'Effacer', cle: `effacer/${x.famille}`, dit: `Effacer la dette des ${x.nom} : ils ne te devront plus ${enPieces(x.du)}`, clair: true, inactif: !o.peutAgir, faire: () => { o.agir((e) => effacerDette(e, x.famille)); o.peindre(); } } });
    return [std.ligne({ dessin: iconeRoyaume('gens'), titre: `Les ${x.nom}`, sous: `Te doivent encore ${enPieces(x.du)}`, boutons: [q.bouton] }), ...q.question];
  }));

  const relire = (e: EtatJeu): unknown => { etat = e; vue = lirePrets(e); village = lireAuVillage(e); return [vue, village?.emprunt, village?.dettes]; };
  return {
    lire: relire,
    presse(e) { relire(e); return pressantes().length + (vue && village?.emprunt ? 1 : 0); },
    corps() {
      if (!vue) return o.vide('Personne ne prête encore ici.');
      const dettes = vue.prets.length ? h('section', 'dettes-r', h('h2', '', vue.prets.length > 1 ? 'Tes dettes' : 'Ta dette'), ...vue.prets.map(dette)) : null;
      const autres = village && voisins(village);
      return std.page('argent-r', std.aFaire(aFaire()), dettes ? std.colonnes([dettes], [emprunts(vue), autres]) : std.colonnes([emprunts(vue)], [autres]));
    },
    reculer: () => false,
    ouvrir() { gages.clear(); rend.clear(); somme = 100; combien = PAGE; },
  };
}
