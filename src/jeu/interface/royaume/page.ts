import type { Peintre } from '../../../catalogue/peintre';
import { listerRessources } from '../../../catalogue/ressources';
import type { IdRessource } from '../../../donnees/ressources';
import { nombre } from '../../../economie';
import { climatDe } from '../../../modele';
import type { Vec } from '../../../rendu/contrat';
import type { EtatJeu } from '../../contrat';
import { texteHeure, texteJour } from '../barre';
import { indiquerSuite } from '../defilement';
import { bouton, h, presser } from '../dom';
import { icone } from '../icones';
import { type Habitant, type LigneStock, type Manque, type NomJauge, type Ouvrage, type Rangement, type VueRoyaume, joursEnMots, lireRoyaume } from './donnees';
import { type NomIconeRoyaume, iconeRoyaume } from './icones';
import { imageRessource, portrait } from './images';

/** La page Royaume, plein écran. Elle montre et ne change rien ; elle commence par ce qui manque. */
export const ONGLETS_ROYAUME = ['Aujourd’hui', 'Réserves', 'Gens', 'Logements', 'Commerce'] as const;
export type OngletRoyaume = (typeof ONGLETS_ROYAUME)[number];

export interface PageRoyaume {
  element: HTMLElement;
  ouvrir(etat: EtatJeu, onglet?: OngletRoyaume): void;
  fermer(): void;
  /** Revient au premier onglet ; faux si on y était déjà : la page se ferme alors. */
  reculer(): boolean;
  /** À chaque image : rien si la page est fermée, sinon une lecture par seconde. */
  suivre(etat: EtatJeu, maintenant?: number): void;
}

const PAUSE = 1000;
const JAUGES: readonly [NomJauge, NomIconeRoyaume, string][] = [['repas', 'repas', 'Repas'], ['sommeil', 'sommeil', 'Sommeil'], ['chaleur', 'chaleur', 'Chaleur'], ['repos', 'repos', 'Repos']];

export function creerPageRoyaume(peintre: Peintre, o: { /** Le bouton Retour. */ ferme(): void; /** « Voir » : la page se referme et la carte va à cet endroit. */ montrer(ou: Vec): void; /** « Lire » : ouvrir cette lettre, par-dessus la page. */ lire(id: string): void }): PageRoyaume {
  const contenu = h('div', 'contenu');
  const date = h('span', 'date-royaume');
  const boutons = ONGLETS_ROYAUME.map((t) => bouton('', () => aller(t), t));
  const barre = h('nav', 'onglets', ...boutons);
  barre.setAttribute('aria-label', 'Rubriques du royaume');
  indiquerSuite(barre);
  const element = h('div', 'plein royaume', h('header', '', bouton('retour', () => o.ferme(), icone('retour'), h('span', '', 'Retour')), h('h1', '', 'Royaume'), date), barre, contenu);
  element.hidden = true;

  let onglet: OngletRoyaume = ONGLETS_ROYAUME[0];
  let vue: VueRoyaume | null = null;
  let montre = '';
  let prochain = 0;
  let toutes = false;
  /** Un doigt est posé : on ne remplace pas ce qu'il touche. */
  let appui = false;
  element.addEventListener('pointerdown', () => { appui = true; });
  for (const fin of ['pointerup', 'pointercancel', 'pointerleave'] as const) element.addEventListener(fin, () => { appui = false; });

  /** Où se trouve chaque chose en ce moment : les gens bougent, les boutons restent. */
  const lieux = new Map<string, Vec>();
  /** Les images déjà peintes servent d'une seconde à l'autre. */
  const images = new Map<string, HTMLCanvasElement>();
  const garder = (cle: string, faire: () => HTMLCanvasElement): HTMLCanvasElement => {
    let c = images.get(cle);
    if (!c) images.set(cle, (c = faire()));
    return c;
  };
  const dessinRes = (ou: string, id: IdRessource): HTMLCanvasElement => garder(`${ou}/${id}`, () => imageRessource(peintre, id));
  const dessinGens = (ou: string, p: Habitant): HTMLCanvasElement => garder(`${ou}/${p.id}`, () => portrait(peintre, p.id, p.nom, p.personne));

  const voir = (cle: string, quoi: string): HTMLElement => {
    const b = bouton('voir', () => {
      const ou = lieux.get(cle);
      if (!ou) return;
      o.ferme();
      o.montrer(ou);
    }, 'Voir');
    b.dataset.cle = cle;
    b.setAttribute('aria-label', `Voir sur la carte : ${quoi}`);
    return b;
  };
  const section = (titre: string, ...corps: (HTMLElement | null)[]): HTMLElement => h('section', '', h('h2', '', titre), ...corps);
  const cadre = (classe: string, lignes: HTMLElement[]): HTMLElement => h('div', `cadre-r ${classe}`, ...lignes);
  const vide = (texte: string): HTMLElement => h('p', 'vide-r', texte);
  const jauge = (part: number, classe = ''): HTMLElement => {
    const plein = h('i', '');
    plein.style.width = `${Math.round(Math.max(0, Math.min(1, part)) * 100)}%`;
    return h('span', `jauge-r ${classe}`, plein);
  };

  const boutonLire = (id: string, titre: string, lue: boolean): HTMLElement => {
    const b = bouton('voir', () => o.lire(id), lue ? 'Relire' : 'Lire');
    b.dataset.cle = `lettre/${id}`;
    b.setAttribute('aria-label', `${lue ? 'Relire' : 'Lire'} : ${titre}`);
    return b;
  };

  // ── Morceaux partagés
  /** L'annonce d'une lettre mène à la lettre. */
  const aSavoir = (m: Manque, v: VueRoyaume): HTMLElement => {
    const l = m.id === 'lettre' ? v.courrier.find((x) => !x.lue) : undefined;
    return l ? h('div', 'ligne-r info', iconeRoyaume('lettre'), h('p', '', m.phrase), boutonLire(l.id, l.titre, false)) : manque(m);
  };
  const manque = (m: Manque): HTMLElement =>
    h('div', `ligne-r ${m.niveau}`, m.ressource ? dessinRes('manque', m.ressource) : iconeRoyaume(m.niveau === 'info' ? 'savoir' : 'alerte'), h('p', '', m.phrase), m.ou ? voir(`manque/${m.id}`, m.phrase) : null);
  const ouvrage = (x: Ouvrage): HTMLElement =>
    h('div', 'ligne-r ouvrage', h('div', 'texte-r', h('p', '', h('b', '', x.nom), h('span', 'doux', x.detail)), x.avancement === undefined ? null : jauge(x.avancement),
      x.manque ? h('p', 'manque-r', x.manque) : null, x.raison ? h('p', 'doux', x.raison) : null), voir(`ouvrage/${x.id}`, x.nom));
  const ligneStock = (ou: string, l: LigneStock): HTMLElement => h('div', `stock-r${l.quantite ? '' : ' aucun'}`, dessinRes(ou, l.id), h('span', '', l.nom), h('b', '', l.quantite ? nombre(l.quantite) : '0'));
  const habitant = (p: Habitant): HTMLElement =>
    h('div', 'ligne-r', dessinGens('resume', p), h('p', '', h('b', '', p.nom), h('span', 'doux', p.phrase)), h('span', `etat-r ${p.va}`, p.etat));
  const logements = (v: VueRoyaume): HTMLElement =>
    v.logements.length ? cadre('', v.logements.map((l) => h('div', 'ligne-r ouvrage', icone('maison'), h('div', 'texte-r', h('p', '', h('b', '', l.nom), h('span', 'doux', l.detail)), l.avancement === undefined ? null : jauge(l.avancement)), voir(`logement/${l.id}`, l.nom)))) : vide(v.vit ? 'Aucune maison pour le moment. On dort dehors.' : 'Aucune maison pour le moment.');

  // ── Les rubriques
  const tuile = (valeur: string, texte: string, alerte = false): HTMLElement => h('div', '', h('b', alerte ? 'manque-r' : '', valeur), h('span', '', texte));
  function aujourdhui(v: VueRoyaume): HTMLElement {
    const n = v.habitants.length;
    const lues = v.courrier.filter((l) => l.lue);
    const base = (['bois', 'pierre', 'paille', 'planches'] as const).map((id) => v.reserves.find((l) => l.id === id) ?? { id, nom: { bois: 'Bois', pierre: 'Pierre', paille: 'Paille', planches: 'Planches' }[id], quantite: 0 });
    return h('div', '',
      h('div', v.vit ? 'resume-r' : 'resume-r trois', tuile(nombre(n), n > 1 ? 'habitants' : 'habitant'), v.vit ? tuile(nombre(v.couchages), `${v.couchages > 1 ? 'lits' : 'lit'} pour ${nombre(n)}`, v.couchages < n) : null,
        tuile(majuscule(joursEnMots(v.nourriture)), 'à manger', v.faim), tuile(nombre(v.pieces), v.pieces > 1 ? 'pièces' : 'pièce')),
      h('div', 'colonnes-r',
        h('div', '', section('Ce qui manque', v.manques.length ? cadre('alerte-r', v.manques.map(manque)) : cadre('', [h('div', 'ligne-r', iconeRoyaume('valide'), h('p', '', 'Rien ne manque pour le moment.'))])),
          v.aSavoir.length ? section('À savoir', cadre('', v.aSavoir.map((m) => aSavoir(m, v)))) : null, lues.length ? section('Lettres', cadre('', lues.map((l) => h('div', 'ligne-r', iconeRoyaume('lettre'), h('p', '', h('b', '', l.titre), h('span', 'doux', l.reste ? `${l.date}. Il reste ${nombre(l.reste)} m² à choisir.` : `${l.date}.`)), boutonLire(l.id, l.titre, true))))) : null),
        h('div', '', section('Travaux en cours', v.ouvrages.length ? cadre('', v.ouvrages.map(ouvrage)) : vide(v.vit ? 'Aucun chantier, aucun champ, rien de désigné.' : 'Aucun travail demandé. Choisis un arbre, un rocher ou un buisson sur la carte.')),
          section('Réserves', cadre('deux', base.map((l) => ligneStock('base', l))), bouton('lien-r', () => aller('Réserves'), 'Voir toutes les réserves'))),
        h('div', '', section('Habitants', cadre('', v.habitants.map(habitant))), section('Logements', logements(v)))));
  }
  function reserves(v: VueRoyaume): HTMLElement {
    const la = new Map(v.reserves.map((l) => [l.id, l]));
    const groupes = listerRessources().map((g) => ({ titre: g.titre, lignes: g.entrees.flatMap((r): LigneStock[] => (la.has(r.id) ? [la.get(r.id)!] : toutes ? [{ id: r.id, nom: r.nom, quantite: 0 }] : [])) })).filter((g) => g.lignes.length);
    const total = listerRessources().reduce((n, g) => n + g.entrees.length, 0);
    const bascule = bouton('lien-r', () => { toutes = !toutes; peindre(); }, toutes ? 'Voir seulement ce que j’ai' : `Voir les ${total} ressources`);
    bascule.dataset.cle = 'toutes';
    const rangement = (r: Rangement): HTMLElement =>
      h('div', 'ligne-r ouvrage', h('div', 'texte-r', h('p', '', h('b', '', r.nom), h('span', 'doux', r.capacite === undefined ? (r.contenu.length ? r.contenu.map((l) => `${l.nom} ${nombre(l.quantite)}`).join(', ') : 'Vide') : `${nombre(r.occupe)} sur ${nombre(r.capacite)}${r.contenu.length ? ` : ${r.contenu.map((l) => l.nom.toLowerCase()).join(', ')}` : ', vide'}`)),
        r.capacite ? jauge(r.occupe / r.capacite, r.occupe >= r.capacite ? 'plein-r' : '') : null), voir(`rangement/${r.id}`, r.nom));
    return h('div', '',
      h('div', 'resume-r trois', tuile(majuscule(joursEnMots(v.nourriture)), 'à manger', v.faim), tuile(nombre(v.reserves.length), v.reserves.length > 1 ? 'ressources' : 'ressource'), tuile(nombre(v.pieces), v.pieces > 1 ? 'pièces' : 'pièce')),
      h('div', 'colonnes-r deux-un',
        h('div', '', ...(groupes.length ? groupes.map((g) => section(g.titre, cadre('deux', g.lignes.map((l) => ligneStock('reserve', l))))) : [vide('Les réserves sont vides.')]), bascule),
        h('div', '', section('Où c’est rangé', v.rangements.length ? cadre('', v.rangements.map(rangement)) : vide('Aucune réserve.')))));
  }
  function gens(v: VueRoyaume): HTMLElement {
    const fiche = (p: Habitant): HTMLElement =>
      h('article', 'cadre-r personne-r', h('div', 'ligne-r', dessinGens('fiche', p), h('p', '', h('b', '', p.nom), h('span', 'doux', p.metier)), h('span', `etat-r ${p.va}`, p.etat)),
        h('p', 'fait-r', h('span', '', p.phrase), voir(`gens/${p.id}`, p.nom)),
        v.vit ? h('div', 'jauges-r', ...JAUGES.map(([id, ic, nom]) => mesure(iconeRoyaume(ic), nom, p.jauges[id])), mesure(null, 'Santé', p.sante), mesure(null, 'Entrain', p.entrain)) : null,
        p.ordres ? h('p', 'doux', `${nombre(p.ordres)} ordre${p.ordres > 1 ? 's' : ''} à suivre${p.attend ? ', pas encore entendu' : ''}.`) : null,
        p.consignes.length ? h('p', 'doux', `Chaque jour : ${p.consignes.join(' ; ')}.`) : null);
    const seul = v.habitants.length === 1;
    return h('div', '', h('div', 'fiches-r', ...v.habitants.map(fiche)),
      seul ? vide('Tu es seul pour le moment.') : null,
      v.passants.length ? section('De passage', cadre('', v.passants.map((p) => h('div', 'ligne-r', h('p', '', h('b', '', p.nom), h('span', 'doux', p.phrase)))))) : null);
  }
  const mesure = (ic: SVGElement | null, nom: string, part: number): HTMLElement => {
    const b = h('span', 'mesure-r', ic, h('span', '', nom), jauge(part, part < 0.25 ? 'mal' : part <= 0.5 ? 'gene' : ''));
    b.setAttribute('role', 'img');
    b.setAttribute('aria-label', `${nom} : ${Math.round(part * 100)} sur 100`);
    return b;
  };
  function corps(v: VueRoyaume): HTMLElement {
    switch (onglet) {
      case 'Aujourd’hui': return aujourdhui(v);
      case 'Réserves': return reserves(v);
      case 'Gens': return gens(v);
      case 'Logements': return h('div', '', h('div', 'resume-r deux', tuile(nombre(v.habitants.length), v.habitants.length > 1 ? 'habitants' : 'habitant'), tuile(nombre(v.couchages), v.couchages > 1 ? 'lits prêts' : 'lit prêt', v.vit && v.couchages < v.habitants.length)), h('div', 'une-r', logements(v)));
      case 'Commerce': return h('div', 'une-r', vide('Rien à vendre ni à acheter pour le moment. Le commerce viendra plus tard.'));
    }
  }

  function peindre(): void {
    if (!vue) return;
    // Celui qui tenait le clavier le garde, même si son bouton a été refait.
    const tenait = contenu.contains(document.activeElement) ? (document.activeElement as HTMLElement).dataset.cle : undefined;
    const haut = contenu.scrollTop;
    contenu.replaceChildren(corps(vue));
    contenu.scrollTop = haut;
    // Sa ligne a disparu : le clavier reste dans la page, sur l'onglet ouvert.
    if (tenait) ([...contenu.querySelectorAll<HTMLElement>('[data-cle]')].find((x) => x.dataset.cle === tenait) ?? boutons[ONGLETS_ROYAUME.indexOf(onglet)]!).focus({ preventScroll: true });
  }
  function aller(vers: OngletRoyaume): void {
    onglet = vers;
    boutons.forEach((b, i) => presser(b, ONGLETS_ROYAUME[i] === vers));
    const actif = boutons[ONGLETS_ROYAUME.indexOf(vers)]!;
    barre.scrollLeft = actif.offsetLeft - (barre.clientWidth - actif.offsetWidth) / 2;
    contenu.scrollTop = 0;
    peindre();
  }
  function lire(etat: EtatJeu): void {
    const c = climatDe(etat);
    // L'Atelier n'a pas de calendrier.
    date.hidden = !etat.carte;
    date.replaceChildren(h('span', '', texteJour(c)), h('span', '', texteHeure(Math.floor(etat.horloge.heure * 6) / 6)));
    vue = lireRoyaume(etat);
    lieux.clear();
    barre.hidden = !vue;
    if (!vue) return void contenu.replaceChildren(vide(etat.carte ? 'Rien à montrer pour le moment : les réserves et les travaux n’ont pas commencé.' : 'Le royaume commence sur la carte : dans l’Atelier, il n’y a ni gens ni réserves.'));
    for (const [sorte, liste] of [['manque', [...vue.manques, ...vue.aSavoir]], ['ouvrage', vue.ouvrages], ['logement', vue.logements], ['rangement', vue.rangements], ['gens', vue.habitants]] as const) {
      for (const x of liste) if (x.ou) lieux.set(`${sorte}/${x.id}`, x.ou);
    }
    const cle = JSON.stringify(vue, (nom, x: unknown) => (nom === 'ou' || nom === 'personne' ? undefined : x));
    if (cle === montre) return;
    montre = cle;
    peindre();
  }
  return {
    element,
    ouvrir(etat, vers = ONGLETS_ROYAUME[0]) {
      element.hidden = false;
      appui = false;
      montre = '';
      prochain = 0;
      vue = null;
      aller(vers);
      lire(etat);
    },
    fermer() {
      element.hidden = true;
      peintre.oublier(contenu);
      contenu.replaceChildren();
      images.clear();
    },
    reculer() {
      if (onglet === ONGLETS_ROYAUME[0]) return false;
      aller(ONGLETS_ROYAUME[0]);
      return true;
    },
    suivre(etat, maintenant = performance.now()) {
      if (element.hidden || appui || maintenant < prochain) return;
      prochain = maintenant + PAUSE;
      lire(etat);
    },
  };
}

const majuscule = (t: string): string => t.charAt(0).toUpperCase() + t.slice(1);
