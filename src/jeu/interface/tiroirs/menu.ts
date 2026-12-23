import { climatDe } from '../../../modele';
import { texteHeure, texteJour, texteVitesse } from '../barre';
import { decouvertes } from '../nature';
import { boutonIcone, bouton, h, presser } from '../dom';
import { icone } from '../icones';
import { maisonDeCible } from '../selection';
import { marquer } from '../pastilles';
import type { Session } from '../session';
import type { Contenu } from './contenus';

/** Menu : l'heure, les plans, le terrain, l'aide. */
export function tiroirMenu(s: Session, o: { enregistrer(maisonId: string): void; nouveau(): void; aide(): void; emporter(): void; accueil(): void }): Contenu {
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
  const date = s.surLaCarte ? h('p', 'calendrier') : null;
  let dite = '';
  return {
    titre: 'Menu',
    corps: h('div', 'menu',
      h('div', 'temps', date, h('label', '', lecture, curseur), choix, note),
      h('div', 'grille-menu six',
        boutonIcone('', 'plans', 'Plans tout faits', () => s.ouvrir('plans')), enregistrer,
        s.surLaCarte ? boutonIcone('', 'lieux', 'Lieux trouvés', () => s.ouvrir('decouvertes')) : boutonIcone('', 'nouveau', 'Nouveau terrain', o.nouveau), boutonIcone('', 'dupliquer', 'Copier ou reprendre', o.emporter), marquer(boutonIcone('', 'aide', 'Aide', o.aide), 'aide'),
        boutonIcone('', 'accueil', 'Changer de partie', o.accueil))),
    rafraichir() {
      dire();
      if (date) {
        const c = climatDe(s.partie.etat);
        const texte = `${texteJour(c)}, année ${c.annee}`;
        if (texte !== dite) date.textContent = dite = texte;
      }
      note.hidden = !s.partie.enChantier;
      vitesses.forEach((b, v) => presser(b, s.partie.etat.horloge.vitesse === v));
    },
  };
}

/** Lieux que le brouillard a rendus : un toucher y mène. */
export function tiroirDecouvertes(s: Session, aller: (b: { x0: number; y0: number; x1: number; y1: number }) => void): Contenu {
  const corps = h('div', 'liste');
  let sig = '?';
  return {
    titre: 'Découvertes',
    corps,
    rafraichir() {
      const liste = decouvertes(s.partie.etat);
      const neuve = liste.map((l) => l.id + l.ou).join();
      if (neuve === sig) return;
      sig = neuve;
      corps.replaceChildren(...(liste.length
        ? liste.map((l) => bouton('ligne-lieu', () => aller({ x0: l.x - l.rayon, y0: l.y - l.rayon, x1: l.x + l.rayon, y1: l.y + l.rayon }), icone('lieux'), h('b', '', l.nom), h('span', 'sous', l.ou)))
        : [h('p', 'sous', 'Rien pour l’instant. Agrandis ton terrain : le brouillard recule, et des lieux anciens apparaissent.')]));
    },
  };
}
