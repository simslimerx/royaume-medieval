import { type IdPorte, type LumiereVue, PORTABLES, type Place, type VueLumiere, type VuePlace, type VuePlaces, enlever, equiperLumiere, mettreSurLui, oterLumiere, prendrePosee, reglerLumiere } from '../lectures';
import { bouton, h, presser } from '../dom';
import { icone } from '../icones';
import { insecables } from '../mode';
import { dansLOrdre, nomCourt } from './donnees-habits';
import { iconeRoyaume } from './icones';
import type { Outils } from './outils';
import { type CaseStandard, tonDe } from './standard';
import { nombre } from '../../../economie';
import { nomDePage } from './rubriques';

/** Les six places de quelqu'un, et le choix sous elles : la page Équipement pour le personnage, la fiche de chacun dans Mes gens. On ne met que ce que l'on a ; rien ne se fabrique ici. Styles : `equipement.css`. */
export interface QuiHabiller {
  /** Le nom du groupe de plis : une seule place ouverte à la fois. */
  groupe: string;
  /** « Tu le portes », ou « Porté ». */
  toi: boolean;
  /** L'habit est trop simple : sa case est rouge. */
  mal?: boolean;
  /** Les bijoux mis en gage : montrés à leur place avec un cadenas, sans pouvoir se mettre. */
  gages: readonly IdPorte[];
  /** Sa place « Lumière », la septième. Null : elle n'existe pas encore dans ce pays. */
  lumiere?: VueLumiere | null;
}
/** « une nuit », « 4 nuits ». */
const nuits = (n: number): string => (n < 1 ? 'une demi-nuit' : n === 1 ? 'une nuit' : `${n} nuits`);
const metres = (n: number): string => n.toLocaleString('fr-FR');
/** « vide », ou ce qu'elle éclaire et combien de temps, pleine. */
const direLumiere = (x: LumiereVue): string => (x.part <= 0 ? 'Vide : il lui faut une bougie, ou un peu de paille pour une torche' : `Elle éclaire à ${metres(x.portee)} mètres et dure ${nuits(x.nuits)}${x.part < 0.995 ? `. Il en reste ${Math.round(x.part * 100)} %` : ''}`);
const gagesDe = (p: VuePlace, q: QuiHabiller): IdPorte[] => q.gages.filter((r) => PORTABLES[r].place === p.place);
const petit = (t: string): string => t.charAt(0).toLowerCase() + t.slice(1);
const e = (o: IdPorte): string => (o === 'bijoux_couronne' ? 'e' : '');
/** « Mis », « rangé », « 2 rangés ». */
const mis = (o: IdPorte): string => `mis${e(o)}`;
const range = (o: IdPorte, n: number): string => (n > 1 ? `${n} rangé${e(o)}s` : `rangé${e(o)}`);

export function creerHabiller(o: Outils): (v: VuePlaces, q: QuiHabiller) => HTMLElement {
  const { std } = o;
  function choix(v: VuePlaces, p: VuePlace, q: QuiHabiller): HTMLElement {
    const l = [...(p.porte ? [{ ...p.porte, la: 0 }] : []), ...p.offres].sort((a, b) => dansLOrdre(a.objet, b.objet));
    const gages = gagesDe(p, q).sort(dansLOrdre);
    if (!l.length && !gages.length) return h('p', '', 'Rien en réserve.');
    const dit = !l.length ? 'Rien d’autre en réserve.' : !p.porte ? 'Touche pour mettre.' : p.offres.length ? 'Touche pour changer, ou pour enlever.' : 'Rien d’autre. Touche pour enlever.';
    const cases = std.cases(`${q.groupe}/choix`, [...l.map((x) => {
      const la = x.objet === p.porte?.objet;
      const { nom, matiere } = nomCourt(x.objet);
      return {
        cle: `mettre/${v.id}/${x.objet}`, gros: nom, petit: `${matiere ? `${matiere}, ` : ''}${la ? mis(x.objet) : range(x.objet, x.la)}`, dessin: o.dessinRes(`choix/${v.id}`, x.objet), prise: la, ...(la && { coin: h('i', 'coche-porte', icone('valider')) }),
        dit: `${x.nom}. ${la ? `${q.toi ? 'Tu le portes' : 'Porté'}. Enlever` : `${x.la} en réserve. Mettre`}`,
        ...(o.peutAgir && { faire: () => void o.agirSurPlace((s) => (la ? enlever(s, v.id, p.place) : mettreSurLui(s, v.id, x.objet))) }),
      };
    }), ...gages.map((r) => {
      const { nom, matiere } = nomCourt(r);
      const un = PORTABLES[r].un;
      return { cle: `gage/${v.id}/${r}`, gros: nom, petit: `${matiere ? `${matiere}, ` : ''}en gage`, dessin: o.dessinRes(`gage/${v.id}`, r), pale: true, coin: h('i', 'coche-porte cadenas-porte', icone('barrer')), dit: `${un.charAt(0).toUpperCase()}${un.slice(1)}. En gage : on ne peut pas le porter avant d’avoir remboursé` };
    })], 'choix-porte');
    return h('div', '', h('p', '', insecables(dit)), cases, gages.length ? std.ligne({ dessin: icone('barrer'), titre: 'En gage chez le prêteur', sous: 'Rembourse pour le porter', boutons: [std.bouton({ texte: 'Voir', cle: `gage/${v.id}/voir`, dit: `Voir le prêt, dans ${nomDePage('Prêts')}`, clair: true, faire: () => o.aller('Prêts') })] }) : null);
  }
  const dessinLumiere = (ou: string, x: LumiereVue): Element => o.dessinMeuble(ou, x) ?? iconeRoyaume('place_lumiere');
  /** Dehors la nuit aussi, ou en bas seulement : un réglage par personne. */
  const quand = (l: VueLumiere): HTMLElement => {
    const s = h('div', 'segments choix-r', ...([[false, 'La nuit et au sous\u2011sol'], [true, 'Au sous\u2011sol seulement']] as const).map(([enBas, texte]) => {
      const b = bouton('', () => void o.agirSurPlace((e) => reglerLumiere(e, l.id, enBas)), texte);
      b.dataset['cle'] = `quand/${l.id}/${enBas ? 'bas' : 'nuit'}`;
      presser(b, l.enBas === enBas);
      return b;
    }));
    s.setAttribute('role', 'group'); s.setAttribute('aria-label', 'Quand l’allumer');
    return s;
  };
  /** Une lanterne ou une torche, mise ou en réserve. */
  const caseLumiere = (l: VueLumiere, q: QuiHabiller, x: LumiereVue, rangees: number): CaseStandard => {
    const la = !rangees;
    return {
      cle: `allumer/${l.id}/${x.id}`, gros: x.nom, petit: la ? (x.part <= 0 ? 'mise, vide' : 'mise') : x.part <= 0 ? 'vide' : rangees > 1 ? `${rangees} rangées` : `${metres(x.portee)}\u00a0m`, dessin: dessinLumiere(`lumiere/${l.id}/${x.id}`, x), prise: la, jauge: [x.part, tonDe(x.part, 0.2, 0.4)],
      ...(la && { coin: h('i', 'coche-porte', icone('valider')) }), dit: `${x.nom}. ${direLumiere(x)}. ${la ? `${q.toi ? 'Tu la portes' : 'Portée'}. Enlever` : `${rangees} en réserve. Mettre`}`,
      ...(o.peutAgir && { faire: () => void o.agirSurPlace((s) => (la ? oterLumiere(s, l.id) : equiperLumiere(s, l.id, x.id))) }),
    };
  };
  /** Ce que l'on met à sa place « Lumière » : une lanterne ou une torche de la réserve de meubles ; et les bougies, sur lui et en réserve. */
  function choixLumiere(l: VueLumiere, q: QuiHabiller): HTMLElement {
    if (!l.porte && !l.offres.length && !l.posees.length) return h('p', '', insecables('Fabrique une lanterne dans Construire, puis prends-la ici. Sans lumière, on va lentement au sous-sol.'));
    const { surLui, bougies: { n, ou }, paille } = l;
    const sur = `Sur ${q.toi ? 'toi' : l.elle ? 'elle' : 'lui'}`;
    const mise = l.porte ? [
      std.cases(`${q.groupe}/mise`, [caseLumiere(l, q, l.porte, 0), ...(surLui ? [{
        cle: `sur/${l.id}`, gros: `${surLui.n} sur ${surLui.plein}`, petit: sur, dessin: o.dessinRes(`sur/${l.id}`, 'bougies'), mal: !surLui.n && !n,
        dit: `${sur} : ${surLui.n} bougies sur ${surLui.plein}. ${q.toi ? 'Tu retournes' : l.elle ? 'Elle retourne' : 'Il retourne'} en chercher quand il n’en reste qu’une`,
      }] : [])], 'choix-porte'),
      ...(o.peutAgir ? [h('p', '', insecables('Quand l’allumer ?')), quand(l)] : []),
    ] : [h('p', '', insecables('Touche pour mettre : elle s’allume toute seule, dehors la nuit et au sous-sol.'))];
    const reserve = std.cases(`${q.groupe}/choix`, [...l.offres.map((x) => caseLumiere(l, q, x, x.la)), {
      cle: `bougies/${l.id}`, gros: nombre(n), petit: 'Bougies', classe: 'compte-porte', dessin: o.dessinRes(`bougies/${l.id}`, 'bougies'), mal: !n, dit: `Bougies en réserve : ${n}. Voir où`,
      detail: () => [
        ...ou.map((x) => std.ligne({ titre: x.nom.charAt(0).toUpperCase() + x.nom.slice(1), sous: `${nombre(x.n)} bougie${x.n > 1 ? 's' : ''}` })),
        h('p', '', insecables(`${n ? '' : 'Plus de bougies. '}Le marchand en vend. Un moule à chandelles en fait aussi.`)),
      ],
    }, ...(paille === undefined ? [] : [{ cle: `paille/${l.id}`, gros: nombre(paille), petit: 'Paille', classe: 'compte-porte', dessin: o.dessinRes(`paille/${l.id}`, 'paille'), mal: !paille, dit: `Paille en réserve : ${paille}. Une torche en brûle` }])], 'choix-porte');
    return h('div', '', ...mise, h('h4', 'titre-porte', 'En réserve'), reserve, ...(l.posees.length ? [h('p', '', insecables('Posées chez toi. Touche pour en prendre une : elle n’éclairera plus sa pièce.')), std.cases(`${q.groupe}/posees`, l.posees.map((x) => ({
      cle: `prendre/${l.id}/${x.id}`, gros: x.nom, petit: x.part <= 0 ? 'posée, vide' : `posée, ${metres(x.portee)}\u00a0m`, dessin: dessinLumiere(`posee/${l.id}/${x.id}`, x), jauge: [x.part, tonDe(x.part, 0.2, 0.4)] as const,
      dit: `${x.nom} posée chez toi. ${direLumiere(x)}. La prendre et ${q.toi ? 'te' : 'lui'} la mettre`,
      ...(o.peutAgir && { faire: () => void o.agirSurPlace((s) => prendrePosee(s, l.id, x.id)) }),
    })), 'choix-porte')] : []));
  }
  return (v, q) => {
    const ouverte = std.plis.choisi(q.groupe);
    const { lumiere } = q;
    const septieme = lumiere ? [{
      cle: `place/${v.id}/lumiere`, gros: 'Lumière', petit: lumiere.porte ? (lumiere.porte.part <= 0 ? 'vide' : petit(lumiere.porte.nom)) : lumiere.offres.length ? `${lumiere.offres.reduce((n, x) => n + x.la, 0)} à mettre` : 'rien',
      dessin: lumiere.porte ? dessinLumiere(`place/${v.id}`, lumiere.porte) : iconeRoyaume('place_lumiere'), classe: lumiere.porte ? '' : `vide-porte${lumiere.offres.length ? ' appel-porte' : ''}`,
      dit: `Lumière : ${lumiere.porte ? `${petit(lumiere.porte.nom)}. ${direLumiere(lumiere.porte)}` : lumiere.offres.length ? 'rien. Il y en a en réserve' : 'rien'}. Choisir`, ouverte: ouverte === 'lumiere',
      faire() { std.plis.choisir(q.groupe, 'lumiere'); o.peindre(); },
    }] : [];
    const grille = std.cases(q.groupe, [...v.places.map((p) => {
      const trop = !!q.mal && p.place === 'habit';
      const n = p.offres.length;
      const court = p.porte && nomCourt(p.porte.objet);
      const sous = court ? (p.place === 'habit' || p.place === 'manteau' ? court.nom : petit(court.nom)) : n ? `${n} à mettre` : gagesDe(p, q).length ? 'en gage' : 'rien';
      return {
        cle: `place/${v.id}/${p.place}`, gros: p.nom, petit: sous, dessin: p.porte ? o.dessinRes(`place/${v.id}`, p.porte.objet) : iconeRoyaume(OMBRES[p.place]), mal: trop,
        classe: p.porte ? '' : `vide-porte${n ? ' appel-porte' : ''}`, dit: `${p.nom} : ${p.porte ? petit(p.porte.nom) : sous}${trop ? ', trop simple' : ''}. Choisir`, ouverte: p.place === ouverte,
        faire() { std.plis.choisir(q.groupe, p.place); o.peindre(); },
      };
    }), ...septieme], q.toi ? 'places-porte' : 'places-porte fiche-porte');
    const p = v.places.find((x) => x.place === ouverte);
    if (lumiere && ouverte === 'lumiere') grille.append(h('div', 'cadre-r detail-std detail-porte', choixLumiere(lumiere, q)));
    // Après elles toutes, jamais au milieu : aucune ne bouge quand on en touche une.
    if (p) grille.append(h('div', 'cadre-r detail-std detail-porte', choix(v, p, q)));
    return grille;
  };
}
const OMBRES = { tete: 'place_tete', cou: 'place_cou', habit: 'place_habit', manteau: 'place_manteau', poignet: 'place_poignet', doigt: 'place_doigt' } as const satisfies Record<Place, string>;
