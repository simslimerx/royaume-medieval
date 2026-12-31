import type { IdRessource } from '../../donnees/ressources';
import type { Vec } from '../../rendu/contrat';
import type { EtatJeu } from '../contrat';
import { raccourcir } from './deuxLignes';
import { bouton, h } from './dom';
import { type FileJoueur, type LigneFile, deplacerOrdre, lireFile, oublierOrdre, type toutArreter } from './file';
import { type NomIcone, icone } from './icones';
import { ID_JOUEUR, reglerFabrication, reglerRangementAuto, reglerTravailAuto } from './lectures';
import { nouer } from './mode';

/** Ce que fait le personnage et ce qui l'attend : un seul dessin, pour la bulle de la carte (`carteFile.ts`) et pour « Toi », dans Aujourd'hui. */

type Rendu = ReturnType<typeof toutArreter>;
/** Ce que l'on a ouvert, gardé d'un dessin au suivant. */
export interface VueFile {
  /** L'ouvrage qui montre ses boutons : un seul à la fois. */
  choisie: string | null;
  plis: { suite: boolean; seul: boolean };
}
/** À l'ouverture, tout est replié. */
export const fileRepliee = (): VueFile => ({ choisie: null, plis: { suite: false, seul: false } });
export interface GestesFile {
  dessin(id: IdRessource, cle: string): Element;
  /** Donne l'ordre et rend l'état qui en sort. Absent : on lit, sans rien changer. */
  agir?(ordre: (etat: EtatJeu) => Rendu, dit: string): EtatJeu | null;
  voir(ou: Vec): void;
  /** `vue` a changé : à redessiner. */
  refaire(): void;
}
const RIEN_A_FAIRE = 'Tiens le doigt sur un arbre ou un champ';

export function dessinerFile(f: FileJoueur, vue: VueFile, o: GestesFile): { tete: HTMLElement[]; corps: HTMLElement[] } {
  const jauge = (part: number): HTMLElement => {
    const plein = h('i', '');
    plein.style.width = `${Math.round(part * 100)}%`;
    return h('span', 'jauge-recolte', plein);
  };
  const image = (l: { donne?: IdRessource; icone: NomIcone }, cle: string): Element => (l.donne ? o.dessin(l.donne, cle) : icone(l.icone));
  const outils = (l: LigneFile): HTMLElement => {
    const { ou, ordreId: id, rang } = l;
    const outil = (cle: string, nom: string, faire: () => void, inactif = false): HTMLElement => {
      const b = bouton(`outil-bulle ${cle}-bulle`, faire, nom);
      b.dataset.cle = `file/${cle}`;
      b.disabled = inactif;
      return b;
    };
    const deplacer = (sens: -1 | 1, dit: string) => (): void => {
      const apres = o.agir!((e) => deplacerOrdre(e, id!, sens), dit);
      // L'ordre est redonné : on le retrouve à sa nouvelle place, encore ouvert, pour le déplacer encore.
      const g = apres && lireFile(apres);
      const la = g && [...(g.maintenant.suivi ? [g.maintenant.suivi] : []), ...g.ensuite].find((x) => x.rang === rang! + sens);
      if (la?.nom !== l.nom) return;
      vue.choisie = la.cle;
      o.refaire();
    };
    const { agir } = o;
    return h('div', 'outils-bulle', ...(ou ? [outil('voir', 'Voir', () => o.voir(ou))] : []), ...(id && agir ? [
      outil('monter', 'Plus tôt', deplacer(-1, 'Il le fera plus tôt.'), !f.mobile || rang === 1),
      outil('descendre', 'Plus tard', deplacer(1, 'Il le fera plus tard.'), !f.mobile || rang === f.ordres),
      outil('oter', 'Oublier', () => void agir((e) => oublierOrdre(e, id), 'C’est oublié.')),
    ] : []));
  };
  const choisir = (cle: string) => (): void => {
    vue.choisie = vue.choisie === cle ? null : cle;
    o.refaire();
  };
  const ligne = (l: LigneFile): HTMLElement[] => {
    const ouverte = vue.choisie === l.cle;
    const seul = l.ordreId === undefined;
    const pour = l.part ? `${Math.round(l.part * 100)} %` : '';
    const dit = l.detail ? raccourcir(l.detail) : seul ? (pour ? `${pour}, de lui-même` : 'De lui-même') : pour;
    const b = bouton('ligne-bulle', choisir(l.cle), h('span', 'rang-bulle', l.rang ? String(l.rang) : ''), image(l, l.cle), h('span', 'mots-bulle', h('b', '', nouer(l.nom)), dit ? h('em', l.detail ? 'manque' : '', nouer(dit)) : null), h('i', 'suite-cran'));
    b.setAttribute('aria-label', [l.rang ? `${l.rang}. ${l.nom}` : l.nom, l.detail ?? pour, seul ? 'de lui-même' : ''].filter(Boolean).join(', '));
    b.setAttribute('aria-expanded', String(ouverte));
    b.dataset.cle = `file/${l.cle}`;
    return ouverte ? [b, outils(l)] : [b];
  };
  const pli = (cle: keyof VueFile['plis'], nom: string, note: string): HTMLElement => {
    const b = bouton('ligne-bulle pli-bulle', () => {
      vue.plis = { ...vue.plis, [cle]: !vue.plis[cle] };
      o.refaire();
    }, h('b', '', nom), h('span', '', note), h('i', 'suite-cran'));
    b.setAttribute('aria-expanded', String(vue.plis[cle]));
    b.dataset.cle = `file/pli-${cle}`;
    return b;
  };
  const bascule = (cle: string, nom: string, oui: boolean, regler: (e: EtatJeu) => Rendu, dit: string): HTMLElement => {
    const b = bouton('bascule-triche', () => void o.agir?.(regler, dit), h('span', '', nom), h('i', ''));
    b.setAttribute('role', 'switch');
    b.setAttribute('aria-checked', String(oui));
    b.disabled = !o.agir;
    b.dataset.cle = `file/${cle}`;
    return b;
  };
  /** Le travail du moment, à la place du titre. S'il vient d'un ordre, le toucher ouvre ses boutons, et sa flèche le montre. */
  const enTete = (): HTMLElement[] => {
    const { maintenant: m } = f;
    const { suivi } = m;
    const dit = m.avant ?? (!m.part && /^Attend/.test(m.nom) ? RIEN_A_FAIRE : suivi?.detail && raccourcir(suivi.detail));
    const mots = h('span', 'mots-bulle', h('b', '', nouer(m.nom)), m.part ? h('span', 'part-bulle', jauge(m.part), h('span', '', `${Math.round(m.part * 100)} %`)) : null, dit ? h('em', '', nouer(dit)) : null);
    if (!suivi) return [h('div', 'moment-bulle', image(m, 'maintenant'), mots)];
    const b = bouton('moment-bulle', choisir(suivi.cle), image(m, 'maintenant'), mots, h('i', 'suite-cran'));
    b.setAttribute('aria-expanded', String(vue.choisie === suivi.cle));
    b.dataset.cle = 'file/maintenant';
    return vue.choisie === suivi.cle ? [b, outils(suivi)] : [b];
  };
  const suite = [...f.ensuite, ...f.apres];
  return {
    tete: enTete(),
    corps: [
      pli('suite', 'Ensuite', suite.length ? String(suite.length) : 'Rien'),
      ...(!vue.plis.suite ? [] : suite.length ? suite.flatMap(ligne) : [h('p', 'vide-bulle', 'Aucun ordre pour le moment')]),
      ...(f.range === undefined ? [] : [
        pli('seul', 'De lui-même', [f.range && 'Range', f.fabrique && 'Fabrique', f.travaille && 'Travaille'].filter(Boolean).join(', ') || 'Rien'),
        ...(vue.plis.seul ? [h('div', 'bascules-bulle',
          bascule('ranger-seul', 'Ranger ce qui traîne', f.range, (e) => reglerRangementAuto(e, !f.range), f.range ? 'Il ne rangera plus de lui-même.' : 'Il rangera ce qui traîne.'),
          bascule('fabriquer-seul', 'Fabriquer ce qui manque', !!f.fabrique, (e) => reglerFabrication(e, ID_JOUEUR, !f.fabrique), f.fabrique ? 'Il ne fabriquera plus de lui-même.' : 'Il fabriquera ce qui manque.'),
          bascule('travailler-seul', 'Prendre le travail qui attend', !!f.travaille, (e) => reglerTravailAuto(e, !f.travaille), f.travaille ? 'Il attendra tes ordres.' : 'Il prendra le travail qui attend.'))] : []),
      ]),
    ],
  };
}
