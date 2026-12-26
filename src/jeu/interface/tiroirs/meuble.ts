import { niveauDe } from './etagere';
import { h } from '../dom';
import { insecables } from '../mode';
import { entreeMeuble } from '../meubler/rubriques';
import { lireMeublePose } from '../meubler/donnees';
import type { Session } from '../session';
import { utiliteDe } from '../utilite';
import type { Contenu } from './contenus';

/** « Détails » d'un meuble choisi dans Construire. */
export function tiroirMeuble(s: Session): Contenu {
  const corps = h('div', 'recolte fiche-meuble');
  let vu = '';
  const contenu: Contenu = {
    titre: '', corps,
    rafraichir() {
      const c = s.selection.cible;
      const v = c?.genre === 'meuble' ? lireMeublePose(s.partie.etat, c.meubleId) : null;
      if (!v) return;
      const cle = `${v.meuble.id}/${v.meuble.modele}/${v.finition}`;
      if (cle === vu) return;
      vu = cle;
      const e = entreeMeuble(v.meuble.type)!;
      contenu.titre = e.nom;
      const ligne = (nom: string, dit: string): HTMLElement | null => (dit ? h('p', 'ligne-meuble', h('span', '', nom), h('b', '', insecables(dit))) : null);
      corps.replaceChildren(...[ligne('À quoi il sert', utiliteDe(v.meuble.type)), ligne('Richesse', niveauDe(e)), ligne('Modèle', e.modeles[v.meuble.modele] ?? ''), ligne('Finition', v.finition ?? '')].filter((x): x is HTMLElement => !!x));
    },
  };
  return contenu;
}
