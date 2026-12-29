import type { Peintre } from '../../../catalogue/peintre';
import { bouton, h } from '../dom';
import { classeDeJauge, tonDeJauge } from '../fatigue';
import { icone } from '../icones';
import type { Fiche, InfoFiche, LigneFiche } from '../fiches';
import { insecables } from '../mode';
import { imageRessource } from '../royaume/images';
import type { Session } from '../session';
import type { Contenu } from './contenus';

/** Une jauge : pleine, tout va bien. */
export const jaugeFine = (part: number, juge = false): HTMLElement => {
  const plein = h('i', '');
  plein.style.width = `${Math.round(Math.max(0, Math.min(1, part)) * 100)}%`;
  return h('span', `jauge-recolte${juge ? ` ${tonDeJauge(part)}` : ''}`, plein);
};

/** La fiche à lire, ouverte par « Détails » : ce qu'est la chose, où elle en est, ce qu'elle demande. */
export function tiroirRecolte(s: Session, peintre: Peintre): Contenu {
  const tete = h('div', 'tete-fiche');
  const rangs = h('div', '');
  const note = h('p', 'sous');
  const corps = h('div', 'recolte', tete, rangs, note);
  let signature = '';
  let dite = '';
  let lignes: { bouton: HTMLButtonElement; detail: HTMLElement; jauge: HTMLElement; part: HTMLElement; ligne: HTMLElement; nom: HTMLElement }[] = [];
  const construire = (l: LigneFiche): HTMLElement => {
    const detail = h('span', 'detail');
    const part = h('i', '');
    const jauge = h('span', 'jauge-recolte', part);
    const nom = h('b', '');
    const b = bouton('faire', () => s.recolte.faire(l.id));
    const ligne = h('div', 'ligne-recolte', l.donne ? imageRessource(peintre, l.donne) : null, h('p', '', nom, detail, jauge), b);
    lignes.push({ bouton: b, detail, jauge, part, ligne, nom });
    return ligne;
  };
  const info = (i: InfoFiche): HTMLElement => h('div', 'info-fiche', i.ressource ? imageRessource(peintre, i.ressource) : null, h('span', '', insecables(i.texte)), i.etat ? h('b', i.ton ?? '', i.etat) : null);
  const montrerTete = (vue: Fiche): void => {
    const cle = JSON.stringify([vue.avance, vue.jauges, vue.infos]);
    if (cle === dite) return;
    dite = cle;
    peintre.oublier(tete);
    const pourcent = vue.avance && `${Math.floor(vue.avance.part * 100 + 1e-6)} %`;
    tete.replaceChildren(
      ...(vue.avance ? [h('div', 'avance-fiche', h('p', '', h('b', '', insecables(vue.avance.texte)), h('span', '', pourcent)), jaugeFine(vue.avance.part))] : []),
      ...(vue.jauges?.length ? [h('div', 'jauges-fiche', ...vue.jauges.map((j) => h('span', classeDeJauge(j), h('span', 'nom-jauge', icone(j.icone), j.nom), jaugeFine(j.part, true))))] : []),
      ...(vue.infos ?? []).map(info));
  };
  const contenu: Contenu = {
    titre: '',
    corps,
    rafraichir() {
      const lue = s.recolte.lire();
      if (!lue) return;
      // On lit ici ; on agit avec le petit menu. Seuls ses propres besoins gardent leurs boutons, sous ses jauges.
      const vue = lue.jauges ? lue : { ...lue, lignes: [] };
      contenu.titre = vue.titre;
      montrerTete(vue);
      // Les boutons restent les mêmes tant que les choses à faire ne changent pas : rien ne bouge sous le doigt.
      const sig = vue.lignes.map((l) => `${l.id}|${l.donne ?? ''}`).join();
      if (sig !== signature) {
        signature = sig;
        peintre.oublier(rangs);
        lignes = [];
        rangs.replaceChildren(...vue.lignes.map(construire));
      }
      const premiere = vue.lignes.findIndex((l) => l.sorte === 'proposee');
      vue.lignes.forEach((l, i) => {
        const x = lignes[i]!;
        x.ligne.dataset.sorte = l.sorte;
        x.nom.textContent = l.nom;
        x.detail.textContent = insecables(l.detail);
        x.bouton.textContent = l.bouton;
        // Cela se lit, et ne se commande pas.
        x.bouton.hidden = !l.bouton;
        x.bouton.disabled = l.sorte === 'refusee';
        x.bouton.setAttribute('aria-label', l.sorte === 'demandee' ? `${l.bouton} : ${l.nom}` : l.nom);
        x.bouton.classList.toggle('principal', i === premiere && i === 0);
        x.jauge.hidden = l.avancement === undefined;
        x.part.style.width = `${Math.round((l.avancement ?? 0) * 100)}%`;
      });
      note.hidden = !vue.note;
      note.textContent = insecables(vue.note ?? '');
    },
  };
  return contenu;
}
