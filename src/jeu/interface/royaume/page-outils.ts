import type { EtatJeu } from '../../contrat';
import { icone } from '../icones';
import { sansForgeron } from '../outillage';
import { ID_JOUEUR, type IdOutil, type IdQualite, NOM_QUALITE, OUTILS_VRAIS, QUALITES_OUTILS, type VueOutil, type VueOutils, type VuePeche, annulerCommandeOutil, commanderOutil, outils, peche, reparerOutil, taillerOutilDeBois } from '../lectures';
import { h } from '../dom';
import type { Outils, Rubrique } from './outils';
import { type CaseStandard, type TonJauge, tonDe } from './standard';

/** En dessous, l'outil est « À faire » : c'est aussi le moment où les gens le réparent d'eux-mêmes. */
const USE = 0.2;
type Famille = VueOutils['familles'][number];
const pluriel = (n: number): string => (n > 1 ? 's' : '');
const e = (o: IdOutil): string => (OUTILS_VRAIS[o].feminin ? 'e' : '');
const ton = (part: number): TonJauge => tonDe(part, USE, 0.4);
/** Les pareils ensemble : « 3 haches de fer ». Le plus usé d'abord. */
function parSorte(l: readonly VueOutil[]): VueOutil[][] {
  const m = new Map<string, VueOutil[]>();
  for (const o of l) m.set(`${o.qualite}/${o.reparations > 0}`, [...(m.get(`${o.qualite}/${o.reparations > 0}`) ?? []), o]);
  return [...m.values()].map((x) => x.sort((a, b) => a.etat - b.etat));
}

/** La page « Outils » : ce qui manque ou va casser, les autres en petites cases, les commandes du forgeron, la ligne à pêche. (`outils.ts` : ce que la page Royaume prête à toutes ses rubriques.) */
export function creerPageOutils(o: Outils, image: (ou: string, outil: IdOutil, qualite: IdQualite) => HTMLCanvasElement): Rubrique {
  const { std } = o;
  let vue: VueOutils | null = null;
  let eau: VuePeche | null = null;
  /** Ceux que l'on répare, ou que l'on va réparer. */
  let repares: ReadonlySet<string> = new Set();
  /** Un forgeron est chez toi : on lui commande du fer. */
  let forge = false;

  /** `suite` : deux lignes d'un même outil peuvent le proposer, la clé reste unique. */
  const tailler = (f: Famille, suite = ''): HTMLElement | null => (o.peutAgir ? std.bouton({ texte: f.taille.avancement === undefined ? 'Tailler' : 'Il le taille', cle: `outil/${f.outil}${suite}`, dit: f.taille.avancement === undefined ? `Tailler en bois : ${f.nom}${f.taille.raison ? `. ${f.taille.raison}` : ''}` : `${f.nom} : il ${e(f.outil) ? 'la' : 'le'} taille`,
    inactif: !f.taille.faisable || f.taille.avancement !== undefined, faire: () => void o.agir((x) => taillerOutilDeBois(x, f.outil), 'Il s’y met tout de suite.') }) : null);
  /** Un outil de métal qui ne se répare plus, et un forgeron : il en refait un de fer. */
  function commander(f: Famille, qualite: IdQualite): HTMLElement | null {
    if (!o.peutAgir) return null;
    const la = vue!.commandes.some((c) => c.outil === f.outil && c.qualite === 'fer');
    return std.bouton({ texte: la ? 'Commandé' : 'Commander', cle: `commander/${f.outil}/${qualite}`, dit: `${la ? 'Déjà commandé' : 'Commander en fer'} : ${f.nom}`, inactif: la, faire: () => void o.agir((x) => commanderOutil(x, { outil: f.outil, qualite: 'fer' }), 'C’est commandé à la forge.') });
  }
  /** « Il manque deux bûches » : pourquoi le bouton est gris. */
  const pourquoi = (f: Famille) => (f.taille.raison && f.taille.avancement === undefined ? { note: f.taille.raison.replace(/ pour une? .*$/, '').replace(/\.$/, '') } : {});
  const ouvrage = (f: Famille) => (f.taille.avancement === undefined ? {} : { jauge: [f.taille.avancement, 'fait'] as const });

  function use(f: Famille, l: readonly VueOutil[]): HTMLElement {
    const premier = l[0]!;
    const n = l.length;
    const fiche = OUTILS_VRAIS[f.outil];
    const titre = n > 1 ? `${n} ${fiche.les.replace(/^les /, '')} ${QUALITES_OUTILS[premier.qualite].de}` : premier.nom;
    const base = { dessin: image(premier.reparations ? 'reparer' : 'casse', f.outil, premier.qualite), titre, mal: true };
    const accord = `${e(f.outil)}${pluriel(n)}`;
    // Il a déjà été réparé autant de fois qu'il le supporte : on en taille un autre d'avance.
    const enFer = forge && premier.qualite !== 'bois';
    if (!premier.reparations) return std.ligne({ ...base, sous: { court: n > 1 ? 'Ne se réparent plus' : 'Ne se répare plus', entier: n > 1 ? 'Vont casser, ne se réparent plus.' : `${premier.phrase}.` }, ...(enFer ? {} : pourquoi(f)), jauge: [premier.etat, 'mal'], boutons: [enFer ? commander(f, premier.qualite) : tailler(f, `/${premier.qualite}`)] });
    const aFaire = l.find((x) => !repares.has(x.id));
    return std.ligne({ ...base, sous: { court: `Presque fini${accord}`, entier: `Presque fini${accord} : à réparer.` }, jauge: [premier.etat, 'mal'],
      boutons: [o.peutAgir ? std.bouton({ texte: aFaire ? 'Réparer' : 'Il le répare', cle: `reparer/${f.outil}/${premier.qualite}`, dit: aFaire ? `Réparer : ${aFaire.nom}` : `${premier.nom} : il ${e(f.outil) ? 'la' : 'le'} répare`, inactif: !aFaire, faire: () => void o.agir((x) => reparerOutil(x, aFaire!.id), `Ton personnage va ${e(f.outil) ? 'la' : 'le'} réparer.`) }) : null] });
  }
  const aFaire = (v: VueOutils): HTMLElement[] => v.familles.flatMap((f) => (f.outils.length ? parSorte(f.outils.filter((x) => x.etat < USE)).map((l) => use(f, l))
    : [std.ligne({ dessin: image('a-faire', f.outil, 'bois'), titre: f.nom, sous: { court: 'Il en manque : deux bûches et trois heures', entier: f.manque ?? 'Il en manque.' }, mal: true, ...pourquoi(f), ...ouvrage(f), boutons: [tailler(f)] })]));

  /** Le meilleur de chaque sorte ; la voix dit aussi les autres. */
  const cases = (v: VueOutils): CaseStandard[] => v.familles.flatMap((f): CaseStandard[] => {
    const l = f.outils.filter((x) => x.etat >= USE);
    const [x] = l;
    return x ? [{ cle: `case/${f.outil}`, dit: `${x.nom}. ${x.phrase}.${f.outils.length > 1 ? ` ${f.outils.length} en tout.` : ''}${l.length > 1 ? ` Aussi : ${l.slice(1).map((y) => y.nom).join(', ')}.` : ''} ${f.sert}`, dessin: image('case', f.outil, x.qualite), gros: f.nom, petit: `${NOM_QUALITE[x.qualite].toLowerCase()}${f.outils.length > 1 ? `, ${f.outils.length} en tout` : ''}`, jauge: [x.etat, ton(x.etat)], classe: 'outil-std' }] : [];
  });
  /** Pas encore commencée, une commande s'arrête : la même règle que dans la trousse. */
  const arreter = (c: VueOutils['commandes'][number]): HTMLElement | null => (o.peutAgir && c.avancement === 0 ? std.bouton({ texte: 'Arrêter', cle: `arreter/${c.id}`, dit: `Arrêter : ${c.nom}`, clair: true, faire: () => void o.agir((x) => annulerCommandeOutil(x, c.id), 'C’est arrêté.') }) : null);
  /** Ce que l'on taille déjà à cause d'une ligne « À faire » n'est pas dit deux fois. */
  function commandes(v: VueOutils): HTMLElement | null {
    const dites = new Set(v.familles.filter((f) => !f.outils.length || f.outils.some((x) => x.etat < USE && !x.reparations)).map((f) => f.outil));
    const l = v.commandes.filter((c) => c.qualite !== 'bois' || !dites.has(c.outil));
    return l.length ? h('div', 'cadre-r suite-r', ...l.map((c) => std.ligne({ dessin: image(`commande/${c.id}`, c.outil, c.qualite), titre: c.nom, ...(c.raison ? { note: c.raison } : { sous: `${Math.round(c.avancement * 100)} % fait` }), jauge: [c.avancement, 'fait'], boutons: [arreter(c)] }))) : null;
  }
  const laPeche = (p: VuePeche): HTMLElement | null => std.section('Pêche', [std.ligne({
    dessin: icone('poisson'), titre: 'Ligne à pêche', sous: p.raison ?? (p.ligne === undefined ? { court: 'Se fait seule, avec bois et osier', entier: 'Il la noue avant de partir, avec du bois et de l’osier.' } : `Usée à ${Math.round(p.ligne * 100)} %`),
    boutons: [p.berge ? std.voir('berge', 'la berge', p.berge.pied) : null],
  })]);

  function lire(etat: EtatJeu): unknown {
    [vue, eau] = [outils(etat), peche(etat)];
    const s = etat.simulation;
    forge = !sansForgeron(etat);
    repares = new Set([s?.outils?.entretien?.id, ...(s?.personnes ?? []).flatMap((p) => [p.activite.cle, ...(p.id === ID_JOUEUR ? p.ordres.map((x) => x.cle) : [])]).map((c) => (c?.startsWith('n:') ? c.slice(2) : undefined))].filter((x) => x !== undefined));
    return [vue, eau, [...repares], forge];
  }
  return {
    lire,
    presse(etat) {
      lire(etat);
      return vue ? aFaire(vue).length : 0;
    },
    corps() {
      if (!vue && !eau) return o.vide('Aucun outil à montrer pour le moment.');
      const urgent = vue ? aFaire(vue) : [];
      const bien = vue ? cases(vue) : [];
      return std.page('outils-r', std.aFaire(urgent), bien.length ? h('section', '', h('h2', '', urgent.length ? 'En bon état' : 'Tous en bon état'), std.cases('outils', bien)) : null, vue && commandes(vue), eau && laPeche(eau));
    },
    reculer: () => false,
    ouvrir() { /* Rien à refermer. */ },
  };
}
