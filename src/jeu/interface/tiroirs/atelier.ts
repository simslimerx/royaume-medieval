import type { Peintre } from '../../../catalogue/peintre';
import { METIERS } from '../../../donnees/metiers';
import type { IdRessource } from '../../../donnees/ressources';
import { nombre, quantiteEnClair } from '../../../economie';
import { type ChoseVue, type DabordVu, type MatiereVue, type OuvrageVue, type QuiVue, type SansVu, type SuiteVue, type VueAtelier, PAR_CHOSE, assezPour, commander, commanderLesDeux, dOuVient, dabordVu, direCommande, direSortie, encorePossible, lireAtelier, lireGarde, derniere, oublier, petit, presser as prioriser, reglerGarde, renoncer } from '../atelier';
import { fautDemander } from '../demander';
import { bouton, h } from '../dom';
import { icone } from '../icones';
import { allerA, avancerOuvrage, chercherMetier, gens, menerFournee, reglerAtelier, retirerAvis } from '../lectures';
import { insecables, nouer } from '../mode';
import { iconeRoyaume } from '../royaume/icones';
import { imageRessource, portrait } from '../royaume/images';
import { entreeMeuble } from '../meubler/rubriques';
import { vignette } from './etagere';
import { type BoutonStandard, creerStandard } from '../royaume/standard';
import type { Session } from '../session';
import type { Contenu } from './contenus';

/**
 * La fenêtre d'un atelier : une ligne par chose, ses matières, sa durée, Commander. Elle s'ouvre là où s'ouvre une fiche ; ce qu'elle dit vient de `atelier.ts`.
 * Une seule chose dépliée à la fois. Rien ne se redessine tant que rien ne change, ni sous le doigt.
 */
type Rendu = Parameters<Session['recolte']['appliquer']>[0];
const RELIRE = 500;
const SEUL = 'chose';

/** `ranger` : ouvre Construire sur les rangements ; `babillard` : un babillard en main. */
export function tiroirAtelier(s: Session, peintre: Peintre, { ranger, babillard }: { ranger: () => void; babillard: () => void }): Contenu & { suivre(maintenant: number): void } {
  const [tete, corps] = [h('header', 'tete-atelier'), h('div', 'corps-atelier')];
  const element = h('div', 'atelier std-r hors-r', tete, corps);
  const std = creerStandard({ peindre: () => peindre(true), voir: () => () => {} });
  const { plis } = std;
  /** Ce que l'on montre, ce qui est à l'écran, combien on en veut, la matière dont on parle. */
  let vue: VueAtelier | null = null;
  let [id, vu, teteVue, prochain, appui] = ['', '', '', 0, false];
  let combien = 1;
  let hauteur = 0;
  let parle: IdRessource | null = null;
  /** Qui le fera ; null : celui que le jeu propose. */
  let choisi: string | null = null;
  element.addEventListener('pointerdown', () => { appui = true; });
  for (const fin of ['pointerup', 'pointercancel', 'pointerleave'] as const) element.addEventListener(fin, () => { appui = false; });
  // On touche autre chose : une question restée ouverte s'en va.
  element.addEventListener('click', (e) => { const b = (e.target as Element | null)?.closest?.<HTMLElement>('button'); if (!b?.dataset.cle?.startsWith('oui/')) std.oublierQuestion(b?.dataset.cle); }, { capture: true });

  // ───────────── Les images : gardées d'un dessin à l'autre, elles ne clignotent pas ─────────────
  const images = new Map<string, HTMLElement>();
  const image = (cle: string, faire: () => HTMLElement): HTMLElement => { let e = images.get(cle); if (!e) images.set(cle, (e = faire())); return e; };
  const dessin = (ou: string, r: IdRessource): HTMLElement => image(`${ou}/${r}`, () => imageRessource(peintre, r));
  /** Ce qui sort de l'atelier : une matière, ou un meuble tel qu'on le verra. */
  const produit = (ou: string, x: { ressource: IdRessource; meuble?: string }): HTMLElement => { const e = x.meuble === undefined ? undefined : entreeMeuble(x.meuble); return e ? image(`${ou}/${x.meuble}`, () => vignette(peintre, e)) : dessin(ou, x.ressource); };
  const tete1 = (ou: string, q: QuiVue | null): Element => {
    const g = q && gens(s.partie.etat).find((x) => x.id === q.id);
    return g ? image(`${ou}/${g.id}`, () => portrait(peintre, g.id, g.nom, g.personne)) : h('span', 'nul-atelier', icone('moi'));
  };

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
    if (!faire(commanderLesDeux(etat(), vue!.objetId, c.recette, n, pour), `C’est noté : d’abord ${petit(d.nom)}, puis ${petit(c.nom)}.`)) return;
    combien = 1;
    plis.refermer();
    plis.basculer('suite');
    element.parentElement?.scrollTo?.({ top: 0 });
    peindre(true);
  };
  /** « Les deux », et la question dessous dès cent pièces pour l'ensemble. */
  const lesDeux = (c: ChoseVue, n: number, d: DabordVu, cle: string, ouvert: boolean, pour?: string): { bouton: HTMLButtonElement; question: HTMLElement[] } => {
    const valeur = c.valeur * n + d.valeur;
    return std.demanderOui({ bouton: { texte: ouvert ? 'Commander les deux' : 'Les deux', cle, dit: `Commander les deux : ${petit(d.nom)}, puis ${petit(c.nom)}`, faire: () => lancerLesDeux(c, n, d, pour) }, question: 'Commander les deux ?', sous: `Pour ${nombre(valeur)} pièces de matières`, sansRetour: fautDemander({ cout: valeur }) });
  };
  const lancer = (c: ChoseVue, n: number): void => {
    const avant = vue!;
    const pour = pourQui(c);
    const r = commander(etat(), avant.objetId, c.recette, n, pour);
    const apres = r.ok && lireAtelier(r.etat, avant.objetId);
    if (faire(r, apres ? direCommande(avant, apres, c, n, pour) : undefined)) { combien = 1; element.parentElement?.scrollTo?.({ top: 0 }); peindre(true); }
  };
  /** Commander, et la question dessous dès cent pièces de matières. */
  const demande = (c: ChoseVue, n: number, cle: string, ouvert: boolean): { bouton: HTMLButtonElement; question: HTMLElement[] } => {
    const valeur = c.valeur * n;
    const plein = encorePossible(vue!, c.recette) < n;
    const b: BoutonStandard = {
      texte: ouvert && n > 1 ? `Commander ${n}` : 'Commander', cle, dit: `Commander${n > 1 ? ` ${n} fois` : ''} : ${c.nom}${c.empeche ? `. ${c.empeche}` : ''}`, clair: !assezPour(c, n), inactif: !!c.empeche || plein, faire: () => lancer(c, n),
    };
    return std.demanderOui({ bouton: b, question: n > 1 ? `Commander ${n} fois ?` : 'Commander ?', sous: `Pour ${nombre(valeur)} pièces de matières`, sansRetour: fautDemander({ cout: valeur }) });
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
  const direMatiere = (m: MatiereVue, n: number): string => `${quantiteEnClair(m.ressource, m.faut * n)}, tu en as ${nombre(m.a)}`;
  /** « 2 » en vert ; « 1 / 2 » en pâle, quand il en manque. */
  const compte = (m: MatiereVue, n: number): (Node | string)[] => (m.a >= m.faut * n ? [nombre(m.faut * n)] : [nombre(m.a), h('small', '', `\u00a0/\u00a0${nombre(m.faut * n)}`)]);
  const matieres = (ou: string, l: readonly MatiereVue[], temps = ''): HTMLElement => h('span', 'mats-atelier', ...l.map((m) => {
    const e = h('span', m.a >= m.faut ? 'oui' : 'non', dessin(ou, m.ressource), ...compte(m, 1));
    e.setAttribute('role', 'img');
    e.setAttribute('aria-label', direMatiere(m, 1));
    return e;
  }), temps ? h('span', '', nouer(temps)) : null);
  const cases = (c: ChoseVue): HTMLElement => h('div', 'cases-atelier', ...c.matieres.map((m) => {
    const assez = m.a >= m.faut * combien;
    const e = bouton(assez ? '' : 'non', () => { parle = m.ressource; peindre(true); }, dessin(`cases/${c.recette}`, m.ressource), h('span', '', h('b', '', ...compte(m, combien)), nouer(`${m.nom}${assez ? `, tu en as ${nombre(m.a)}` : ''}`)));
    e.dataset.cle = `matiere/${m.ressource}`;
    e.setAttribute('aria-label', `${m.nom} : il en faut ${nombre(m.faut * combien)}, tu en as ${nombre(m.a)}`);
    return e;
  }));
  const phrase = (texte: string, classe = ''): HTMLElement => h('p', `sous-atelier ${classe}`.trim(), insecables(texte));
  function qui(c: ChoseVue): HTMLElement {
    const q = c.qui;
    if (c.mains.length > 1) {
      const pris = c.mains.find((x) => x.id === choisi) ?? c.mains[0]!;
      const s2 = h('div', 'segments mains-atelier', ...c.mains.map((x) => {
        const b = bouton('', () => { choisi = x.id; peindre(true); }, h('b', '', x.nom), h('span', '', nouer(`${x.temps}${c.sort.meuble ? '' : `, ${nombre(x.quantite)}`}`)));
        b.dataset.cle = `qui/${x.id}`;
        b.setAttribute('aria-pressed', String(x === pris));
        b.setAttribute('aria-label', `${x.toi ? 'Tu le feras' : `${x.nom} le fera`} : ${x.temps}${c.sort.meuble ? '' : `, ${quantiteEnClair(c.sort.ressource, x.quantite)}`}`);
        return b;
      }));
      s2.setAttribute('role', 'group');
      s2.setAttribute('aria-label', 'Qui le fera');
      return s2;
    }
    const p = h('p', '', h('b', '', q ? (q.toi ? 'Tu le feras' : `${q.nom} le fera`) : `Il faut ${c.metier}`), h('span', 'doux', nouer(`${c.temps}, ${direSortie(c.sort)}`)));
    return h('div', 'ligne-r qui-atelier', tete1('qui', q), p);
  }
  function garde(c: ChoseVue): HTMLElement[] {
    if (c.sort.meuble) return [phrase('Fini, il ira en réserve : tu le placeras quand tu veux, dans Construire.')];
    const g = lireGarde(etat(), vue!, c);
    if (!g) return [];
    if (!g.ici) return [h('div', 'ligne-r', h('p', '', h('b', '', 'Toujours en garder'), h('span', 'doux', insecables('Aucun rangement ne garde cela'))), std.bouton({ texte: 'Poser', cle: 'garder/poser', dit: 'Poser un rangement', clair: true, faire: ranger }))];
    const { ici } = g;
    const regler = (n: number) => (): void => void faire(reglerGarde(etat(), g, n));
    const ou = g.lieux > 1 ? `, dans ${g.lieux} rangements` : g.garder ? ` : ${petit(ici.nom)}` : '';
    return [h('div', 'ligne-r', h('p', '', h('b', '', 'Toujours en garder'), h('span', 'doux', insecables(`Tu en as ${nombre(g.la)}${ou}`))),
      compteur('garder', `En garder, ${c.nom}`, nombre(g.garder), ici.garder > 0 ? regler(ici.garder - g.pas) : null, ici.garder < ici.auPlus ? regler(ici.garder + g.pas) : null)),
    ...(g.garder && g.empeche ? [phrase(`${g.empeche}.`, 'manque-r')] : [])];
  }
  /** Dépliée : les matières en cases, qui, combien, garder. */
  function detail(c: ChoseVue): HTMLElement {
    const manque = c.matieres.find((m) => m.ressource === parle) ?? c.matieres.find((m) => m.a < m.faut * combien);
    const max = Math.max(1, Math.min(PAR_CHOSE, encorePossible(vue!, c.recette)));
    const d = c.empeche || assezPour(c, combien) ? null : dabordVu(etat(), vue!.objetId, c.recette, combien, pourQui(c));
    const { bouton: b, question } = d ? lesDeux(c, combien, d, `deux-n/${c.recette}`, true, pourQui(c)) : demande(c, combien, `commander-n/${c.recette}`, true);
    b.classList.add('tout');
    const changer = (n: number) => (): void => { combien = n; peindre(true); };
    return h('div', 'detail-atelier', cases(c), d ? h('p', 'sous-atelier', h('b', '', nouer(d.phrase)), h('br', ''), nouer(`${d.nom}, ${d.temps}`)) : manque ? phrase(dOuVient(etat(), manque.ressource)) : null, qui(c),
      h('div', 'acte-atelier', compteur('combien', `Combien, ${c.nom}`, String(combien), combien > 1 ? changer(combien - 1) : null, combien < max ? changer(combien + 1) : null), b), ...question,
      !d && !c.empeche && !assezPour(c, combien) ? phrase('Commandé, il attendra ce qui manque. Le reste passe avant.') : null, ...garde(c));
  }
  function ligne(c: ChoseVue, seule: boolean): HTMLElement[] {
    const ouverte = seule || plis.choisi(SEUL) === c.recette;
    const assez = assezPour(c, 1);
    const nom = bouton('nom-atelier', () => { if (seule) return; plis.choisir(SEUL, c.recette); [combien, parle, choisi] = [1, null, null]; peindre(true); if (plis.choisi(SEUL)) montrer('.detail-atelier'); }, h('b', '', nouer(c.nom)), matieres(`ligne/${c.recette}`, c.matieres, c.temps), c.dabord && !ouverte ? h('span', 'doux', nouer(c.dabord.phrase)) : null);
    nom.dataset.cle = `chose/${c.recette}`;
    if (!seule) nom.setAttribute('aria-expanded', String(ouverte));
    const d = ouverte ? null : c.dabord ? lesDeux(c, 1, c.dabord, `deux/${c.recette}`, false) : demande(c, 1, `commander/${c.recette}`, false);
    return [h('div', `ligne-r${assez || ouverte ? '' : ' pale-atelier'}`, produit(`chose/${c.recette}`, c.sort), nom, d?.bouton ?? null), ...(d?.question ?? []), ...(ouverte ? [detail(c)] : [])];
  }
  const petits = (...l: (BoutonStandard | null)[]): HTMLElement => h('div', 'petits-atelier', ...l.map((b) => b && std.bouton(b)));
  function ouvrage(o: OuvrageVue): HTMLElement[] {
    const la = plis.choisi('ouvrage') === 'cours';
    const nom = bouton('nom-atelier', () => { plis.choisir('ouvrage', 'cours'); peindre(true); }, h('b', '', nouer(`${o.nom}${o.fois > 1 ? `, ${o.fois} fois` : ''}`)), h('span', `doux${o.mal ? ' manque-r' : ''}`, nouer(`${o.etat}${o.afin ? `, pour : ${petit(o.afin)}` : ''}`)), std.jauge(o.part));
    nom.dataset.cle = 'ouvrage/cours';
    nom.setAttribute('aria-expanded', String(la));
    const { id: f } = o;
    return [h('div', 'ligne-r', produit('cours', o.sort), nom), ...(la ? [
      ...(o.matieres.length ? [h('p', 'sous-atelier', 'Déjà apporté : ', matieres('apporte', o.matieres))] : []),
      petits(o.mener ? { texte: 'M’en occuper', cle: 'cours/mener', dit: 'M’en occuper maintenant', clair: true, faire: () => void faire(menerFournee(etat(), f), 'Tu t’en occupes.') } : null,
        { texte: o.presse ? 'Prioritaire' : 'Priorité', cle: 'cours/priorite', dit: o.presse ? 'Retirer la priorité' : 'Mettre en priorité, avant ses autres travaux', clair: true, faire: () => void faire(prioriser(etat(), o), o.presse ? 'Ce n’est plus une priorité.' : 'Ce sera fait avant les autres travaux.') },
        o.annulable ? { texte: 'Y renoncer', cle: 'cours/annuler', dit: `Y renoncer${o.fois > 1 ? `, ${o.fois} fois` : ''} : ce qui est dedans revient à terre`, clair: true, faire: () => void faire(renoncer(etat(), f), 'C’est arrêté : les matières sont à terre, à côté.') } : o.fois > 1 ? { texte: 'La dernière', cle: 'cours/derniere', dit: 'Celle-ci sera la dernière', clair: true, faire: () => void faire(derniere(etat(), o), 'Celle-ci sera la dernière.') } : null),
    ] : [])];
  }
  function suivant(x: SuiteVue, rang: number): HTMLElement[] {
    const cle = `suite/${x.id}`;
    const la = plis.choisi('ouvrage') === cle;
    const nom = bouton('nom-atelier', () => { plis.choisir('ouvrage', cle); peindre(true); }, h('b', '', nouer(`${x.nom}${x.fois > 1 ? `, ${x.fois} fois` : ''}`)), h('span', 'doux', nouer(`${x.etat}${x.par ? `, par ${x.par}` : ''}${x.afin ? `, pour : ${petit(x.afin)}` : ''}`)));
    nom.dataset.cle = cle;
    nom.setAttribute('aria-expanded', String(la));
    return [h('div', 'ligne-r', produit(cle, x.sort), nom), ...(la ? [petits({ texte: 'Plus tôt', cle: `${cle}/tot`, dit: `Faire plus tôt : ${x.nom}`, clair: true, inactif: rang < 1, faire: () => void faire(avancerOuvrage(etat(), x.id), 'Ce sera fait plus tôt.') }, { texte: 'Oublier', cle: `${cle}/oublier`, dit: `Oublier : ${x.nom}`, clair: true, faire: () => void faire(oublier(etat(), x), 'C’est oublié.') })] : [])];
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
    const seule = v.sections.length === 1 && v.sections[0]!.choses.length === 1;
    const reste = v.suite.reduce((n, x) => n + x.fois, 0);
    return [
      v.probleme ? cadre(h('div', 'ligne-r mal-r', iconeRoyaume('alerte'), h('p', 'manque-r', insecables(v.probleme)))) : null,
      v.sans ? cadre(h('div', 'ligne-r', h('span', 'nul-atelier', icone('moi')), h('p', '', h('b', '', v.sans.titre), h('span', 'doux', insecables(v.sans.sous))), appeler(v, v.sans))) : null,
      v.note ? phrase(v.note) : null,
      v.ouvrage || reste ? std.rangees(reste ? [{ cle: 'suite', titre: v.ouvrage ? 'Ensuite' : 'En attente', droite: String(reste), dAvance: !v.ouvrage, dedans: () => v.suite.flatMap((x, i) => suivant(x, i)) }] : [], '', v.ouvrage ? ouvrage(v.ouvrage) : []) : null,
      ...v.sections.map(({ titre, choses }) => h('section', '', h('h2', '', titre), cadre(...choses.flatMap((c) => ligne(c, seule))))),
      v.seul ? cadre(interrupteur(v, v.seul)) : null,
      h('div', 'pied-atelier', std.bouton({ texte: 'Aller', cle: 'aller', dit: 'Aller à côté : il s’y rend, puis reprend ce qu’il faisait', clair: true, faire: () => void faire(allerA(etat(), v.ou), 'Il y va.') }),
        std.bouton({ texte: 'Modifier', cle: 'modifier', dit: 'Modifier : ouvrir Construire', clair: true, faire: () => { s.nouvelleAction(); s.modifier(s.camera.versEcran(v.ou)); } })),
    ];
  }
  function interrupteur(v: VueAtelier, { nom, actif }: NonNullable<VueAtelier['seul']>): HTMLElement {
    const b = bouton('seul-atelier', () => void faire(reglerAtelier(etat(), v.objetId, !actif), actif ? `${nom} attendra tes ordres.` : `${nom} s’y mettra dès qu’il y a de quoi.`), h('span', '', h('b', '', `${nom} travaille sans ordre`), h('small', '', actif ? 'Dès qu’il y a de quoi' : 'Pour le moment, sur ordre seulement')), h('i', ''));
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
    if (!vue) return;
    const v = vue;
    if (id !== v.objetId) {
      [id, combien, parle, choisi, vu, teteVue] = [v.objetId, 1, null, null, '', ''];
      plis.refermer();
      peintre.oublier(element);
      images.clear();
      element.parentElement?.scrollTo?.({ top: 0 });
    }
    contenu.titre = v.nom;
    const t = JSON.stringify([v.nom, v.dit, v.qui?.id]);
    if (t !== teteVue) {
      teteVue = t;
      tete.replaceChildren(tete1('tete', v.qui), h('div', '', h('h2', '', v.nom), h('p', '', insecables(v.dit))));
    }
    const ouverte = v.sections.flatMap((x) => x.choses).find((x, _, l) => l.length === 1 || x.recette === plis.choisi(SEUL));
    const cle = JSON.stringify([v, ouverte && lireGarde(etat(), v, ouverte)]);
    if (cle === vu && !force) return;
    vu = cle;
    if (ouverte) combien = Math.max(1, Math.min(combien, encorePossible(v, ouverte.recette)));
    const actif = document.activeElement as HTMLElement | null;
    const garder = actif && corps.contains(actif) ? actif.dataset.cle : undefined;
    corps.replaceChildren(...dedans(v).filter((x): x is HTMLElement => !!x));
    // Plus haute ou plus basse : la page rend sa place à la carte, et l'atelier reste en vue.
    const haut = element.offsetHeight;
    if (haut !== hauteur) { hauteur = haut; s.version++; }
    if (garder) [...corps.querySelectorAll<HTMLElement>('[data-cle]')].find((x) => x.dataset.cle === garder)?.focus({ preventScroll: true });
  }
  const contenu = {
    titre: '', corps: element,
    rafraichir: () => { if (!appui) peindre(); },
    suivre(maintenant: number) {
      if (maintenant < prochain || appui) return;
      prochain = maintenant + RELIRE;
      peindre();
    },
  };
  return contenu;
}
