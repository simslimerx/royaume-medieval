import type { Peintre } from '../../catalogue/peintre';
import type { IdRessource } from '../../donnees/ressources';
import type { Vec } from '../../rendu/contrat';
import type { EtatJeu } from '../contrat';
import { raccourcir } from './deuxLignes';
import { bouton, h } from './dom';
import { type FileJoueur, type LigneFile, deplacerOrdre, lireFile, ordreDAbord, oublierOrdre, toutArreter } from './file';
import { type NomIcone, icone } from './icones';
import { ID_JOUEUR, reglerFabrication, reglerRangementAuto, trousse } from './lectures';
import { insecables, nouer } from './mode';
import { imageRessource } from './royaume/images';
import type { Session } from './session';

type Rendu = ReturnType<typeof toutArreter>;
export interface GestesFile {
  /** Absent : on lit, sans rien changer. */
  agir?(ordre: (etat: EtatJeu) => Rendu, dit: string): void;
  voir(ou: Vec): void;
  /** La ligne dépliée, qui montre ses boutons. */
  choisie: string | null;
  choisir(cle: string | null): void;
}
const RIEN_A_FAIRE = 'Rien à faire : tiens le doigt sur un arbre, un champ, un chantier.';
const RIEN_A_FAIRE_COURT = 'Tiens le doigt sur un arbre ou un champ';
const AUCUN_ORDRE = 'Aucun ordre ensuite : tiens le doigt sur un arbre, un champ, un chantier.';

/** « Fabriquer ce qui manque aux entrepôts » : la même case pour le personnage du joueur et pour chacun de ses ouvriers. Sans `regler` : on lit. */
export function caseAFabriquer(cle: string, coche: boolean, regler?: (oui: boolean) => void): HTMLElement {
  const b = bouton('ligne-file case-file', () => regler?.(!coche), h('span', 'boite-case'), h('span', '', insecables('Fabriquer ce qui manque aux entrepôts')));
  b.setAttribute('role', 'checkbox');
  b.setAttribute('aria-checked', String(coche));
  b.dataset.cle = cle;
  b.disabled = !regler;
  return b;
}
/** La file d'ordres, la même sur la carte et dans la page Royaume : maintenant, ensuite, puis de lui-même. */
export function dessinerFile(dessin: (id: IdRessource, cle: string) => Element, f: FileJoueur, o: GestesFile): HTMLElement {
  const image = (l: { cle?: string; donne?: IdRessource; icone: NomIcone }): Element => (l.donne ? dessin(l.donne, l.cle ?? 'maintenant') : icone(l.icone));
  const jauge = (part: number | undefined): HTMLElement | null => {
    if (part === undefined) return null;
    const plein = h('i', '');
    plein.style.width = `${Math.round(part * 100)}%`;
    return h('span', 'jauge-recolte', plein);
  };
  const outil = (cle: string, ic: NomIcone, dire: string, faire: () => void, inactif = false): HTMLElement => {
    const b = bouton('outil-file action-meuble', faire, icone(ic), h('span', '', dire));
    b.dataset.cle = `file/${cle}`;
    b.disabled = inactif;
    return b;
  };
  const ligne = (l: LigneFile, classe = ''): HTMLElement => {
    const ouverte = o.choisie === l.cle;
    const b = bouton(`ligne-file ${classe}`.trim(), () => o.choisir(ouverte ? null : l.cle), h('span', 'rang-file', l.rang ? String(l.rang) : ''), image(l), h('b', '', l.nom), l.part ? h('span', 'etat-cran', `${Math.round(l.part * 100)} %`) : l.detail ? h('span', 'etat-cran manque', 'Attend') : null, jauge(l.part));
    if (l.detail) b.setAttribute('aria-label', `${l.nom} : ${l.detail}`);
    b.setAttribute('aria-expanded', String(ouverte));
    b.dataset.cle = `file/${l.cle}`;
    if (!ouverte) return b;
    const id = l.ordreId;
    const { agir } = o;
    return h('div', 'file-ouverte', b, l.detail ? h('p', 'raison-file', insecables(l.detail)) : null, h('div', 'actions-meuble', ...(l.ou ? [outil('voir', 'loupe', 'Voir', () => o.voir(l.ou!))] : []),
      ...(id && agir ? [
        outil('monter', 'monter', 'Avant', () => agir((e) => deplacerOrdre(e, id, -1), 'Il le fera plus tôt.'), !f.mobile || l.rang === 1),
        outil('descendre', 'descendre', 'Après', () => agir((e) => deplacerOrdre(e, id, 1), 'Il le fera plus tard.'), !f.mobile || l.rang === f.ordres),
        outil('dabord', 'vite', 'D’abord', () => agir((e) => ordreDAbord(e, id), 'Avant tout le reste.')),
        outil('oter', 'croix', 'Oublier', () => agir((e) => oublierOrdre(e, id), 'C’est oublié.')),
      ] : [])));
  };
  /** La case de ce qu'il fait en dernier, de lui-même. */
  const caseRanger = (): HTMLElement => {
    const { agir } = o;
    const b = bouton('ligne-file case-file', () => agir?.((e) => reglerRangementAuto(e, !f.range), f.range ? 'Il ne rangera plus de lui-même.' : 'Il rangera ce qui traîne.'), h('span', 'boite-case'), h('span', '', insecables('Ranger ce qui traîne quand il n’a rien à faire')));
    b.setAttribute('role', 'checkbox');
    b.setAttribute('aria-checked', String(!!f.range));
    b.dataset.cle = 'file/ranger-seul';
    b.disabled = !agir;
    return b;
  };
  const caseFabriquer = (): HTMLElement => caseAFabriquer('file/fabriquer-seul', !!f.fabrique, o.agir && ((oui) => o.agir!((e) => reglerFabrication(e, ID_JOUEUR, oui), oui ? 'Il fabriquera ce qui manque.' : 'Il ne fabriquera plus de lui-même.')));
  const m = f.maintenant;
  return h('div', 'file-joueur',
    // Le travail du moment, s'il vient d'un ordre, se déplace et s'oublie comme les autres.
    m.suivi ? ligne({ ...m.suivi, ...(m.part !== undefined && { part: m.part }) }, 'maintenant-file')
      : h('div', 'maintenant-file', image(m), h('b', '', m.nom), m.part ? h('span', 'etat-cran', `${Math.round(m.part * 100)} %`) : null, jauge(m.part)),
    ...(m.avant ? [h('p', 'sous', insecables(m.avant))] : []),
    ...(f.ensuite.length ? [h('h4', '', 'Ensuite'), ...f.ensuite.map((l) => ligne(l))] : []),
    ...(f.apres.length || f.range !== undefined ? [h('h4', '', 'Puis, de lui-même'), ...f.apres.map((l) => ligne(l))] : []),
    ...(f.range !== undefined ? [caseRanger(), caseFabriquer()] : []),
    ...(!f.ordres && !f.apres.length && !f.voyage ? [h('p', 'sous', insecables(/^Attend/.test(m.nom) ? RIEN_A_FAIRE : AUCUN_ORDRE))] : []));
}

/** « Ce que je fais », la petite bulle sous les petites barres : le travail du moment en tête, le reste replié, « Tout arrêter » au pied. */
export function creerCarteFile(s: Session, peintre: Peintre, o: { voir(ou: Vec): void }): { element: HTMLElement; suivre(maintenant: number): void } {
  const tete = h('div', 'tete-bulle');
  const corps = h('div', 'corps-file');
  corps.dataset.sens = 'y';
  const fermer = bouton('fermer', () => s.montrerFile(false), icone('croix'));
  fermer.setAttribute('aria-label', 'Fermer');
  const arreter = bouton('tout-bulle', () => agir(toutArreter, lireFile(s.partie.etat)?.ordres ? 'Il oublie tous ses ordres.' : 'Il n’y va plus.'), 'Tout arrêter');
  const element = h('div', 'carte-file', tete, fermer, corps, arreter);
  element.hidden = true;
  element.setAttribute('role', 'dialog');
  element.setAttribute('aria-label', 'Ce que je fais');
  /** L'ouvrage qui montre ses boutons : un seul à la fois. */
  let choisie: string | null = null;
  /** Ce qui est déplié ; tout est replié à l'ouverture. */
  let plis = { suite: false, seul: false };
  let vu = '';
  let prochain = 0;
  /** Un doigt est posé : on ne remplace pas ce qu'il touche. */
  let appui = false;
  element.addEventListener('pointerdown', () => { appui = true; });
  for (const fin of ['pointerup', 'pointercancel', 'pointerleave'] as const) element.addEventListener(fin, () => { appui = false; });
  const refaire = (): void => { [prochain, appui] = [0, false]; };
  const agir = (ordre: (etat: EtatJeu) => Rendu, dit: string): void => {
    s.nouvelleAction();
    if (s.recolte.appliquer(ordre(s.partie.etat)) && !s.message) s.avis(dit);
    refaire();
  };
  const ouvrirMenu = (ouvrir: () => void) => (): void => {
    s.montrerFile(false);
    ouvrir();
  };
  const jauge = (part: number): HTMLElement => {
    const plein = h('i', '');
    plein.style.width = `${Math.round(part * 100)}%`;
    return h('span', 'jauge-recolte', plein);
  };
  const image = (l: { donne?: IdRessource; icone: NomIcone }): Element => (l.donne ? imageRessource(peintre, l.donne) : icone(l.icone));
  const outils = (f: FileJoueur, l: LigneFile): HTMLElement => {
    const { ou, ordreId: id, rang } = l;
    const outil = (cle: string, nom: string, faire: () => void, inactif = false): HTMLElement => {
      const b = bouton(`outil-bulle ${cle}-bulle`, faire, nom);
      b.dataset.cle = `file/${cle}`;
      b.disabled = inactif;
      return b;
    };
    const deplacer = (sens: -1 | 1, dit: string) => (): void => {
      agir((e) => deplacerOrdre(e, id!, sens), dit);
      // L'ordre est redonné : on le retrouve à sa nouvelle place, encore ouvert, pour le déplacer encore.
      const g = lireFile(s.partie.etat);
      const la = g && [...(g.maintenant.suivi ? [g.maintenant.suivi] : []), ...g.ensuite].find((x) => x.rang === rang! + sens);
      if (la?.nom === l.nom) choisie = la.cle;
    };
    return h('div', 'outils-bulle', ...(ou ? [outil('voir', 'Voir', () => o.voir(ou))] : []), ...(id ? [
      outil('monter', 'Plus tôt', deplacer(-1, 'Il le fera plus tôt.'), !f.mobile || rang === 1),
      outil('descendre', 'Plus tard', deplacer(1, 'Il le fera plus tard.'), !f.mobile || rang === f.ordres),
      outil('oter', 'Oublier', () => agir((e) => oublierOrdre(e, id), 'C’est oublié.')),
    ] : []));
  };
  const choisir = (cle: string) => (): void => {
    choisie = choisie === cle ? null : cle;
    refaire();
  };
  const ligne = (f: FileJoueur, l: LigneFile): HTMLElement[] => {
    const ouverte = choisie === l.cle;
    const seul = l.ordreId === undefined;
    const pour = l.part ? `${Math.round(l.part * 100)} %` : '';
    const dit = l.detail ? raccourcir(l.detail) : seul ? (pour ? `${pour}, de lui-même` : 'De lui-même') : pour;
    const b = bouton('ligne-bulle', choisir(l.cle), h('span', 'rang-bulle', l.rang ? String(l.rang) : ''), image(l), h('span', 'mots-bulle', h('b', '', nouer(l.nom)), dit ? h('em', l.detail ? 'manque' : '', nouer(dit)) : null), h('i', 'suite-cran'));
    b.setAttribute('aria-label', [l.rang ? `${l.rang}. ${l.nom}` : l.nom, l.detail ?? pour, seul ? 'de lui-même' : ''].filter(Boolean).join(', '));
    b.setAttribute('aria-expanded', String(ouverte));
    b.dataset.cle = `file/${l.cle}`;
    return ouverte ? [b, outils(f, l)] : [b];
  };
  const pli = (cle: keyof typeof plis, nom: string, note: string): HTMLElement => {
    const b = bouton('ligne-bulle pli-bulle', () => {
      plis = { ...plis, [cle]: !plis[cle] };
      refaire();
    }, h('b', '', nom), h('span', '', note), h('i', 'suite-cran'));
    b.setAttribute('aria-expanded', String(plis[cle]));
    b.dataset.cle = `file/pli-${cle}`;
    return b;
  };
  const bascule = (cle: string, nom: string, oui: boolean, regler: (e: EtatJeu) => Rendu, dit: string): HTMLElement => {
    const b = bouton('bascule-triche', () => agir(regler, dit), h('span', '', nom), h('i', ''));
    b.setAttribute('role', 'switch');
    b.setAttribute('aria-checked', String(oui));
    b.dataset.cle = `file/${cle}`;
    return b;
  };
  const page = (cle: string, nom: string, dessin: NomIcone, ouvrir: () => void): HTMLElement => {
    const b = bouton('ligne-bulle va-bulle', ouvrirMenu(ouvrir), icone(dessin), h('b', '', nom), h('i', 'suite-cran'));
    b.dataset.cle = `file/${cle}`;
    return b;
  };
  /** Le travail du moment, à la place du titre. S'il vient d'un ordre, le toucher ouvre ses boutons, comme les autres. */
  const enTete = (f: FileJoueur): HTMLElement[] => {
    const { maintenant: m } = f;
    const { suivi } = m;
    const dit = m.avant ?? (!m.part && /^Attend/.test(m.nom) ? RIEN_A_FAIRE_COURT : suivi?.detail && raccourcir(suivi.detail));
    const mots = h('span', 'mots-bulle', h('b', '', nouer(m.nom)), m.part ? h('span', 'part-bulle', jauge(m.part), h('span', '', `${Math.round(m.part * 100)} %`)) : null, dit ? h('em', '', nouer(dit)) : null);
    if (!suivi) return [h('div', 'moment-bulle', image(m), mots)];
    const b = bouton('moment-bulle', choisir(suivi.cle), image(m), mots);
    b.setAttribute('aria-expanded', String(choisie === suivi.cle));
    b.dataset.cle = 'file/maintenant';
    return choisie === suivi.cle ? [b, outils(f, suivi)] : [b];
  };
  const contenu = (f: FileJoueur, aDesOutils: boolean): HTMLElement[] => {
    const suite = [...f.ensuite, ...f.apres];
    return [
      pli('suite', 'Ensuite', suite.length ? String(suite.length) : 'Rien'),
      ...(!plis.suite ? [] : suite.length ? suite.flatMap((l) => ligne(f, l)) : [h('p', 'vide-bulle', 'Aucun ordre pour le moment')]),
      ...(f.range === undefined ? [] : [
        pli('seul', 'De lui-même', [f.range && 'Range', f.fabrique && 'Fabrique'].filter(Boolean).join(', ') || 'Rien'),
        ...(plis.seul ? [h('div', 'bascules-bulle',
          bascule('ranger-seul', 'Ranger ce qui traîne', f.range, (e) => reglerRangementAuto(e, !f.range), f.range ? 'Il ne rangera plus de lui-même.' : 'Il rangera ce qui traîne.'),
          bascule('fabriquer-seul', 'Fabriquer ce qui manque', !!f.fabrique, (e) => reglerFabrication(e, ID_JOUEUR, !f.fabrique), f.fabrique ? 'Il ne fabriquera plus de lui-même.' : 'Il fabriquera ce qui manque.'))] : []),
      ]),
      page('besoins', 'Besoins', 'moi', () => s.recolte.ouvrir({ personneId: ID_JOUEUR })),
      ...(aDesOutils ? [page('outils', 'Outils', 'marteau', () => s.recolte.ouvrirMenu({ trousse: ID_JOUEUR }))] : []),
    ];
  };
  return {
    element,
    suivre(maintenant) {
      const la = s.fileOuverte && s.visite && !s.tiroir;
      if (element.hidden === la) {
        element.hidden = !la;
        [vu, choisie, prochain, plis] = ['', null, 0, { suite: false, seul: false }];
        corps.scrollTop = 0;
      }
      if (!la || maintenant < prochain || appui) return;
      prochain = maintenant + 500;
      const f = lireFile(s.partie.etat);
      if (!f) return s.montrerFile(false);
      const aDesOutils = trousse(s.partie.etat, ID_JOUEUR).length > 0;
      const arrondi = (x?: number): number | undefined => x && Math.round(x * 100);
      const { maintenant: m } = f;
      const cle = JSON.stringify([m.nom, m.avant, arrondi(m.part), m.suivi?.cle, m.suivi?.detail, m.suivi?.rang, [...f.ensuite, ...f.apres].map((l) => [l.cle, l.nom, l.detail, l.rang, arrondi(l.part)]), f.mobile, f.range, f.fabrique, f.ordres, aDesOutils, plis, choisie]);
      arreter.hidden = !f.ordres && !f.voyage;
      arreter.textContent = f.ordres ? 'Tout arrêter' : 'Arrêter le voyage';
      if (cle === vu) return;
      vu = cle;
      // Le bouton que l'on vient de toucher reste sous le doigt quand sa ligne change de place.
      const boutons = (): number | undefined => corps.querySelector<HTMLElement>('.outils-bulle')?.offsetTop;
      const [haut, avant, tenu] = [corps.scrollTop, boutons(), (document.activeElement as HTMLElement | null)?.closest<HTMLElement>('.carte-file [data-cle]')?.dataset.cle];
      peintre.oublier(element);
      tete.replaceChildren(...enTete(f));
      corps.replaceChildren(...contenu(f, aDesOutils));
      const apres = boutons();
      corps.scrollTop = haut + (avant !== undefined && apres !== undefined ? apres - avant : 0);
      if (tenu) element.querySelector<HTMLElement>(`[data-cle="${CSS.escape(tenu)}"]`)?.focus({ preventScroll: true });
      corps.querySelector('.outils-bulle')?.scrollIntoView({ block: 'nearest' });
    },
  };
}
