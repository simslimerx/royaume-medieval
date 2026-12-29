import type { EtatJeu } from '../../contrat';
import { bouton, h, presser } from '../dom';
import { icone } from '../icones';
import { type IdPreteur, type VueGage, type VuePret, type VuePrets, type VueVillageMarche, devisPret, effacerDette, emprunter, lireAuVillage, lirePrets, prolongerPret, rendrePret, repondreEmprunt } from '../lectures';
import { insecables } from '../mode';
import { iconeRoyaume } from './icones';
import type { Outils, Rubrique } from './outils';

/** L'écran Prêts (maquettes b20) : ce que tu dois d'abord, puis un nouveau prêt. Rien ne part avant « Emprunter ». Les règles : `simulation/prets.ts`. */
const s = (n: number): string => (n > 1 ? 's' : '');
const DE_LUI: Readonly<Record<IdPreteur, string>> = { marchand: 'le marchand', suzerain: 'le seigneur', banquier: 'le banquier' };
/** Ce qu'il prend de plus si la garantie ne suffit pas : à lire avant d'emprunter. */
const AUSSI = 'Si elle ne suffit pas, il prendra aussi des marchandises : jamais tes vivres, tes outils ni ton bois, ni ce que garde un coffre.';
const liste = (l: readonly string[]): string => (l.length > 1 ? `${l.slice(0, -1).join(', ')} et ${l.at(-1)}` : (l[0] ?? ''));
const ICONES = { meuble: 'meubler', bete: 'charrette', maison: 'maison', terre: 'terrain' } as const;
/** Tant de garanties à la fois : le reste vient en touchant « Voir plus ». */
const PAGE = 6;

export function creerPrets(o: Outils): Rubrique {
  let vue: VuePrets | null = null;
  let village: VueVillageMarche | null = null;
  let etat: EtatJeu | null = null;
  let qui: IdPreteur | null = null;
  let somme = 100;
  let gages = new Set<string>();
  let combien = PAGE;
  const rend = new Map<string, number>();
  const enPieces = (n: number): string => `${o.nombre(Math.round(n))} pièce${s(Math.round(n))}`;
  const acte = (cle: string, texte: string, classe: string, faire: () => void, oui = true): HTMLButtonElement => { const b = bouton(classe, () => { faire(); o.peindre(); }, texte); b.dataset.cle = cle; b.disabled = !oui; return b; };
  const ligne = (ic: Element, texte: string, valeur: string, classe = ''): HTMLElement => h('div', 'ligne-r', ic, h('p', '', texte), h('b', classe, valeur));

  function dette(p: VuePret): HTMLElement {
    if (p.attend) return o.cadre('avis-r', [h('div', 'ligne-r', icone('heure'), h('p', '', h('b', '', `${p.nom} : ${enPieces(p.prete)}`), h('span', 'doux', insecables(`Ta lettre est en route. Réponse dans ${p.attend} jour${s(p.attend)}. En garantie : ${liste(p.gages)}.`))))]);
    const peut = Math.min(p.du, vue!.pieces);
    const n = Math.min(rend.get(p.id) ?? peut, peut);
    const pres = p.jours <= 12;
    return o.cadre('avis-r', [
      h('div', 'ligne-r', iconeRoyaume(pres ? 'alerte' : 'savoir'), h('p', '', h('b', '', `${p.nom} : ${enPieces(p.du)}`), h('span', pres && p.manque ? 'manque-r' : 'doux', p.jours ? `À rendre dans ${p.jours} jour${s(p.jours)}` : 'À rendre aujourd’hui'))),
      ...(p.manque ? [ligne(iconeRoyaume('coffre'), 'Il te manque', o.nombre(p.manque), pres ? 'manque-r' : '')] : []),
      ...(o.peutAgir && peut >= 1 ? [h('div', 'ligne-r', icone('commerce'), h('p', '', n < p.du ? 'Rendre une partie' : 'Tout rendre'), o.compteur({ cle: `rendre/${p.id}`, nom: 'Combien rendre', valeur: n, min: 1, max: peut, regler: (k) => { rend.set(p.id, k); o.peindre(); } }))] : []),
      h('p', 'doux note-r', insecables(`Si tu ne rends pas à temps, il prendra ta garantie : ${liste(p.gages)}. ${p.marchandises ? `${AUSSI} Et il` : 'Rien d’autre, mais il'} ne te prêtera plus pendant un an.`)),
      h('div', 'actions-r', ...(p.delai !== undefined ? [acte(`delai/${p.id}`, `12 jours de plus, +${o.nombre(p.delai)}`, 'plat-r', () => void o.agir((e) => prolongerPret(e, p.id)), o.peutAgir)] : []),
        ...(n >= 1 ? [acte(`rendre/${p.id}`, `Rendre ${enPieces(n)}`, 'principal', () => { if (o.agir((e) => rendrePret(e, p.id, n))?.ok) rend.delete(p.id); }, o.peutAgir)] : [])),
    ]);
  }
  function nouveau(v: VuePrets): HTMLElement {
    const choix = v.preteurs.map((p) => {
      const b = bouton('ligne-r choix-pret', () => { qui = p.id; o.peindre(); }, icone(p.id === 'marchand' ? 'commerce' : p.id === 'suzerain' ? 'royaume' : 'maison'),
        h('p', '', h('b', '', p.nom), h('span', p.raison ? 'manque-r' : 'doux', insecables(p.raison ?? (p.lettre ? `Par lettre : réponse en ${p.lettre} jours` : 'Tout de suite')))), h('b', '', p.reste === null ? 'selon ta garantie' : `jusqu’à ${o.nombre(p.reste)}`));
      b.dataset.cle = `preteur/${p.id}`;
      b.disabled = !!p.raison;
      presser(b, qui === p.id);
      return b;
    });
    const p = v.preteurs.find((x) => x.id === qui && !x.raison);
    if (!p) return h('div', '', o.section('Nouveau prêt', o.cadre('', choix)), v.preteurs.some((x) => !x.raison) ? h('p', 'doux note-r', 'Choisis à qui tu demandes.') : null);
    gages = new Set([...gages].filter((c) => v.gages.some((g) => g.cle === c)));
    const d = devisPret(etat!, p.id, somme, [...gages]);
    // Ce qui est choisi reste en vue, même replié.
    const montrees = v.gages.filter((g, i) => i < combien || gages.has(g.cle));
    const garantie = (g: VueGage): HTMLElement => {
      const b = bouton('ligne-r choix-pret', () => { if (!gages.delete(g.cle)) gages.add(g.cle); o.peindre(); }, icone(ICONES[g.genre]), h('p', '', h('b', '', g.nom)), h('b', '', o.nombre(g.valeur)));
      b.dataset.cle = `gage/${g.cle}`;
      presser(b, gages.has(g.cle));
      return h('div', 'gage-r', b, g.ou && gages.has(g.cle) ? o.voir(`gage/${g.cle}`, g.nom, g.ou) : null);
    };
    const max = Math.max(20, Math.min(p.reste ?? Infinity, Math.max(20, v.gages.reduce((n, g) => n + g.valeur, 0))));
    const pris = v.gages.filter((g) => gages.has(g.cle)).map((g) => g.nom.toLowerCase());
    return h('div', '', o.section('Nouveau prêt', o.cadre('', choix)),
      o.section('Combien ?', o.cadre('', [
        h('div', 'ligne-r', icone('commerce'), h('p', '', 'Tu reçois'), o.compteur({ cle: 'pret/somme', nom: 'Somme', valeur: Math.min(somme, max), min: 20, max, regler: (n) => { somme = n; o.peindre(); } })),
        ligne(iconeRoyaume('savoir'), 'Intérêts d’un an, un dixième', o.nombre(d?.interets ?? 0)), ligne(icone('heure'), 'Tu rendras dans un an', enPieces(d?.total ?? somme)),
      ])),
      o.section('Ta garantie', v.gages.length ? o.cadre('', montrees.map(garantie)) : o.vide('Tu n’as rien à mettre en garantie pour le moment.')),
      v.gages.length > combien ? h('div', 'actions-r', acte('gages/plus', 'Voir plus', 'plat-r', () => { combien += PAGE; })) : null,
      pris.length ? h('p', 'manque-r note-r', insecables(`Si tu ne rends pas, ${DE_LUI[p.id]} prendra ta garantie : ${liste(pris)}. ${v.marchandises ? AUSSI : 'Et rien d’autre.'}`)) : null,
      d?.raison ? h('p', 'doux note-r', insecables(d.raison)) : null,
      h('div', 'actions-r', acte('pret/emprunter', p.lettre ? `Écrire pour ${enPieces(somme)}` : `Emprunter ${enPieces(somme)}`, 'principal', () => { if (o.agir((e) => emprunter(e, p.id, somme, [...gages]))?.ok) { gages.clear(); qui = null; } }, o.peutAgir && !d?.raison)),
      h('p', 'doux note-r', insecables('Rendre plus tôt coûte moins. Ce qui est en garantie reste chez toi : tu t’en sers, mais tu ne peux ni le vendre ni le démolir.')));
  }
  function leurs(v: VueVillageMarche): HTMLElement | null {
    const e = v.emprunt;
    if (!e && !v.dettes.length) return null;
    return o.section('Les familles', e ? o.cadre('avis-r', [h('div', 'ligne-r', iconeRoyaume('gens'), h('p', '', insecables(`Les ${e.nom} n’ont presque plus rien. Ils voudraient t’emprunter ${enPieces(e.somme)}.`))), h('div', 'actions-r', acte('emprunt/non', 'Refuser', 'plat-r', () => void o.agir((x) => repondreEmprunt(x, false)), o.peutAgir), acte('emprunt/oui', `Prêter ${enPieces(e.somme)}`, 'principal', () => void o.agir((x) => repondreEmprunt(x, true)), o.peutAgir))]) : null,
      v.dettes.length ? o.cadre('', v.dettes.map((x) => h('div', 'ligne-r', iconeRoyaume('gens'), h('p', '', h('b', '', `Les ${x.nom}`), h('span', 'doux', x.a === 'toi' ? `Te doivent encore ${enPieces(x.du)}` : `Doivent ${enPieces(x.du)} au marchand`)), x.a === 'toi' ? acte(`effacer/${x.famille}`, 'Effacer', 'plat-r', () => void o.agir((e2) => effacerDette(e2, x.famille)), o.peutAgir) : null))) : null);
  }
  return {
    lire(e) { etat = e; vue = lirePrets(e); village = lireAuVillage(e); return [vue, village?.emprunt, village?.dettes]; },
    corps() {
      if (!vue) return o.vide('Personne ne prête encore ici.');
      return h('div', 'une-r', vue.prets.length ? o.section(vue.prets.length > 1 ? 'Tes dettes' : 'Ta dette', ...vue.prets.map(dette)) : null, village && leurs(village), nouveau(vue));
    },
    reculer: () => false,
    ouvrir() { qui = null; gages.clear(); rend.clear(); somme = 100; combien = PAGE; },
  };
}
