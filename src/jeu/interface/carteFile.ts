import { indiquerSuite } from './defilement';
import type { Peintre } from '../../catalogue/peintre';
import type { Vec } from '../../rendu/contrat';
import type { EtatJeu } from '../contrat';
import { bouton, h } from './dom';
import { lireFile, toutArreter } from './file';
import { dessinerFile, fileRepliee } from './fileBulle';
import { type NomIcone, icone } from './icones';
import { ID_JOUEUR, trousse } from './lectures';
import { insecables } from './mode';
import { imageRessource } from './royaume/images';
import type { Session } from './session';
import { cleTenue, rendreLeClavier } from './tenirClavier';

type Rendu = ReturnType<typeof toutArreter>;

/** « Fabriquer ce qui manque aux entrepôts » : la case de chacun de ses ouvriers. Sans `regler` : on lit. */
export function caseAFabriquer(cle: string, coche: boolean, regler?: (oui: boolean) => void): HTMLElement {
  const b = bouton('case-file', () => regler?.(!coche), h('span', 'boite-case'), h('span', '', insecables('Fabriquer ce qui manque aux entrepôts')));
  b.setAttribute('role', 'checkbox');
  b.setAttribute('aria-checked', String(coche));
  b.dataset.cle = cle;
  b.disabled = !regler;
  return b;
}
/** « Ce que je fais », la petite bulle sous les petites barres : le travail du moment en tête, le reste replié, « Tout arrêter » au pied. */
export function creerCarteFile(s: Session, peintre: Peintre, o: { voir(ou: Vec): void }): { element: HTMLElement; suivre(maintenant: number): void } {
  const tete = h('div', 'tete-bulle');
  const corps = h('div', 'corps-file corps-bulle');
  corps.dataset.sens = 'y';
  const fermer = bouton('fermer', () => s.montrerFile(false), icone('croix'));
  fermer.setAttribute('aria-label', 'Fermer');
  const arreter = bouton('tout-bulle', () => void agir(toutArreter, lireFile(s.partie.etat)?.ordres ? 'Il oublie tous ses ordres.' : 'Il n’y va plus.'), 'Tout arrêter');
  const fil = h('i', 'fil-suite');
  indiquerSuite(corps, fil);
  const element = h('div', 'carte-file', tete, fermer, corps, arreter, fil);
  element.hidden = true;
  element.setAttribute('role', 'dialog');
  element.setAttribute('aria-label', 'Ce que je fais');
  let vue = fileRepliee();
  let vu = '';
  let prochain = 0;
  /** Un doigt est posé : on ne remplace pas ce qu'il touche. */
  let appui = false;
  element.addEventListener('pointerdown', () => { appui = true; });
  for (const fin of ['pointerup', 'pointercancel', 'pointerleave'] as const) element.addEventListener(fin, () => { appui = false; });
  const refaire = (): void => { [prochain, appui] = [0, false]; };
  const agir = (ordre: (etat: EtatJeu) => Rendu, dit: string): EtatJeu | null => {
    s.nouvelleAction();
    const fait = s.recolte.appliquer(ordre(s.partie.etat));
    if (fait && !s.message) s.avis(dit);
    refaire();
    return fait ? s.partie.etat : null;
  };
  const ouvrirMenu = (ouvrir: () => void) => (): void => {
    s.montrerFile(false);
    ouvrir();
  };
  const page = (cle: string, nom: string, dessin: NomIcone, ouvrir: () => void): HTMLElement => {
    const b = bouton('ligne-bulle va-bulle', ouvrirMenu(ouvrir), icone(dessin), h('b', '', nom), h('i', 'suite-cran'));
    b.dataset.cle = `file/${cle}`;
    return b;
  };
  return {
    element,
    suivre(maintenant) {
      const la = s.fileOuverte && s.visite && !s.tiroir;
      if (element.hidden === la) {
        element.hidden = !la;
        [vu, vue, prochain] = ['', fileRepliee(), 0];
        corps.scrollTop = 0;
      }
      if (!la || maintenant < prochain || appui) return;
      prochain = maintenant + 500;
      const f = lireFile(s.partie.etat);
      if (!f) return s.montrerFile(false);
      const aDesOutils = trousse(s.partie.etat, ID_JOUEUR).length > 0;
      const arrondi = (x?: number): number | undefined => x && Math.round(x * 100);
      const { maintenant: m } = f;
      const cle = JSON.stringify([m.nom, m.avant, arrondi(m.part), m.suivi?.cle, m.suivi?.detail, m.suivi?.rang, [...f.ensuite, ...f.apres].map((l) => [l.cle, l.nom, l.detail, l.rang, arrondi(l.part)]), f.mobile, f.range, f.fabrique, f.ordres, aDesOutils, vue]);
      arreter.hidden = !f.ordres && !f.voyage;
      arreter.textContent = f.ordres ? 'Tout arrêter' : 'Arrêter le voyage';
      if (cle === vu) return;
      vu = cle;
      // Le bouton que l'on vient de toucher reste sous le doigt quand sa ligne change de place.
      const boutons = (): number | undefined => corps.querySelector<HTMLElement>('.outils-bulle')?.offsetTop;
      const [haut, avant, tenu] = [corps.scrollTop, boutons(), cleTenue(element)];
      peintre.oublier(element);
      const dessin = dessinerFile(f, vue, { dessin: (id) => imageRessource(peintre, id), agir, voir: o.voir, refaire });
      tete.replaceChildren(...dessin.tete);
      corps.replaceChildren(...dessin.corps,
        page('besoins', 'Besoins', 'moi', () => s.recolte.ouvrir({ personneId: ID_JOUEUR })),
        ...(aDesOutils ? [page('outils', 'Outils', 'marteau', () => s.recolte.ouvrirMenu({ trousse: ID_JOUEUR }))] : []));
      const apres = boutons();
      corps.scrollTop = haut + (avant !== undefined && apres !== undefined ? apres - avant : 0);
      rendreLeClavier(element, tenu);
      // À l'ouverture seulement : ensuite, celui qui fait défiler la liste reste où il est.
      if (avant === undefined) corps.querySelector('.outils-bulle')?.scrollIntoView({ block: 'nearest' });
    },
  };
}
