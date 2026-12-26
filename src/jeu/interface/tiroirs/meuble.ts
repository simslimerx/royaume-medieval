import { niveauDe } from './etagere';
import { auxNiveaux } from './offre';
import { h } from '../dom';
import { insecables } from '../mode';
import { entreeDehors, entreeMeuble } from '../meubler/rubriques';
import { lireMeublePose } from '../meubler/donnees';
import type { Session } from '../session';
import { utiliteDe, utiliteDehors } from '../utilite';
import type { Contenu } from './contenus';

/** « Détails » d'un meuble ou d'un objet du dehors choisi dans Construire. */
export function tiroirMeuble(s: Session): Contenu {
  const corps = h('div', 'recolte fiche-meuble');
  let vu = '';
  const ligne = (nom: string, dit: string): HTMLElement | null => (dit ? h('p', 'ligne-meuble', h('span', '', nom), h('b', '', insecables(dit))) : null);
  // Les trente niveaux ne se lisent que dans Royaume.
  const richesse = (e: Parameters<typeof niveauDe>[0]): HTMLElement | null => (auxNiveaux(s.partie.etat) ? null : ligne('Richesse', niveauDe(e)));
  const contenu: Contenu = {
    titre: '', corps,
    rafraichir() {
      const c = s.selection.cible;
      const pose = c?.genre === 'exterieur' ? s.partie.etat.exterieurs.find((x) => x.id === c.exterieurId) : c?.genre === 'trace' ? s.partie.etat.traces.find((x) => x.id === c.traceId) : undefined;
      const dehors = pose && entreeDehors(pose.type);
      if (pose && dehors) {
        const cle = `${pose.id}/${pose.modele}`;
        if (cle === vu) return;
        vu = cle;
        contenu.titre = dehors.nom;
        return corps.replaceChildren(...[ligne('À quoi il sert', utiliteDehors(pose.type)), richesse(dehors), ligne('Modèle', dehors.modeles[pose.modele] ?? '')].filter((x): x is HTMLElement => !!x));
      }
      const v = c?.genre === 'meuble' ? lireMeublePose(s.partie.etat, c.meubleId) : null;
      if (!v) return;
      const cle = `${v.meuble.id}/${v.meuble.modele}/${v.finition}`;
      if (cle === vu) return;
      vu = cle;
      const e = entreeMeuble(v.meuble.type)!;
      contenu.titre = e.nom;
      corps.replaceChildren(...[ligne('À quoi il sert', utiliteDe(v.meuble.type)), richesse(e), ligne('Modèle', e.modeles[v.meuble.modele] ?? ''), ligne('Finition', v.finition ?? '')].filter((x): x is HTMLElement => !!x));
    },
  };
  return contenu;
}
