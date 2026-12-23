import { texteHeure } from '../barre';
import { boutonIcone, bouton, h, presser } from '../dom';
import { maisonDeCible } from '../selection';
import { marquer } from '../pastilles';
import type { Session } from '../session';
import type { Contenu } from './contenus';

/** Menu : l'heure, les plans, le terrain, l'aide. */
export function tiroirMenu(s: Session, o: { enregistrer(maisonId: string): void; nouveau(): void; aide(): void; diagnostic(): void }): Contenu {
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
  const vitesses = ['Pause', '×1', '×2', '×3'].map((t, v) => bouton('', () => s.partie.reglerVitesse(v), t));
  const choix = h('div', 'segments', ...vitesses);
  choix.setAttribute('role', 'group');
  choix.setAttribute('aria-label', 'Vitesse du temps');
  const note = h('p', 'sous', 'En pause pendant la construction. Choisis une vitesse pour relancer le temps.');
  const enregistrer = boutonIcone('', 'enregistrer', 'Garder ce plan', () => {
    const id = maisonDeCible(s.partie.etat, s.selection.cible);
    if (id) o.enregistrer(id);
    else s.avis('Touche d’abord la maison à garder, puis reviens ici.');
  });
  return {
    titre: 'Menu',
    corps: h('div', 'menu',
      h('div', 'temps', h('label', '', lecture, curseur), choix, note),
      h('div', 'grille-menu',
        boutonIcone('', 'plans', 'Plans tout faits', () => s.ouvrir('plans')), enregistrer,
        boutonIcone('', 'nouveau', 'Nouveau terrain', o.nouveau), marquer(boutonIcone('', 'aide', 'Aide', o.aide), 'aide'), boutonIcone('', 'diagnostic', 'Diagnostic', o.diagnostic))),
    rafraichir() {
      dire();
      note.hidden = !s.partie.enChantier;
      vitesses.forEach((b, v) => presser(b, s.partie.etat.horloge.vitesse === v));
    },
  };
}
