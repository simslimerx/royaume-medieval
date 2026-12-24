import type { Peintre } from '../../../catalogue/peintre';
import { bouton, h } from '../dom';
import { insecables } from '../mode';
import type { LigneRecolte } from '../recolte';
import { imageRessource } from '../royaume/images';
import type { Session } from '../session';
import type { Contenu } from './contenus';

/** La petite carte d'un arbre, d'un rocher, d'un buisson ou d'une souche : une ligne et un bouton par chose à faire. */
export function tiroirRecolte(s: Session, peintre: Peintre): Contenu {
  const corps = h('div', 'recolte');
  const note = h('p', 'sous');
  let signature = '';
  let lignes: { bouton: HTMLButtonElement; detail: HTMLElement; jauge: HTMLElement; part: HTMLElement; ligne: HTMLElement }[] = [];
  const construire = (l: LigneRecolte): HTMLElement => {
    const detail = h('span', 'detail');
    const part = h('i', '');
    const jauge = h('span', 'jauge-recolte', part);
    const b = bouton('faire', () => s.recolte.faire(l.id));
    const ligne = h('div', 'ligne-recolte', l.donne ? imageRessource(peintre, l.donne) : h('span', 'sans-image'), h('p', '', h('b', '', l.nom), detail, jauge), b);
    lignes.push({ bouton: b, detail, jauge, part, ligne });
    return ligne;
  };
  const contenu: Contenu = {
    titre: '',
    corps,
    rafraichir() {
      const vue = s.recolte.lire();
      if (!vue) return;
      contenu.titre = vue.titre;
      // Les boutons restent les mêmes tant que les choses à faire ne changent pas : rien ne bouge sous le doigt.
      const sig = vue.lignes.map((l) => `${l.id}|${l.nom}|${l.donne ?? ''}`).join();
      if (sig !== signature) {
        signature = sig;
        peintre.oublier(corps);
        lignes = [];
        corps.replaceChildren(...vue.lignes.map(construire), note);
      }
      const premiere = vue.lignes.findIndex((l) => l.sorte === 'proposee');
      vue.lignes.forEach((l, i) => {
        const x = lignes[i]!;
        x.ligne.dataset.sorte = l.sorte;
        x.detail.textContent = insecables(l.detail);
        x.bouton.textContent = l.bouton;
        x.bouton.disabled = l.sorte === 'refusee';
        x.bouton.setAttribute('aria-label', l.sorte === 'demandee' ? `Arrêter : ${l.nom}` : l.nom);
        x.bouton.classList.toggle('principal', i === premiere && !vue.lignes.some((k) => k.sorte === 'demandee'));
        x.jauge.hidden = l.avancement === undefined;
        x.part.style.width = `${Math.round((l.avancement ?? 0) * 100)}%`;
      });
      note.hidden = !vue.note;
      note.textContent = insecables(vue.note ?? '');
    },
  };
  return contenu;
}
