import type { Peintre } from '../../catalogue/peintre';
import type { IdRessource } from '../../donnees/ressources';
import type { Vec } from '../../rendu/contrat';
import type { EtatJeu } from '../contrat';
import { bouton, h } from './dom';
import { type FileJoueur, type LigneFile, deplacerOrdre, lireFile, ordreDAbord, oublierOrdre, toutArreter } from './file';
import { type NomIcone, icone } from './icones';
import { ID_JOUEUR, reglerFabrication, reglerRangementAuto, trousse } from './lectures';
import { insecables } from './mode';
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

/** La carte « Ce que je fais », sous la pastille du personnage. */
export function creerCarteFile(s: Session, peintre: Peintre, o: { voir(ou: Vec): void }): { element: HTMLElement; suivre(maintenant: number): void } {
  const corps = h('div', 'corps-file');
  const fermer = bouton('fermer', () => s.montrerFile(false), icone('croix'));
  fermer.setAttribute('aria-label', 'Fermer');
  const motArreter = h('span', '', 'Tout arrêter');
  const arreter = bouton('action-meuble', () => agir(toutArreter, lireFile(s.partie.etat)?.ordres ? 'Il oublie tous ses ordres.' : 'Il n’y va plus.'), icone('croix'), motArreter);
  const besoins = bouton('action-meuble', () => {
    s.montrerFile(false);
    s.recolte.ouvrir({ personneId: ID_JOUEUR });
  }, icone('moi'), h('span', '', 'Ses besoins'));
  const outils = bouton('action-meuble', () => {
    s.montrerFile(false);
    s.recolte.ouvrirMenu({ trousse: ID_JOUEUR });
  }, icone('marteau'), h('span', '', 'Outils'));
  const planches = bouton('action-meuble', () => {
    s.montrerFile(false);
    s.recolte.ouvrirMenu({ scier: null });
  }, icone('couper'), h('span', '', 'Planches'));
  planches.setAttribute('aria-label', 'Scier des planches');
  const element = h('div', 'carte-file', h('div', 'tete-crans', h('p', '', h('b', '', 'Ce que je fais'))), fermer, corps, h('div', 'pied-file actions-meuble', besoins, outils, planches, arreter));
  element.hidden = true;
  element.setAttribute('role', 'dialog');
  element.setAttribute('aria-label', 'Ce que je fais');
  let choisie: string | null = null;
  let vu = '';
  let prochain = 0;
  /** Un doigt est posé : on ne remplace pas ce qu'il touche. */
  let appui = false;
  element.addEventListener('pointerdown', () => { appui = true; });
  for (const fin of ['pointerup', 'pointercancel', 'pointerleave'] as const) element.addEventListener(fin, () => { appui = false; });
  const agir = (ordre: (etat: EtatJeu) => Rendu, dit: string): void => {
    s.nouvelleAction();
    if (s.recolte.appliquer(ordre(s.partie.etat)) && !s.message) s.avis(dit);
    prochain = 0;
  };
  return {
    element,
    suivre(maintenant) {
      const la = s.fileOuverte && s.visite && !s.tiroir;
      if (element.hidden === la) {
        element.hidden = !la;
        [vu, choisie, prochain] = ['', null, 0];
      }
      if (!la || maintenant < prochain || appui) return;
      prochain = maintenant + 500;
      const f = lireFile(s.partie.etat);
      if (!f) return s.montrerFile(false);
      const arrondi = (x?: number): number | undefined => x && Math.round(x * 100);
      const cle = JSON.stringify([f.maintenant.nom, f.maintenant.avant, arrondi(f.maintenant.part), [...f.ensuite, ...f.apres].map((l) => [l.cle, l.nom, l.detail, l.rang, arrondi(l.part)]), f.mobile, f.range, f.fabrique, choisie]);
      arreter.hidden = !f.ordres && !f.voyage;
      motArreter.textContent = f.ordres ? 'Tout arrêter' : 'Arrêter le voyage';
      planches.hidden = !!s.partie.etat.simulation?.seulement;
      outils.hidden = !trousse(s.partie.etat, ID_JOUEUR).length;
      if (cle === vu) return;
      vu = cle;
      const haut = corps.scrollTop;
      peintre.oublier(corps);
      corps.replaceChildren(dessinerFile((id) => imageRessource(peintre, id), f, { agir, voir: o.voir, choisie, choisir(c) { choisie = c; prochain = 0; appui = false; } }));
      corps.scrollTop = haut;
    },
  };
}
