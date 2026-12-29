import type { Peintre } from '../../../catalogue/peintre';
import { auxNiveaux } from './offre';
import { niveauDe } from './etagere';
import { h } from '../dom';
import { entreeDehors } from '../meubler/rubriques';
import { direPose, lireMeublePose } from '../meubler/donnees';
import { lireMeuble } from '../meubler/lecture';
import { corpsInfos } from '../meubler/panneau';
import type { Session } from '../session';
import type { Contenu } from './contenus';

/** « Détails » d'un meuble ou d'un objet du dehors choisi dans Construire : le même panneau que le petit « i » des listes. */
export function tiroirMeuble(s: Session, peintre: Peintre): Contenu {
  const corps = h('div', 'recolte fiche-meuble');
  let vu = '';
  const contenu: Contenu = {
    titre: '', corps,
    rafraichir() {
      const { etat } = s.partie;
      const c = s.selection.cible;
      const pose = c?.genre === 'exterieur' ? etat.exterieurs.find((x) => x.id === c.exterieurId) : c?.genre === 'trace' ? etat.traces.find((x) => x.id === c.traceId) : undefined;
      const v = c?.genre === 'meuble' ? lireMeublePose(etat, c.meubleId) : null;
      const e = v?.entree ?? (pose && entreeDehors(pose.type));
      if (!e) return;
      const lecture = lireMeuble(etat, e);
      // Les trente niveaux ne se lisent que dans Royaume.
      const plus = [...(v ? direPose(v) : pose && e.modeles.length > 1 ? [`Modèle : ${e.modeles[pose.modele] ?? ''}.`] : []), ...(auxNiveaux(etat) || !niveauDe(e) ? [] : [`Richesse : ${niveauDe(e).toLowerCase()}.`])];
      const cle = JSON.stringify([e.cle, lecture, plus]);
      if (cle === vu) return;
      vu = cle;
      contenu.titre = e.nom;
      peintre.oublier(corps);
      corps.replaceChildren(corpsInfos(peintre, lecture, plus));
    },
  };
  return contenu;
}
