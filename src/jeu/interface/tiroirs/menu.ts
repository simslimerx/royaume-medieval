import { climatDe } from '../../../modele';
import { texteHeure, texteJour, texteVitesse } from '../barre';
import { boutonIcone, bouton, h, presser } from '../dom';
import { maisonDeCible } from '../selection';
import { mesureFluidite } from '../fluidite';
import { marquer } from '../pastilles';
import type { Session } from '../session';
import type { Contenu } from './contenus';

/** Menu : l'heure, les plans, le terrain, l'aide. */
export function tiroirMenu(s: Session, o: { enregistrer(maisonId: string): void; nouveau(): void; aide(): void; emporter(): void; accueil(): void; catalogue(): void; aimant(): void; mesurer(): boolean }): Contenu {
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
  const vitesses = ([0, 1, 2, 3] as const).map((v) => bouton('', () => s.partie.reglerVitesse(v), texteVitesse(v)));
  const choix = h('div', 'segments', ...vitesses);
  choix.setAttribute('role', 'group');
  choix.setAttribute('aria-label', 'Vitesse du temps');
  const note = h('p', 'sous', 'En pause pendant la construction. Choisis une vitesse pour relancer le temps.');
  const enregistrer = boutonIcone('', 'enregistrer', 'Garder ce plan', () => {
    const id = maisonDeCible(s.partie.etat, s.selection.cible);
    if (id) o.enregistrer(id);
    else s.avis('Touche d’abord la maison à garder, puis reviens ici.');
  });
  const aimant = marquer(boutonIcone('', 'aimant', 'Aimant', o.aimant), 'aimant');
  const mesure = boutonIcone('', 'mesure', 'Mesurer la fluidité', () => presser(mesure, o.mesurer()));
  presser(mesure, mesureFluidite());
  const date = s.surLaCarte ? h('p', 'calendrier') : null;
  let dite = '';
  return {
    titre: 'Menu',
    corps: h('div', 'menu',
      h('div', 'temps', date, h('label', '', lecture, curseur), choix, note),
      h('div', 'grille-menu',
        marquer(boutonIcone('', 'catalogue', 'Catalogue', o.catalogue), 'catalogue'),
        boutonIcone('', 'plans', 'Plans tout faits', () => s.ouvrir('plans')), enregistrer,
        s.surLaCarte ? null : boutonIcone('', 'nouveau', 'Nouveau terrain', o.nouveau),
        boutonIcone('', 'accueil', s.surLaCarte ? 'Changer de pays' : 'Mes pays', o.accueil),
        boutonIcone('', 'dupliquer', 'Copier ou reprendre', o.emporter), marquer(boutonIcone('', 'aide', 'Aide', o.aide), 'aide'), aimant, mesure)),
    rafraichir() {
      dire();
      if (date) {
        const c = climatDe(s.partie.etat);
        const texte = `${texteJour(c)}, année ${c.annee}`;
        if (texte !== dite) date.textContent = dite = texte;
      }
      presser(aimant, s.aimant);
      note.hidden = !s.partie.enChantier;
      vitesses.forEach((b, v) => presser(b, s.partie.etat.horloge.vitesse === v));
    },
  };
}
