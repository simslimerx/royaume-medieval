import type { Peintre } from '../../../catalogue/peintre';
import { climatDe } from '../../../modele';
import { VITESSES } from '../../../modele/horloge';
import { texteHeure, texteJour, texteVitesse } from '../barre';
import { apparence, choisirApparence } from '../apparence';
import { sectionCiel } from '../ciel';
import { icone } from '../icones';
import { boutonIcone, bouton, h, habillerBouton, presser } from '../dom';
import { marquer } from '../pastilles';
import type { Session } from '../session';
import type { Contenu } from './contenus';
import { sectionTriche } from './triche';

/** Menu : l'heure, les plans, le terrain, l'aide. */
export function tiroirMenu(s: Session, o: { nouveau(): void; aide(): void; emporter(): void; accueil(): void; catalogue(): void }, peintre: Peintre): Contenu {
  const ciel = s.surLaCarte && s.partie.etat.simulation?.meteo ? sectionCiel() : null;
  const triche = s.surLaCarte ? sectionTriche(s, peintre) : null;
  const curseur = h('input', 'curseur');
  Object.assign(curseur, { type: 'range', min: '0', max: '24', step: '0.25' });
  curseur.setAttribute('aria-label', 'Heure du jour');
  const lecture = h('output', 'lecture');
  const dire = (): void => {
    const { heure } = s.partie.etat.horloge;
    lecture.textContent = texteHeure(heure);
    if (document.activeElement !== curseur || Math.abs(Number(curseur.value) - heure) > 0.3) curseur.value = String(heure);
  };
  curseur.addEventListener('input', () => {
    s.partie.reglerHeure(Math.min(23.99, Number(curseur.value)));
    dire();
  });
  // Au lâcher du curseur, on enregistre tout de suite.
  curseur.addEventListener('change', () => s.partie.finir());
  const vitesses = VITESSES.map((v) => bouton('', () => s.partie.reglerVitesse(v), texteVitesse(v)));
  const choix = h('div', 'segments', ...vitesses);
  choix.setAttribute('role', 'group');
  choix.setAttribute('aria-label', 'Vitesse du temps');
  const note = h('p', 'sous', 'En pause pendant la construction. Choisis une vitesse pour relancer le temps.');
  const toits = marquer(boutonIcone('', 'toit', 'Ouvrir les toits', () => s.basculerTousToits()), 'voirToit');
  const apparences = ([['jour', 'soleil', 'Clair'], ['nuit', 'lune', 'Sombre'], ['heure', 'heure', 'Selon l’heure']] as const).map(([a, ic, nom]) => {
    const b = bouton('', () => { choisirApparence(a); direApparence(); }, icone(ic), h('span', '', nom));
    if (a === 'heure') b.setAttribute('aria-label', 'Selon l’heure du jeu');
    return { a, b };
  });
  const direApparence = (): void => apparences.forEach(({ a, b }) => presser(b, a === apparence()));
  const habillage = h('div', 'segments apparence', ...apparences.map((x) => x.b));
  habillage.setAttribute('role', 'group');
  habillage.setAttribute('aria-label', 'Apparence des boutons et des pages');
  const date = s.surLaCarte ? h('p', 'calendrier') : null;
  let dite = '';
  return {
    titre: 'Menu',
    corps: h('div', 'menu',
      // Dans un pays, l'heure passe toute seule et la vitesse se règle en haut : tout cela n'est que pour l'Atelier.
      h('div', 'temps', date, ...(s.surLaCarte ? [] : [h('label', '', lecture, curseur), choix, note]), habillage),
      h('div', 'grille-menu',
        ...(s.surLaCarte ? [] : [marquer(boutonIcone('', 'catalogue', 'Catalogue', o.catalogue), 'catalogue'), boutonIcone('', 'nouveau', 'Nouveau terrain', o.nouveau)]),
        boutonIcone('', 'accueil', s.surLaCarte ? 'Changer de pays' : 'Mes pays', o.accueil),
        boutonIcone('', 'dupliquer', 'Sauvegarder ailleurs', o.emporter), marquer(boutonIcone('', 'aide', 'Aide', o.aide), 'aide'), toits), ciel?.element ?? null, triche?.element ?? null),
    rafraichir() {
      ciel?.rafraichir();
      triche?.rafraichir();
      dire();
      direApparence();
      if (date) {
        const c = climatDe(s.partie.etat);
        const texte = `${texteJour(c)}, année ${c.annee}`;
        if (texte !== dite) date.textContent = dite = texte;
      }
      habillerBouton(toits, 'toit', s.tousOuverts ? 'Fermer les toits' : 'Ouvrir les toits');
      note.hidden = !s.partie.enChantier;
      vitesses.forEach((b, i) => presser(b, s.partie.etat.horloge.vitesse === VITESSES[i]));
    },
  };
}
