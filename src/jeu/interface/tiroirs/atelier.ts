import type { Peintre } from '../../../catalogue/peintre';
import { METIERS } from '../../../donnees/metiers';
import { type IdRessource, RESSOURCES } from '../../../donnees/ressources';
import { nombre, quantiteEnClair } from '../../../economie';
import { type ChoseVue, type DabordVu, type MatiereVue, type OuvrageVue, type QuiVue, type SansVu, type SuiteVue, type VueAtelier, assezPour, majuscule, commander, commanderLesDeux, direMatieres, dOuVient, dUnCoup, dabordVu, direCommande, direSortie, encorePossible, lireAtelier, lireGarde, mener, derniere, oublier, petit, plusTot, presser as prioriser, reglerGarde, renoncer } from '../atelier';
import { fautDemander } from '../demander';
import { creerChampNom } from '../champNom';
import { estConserve, renonce } from '../conserves';
import { bouton, h } from '../dom';
import { icone } from '../icones';
import { allerA, chercherMetier, direUneCuvee, gens, lieuDe, nomDonne, pancarteDuLieu, reglerAtelier, retirerAvis } from '../lectures';
import { insecables, nouer } from '../mode';
import { imageRessource, portrait } from '../royaume/images';
import { entreeDehors, entreeMeuble } from '../meubler/rubriques';
import { type BoutonStandard, creerStandard } from '../royaume/standard';
import type { Session } from '../session';
import { cleTenue, rendreLeClavier } from '../tenirClavier';
import type { Contenu } from './contenus';
import { vignette } from './etagere';

/**
 * La fenêtre d'un atelier. UN SEUL GABARIT pour tous (`royaume/GUIDE.md`) : l'en-tête, le message s'il y en a un, l'ouvrage en cours, les lignes, « sans ordre », Aller et Modifier.
 * Rien ici ne regarde de quel atelier il s'agit : ce qui ne s'applique pas garde sa place, et le dit. Elle s'ouvre là où s'ouvre une fiche ; ce qu'elle dit vient de `atelier.ts`.
 * Une seule chose dépliée à la fois. Rien ne se redessine tant que rien ne change, ni sous le doigt.
 */
type Rendu = Parameters<Session['recolte']['appliquer']>[0];
const RELIRE = 500;
/** Après une commande, les touchers du même élan, au même endroit, ne comptent pas (ms, px). Ailleurs, le doigt l'a voulu. */
const ELAN = 450;
const PRES = 28;
const SEUL = 'chose';
/** Une icône par idée, la même dans tous les ateliers. */
export const IDEES = { duree: 'heure', artisan: 'moi', travail: 'marteau', attente: 'pause', manque: 'alerte', garder: 'reserve' } as const;
type Idee = keyof typeof IDEES;

/** `ranger` : ouvre Construire sur les rangements ; `babillard` : un babillard en main. */
export function tiroirAtelier(s: Session, peintre: Peintre, { ranger, babillard }: { ranger: () => void; babillard: () => void }): Contenu & { suivre(maintenant: number): void; fermee(): void } {
  const [tete, corps] = [h('header', 'tete-atelier'), h('div', 'corps-atelier')];
  // Un atelier dehors est un lieu : son nom s'écrit ici, à la place du reste, comme dans les petits menus (`champNom.ts`).
  let avis = '';
  const champ = creerChampNom(s, {
    change: (dit) => { avis = dit; peindre(true); }, garder: (cle, texte) => { if (s.nommer.garder(cle, texte)) peindre(true); }, fermer: () => { s.nommer.edition = null; peindre(true); },
    // La fenêtre seule monte au-dessus du clavier : la page mesure la barre du bas, qui ne doit pas bouger (`application.ts`, `placeBarre`).
    carte: () => element.closest?.<HTMLElement>('.tiroir') ?? null,
  });
  const element = h('div', 'atelier std-r hors-r', tete, corps, champ.element);
  const std = creerStandard({ peindre: () => peindre(true), voir: () => () => {} });
  const { plis } = std;
  /** Ce que l'on montre, ce qui est à l'écran, combien on en veut, la matière dont on parle. */
  let vue: VueAtelier | null = null;
  let [id, vu, teteVue, prochain, appui] = ['', '', '', 0, false];
  let combien = 1;
  let hauteur = 0;
  let parle: MatiereVue['ressource'] | null = null;
  /** Qui le fera ; null : celui que le jeu propose. */
  let choisi: string | null = null;
  element.addEventListener('pointerdown', () => { appui = true; });
  for (const fin of ['pointerup', 'pointercancel', 'pointerleave'] as const) element.addEventListener(fin, () => { appui = false; });
  // Commander redessine la liste. Le second toucher d'un même élan tombe alors sur une autre ligne : personne ne l'a voulu, il ne compte pas (comme dans Construire, `rebond.ts`).
  let calme = -Infinity;
  let doigt = { x: 0, y: 0 };
  element.addEventListener('click', (e) => {
    // `detail` à zéro : le clavier, ou un lecteur d'écran.
    if (!(e.detail > 0)) return;
    if (performance.now() >= calme || Math.hypot(e.clientX - doigt.x, e.clientY - doigt.y) > PRES) return void (doigt = { x: e.clientX, y: e.clientY });
    calme = performance.now() + ELAN;
    e.stopImmediatePropagation();
    e.preventDefault();
  }, { capture: true });
  /** Ce qui change au-dessus de cette ligne ne la fait pas bouger sous le doigt. */
  const sansBouger = (recette: string, f: () => void): void => {
    const haut = (): number | undefined => corps.querySelector<HTMLElement>(`[data-cle="chose/${recette}"]`)?.getBoundingClientRect().top;
    const avant = haut();
    f();
    const apres = haut();
    if (element.parentElement && avant !== undefined && apres !== undefined) element.parentElement.scrollTop += apres - avant;
    calme = performance.now() + ELAN;
  };
  // On touche autre chose : une question restée ouverte s'en va.
  element.addEventListener('click', (e) => { const b = (e.target as Element | null)?.closest?.<HTMLElement>('button'); if (!b?.dataset.cle?.startsWith('oui/')) std.oublierQuestion(b?.dataset.cle); }, { capture: true });

  // ───────────── Les images : gardées d'un dessin à l'autre, elles ne clignotent pas ─────────────
  const images = new Map<string, HTMLElement>();
  const image = (cle: string, faire: () => HTMLElement): HTMLElement => { let e = images.get(cle); if (!e) images.set(cle, (e = faire())); return e; };
  const dessin = (ou: string, r: IdRessource): HTMLElement => image(`${ou}/${r}`, () => imageRessource(peintre, r));
  /** Ce qui y entre : une matière, ou des pièces, comme en haut de l'écran. */
  const entre = (ou: string, r: MatiereVue['ressource']): HTMLElement => (r === 'pieces' ? h('span', 'image-res piece-or') : dessin(ou, r));
  /** Ce qui sort de l'atelier : une matière, ou un meuble tel qu'on le verra. */
  const produit = (ou: string, x: { ressource: IdRessource; meuble?: string }): HTMLElement => { const e = x.meuble === undefined ? undefined : entreeMeuble(x.meuble); return e ? image(`${ou}/${x.meuble}`, () => vignette(peintre, e)) : dessin(ou, x.ressource); };
  /** « image ×4 » : ce qui en sort, sous son image. Le nom entier se lit dans la ligne dépliée, et se dit à la voix. Le toucher déplie la ligne, comme son nom. */
  const donne = (ou: string, x: ChoseVue['sort'], nom: HTMLElement): HTMLElement => {
    const e = h('span', 'donne-atelier', produit(ou, x), h('b', '', `×${nombre(x.quantite)}`));
    e.setAttribute('role', 'img');
    e.setAttribute('aria-label', direSortie(x));
    e.addEventListener('click', () => nom.click());
    return e;
  };
  const tete1 = (ou: string, q: QuiVue | null): Element => {
    const g = q && gens(s.partie.etat).find((x) => x.id === q.id);
    return g ? image(`${ou}/${g.id}`, () => portrait(peintre, g.id, g.nom, g.personne)) : idee('artisan', 'nul-atelier');
  };

  const idee = (i: Idee, classe = 'idee-atelier'): HTMLElement => { const e = h('span', classe, icone(IDEES[i])); e.dataset.idee = i; return e; };
  const info = (i: Idee, texte: string, classe = ''): HTMLElement => h('span', classe, idee(i), nouer(texte));
  const infos = (temps: string, par: string, la: boolean): HTMLElement => h('span', 'infos-atelier', info('duree', temps), info('artisan', par, la ? '' : 'non'));

  // ───────────── Les gestes ─────────────
  const faire = (r: Rendu, dit?: string): boolean => {
    s.nouvelleAction();
    const ok = s.recolte.appliquer(r);
    if (ok && dit && !s.message) s.avis(dit, 'info', true);
    peindre(true);
    return ok;
  };
  const etat = () => s.partie.etat;
  /** Le premier proposé est celui du jeu : ne rien en dire laisse l'ouvrage à qui sera là. */
  const pourQui = (c: ChoseVue): string | undefined => (choisi !== null && choisi !== c.mains[0]?.id && c.mains.some((q) => q.id === choisi) ? choisi : undefined);
  const lancerLesDeux = (c: ChoseVue, n: number, d: DabordVu, pour?: string): void => {
    sansBouger(c.recette, () => {
      if (!faire(commanderLesDeux(etat(), vue!.objetId, c.recette, n, pour), `C’est noté : d’abord ${d.court}, puis ${petit(c.nom)}.`)) return;
      combien = 1;
      plis.refermer();
      plis.basculer('suite');
      peindre(true);
    });
  };
  /** « Les deux », ou « Le tout », et la question dessous dès cent pièces pour l'ensemble. */
  const lesDeux = (c: ChoseVue, n: number, d: DabordVu, cle: string, ouvert: boolean, pour?: string): { bouton: HTMLButtonElement; question: HTMLElement[] } => {
    const valeur = c.valeur * n + d.valeur;
    return std.demanderOui({ bouton: { texte: ouvert ? `Commander ${d.tous}` : majuscule(d.tous), cle, dit: `Commander ${d.tous} : ${d.court}, puis ${petit(c.nom)}`, faire: () => lancerLesDeux(c, n, d, pour) }, question: `Commander ${d.tous} ?`, sous: `Pour ${nombre(valeur)} pièces de matières`, sansRetour: fautDemander({ cout: valeur }) });
  };
  const lancer = (c: ChoseVue, n: number): void => {
    const avant = vue!;
    const pour = pourQui(c);
    const r = commander(etat(), avant.objetId, c.recette, n, pour);
    const apres = r.ok && lireAtelier(r.etat, avant.objetId);
    sansBouger(c.recette, () => { if (faire(r, apres ? direCommande(avant, apres, c, n, pour) : undefined)) { combien = 1; peindre(true); } });
  };
  /** Commander, et la question dessous dès cent pièces de matières. */
  const demande = (c: ChoseVue, n: number, cle: string, ouvert: boolean): { bouton: HTMLButtonElement; question: HTMLElement[] } => {
    const valeur = c.valeur * n;
    const plein = encorePossible(vue!, c.recette) < n;
    // Avant de fondre, on sait ce que l'on retrouvera.
    const rend = c.rend ? `Le marchand te ${n > 1 ? 'les' : 'le'} rachètera ${nombre(c.rend * n)} pièces, un à chaque passage` : '';
    const b: BoutonStandard = {
      texte: ouvert && n > 1 ? `Commander ${n}` : 'Commander', cle, dit: `Commander${n > 1 ? ` ${n} fois` : ''} : ${c.nom}${c.empeche ? `. ${c.empeche}` : ''}`, clair: !assezPour(c, n), inactif: !!c.empeche || plein, faire: () => lancer(c, n),
    };
    const question = n > 1 ? `Commander ${n} fois ?` : 'Commander ?';
    if (c.pieces) return std.demanderOui({ bouton: b, question, cout: c.pieces * n, sous: `Prises dans ta bourse tout de suite. ${rend}` });
    return std.demanderOui({ bouton: b, question, sous: `Pour ${nombre(valeur)} pièces de matières${rend && `. ${rend}`}`, sansRetour: fautDemander({ cout: valeur }) });
  };
  const compteur = (cle: string, nom: string, texte: string, moins: (() => void) | null, plus: (() => void) | null): HTMLElement => {
    const b = (signe: string, dit: string, f: (() => void) | null): HTMLButtonElement => {
      const e = bouton('', () => f?.(), signe);
      e.dataset.cle = `${cle}/${signe}`;
      e.setAttribute('aria-label', `${nom} : ${dit}`);
      e.disabled = !f;
      return e;
    };
    return h('div', 'compteur-std', b('−', 'moins', moins), h('b', '', texte), b('+', 'plus', plus));
  };

  // ───────────── Les morceaux ─────────────
  const direMatiere = (m: MatiereVue, n: number): string => `${direMatieres(m.ressource, m.faut * n)}, tu en as ${nombre(m.a)}`;
  /** À côté de son image : « ×2 » en vert ; « 1 / 2 » en pâle, quand il en manque. */
  const compte = (m: MatiereVue, n: number): (Node | string)[] => (m.a >= m.faut * n ? [`×${nombre(m.faut * n)}`] : [nombre(m.a), h('small', '', `\u00a0/\u00a0${nombre(m.faut * n)}`)]);
  const matieres = (ou: string, l: readonly MatiereVue[]): HTMLElement => h('span', 'mats-atelier', ...l.map((m) => {
    const e = h('span', m.a >= m.faut ? 'oui' : 'non', entre(ou, m.ressource), ...compte(m, 1));
    e.setAttribute('role', 'img');
    e.setAttribute('aria-label', direMatiere(m, 1));
    return e;
  }));
  const cases = (c: ChoseVue): HTMLElement => h('div', 'cases-atelier', ...c.matieres.map((m) => {
    const assez = m.a >= m.faut * combien;
    const e = bouton(assez ? '' : 'non', () => { parle = m.ressource; peindre(true); }, entre(`cases/${c.recette}`, m.ressource), h('span', '', h('b', '', ...compte(m, combien)), nouer(`${m.nom}${assez ? `, tu en as ${nombre(m.a)}` : ''}`)));
    e.dataset.cle = `matiere/${m.ressource}`;
    e.setAttribute('aria-label', `${m.nom} : il en faut ${nombre(m.faut * combien)}, tu en as ${nombre(m.a)}`);
    return e;
  }));
  const phrase = (texte: string, classe = ''): HTMLElement => h('p', `sous-atelier ${classe}`.trim(), insecables(texte));
  /** Qui le fera : toujours la même barre, qu'il y ait le choix ou non, et le détail de celui qui est choisi dessous. */
  function qui(c: ChoseVue): HTMLElement {
    const l = c.mains.length ? c.mains : [{ id: '', nom: c.par, toi: false, temps: c.temps, detail: c.detail, quantite: c.sort.quantite }];
    const pris = l.find((x) => x.id === choisi) ?? l[0]!;
    const s2 = h('div', 'segments mains-atelier', ...l.map((x) => {
      const b = bouton('', () => { choisi = x.id; peindre(true); }, h('b', '', nouer(x.nom)), h('span', '', nouer(`${x.temps}, ×${nombre(x.quantite)}`)));
      b.dataset.cle = `qui/${x.id}`;
      b.disabled = !c.mains.length;
      b.setAttribute('aria-pressed', String(x === pris && !b.disabled));
      b.setAttribute('aria-label', `${x.toi ? 'Tu le feras' : c.mains.length ? `${x.nom} le fera` : `Il faut ${x.nom}`} : ${x.temps}, ${direSortie({ ...c.sort, quantite: x.quantite })}`);
      return b;
    }));
    s2.setAttribute('role', 'group');
    s2.setAttribute('aria-label', 'Qui le fera');
    return h('div', 'qui-atelier', s2, phrase(`${direSortie({ ...c.sort, quantite: pris.quantite })} : ${pris.detail}`));
  }
  function garde(c: ChoseVue): HTMLElement[] {
    const g = lireGarde(etat(), vue!, c);
    if (!g) return [h('div', 'ligne-r garde-atelier', idee('garder', 'nul-atelier'), h('p', '', h('b', '', 'Toujours en garder'), h('span', 'doux', insecables(c.sort.meuble ? 'Fini, il ira en réserve : place-le depuis Construire' : 'Se fait seulement sur commande'))))];
    if (!g.ici) return [h('div', 'ligne-r garde-atelier', idee('garder', 'nul-atelier'), h('p', '', h('b', '', 'Toujours en garder'), h('span', 'doux', insecables('Aucun rangement ne garde cela'))), std.bouton({ texte: 'Poser', cle: 'garder/poser', dit: 'Poser un rangement', clair: true, faire: ranger }))];
    const { ici } = g;
    const regler = (n: number) => (): void => void faire(reglerGarde(etat(), g, n));
    const ou = g.lieux > 1 ? `, dans ${g.lieux} rangements` : g.garder ? ` : ${petit(ici.nom)}` : '';
    return [h('div', 'ligne-r garde-atelier', idee('garder', 'nul-atelier'), h('p', '', h('b', '', 'Toujours en garder'), h('span', 'doux', insecables(`Tu en as ${nombre(g.la)}${ou}`))),
      compteur('garder', `En garder, ${c.nom}`, nombre(g.garder), ici.garder > 0 ? regler(ici.garder - g.pas) : null, ici.garder < ici.auPlus ? regler(ici.garder + g.pas) : null)),
    ...(g.garder && g.empeche ? [phrase(`${g.empeche}.`, 'manque-r')] : [])];
  }
  /** Dépliée : les matières en cases, qui, combien, garder. */
  function detail(c: ChoseVue): HTMLElement {
    const manque = c.matieres.find((m) => m.ressource === parle) ?? c.matieres.find((m) => m.a < m.faut * combien);
    const { max, limite } = dUnCoup(vue!, c);
    const d = c.empeche || assezPour(c, combien) ? null : dabordVu(etat(), vue!.objetId, c.recette, combien, pourQui(c));
    const { bouton: b, question } = d ? lesDeux(c, combien, d, `deux-n/${c.recette}`, true, pourQui(c)) : demande(c, combien, `commander-n/${c.recette}`, true);
    b.classList.add('tout');
    const changer = (n: number) => (): void => { combien = n; peindre(true); };
    return h('div', 'detail-atelier', cases(c), d ? h('p', 'sous-atelier', h('b', '', nouer(d.phrase)), h('br', ''), nouer(`${d.nom}, ${d.temps}`)) : manque ? phrase(dOuVient(etat(), manque.ressource)) : null, c.dit ? phrase(c.dit) : null, qui(c),
      h('div', 'acte-atelier', compteur('combien', `Combien, ${c.nom}`, String(combien), combien > 1 ? changer(combien - 1) : null, combien < max ? changer(combien + 1) : null), b), ...question,
      limite && combien >= max ? phrase(`${max} au plus d’un coup : l’établi fait neuf ${RESSOURCES[limite].compte[1]} à la fois.`) : null,
      !d && !c.empeche && !assezPour(c, combien) ? ((x) => x && phrase(x, 'manque-r'))(direUneCuvee(etat(), { recette: c.recette, combien, ...((pour) => pour !== undefined && { pour })(pourQui(c)) })) : null,
      !d && !c.empeche && !assezPour(c, combien) ? phrase('Commandé, il attendra ce qui manque. Le reste passe avant.') : null, ...garde(c));
  }
  function ligne(c: ChoseVue): HTMLElement[] {
    const ouverte = plis.choisi(SEUL) === c.recette;
    const assez = assezPour(c, 1);
    const nom = bouton('nom-atelier', () => { plis.choisir(SEUL, c.recette); [combien, parle, choisi] = [1, null, null]; peindre(true); if (plis.choisi(SEUL)) montrer('.detail-atelier'); }, h('b', '', nouer(c.nom)), matieres(`ligne/${c.recette}`, c.matieres), infos(c.temps, c.par, !!c.qui), c.dabord && !ouverte ? h('span', 'doux', nouer(c.dabord.phrase)) : null);
    nom.dataset.cle = `chose/${c.recette}`;
    nom.setAttribute('aria-expanded', String(ouverte));
    const d = ouverte ? null : c.dabord ? lesDeux(c, 1, c.dabord, `deux/${c.recette}`, false) : demande(c, 1, `commander/${c.recette}`, false);
    return [h('div', `ligne-r chose-atelier${assez || ouverte ? '' : ' pale-atelier'}`, donne(`chose/${c.recette}`, c.sort, nom), nom, d?.bouton ?? null), ...(d?.question ?? []), ...(ouverte ? [detail(c)] : [])];
  }
  const petits = (...l: (BoutonStandard | null)[]): HTMLElement => h('div', 'petits-atelier', ...l.map((b) => b && std.bouton(b)));
  /** Rien en cours : la même place, la même forme. */
  const libre = (): HTMLElement => h('div', 'ligne-r cours-atelier', idee('travail', 'nul-atelier'), h('p', '', h('b', '', 'Rien en cours'), h('span', 'doux', 'Choisis dessous ce qu’il faut faire')));
  const message = (i: Idee, gras: string, sous: string, geste: HTMLElement | null = null): HTMLElement => cadre(h('div', `ligne-r message-atelier${i === 'manque' ? ' mal-r' : ''}`, idee(i, 'nul-atelier'), h('p', '', h('b', i === 'manque' ? 'manque-r' : '', insecables(gras)), sous ? h('span', 'doux', insecables(sous)) : null), geste));
  function ouvrage(o: OuvrageVue): HTMLElement[] {
    const la = plis.choisi('ouvrage') === 'cours';
    const nom = bouton('nom-atelier', () => { plis.choisir('ouvrage', 'cours'); peindre(true); }, h('b', '', nouer(`${o.nom}${o.fois > 1 ? `, ${o.fois} fois` : ''}`)), info(o.mal ? 'manque' : o.avance ? 'travail' : 'attente', `${o.etat}${o.afin ? `, pour : ${petit(o.afin)}` : ''}`, `etat-atelier${o.mal ? ' manque-r' : ''}`), std.jauge(o.part), infos(o.temps, o.par, o.par !== 'Personne'));
    nom.dataset.cle = 'ouvrage/cours';
    nom.setAttribute('aria-expanded', String(la));
    const { id: f } = o;
    return [h('div', 'ligne-r cours-atelier', donne('cours', o.sort, nom), nom), ...(la ? [
      ...(o.matieres.length ? [h('p', 'sous-atelier', 'Déjà apporté : ', matieres('apporte', o.matieres))] : []),
      petits({ texte: 'M’en occuper', cle: 'cours/mener', dit: 'M’en occuper maintenant', clair: true, inactif: !o.mener, faire: () => void faire(mener(etat(), f), 'Tu t’en occupes.') },
        { texte: o.presse ? 'Prioritaire' : 'Priorité', cle: 'cours/priorite', dit: o.presse ? 'Retirer la priorité' : 'Mettre en priorité, avant ses autres travaux', clair: true, faire: () => void faire(prioriser(etat(), o), o.presse ? 'Ce n’est plus une priorité.' : 'Ce sera fait avant les autres travaux.') },
        !o.annulable && o.fois > 1 ? { texte: 'La dernière', cle: 'cours/derniere', dit: 'Celle-ci sera la dernière', clair: true, faire: () => void faire(derniere(etat(), o), 'Celle-ci sera la dernière.') }
          : { texte: 'Y renoncer', cle: 'cours/annuler', dit: o.annulable ? `Y renoncer${o.fois > 1 ? `, ${o.fois} fois` : ''}${estConserve(o.recette) ? '' : ` : ce qui est dedans revient à terre${o.pieces ? `, et ${nombre(o.pieces)} pièces dans ta bourse` : ''}`}` : 'Trop tard pour y renoncer', clair: true, inactif: !o.annulable, faire: () => void faire(renoncer(etat(), f), estConserve(o.recette) ? renonce(vue!) : o.pieces ? `C’est arrêté : tes ${nombre(o.pieces)} pièces sont revenues dans ta bourse.` : 'C’est arrêté : les matières sont à terre, à côté.') }),
    ] : [])];
  }
  function suivant(x: SuiteVue, rang: number): HTMLElement[] {
    const cle = `suite/${x.id}`;
    const la = plis.choisi('ouvrage') === cle;
    const nom = bouton('nom-atelier', () => { plis.choisir('ouvrage', cle); peindre(true); }, h('b', '', nouer(`${x.nom}${x.fois > 1 ? `, ${x.fois} fois` : ''}`)), h('span', 'doux', nouer(`${x.etat}${x.par ? `, par ${x.par}` : ''}${x.afin ? `, pour : ${petit(x.afin)}` : ''}`)));
    nom.dataset.cle = cle;
    nom.setAttribute('aria-expanded', String(la));
    return [h('div', 'ligne-r', donne(cle, x.sort, nom), nom), ...(la ? [petits({ texte: 'Plus tôt', cle: `${cle}/tot`, dit: `Faire plus tôt : ${x.nom}`, clair: true, inactif: rang < 1, faire: () => void faire(plusTot(etat(), x), 'Ce sera fait plus tôt.') }, { texte: 'Oublier', cle: `${cle}/oublier`, dit: `Oublier : ${x.nom}`, clair: true, faire: () => void faire(oublier(etat(), x), x.pieces ? `C’est oublié : tes ${nombre(x.pieces)} pièces sont revenues dans ta bourse.` : 'C’est oublié.') })] : [])];
  }
  /** Faire venir quelqu'un du métier. */
  function appeler(v: VueAtelier, x: SansVu): HTMLElement | null {
    const nom = METIERS[x.metier].nom;
    if (x.geste === 'poser') return std.bouton({ texte: 'Poser', cle: 'avis/poser', dit: 'Poser un babillard', clair: !x.sur, faire: babillard });
    if (x.geste === 'clouer') return std.bouton({ texte: 'Clouer', cle: 'avis/clouer', dit: `Clouer un avis au babillard : on cherche ${nom === 'fileuse' ? 'une' : 'un'} ${nom}`, clair: !x.sur, faire: () => void faire(chercherMetier(etat(), x.metier, v.ou), 'L’avis est écrit : il faut encore passer le clouer au babillard.') });
    if (x.geste === 'retirer') return std.bouton({ texte: 'Retirer', cle: 'avis/retirer', dit: 'Retirer cet avis', clair: true, faire: () => void faire(retirerAvis(etat(), x.avisId!), 'L’avis sera retiré.') });
    return null;
  }
  const cadre = (...l: HTMLElement[]): HTMLElement => h('div', 'cadre-r', ...l);
  function dedans(v: VueAtelier): (HTMLElement | null)[] {
    const reste = v.suite.reduce((n, x) => n + x.fois, 0);
    return [
      v.probleme ? message('manque', v.probleme, '') : null,
      v.sans ? message('artisan', v.sans.titre, v.sans.sous, appeler(v, v.sans)) : null,
      v.note ? message('attente', v.note, '') : null,
      std.rangees(reste ? [{ cle: 'suite', titre: v.ouvrage ? 'Ensuite' : 'En attente', droite: String(reste), dAvance: !v.ouvrage, dedans: () => v.suite.flatMap((x, i) => suivant(x, i)) }] : [], '', v.ouvrage ? ouvrage(v.ouvrage) : [libre()]),
      // Un atelier dont tout se range par endroit, comme l'établi : son titre d'abord, à la même place que les autres.
      v.sections[0]?.titre === v.titre ? null : h('h2', 'titre-atelier', v.titre),
      ...v.sections.map(({ titre, choses }) => h('section', '', h('h2', '', titre), cadre(...choses.flatMap(ligne)))),
      v.sections.length ? null : h('section', '', cadre(h('div', 'ligne-r', h('p', '', h('b', '', 'Rien pour le moment'), h('span', 'doux', insecables('Ce qu’on y fait attend un niveau plus haut')))))),
      cadre(interrupteur(v)),
      poserPancarte(v),
      h('div', 'pied-atelier', std.bouton({ texte: 'Aller', cle: 'aller', dit: 'Aller à côté : il s’y rend, puis reprend ce qu’il faisait', clair: true, faire: () => void faire(allerA(etat(), v.ou), 'Il y va.') }),
        std.bouton({ texte: 'Modifier', cle: 'modifier', dit: 'Modifier : ouvrir Construire', clair: true, faire: () => { s.nouvelleAction(); s.modifier(s.camera.versEcran(v.ou)); } })),
    ];
  }
  /** La clé de ce lieu ; null : dans une maison, c'est elle que l'on nomme. */
  const lieu = (v: VueAtelier): string | null => { const cle = `objet/${v.objetId}`; return lieuDe(etat(), cle) ? cle : null; };
  const aPancarte = (cle: string): boolean => pancarteDuLieu(etat(), cle) !== undefined || nomDonne(etat(), cle) !== undefined;
  /** Pas de pancarte, pas de nom : la même ligne que dans la carte d'une famille. */
  function poserPancarte(v: VueAtelier): HTMLElement | null {
    const cle = lieu(v);
    if (cle === null || aPancarte(cle)) return null;
    const b = bouton('poser-famille cadre-r', () => { s.ouvrir(null); s.nommer.planter(cle); }, icone('pancarte'), h('span', '', h('b', '', 'Poser une pancarte'), h('small', '', 'Pour nommer cet atelier')), h('span', 'suite-cran'));
    b.dataset.cle = 'pancarte';
    b.setAttribute('aria-label', 'Poser une pancarte, pour nommer cet atelier');
    return b;
  }
  /** Avec sa pancarte, son titre se touche (la plume) ; nommé, ce que c'est se lit dessous. */
  function titre(v: VueAtelier): HTMLElement[] {
    const cle = lieu(v);
    if (cle === null || !aPancarte(cle)) return [h('h2', '', v.nom)];
    const nom = nomDonne(etat(), cle);
    const b = bouton('titre-lieu', () => { s.nommer.basculer(cle); avis = ''; peindre(true); }, h('span', '', insecables(nom ?? v.nom)), icone('plume'));
    b.dataset.cle = 'nom';
    b.setAttribute('aria-label', `${nom ?? v.nom}. ${nom === undefined ? 'Lui donner un nom' : 'Changer son nom'}`);
    b.setAttribute('aria-expanded', String(s.nommer.edition?.cle === cle));
    return [h('h2', '', b), ...(nom === undefined ? [] : [h('p', '', v.nom)])];
  }
  function interrupteur(v: VueAtelier): HTMLElement {
    const { nom, actif } = v.seul ?? { nom: '', actif: !!v.toujours };
    const b = bouton('seul-atelier', () => void faire(reglerAtelier(etat(), v.objetId, !actif), actif ? `${nom} attendra tes ordres.` : `${nom} s’y mettra dès qu’il y a de quoi.`), h('span', '', h('b', '', nom ? `${nom} travaille sans ordre` : 'Travaille sans ordre'), h('small', '', !v.seul ? v.pasSeul : actif ? 'Dès qu’il y a de quoi' : 'Pour le moment, sur ordre seulement')), h('i', ''));
    b.disabled = !v.seul;
    b.dataset.cle = 'seul';
    b.setAttribute('role', 'switch');
    b.setAttribute('aria-checked', String(actif));
    return b;
  }

  // ───────────── Dessiner ─────────────
  const montrer = (q: string): void => {
    const [n, place] = [corps.querySelector<HTMLElement>(q), element.parentElement];
    if (!n || !place) return;
    const [a, b] = [n.getBoundingClientRect(), place.getBoundingClientRect()];
    // La ligne ouverte reste sous l'en-tête ; tout ce qu'elle déplie se voit, s'il y a la place.
    const cache = tete.offsetHeight + 56;
    if (a.bottom > b.bottom) place.scrollTop += Math.min(a.bottom - b.bottom + 8, Math.max(0, a.top - b.top - cache));
  };
  function peindre(force = false): void {
    const c = s.recolte.atelier;
    vue = c === null ? null : lireAtelier(etat(), c);
    if (c !== id && id && s.nommer.edition?.cle === `objet/${id}`) s.nommer.edition = null;
    if (!vue) { id = ''; return champ.montrer(null, ''); }
    const v = vue;
    const cle0 = lieu(v);
    const ecrit = cle0 !== null && aPancarte(cle0) && s.nommer.edition?.cle === cle0;
    if (!ecrit) avis = '';
    if (id !== v.objetId) {
      [id, combien, parle, choisi, vu, teteVue] = [v.objetId, 1, null, null, '', ''];
      plis.refermer();
      peintre.oublier(element);
      images.clear();
      element.parentElement?.scrollTo?.({ top: 0 });
    }
    corps.hidden = ecrit;
    champ.montrer(ecrit ? cle0 : null, avis);
    const nom = cle0 === null ? undefined : nomDonne(etat(), cle0);
    contenu.titre = nom ?? v.nom;
    const t = JSON.stringify([v.nom, v.dit, nom, cle0 !== null && aPancarte(cle0), ecrit]);
    if (t !== teteVue) {
      teteVue = t;
      const e = entreeDehors(v.type) ?? entreeMeuble(v.type);
      tete.replaceChildren(e ? image(`tete/${v.type}`, () => vignette(peintre, e)) : idee('travail', 'nul-atelier'), h('div', '', ...titre(v), h('p', 'infos-atelier', info('artisan', v.dit))));
    }
    const ouverte = v.sections.flatMap((x) => x.choses).find((x) => x.recette === plis.choisi(SEUL));
    const cle = JSON.stringify([v, ouverte && lireGarde(etat(), v, ouverte), cle0 !== null && aPancarte(cle0), ecrit, avis]);
    if (cle === vu && !force) return;
    vu = cle;
    if (ouverte) combien = Math.min(combien, dUnCoup(v, ouverte).max);
    // Le clavier reste où il est ; après un clic, il n'est à aucun bouton (`tenirClavier.ts`).
    const tenait = cleTenue(corps);
    corps.replaceChildren(...dedans(v).filter((x): x is HTMLElement => !!x));
    // Plus haute ou plus basse : la page rend sa place à la carte, et l'atelier reste en vue.
    const haut = element.offsetHeight;
    if (haut !== hauteur) { hauteur = haut; s.version++; }
    rendreLeClavier(corps, tenait);
  }
  const contenu = {
    titre: '', corps: element,
    rafraichir: () => { if (!appui) peindre(); },
    suivre(maintenant: number) {
      if (maintenant < prochain || appui) return;
      prochain = maintenant + RELIRE;
      peindre();
    },
    /** On l'a fermée : la question qui y restait n'attend pas la prochaine fois. */
    fermee: () => void std.oublierQuestion(),
  };
  return contenu;
}
