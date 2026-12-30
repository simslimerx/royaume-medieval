import { rangee } from './carteGens';
import { auDessusDuClavier } from './champNom';
import { bouton, h } from './dom';
import { icone } from './icones';
import { LETTRES_NOM, lieuDe, nomDonne, nommerFamille, nommerLieu } from './lectures';
import { avisDuNom, texteDuChamp } from './lieux';
import { insecables } from './mode';
import type { Session } from './session';

/**
 * Les noms d'une famille, dans sa petite carte (`carteFamille.ts`) : « Leur nom » et « Leur maison », deux champs sur place. Seulement si leur maison a sa pancarte ; sinon, une
 * ligne pour en poser une. À part, pour que la carte n'ait qu'à placer trois éléments.
 */
export interface NomsFamille {
  /** Les deux champs, sous le titre. */
  element: HTMLElement;
  /** « Leur maison », et son nom ; ou « Poser une pancarte ». Null : ils n'ont pas de maison. */
  ligne(id: string): HTMLElement | null;
  /** À chaque lecture de la carte : le champ paraît ou s'en va. */
  suivre(id: string, nom: string): void;
}
export function creerNomsFamille(s: Session, fait: () => void): NomsFamille {
  const f = s.familles;
  const saisie = (dit: string, max: number): HTMLInputElement => {
    const c = h('input', 'nom-lieu');
    Object.assign(c, { type: 'text', maxLength: max, autocomplete: 'off', enterKeyHint: 'done' });
    c.setAttribute('autocapitalize', 'words');
    c.setAttribute('aria-label', dit);
    c.addEventListener('keydown', (t) => {
      t.stopPropagation();
      if (t.isComposing) return;
      if (t.key === 'Enter') { t.preventDefault(); garder(); }
      if (t.key === 'Escape') { t.preventDefault(); f.basculerNoms(); fait(); }
    });
    return c;
  };
  const [leur, maison] = [saisie('Leur nom', LETTRES_NOM.famille), saisie('Leur maison', LETTRES_NOM.lieu)];
  maison.placeholder = 'Sans nom';
  const avis = h('p', 'avis-nom');
  avis.setAttribute('role', 'status');
  const garde = bouton('garder-nom', () => garder(), 'Garder');
  garde.setAttribute('aria-label', 'Garder ces noms');
  const element = h('div', 'champ-nom noms-famille', h('label', '', h('span', '', 'Leur nom'), leur), h('label', '', h('span', '', 'Leur maison'), maison), avis, garde);
  element.hidden = true;
  let [ouvert, cle, avant] = ['', '', ''];
  const clavier = auDessusDuClavier(() => element.parentElement, () => !!ouvert && element.contains(document.activeElement), [leur, maison]);
  const dire = (): void => { avis.textContent = cle && maison.value !== avant ? insecables(avisDuNom(s.partie.etat, cle, maison.value)) : ''; avis.hidden = !avis.textContent; };
  maison.addEventListener('input', dire);
  function garder(): void {
    const id = ouvert;
    const v = f.lire(id);
    if (!v) return;
    s.nouvelleAction();
    if (leur.value.trim() !== v.nom && !s.recolte.appliquer(nommerFamille(s.partie.etat, id, leur.value))) return;
    if (cle && maison.value !== avant && !s.recolte.appliquer(nommerLieu(s.partie.etat, cle, maison.value))) return;
    f.basculerNoms();
    fait();
  }
  return {
    element,
    ligne(id) {
      const c = f.cleMaison(id);
      if (c === null || !lieuDe(s.partie.etat, c)) return null;
      if (f.nommable(id)) { const nom = nomDonne(s.partie.etat, c); return rangee(icone('maison'), 'Leur maison', nom ?? 'Sans nom', { dit: nom === undefined ? 'Leur maison n’a pas de nom' : `Leur maison : ${nom}` }); }
      const b = bouton('poser-famille', () => f.poserPancarte(id), icone('pancarte'), h('span', '', h('b', '', 'Poser une pancarte'), h('small', '', 'Pour nommer leur maison')), h('span', 'suite-cran'));
      b.dataset['cle'] = 'pancarte';
      b.setAttribute('aria-label', 'Poser une pancarte, pour nommer leur maison');
      return b;
    },
    suivre(id, nom) {
      const la = f.noms && f.nommable(id) ? id : '';
      if (la === ouvert) return;
      ouvert = la;
      element.hidden = !la;
      clavier();
      if (!la) return;
      cle = f.cleMaison(id) ?? '';
      leur.value = nom;
      maison.value = avant = cle ? texteDuChamp(s.partie.etat, cle) : '';
      dire();
      if (window.matchMedia?.('(hover: hover)').matches) requestAnimationFrame(() => leur.focus({ preventScroll: true }));
    },
  };
}
