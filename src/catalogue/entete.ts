import { ADRESSES, VERSION } from './config';
import { bouton, h, lien, lienPage } from './dom';
import { type Moment, habiller, momentAffiche, retenirMoment } from './moment';

/** Première ligne de l'en-tête, commune au catalogue et à la planche de style. */
export function creerTitre(nom: string, liens: { texte: string; adresse: string }[], auChangement: (nuit: boolean) => void): HTMLElement {
  const titre = lien('#accueil', 'marque', h('span', 'marque-nom', h('strong', '', 'Royaume médiéval'), h('span', '', nom)), h('small', '', VERSION));
  const choix = (['jour', 'nuit'] as const).map((moment: Moment) => {
    const b = bouton('', () => {
      habiller(moment);
      retenirMoment(moment);
      afficher();
      auChangement(moment === 'nuit');
    }, moment === 'jour' ? 'Jour' : 'Nuit');
    b.value = moment;
    return b;
  });
  const afficher = (): void => choix.forEach((b) => b.setAttribute('aria-pressed', String(b.value === momentAffiche())));
  afficher();
  const groupe = h('div', 'moment', ...choix);
  groupe.setAttribute('role', 'group');
  groupe.setAttribute('aria-label', 'Moment de la journée');
  return h('div', 'rang-titre', titre, h('div', 'actions', groupe,
    ...[...liens, { texte: 'Jouer', adresse: ADRESSES.jeu }].filter((l) => l.adresse).map((l) => lienPage(l.adresse, 'action', l.texte))));
}

/** Barre d'onglets qui défile de côté. */
export function creerOnglets(nom: string, onglets: { ancre: string; texte: string }[]): { barre: HTMLElement; activer(ancre: string): void } {
  const liens = onglets.map((o) => lien(`#${o.ancre}`, '', o.texte));
  const barre = h('nav', 'onglets', ...liens);
  barre.setAttribute('aria-label', nom);
  return {
    barre,
    activer(ancre) {
      for (const a of liens) {
        const actif = a.hash === `#${ancre}`;
        if (actif === a.hasAttribute('aria-current')) continue;
        if (!actif) a.removeAttribute('aria-current');
        else {
          a.setAttribute('aria-current', 'true');
          barre.scrollLeft = a.offsetLeft - (barre.clientWidth - a.offsetWidth) / 2;
        }
      }
    },
  };
}
