import { dessinerFile } from '../carteFile';
import type { Peintre } from '../../../catalogue/peintre';
import { listerRessources } from '../../../catalogue/ressources';
import { type IdRessource, RESSOURCES } from '../../../donnees/ressources';
import { nombre } from '../../../economie';
import { climatDe } from '../../../modele';
import type { Vec } from '../../../rendu/contrat';
import type { EtatJeu } from '../../contrat';
import { texteHeure, texteJour } from '../barre';
import { indiquerSuite } from '../defilement';
import { bouton, h, presser } from '../dom';
import { type NomIcone, icone } from '../icones';
import { type Habitant, type LigneStock, type Manque, type NomJauge, type Ouvrage, type Rangement, type VueRoyaume, joursEnMots, lireRoyaume } from './donnees';
import { type SourceCommerce, creerCommerce } from './commerce';
import { ARRIVEE } from './lettre';
import { creerGens } from './gens';
import { type NomIconeRoyaume, iconeRoyaume } from './icones';
import { MARCHAND_DESSINE, imageDe, imageRessource, portrait } from './images';
import type { Commande, Outils, Rubrique, SujetGens, Zoner } from './outils';
import { type ResultatTache, ID_JOUEUR, ordonner, tableRangement, taillerOutilDeBois } from '../lectures';

/** La page Royaume, plein écran. Elle montre et ne change rien ; elle commence par ce qui manque. */
export type OngletRoyaume = 'Aujourd’hui' | 'Réserves' | 'Gens' | 'Logements' | 'Commerce';
export const ONGLETS_ROYAUME: readonly OngletRoyaume[] = ['Aujourd’hui', 'Réserves', 'Gens', 'Logements', 'Commerce'];

export interface PageRoyaume {
  element: HTMLElement;
  ouvrir(etat: EtatJeu, onglet?: OngletRoyaume, sujet?: SujetGens): void;
  fermer(): void;
  /** Revient au premier onglet ; faux si on y était déjà : la page se ferme alors. */
  reculer(): boolean;
  /** À chaque image : rien si la page est fermée, sinon une lecture par seconde. */
  suivre(etat: EtatJeu, maintenant?: number): void;
}

const ICONES: Readonly<Record<OngletRoyaume, NomIcone>> = { 'Aujourd’hui': 'soleil', Réserves: 'reserve', Gens: 'moi', Logements: 'maison', Commerce: 'commerce' };
const PAUSE = 1000;
const JAUGES: readonly [NomJauge, NomIconeRoyaume, string][] = [['repas', 'repas', 'Repas'], ['sommeil', 'sommeil', 'Sommeil'], ['chaleur', 'chaleur', 'Chaleur'], ['repos', 'repos', 'Repos']];

export function creerPageRoyaume(peintre: Peintre, o: { /** Le bouton Retour. */ ferme(): void; /** « Voir » : la page se referme et la carte va à cet endroit. */ montrer(ou: Vec): void; /** « Lire » : ouvrir cette lettre, par-dessus la page. */ lire(id: string): void; /** Applique une commande de la simulation et rend sa réponse. Absent : la page ne fait que montrer. */ agir?(commande: Commande): ResultatTache; /** Choisir un coin sur la carte, puis revenir ici. */ zoner?: Zoner; /** Absent tant que la simulation n'a pas de marchand. */ commerce?: SourceCommerce }): PageRoyaume {
  const contenu = h('div', 'contenu');
  /** La réponse à la dernière commande. */
  const reponse = h('p', 'reponse-r');
  reponse.setAttribute('role', 'status');
  reponse.hidden = true;
  let effacer = 0;
  const date = h('span', 'date-royaume');
  const boutons = ONGLETS_ROYAUME.map((t) => bouton('bi', () => aller(t), icone(ICONES[t]), h('span', '', t)));
  const barre = h('nav', 'onglets', ...boutons);
  barre.setAttribute('aria-label', 'Rubriques du royaume');
  indiquerSuite(barre);
  const element = h('div', 'plein royaume', h('header', '', bouton('retour', () => o.ferme(), icone('retour'), h('span', '', 'Retour')), h('h1', '', 'Royaume'), date), barre, reponse, contenu);
  element.hidden = true;

  let onglet: OngletRoyaume = ONGLETS_ROYAUME[0]!;
  let vue: VueRoyaume | null = null;
  let montre = '';
  let prochain = 0;
  let toutes = false;
  /** La ligne dépliée dans « Toi ». */
  let fileChoisie: string | null = null;
  /** Un doigt est posé : on ne remplace pas ce qu'il touche. */
  let appui = false;
  element.addEventListener('pointerdown', () => { appui = true; });
  for (const fin of ['pointerup', 'pointercancel', 'pointerleave'] as const) element.addEventListener(fin, () => { appui = false; });

  glisserDeCote(contenu, (sens) => {
    const vers = ONGLETS_ROYAUME[ONGLETS_ROYAUME.indexOf(onglet) + sens];
    if (vers && !barre.hidden) aller(vers);
  });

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
  const ligneStock = (ou: string, l: LigneStock): HTMLElement => h('div', `stock-r${l.quantite ? '' : ' aucun'}`, dessinRes(ou, l.id), h('span', '', l.nom, l.manque ? h('small', 'manque-r', `il en manque ${nombre(l.manque)}`) : l.ou ? h('small', '', l.ou) : null), h('b', '', nombre(l.quantite)));
  const habitant = (p: Habitant): HTMLElement =>
    h('div', 'ligne-r', dessinGens('resume', p), h('p', '', h('b', '', p.nom), h('span', 'doux', p.phrase)), h('span', `etat-r ${p.va}`, p.etat));
  /** L'état du toit, et le bouton pour le réparer. */
  const toitDe = (l: VueRoyaume['logements'][number]): HTMLElement | null => {
    if (!l.toit) return null;
    const r = l.reparer;
    const b = r && o.agir && r.tacheId === undefined ? bouton('plat-r', () => void outils.agir((e) => ordonner(e, ID_JOUEUR, r.demande), 'Ton personnage va s’en occuper.'), 'Réparer') : null;
    if (b) {
      b.dataset.cle = `toit/${l.id}`;
      b.disabled = !r!.possible;
    }
    return h('div', 'toit-r', h('p', 'doux', r ? `${r.phrase}${r.tacheId === undefined ? (r.raison ? ` ${r.raison}` : '') : ' La réparation est demandée.'}` : 'Son toit est en bon état.'), jauge(l.toit.etat, l.toit.etat < 0.25 ? 'mal' : l.toit.etat < 0.45 ? 'gene' : ''), b);
  };
  const logements = (v: VueRoyaume): HTMLElement =>
    v.logements.length ? cadre('', v.logements.map((l) => h('div', 'ligne-r ouvrage', icone('maison'), h('div', 'texte-r', h('p', '', h('b', '', l.nom), h('span', 'doux', l.detail)), l.avancement === undefined ? null : jauge(l.avancement), toitDe(l)), voir(`logement/${l.id}`, l.nom)))) : vide(v.vit ? 'Aucune maison pour le moment. On dort dehors.' : 'Aucune maison pour le moment.');

  // ── Les rubriques
  const dire = (texte: string, refus: boolean): void => {
    reponse.textContent = texte;
    reponse.classList.toggle('refus', refus);
    reponse.hidden = !texte;
    clearTimeout(effacer);
    if (texte) effacer = window.setTimeout(() => { reponse.hidden = true; }, 6000);
  };
  const tuile = (valeur: string, texte: string, alerte = false): HTMLElement => h('div', '', h('b', alerte ? 'manque-r' : '', valeur), h('span', '', texte));
  function aujourdhui(v: VueRoyaume): HTMLElement {
    const n = v.habitants.length;
    const lues = v.courrier.filter((l) => l.lue);
    // D'abord ce qui manque, puis de quoi bâtir et manger ; jamais une ligne vide.
    const rang = (l: LigneStock): number => (l.manque ? 0 : ['bois', 'pierre', 'paille', 'planches'].includes(l.id) ? 1 : 2);
    const base = [...v.reserves].sort((x, y) => rang(x) - rang(y)).slice(0, 6);
    return h('div', '',
      h('div', v.vit ? 'resume-r' : 'resume-r trois', tuile(nombre(n), n > 1 ? 'habitants' : 'habitant'), v.vit ? tuile(nombre(v.couchages), `${v.couchages > 1 ? 'lits' : 'lit'} pour ${nombre(n)}`, v.couchages < n) : null,
        tuile(majuscule(joursEnMots(v.nourriture)), 'à manger', v.faim), tuile(nombre(v.pieces), v.pieces > 1 ? 'pièces' : 'pièce')),
      h('div', 'colonnes-r',
        h('div', '', v.file ? section('Toi', cadre('file-r', [dessinerFile((id, cle) => dessinRes(`file/${cle}`, id), v.file, { ...(o.agir && { agir: (f: Commande, dit: string) => void outils.agir(f, dit) }), voir: o.montrer, choisie: fileChoisie, choisir(c) { fileChoisie = c; peindre(); } })])) : null, section('Ce qui manque', v.manques.length ? cadre('alerte-r', v.manques.map(manque)) : cadre('', [h('div', 'ligne-r', iconeRoyaume('valide'), h('p', '', 'Rien ne manque pour le moment.'))])),
          v.aSavoir.length ? section('À savoir', cadre('', v.aSavoir.map((m) => aSavoir(m, v)))) : null, lues.length || v.arrivee ? section('Lettres', cadre('', [...(v.arrivee ? [{ id: ARRIVEE.id, titre: ARRIVEE.titre, date: 'Le premier jour', reste: 0 }] : []), ...lues].map((l) => h('div', 'ligne-r', iconeRoyaume('lettre'), h('p', '', h('b', '', l.titre), h('span', 'doux', l.reste ? `${l.date}. Il reste ${nombre(l.reste)} m² à choisir.` : `${l.date}.`)), boutonLire(l.id, l.titre, true))))) : null),
        h('div', '', section('Travaux en cours', v.ouvrages.length ? cadre('', v.ouvrages.map(ouvrage)) : vide(v.vit ? 'Aucun chantier, aucun champ, rien de désigné.' : 'Aucun travail demandé. Choisis un arbre, un rocher ou un buisson sur la carte.')),
          section('Réserves', base.length ? cadre('deux', base.map((l) => ligneStock('base', l))) : vide('Les réserves sont vides.'))),
        h('div', '', section('Habitants', cadre('', v.habitants.map(habitant))), section('Logements', logements(v)))));
  }
  /** Tout ce que l'on garde, meuble par meuble : ce qui s'abîme d'abord. */
  function gardees(g: NonNullable<VueRoyaume['garde']>): HTMLElement[] {
    const ranger = o.agir && g.ranger ? bouton('principal', () => void outils.agir((e) => ordonner(e, ID_JOUEUR, { genre: 'ranger' }), 'Ton personnage va tout rentrer.'), 'Tout ranger') : null;
    if (ranger) ranger.dataset.cle = 'tout-ranger';
    return [
      ...(g.perd.length ? [section('Se gâte bientôt', cadre('', g.perd.map((p) => h('div', 'ligne-r', dessinRes('perd', p.ressource), h('p', '', p.phrase)))), ranger)] : ranger ? [section('Par terre', ranger)] : []),
      ...g.lieux.map((l) => section(l.nom, cadre('', l.reserves.map((r) => h('div', 'ligne-r garde-r', r.principale ? dessinRes(`garde/${r.stockId}`, r.principale) : icone('reserve'),
        h('div', 'texte-r', h('p', '', h('b', '', r.nom), h('span', 'doux', r.contenu.length ? r.contenu.map((d) => `${d.nom} ${nombre(Math.floor(d.quantite))}${d.jours === undefined ? '' : `, ${d.garde}`}`).join(' · ') : 'Vide')), r.capacite ? jauge(r.occupe / r.capacite, r.occupe >= r.capacite ? 'plein-r' : '') : null),
        h('b', 'total-garde', r.capacite ? `${nombre(Math.floor(r.occupe))}/${nombre(r.capacite)}` : nombre(Math.floor(r.occupe))), voirEn(`garde/${r.stockId}`, r.nom, r)))))),
      section('Où va quoi ?', ouRanger()),
    ];
  }
  const voirEn = (cle: string, quoi: string, ou: Vec): HTMLElement => {
    lieux.set(cle, { x: ou.x, y: ou.y });
    return voir(cle, quoi);
  };
  let table = false;
  /** Quoi se range où, et combien de temps : à déplier. */
  function ouRanger(): HTMLElement {
    const b = bouton('lien-r', () => { table = !table; peindre(); }, table ? 'Replier' : 'Voir ce qui se garde, et où');
    b.dataset.cle = 'table';
    return h('div', '', b, table ? cadre('', tableRangement().map((l) => h('div', 'ligne-r', dessinRes('table', l.ressource), h('p', '', h('b', '', l.nom), h('span', 'doux', `${l.meubles.slice(0, 3).map((m) => `${m.nom} : ${m.garde}`).join(' · ') || 'À l’abri'} · par terre : ${l.durees.dehors.garde}`))))) : null);
  }
  /** Les cinq outils : ce qu'on a, son état, et de quoi en avoir un autre. */
  const lesOutils = (v: NonNullable<VueRoyaume['outils']>): HTMLElement => section('Outils', cadre('', v.familles.map((f) => {
    const t = f.taille;
    const b = o.agir && !f.outils.length ? bouton('plat-r', () => void outils.agir((e) => taillerOutilDeBois(e, f.outil), 'Il s’y met tout de suite.'), t.avancement === undefined ? 'Tailler en bois' : 'Il le taille') : null;
    if (b) {
      b.dataset.cle = `outil/${f.outil}`;
      b.disabled = !t.faisable || t.avancement !== undefined;
    }
    const meilleur = f.outils[0];
    return h('div', 'ligne-r', garder(`outil/${f.outil}/${meilleur?.qualite ?? 'bois'}`, () => imageDe(peintre, { genre: 'outil', outil: f.outil, qualite: meilleur?.qualite ?? 'bois', usure: 0 })),
      h('div', 'texte-r', h('p', '', h('b', '', meilleur ? f.outils.map((x) => x.nom).join(', ') : f.nom), h('span', meilleur ? 'doux' : 'manque-r', meilleur ? meilleur.phrase : (f.manque ?? 'Il manque.'))), meilleur ? jauge(meilleur.etat, meilleur.etat < 0.2 ? 'mal' : meilleur.etat < 0.4 ? 'gene' : '') : null), b);
  })), ...v.commandes.map((c) => h('p', 'doux', `${c.nom} : ${c.raison ?? `${Math.round(c.avancement * 100)} % fait`}`)));
  const lesBetes = (l: VueRoyaume['betes']): HTMLElement => section('Bêtes et charrettes', cadre('', l.map((b) => h('div', 'ligne-r', icone(b.nom === 'Charrette' ? 'charrette' : 'sabot'),
    h('div', 'texte-r', h('p', '', h('b', '', b.nom), h('span', b.refus ? 'manque-r' : 'doux', b.refus ?? b.phrase)), jauge(b.part, b.nom !== 'Charrette' && b.part < 0.3 ? 'mal' : '')), voirEn(`bete/${b.id}`, b.nom, b.ou)))));
  const laMontagne = (l: VueRoyaume['filons']): HTMLElement => section('Filons connus', cadre('', l.map((f, i) => h('div', 'ligne-r', dessinRes(`filon/${i}`, f.ressource), h('p', '', h('b', '', RESSOURCES[f.ressource].nom), h('span', f.raison ? 'manque-r' : 'doux', f.raison ?? { pauvre: 'Un filon pauvre.', bon: 'Un bon filon.', riche: 'Un filon riche.' }[f.richesse])), voirEn(`filon/${i}`, 'le filon', f)))));
  const laPeche = (p: NonNullable<VueRoyaume['peche']>): HTMLElement => section('Pêche et collets', cadre('', [
    h('div', 'ligne-r', icone('poisson'), h('p', '', h('b', '', 'Ligne à pêche'), h('span', 'doux', p.raison ?? (p.ligne === undefined ? 'Il la noue avant de partir, avec du bois et de l’osier.' : `Usée à ${Math.round(p.ligne * 100)} %`))), p.berge ? voirEn('berge', 'la berge', p.berge.pied) : null),
    h('div', 'ligne-r', icone('collet'), h('p', '', h('b', '', 'Collets'), h('span', 'doux', `${p.poses} sur 6 tendus${p.prets ? `, ${p.prets} prêt${p.prets > 1 ? 's' : ''}` : ''}`)))]));
  function reserves(v: VueRoyaume): HTMLElement {
    const la = new Map(v.reserves.map((l) => [l.id, l]));
    const groupes = listerRessources((id) => la.has(id)).map((g) => ({ titre: g.titre, lignes: g.entrees.flatMap((r): LigneStock[] => (la.has(r.id) ? [la.get(r.id)!] : toutes ? v.epuisees.filter((l) => l.id === r.id) : [])) })).filter((g) => g.lignes.length);
    const bascule = bouton('lien-r', () => { toutes = !toutes; peindre(); }, toutes ? 'Voir seulement ce que j’ai' : `Voir aussi ce que je n’ai plus (${v.epuisees.length})`);
    bascule.hidden = !v.epuisees.length;
    bascule.dataset.cle = 'toutes';
    const rangement = (r: Rangement): HTMLElement =>
      h('div', 'ligne-r ouvrage', h('div', 'texte-r', h('p', '', h('b', '', r.nom), h('span', 'doux', r.capacite === undefined ? (r.contenu.length ? r.contenu.map((l) => `${l.nom} ${nombre(l.quantite)}`).join(', ') : 'Vide') : `${nombre(r.occupe)} sur ${nombre(r.capacite)}${r.contenu.length ? ` : ${r.contenu.map((l) => l.nom.toLowerCase()).join(', ')}` : ', vide'}`)),
        r.capacite ? jauge(r.occupe / r.capacite, r.occupe >= r.capacite ? 'plein-r' : '') : null), voir(`rangement/${r.id}`, r.nom));
    return h('div', '',
      h('div', 'resume-r trois', tuile(majuscule(joursEnMots(v.nourriture)), 'à manger', v.faim), tuile(nombre(v.reserves.filter((l) => l.quantite).length), v.reserves.filter((l) => l.quantite).length > 1 ? 'ressources' : 'ressource'), tuile(nombre(v.pieces), v.pieces > 1 ? 'pièces' : 'pièce')),
      h('div', 'colonnes-r deux-un',
        h('div', '', ...(groupes.length ? groupes.map((g) => section(g.titre, cadre('deux', g.lignes.map((l) => ligneStock('reserve', l))))) : [vide('Les réserves sont vides.')]), bascule),
        h('div', '', ...(v.garde ? gardees(v.garde) : []), v.outils ? lesOutils(v.outils) : null, v.peche ? laPeche(v.peche) : null, v.betes.length ? lesBetes(v.betes) : null, v.filons.length ? laMontagne(v.filons) : null, v.terreDeCote ? h('p', 'doux', `Terre de côté : de quoi combler ${nombre(v.terreDeCote)} m².`) : null, v.garde ? null : section('Où c’est rangé', v.rangements.length ? cadre('', v.rangements.map(rangement)) : vide('Aucune réserve.')))));
  }
  const fiche = (p: Habitant, plus: (HTMLElement | null)[]): HTMLElement =>
    h('article', 'cadre-r personne-r', h('div', 'ligne-r', dessinGens('fiche', p), h('p', '', h('b', '', p.nom), h('span', 'doux', p.metier)), h('span', `etat-r ${p.va}`, p.etat)),
      h('p', 'fait-r', h('span', '', p.phrase), voir(`gens/${p.id}`, p.nom)),
      vue?.vit ? h('div', 'jauges-r', ...JAUGES.map(([id, ic, nom]) => mesure(iconeRoyaume(ic), nom, p.jauges[id])), mesure(null, 'Santé', p.sante), mesure(null, 'Entrain', p.entrain)) : null,
      p.ordres ? h('p', 'doux', `${nombre(p.ordres)} ordre${p.ordres > 1 ? 's' : ''} à suivre${p.attend ? ', pas encore entendu' : ''}.`) : null, ...plus);
  const mesure = (ic: SVGElement | null, nom: string, part: number): HTMLElement => {
    const b = h('span', 'mesure-r', ic, h('span', '', nom), jauge(part, part < 0.25 ? 'mal' : part <= 0.5 ? 'gene' : ''));
    b.setAttribute('role', 'img');
    b.setAttribute('aria-label', `${nom} : ${Math.round(part * 100)} sur 100`);
    return b;
  };
  /** Moins, le nombre, plus ; le nombre s'écrit aussi au clavier. */
  const compteur: Outils['compteur'] = ({ cle, nom, valeur, min, max, regler }) => {
    const pas = (d: number, signe: string, dit: string): HTMLButtonElement => {
      const b = bouton('', () => regler(Math.max(min, Math.min(max, valeur + d))), signe);
      b.dataset.cle = `${cle}/${dit}`;
      b.setAttribute('aria-label', `${nom} : ${dit}`);
      b.disabled = d < 0 ? valeur <= min : valeur >= max;
      return b;
    };
    const champ = h('input');
    Object.assign(champ, { type: 'text', inputMode: 'numeric', value: String(valeur), autocomplete: 'off' });
    champ.dataset.cle = `${cle}/champ`;
    champ.setAttribute('aria-label', nom);
    champ.addEventListener('focus', () => champ.select());
    champ.addEventListener('change', () => { const n = parseInt(champ.value, 10); regler(Number.isFinite(n) ? Math.max(min, Math.min(max, n)) : valeur); });
    champ.addEventListener('keydown', (e) => { e.stopPropagation(); if (e.key === 'Enter') champ.blur(); });
    return h('div', 'compteur-r', pas(-1, '−', 'moins'), champ, pas(1, '+', 'plus'));
  };
  const outils: Outils = {
    peindre: () => peindre(), section, cadre, vide, tuile, compteur, dessinRes, peutAgir: !!o.agir, ...(o.zoner && { zoner: o.zoner }),
    agir(commande, dit) {
      const r = o.agir?.(commande) ?? null;
      if (r) dire(r.ok ? (r.avis ?? dit ?? '') : r.raison, !r.ok);
      // L'état a changé : on relit à la prochaine image.
      prochain = 0;
      montre = '';
      return r;
    },
    voir(cle, quoi, ou) { lieux.set(cle, ou); return voir(cle, quoi); },
    dessinGens: (ou, p) => garder(`${ou}/${p.id}`, () => portrait(peintre, p.id, p.nom, p.personne)),
    marchand: () => garder('marchand', () => portrait(peintre, 'marchand', 'Le marchand', MARCHAND_DESSINE)),
  };
  const rubriques: Partial<Record<OngletRoyaume, Rubrique>> = { Gens: creerGens(outils, fiche, () => vue?.habitants ?? []), Commerce: creerCommerce(outils, o.commerce) };
  function gens(v: VueRoyaume): HTMLElement {
    return h('div', '', rubriques.Gens!.corps(), v.passants.some((p) => !p.candidat) ? section('De passage', cadre('', v.passants.filter((p) => !p.candidat).map((p) => h('div', 'ligne-r', h('p', '', h('b', '', p.nom), h('span', 'doux', p.phrase)))))) : null);
  }
  function corps(v: VueRoyaume): HTMLElement {
    switch (onglet) {
      case 'Aujourd’hui': return aujourdhui(v);
      case 'Réserves': return reserves(v);
      case 'Gens': return gens(v);
      case 'Logements': return h('div', '', h('div', 'resume-r deux', tuile(nombre(v.habitants.length), v.habitants.length > 1 ? 'habitants' : 'habitant'), tuile(nombre(v.couchages), v.couchages > 1 ? 'lits prêts' : 'lit prêt', v.vit && v.couchages < v.habitants.length)), h('div', 'une-r', logements(v)));
      case 'Commerce': return rubriques.Commerce!.corps();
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
  function aller(vers: OngletRoyaume, sujet?: SujetGens): void {
    toutes = false;
    onglet = vers;
    boutons.forEach((b, i) => presser(b, ONGLETS_ROYAUME[i] === vers));
    const actif = boutons[ONGLETS_ROYAUME.indexOf(vers)]!;
    barre.scrollLeft = actif.offsetLeft - (barre.clientWidth - actif.offsetWidth) / 2;
    contenu.scrollTop = 0;
    dire('', false);
    rubriques[vers]?.ouvrir(sujet);
    if (dernier) rubriques[vers]?.lire(dernier);
    peindre();
  }
  let dernier: EtatJeu | null = null;
  function lire(etat: EtatJeu): void {
    dernier = etat;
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
    const cle = JSON.stringify([vue, rubriques[onglet]?.lire(etat)], (nom, x: unknown) => (nom === 'ou' || nom === 'personne' || nom === 'joueur' ? undefined : x));
    if (cle === montre) return;
    montre = cle;
    peindre();
  }
  return {
    element,
    ouvrir(etat, vers = ONGLETS_ROYAUME[0]!, sujet) {
      element.hidden = false;
      appui = false;
      montre = '';
      prochain = 0;
      vue = null;
      dernier = etat;
      aller(vers, sujet);
      lire(etat);
    },
    fermer() {
      element.hidden = true;
      peintre.oublier(contenu);
      contenu.replaceChildren();
      images.clear();
    },
    reculer() {
      if (rubriques[onglet]?.reculer()) return true;
      if (onglet === ONGLETS_ROYAUME[0]) return false;
      aller(ONGLETS_ROYAUME[0]!);
      return true;
    },
    suivre(etat, maintenant = performance.now()) {
      if (element.hidden || appui || maintenant < prochain) return;
      prochain = maintenant + PAUSE;
      lire(etat);
    },
  };
}

/** Un doigt qui glisse franchement de côté : `sens` 1, vers l'onglet de droite. De haut en bas, la page défile comme toujours. */
function glisserDeCote(el: HTMLElement, faire: (sens: 1 | -1) => void): void {
  let depart: { id: number; x: number; y: number; t: number } | null = null;
  el.addEventListener('pointerdown', (e) => {
    depart = e.pointerType === 'mouse' || (e.target as Element).closest('input, .compteur-r') ? null : { id: e.pointerId, x: e.clientX, y: e.clientY, t: e.timeStamp };
  });
  el.addEventListener('pointercancel', () => { depart = null; });
  el.addEventListener('pointerup', (e) => {
    if (depart?.id !== e.pointerId) return;
    const [dx, dy, dt] = [e.clientX - depart.x, e.clientY - depart.y, e.timeStamp - depart.t];
    depart = null;
    if (Math.abs(dx) > 64 && Math.abs(dx) > 2.2 * Math.abs(dy) && dt < 1200) faire(dx < 0 ? 1 : -1);
  });
}

const majuscule = (t: string): string => t.charAt(0).toUpperCase() + t.slice(1);
