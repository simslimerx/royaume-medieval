import type { Peintre } from '../../../catalogue/peintre';
import { VITESSES } from '../../../modele/horloge';
import { choixApparence } from '../apparence';
import { texteHeure, texteVitesse } from '../barre';
import { boutonIcone, bouton, h, habillerBouton, presser } from '../dom';
import { marquer } from '../pastilles';
import type { Session } from '../session';
import type { Contenu } from './contenus';
import { menuDuPays } from './menuPays';

/** Le Menu. Dans un pays : `menuPays.ts`. Ici, celui de l'Atelier : l'heure et la vitesse s'y règlent, avec le terrain, les plans et l'aide. */
export function tiroirMenu(s: Session, o: { nouveau(): void; aide(): void; emporter(): void; accueil(): void; catalogue(): void }, peintre: Peintre): Contenu {
  if (s.surLaCarte) return menuDuPays(s, o, peintre);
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
  const apparence = choixApparence();
  return {
    titre: 'Menu',
    corps: h('div', 'menu',
      h('div', 'temps', h('label', '', lecture, curseur), choix, note, apparence.element),
      h('div', 'grille-menu',
        marquer(boutonIcone('', 'catalogue', 'Catalogue', o.catalogue), 'catalogue'), boutonIcone('', 'nouveau', 'Nouveau terrain', o.nouveau),
        boutonIcone('', 'accueil', 'Mes pays', o.accueil),
        boutonIcone('', 'dupliquer', 'Sauvegarder ailleurs', o.emporter), marquer(boutonIcone('', 'aide', 'Aide', o.aide), 'aide'), toits)),
    rafraichir() {
      dire();
      apparence.rafraichir();
      habillerBouton(toits, 'toit', s.tousOuverts ? 'Fermer les toits' : 'Ouvrir les toits');
      note.hidden = !s.partie.enChantier;
      vitesses.forEach((b, i) => presser(b, s.partie.etat.horloge.vitesse === VITESSES[i]));
    },
  };
}
