import { type IdPorte, PORTABLES, type Place, type VuePlace, type VuePlaces, enlever, mettreSurLui } from '../lectures';
import { h } from '../dom';
import { icone } from '../icones';
import { insecables } from '../mode';
import { dansLOrdre, nomCourt } from './donnees-habits';
import { iconeRoyaume } from './icones';
import type { Outils } from './outils';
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
}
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
  return (v, q) => {
    const ouverte = std.plis.choisi(q.groupe);
    const grille = std.cases(q.groupe, v.places.map((p) => {
      const trop = !!q.mal && p.place === 'habit';
      const n = p.offres.length;
      const court = p.porte && nomCourt(p.porte.objet);
      const sous = court ? (p.place === 'habit' || p.place === 'manteau' ? court.nom : petit(court.nom)) : n ? `${n} à mettre` : gagesDe(p, q).length ? 'en gage' : 'rien';
      return {
        cle: `place/${v.id}/${p.place}`, gros: p.nom, petit: sous, dessin: p.porte ? o.dessinRes(`place/${v.id}`, p.porte.objet) : iconeRoyaume(OMBRES[p.place]), mal: trop,
        classe: p.porte ? '' : `vide-porte${n ? ' appel-porte' : ''}`, dit: `${p.nom} : ${p.porte ? petit(p.porte.nom) : sous}${trop ? ', trop simple' : ''}. Choisir`, ouverte: p.place === ouverte,
        faire() { std.plis.choisir(q.groupe, p.place); o.peindre(); },
      };
    }), q.toi ? 'places-porte' : 'places-porte fiche-porte');
    const p = v.places.find((x) => x.place === ouverte);
    // Après les six, jamais entre elles : aucune ne bouge quand on en touche une.
    if (p) grille.append(h('div', 'cadre-r detail-std detail-porte', choix(v, p, q)));
    return grille;
  };
}
const OMBRES = { tete: 'place_tete', cou: 'place_cou', habit: 'place_habit', manteau: 'place_manteau', poignet: 'place_poignet', doigt: 'place_doigt' } as const satisfies Record<Place, string>;
