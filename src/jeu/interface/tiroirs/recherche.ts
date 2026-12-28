import type { Peintre } from '../../../catalogue/peintre';
import { peindreOuNeutre } from '../incidents';
import { type Trouvable, aChercher, chercher } from '../chercher';
import { bouton, h } from '../dom';
import { type NomIcone, icone } from '../icones';
import { lireSorte } from '../meubler/donnees';
import { menuDe } from '../meubler/menu';
import { imageCulture } from '../royaume/images';
import type { Session } from '../session';
import { type Contenu, choisirMateriau, enMain } from './contenus';
import { type Carte, type Extraire, carte, etagere, niveauDe, vignette } from './etagere';
import { auxNiveaux } from './offre';
import { dessinerPlan } from './plans';

/** Au-delà, on précise son mot plutôt que de défiler. */
const MAX = 60;
const ICONES_TRAVAIL: Readonly<Record<string, NomIcone>> = { agrandir: 'agrandir', rendre: 'rendre', debroussailler: 'serpe', creuser: 'pelle', remblayer: 'combler', galerie: 'galerie', carriere: 'carriere', salle: 'maison', pre: 'foin' };

/** La loupe des tiroirs de Construire : un champ à la place des onglets, et les cartes de tout le mode dessous. */
export interface Recherche extends Contenu {
  /** Vide le champ et l'ouvre au clavier : à appeler pendant le toucher, sans quoi le téléphone n'ouvre pas le sien. */
  viser(): void;
}
export function creerRecherche(s: Session, peintre: Peintre, o: { versions(sorteId: string, ancre: HTMLElement): void; prendreMeuble(type: string): void; tirer: Extraire; fermer(): void }): Recherche {
  const champ = h('input');
  Object.assign(champ, { type: 'text', inputMode: 'search', enterKeyHint: 'search', autocomplete: 'off', spellcheck: false, placeholder: 'Chercher' });
  champ.setAttribute('autocapitalize', 'off');
  champ.setAttribute('aria-label', 'Chercher dans ce mode');
  const effacer = bouton('effacer-recherche', () => o.fermer(), icone('croix'));
  effacer.setAttribute('aria-label', 'Fermer la recherche');
  const place = h('div', 'rayon');
  const corps = h('div', 'avec-onglets trouver', h('div', 'champ-recherche', icone('loupe'), champ, effacer), place);
  let liste: Trouvable[] = [];

  const choisir = (x: Trouvable, c: () => HTMLElement): void => {
    champ.blur();
    const { quoi } = x;
    switch (quoi.quoi) {
      case 'sorte':
        if (!quoi.sorte.batir) return o.versions(quoi.sorte.id, c());
        return menuDe(peintre)?.versions(quoi.sorte.id, c(), { courant: () => null, prendre(e) {
          choisirMateriau(s, e);
          s.ouvrir(null);
        } });
      case 'culture': return s.prendreChamp(quoi.id);
      case 'travail': return s.prendreTerre(quoi.travail);
      case 'outil':
        s.cherche = false;
        s.ouvrir(null);
        return quoi.faire(s);
      case 'plan':
        s.prendre({ genre: 'plan', plan: quoi.plan });
        return s.ouvrir(null);
      case 'entree': {
        const { e } = quoi;
        if (e.source === 'meuble') return o.prendreMeuble(e.id);
        if (e.source !== 'mur' && e.source !== 'sol' && e.source !== 'toit' && e.source !== 'ouverture') return s.prendreDuTiroir(enMain(e));
        choisirMateriau(s, e);
        return s.ouvrir(null);
      }
    }
  };
  const image = (x: Trouvable): HTMLElement => {
    const { quoi } = x;
    if (quoi.quoi === 'entree') return vignette(peintre, quoi.e);
    if (quoi.quoi === 'sorte') return vignette(peintre, quoi.e ?? lireSorte(s.partie.etat, quoi.sorte).meilleur.entree);
    if (quoi.quoi === 'culture') return h('div', 'vignette champ-vignette', imageCulture(peintre, quoi.id));
    if (quoi.quoi === 'outil') return h('div', 'vignette icone-vignette', icone(quoi.icone));
    if (quoi.quoi === 'travail') return h('div', 'vignette icone-vignette', icone(ICONES_TRAVAIL[quoi.travail] ?? 'terrain'));
    const { plan } = quoi;
    const c = h('canvas', 'vignette');
    peintre.poser(c, (canevas) => peindreOuNeutre(canevas, plan.nom, () => dessinerPlan(canevas, plan)), { nom: plan.nom });
    return c;
  };
  const faire = (x: Trouvable): Carte => {
    const { quoi } = x;
    const tirable = quoi.quoi === 'entree' && !['mur', 'sol', 'toit', 'ouverture'].includes(quoi.e.source) ? quoi.e : null;
    const c: Carte = carte({
      cle: x.cle, nom: x.nom, sous: x.rubrique, dessin: image(x), choisir: () => choisir(x, () => c.element),
      ...(tirable && { tirer: (ev: PointerEvent, d: { x: number; y: number }) => {
        champ.blur();
        s.prendre(enMain(tirable));
        o.tirer(ev, d);
      } }),
    });
    c.element.dataset.cle = x.cle;
    if (quoi.quoi === 'entree' && x.niveau && !auxNiveaux(s.partie.etat)) c.element.setAttribute('aria-label', `${x.nom}, ${x.rubrique}, ${niveauDe(quoi.e)}`);
    return c;
  };
  const montrer = (): void => {
    peintre.oublier(place);
    const trouves = chercher(liste, champ.value).slice(0, MAX);
    place.replaceChildren(...(!champ.value.trim() ? [] : trouves.length ? [etagere(trouves.map(faire))] : [h('p', 'rien-recherche', 'Rien de ce nom.')]));
    s.version++;
  };
  champ.addEventListener('input', montrer);
  champ.addEventListener('compositionend', montrer);
  champ.addEventListener('keydown', (e) => {
    e.stopPropagation();
    if (e.isComposing) return;
    if (e.key === 'Escape') o.fermer();
    // Le clavier se range : on voit tout ce qui a été trouvé.
    if (e.key === 'Enter') champ.blur();
  });
  return {
    titre: 'Chercher', corps,
    rafraichir() {},
    viser() {
      liste = aChercher(s);
      champ.value = '';
      montrer();
      champ.focus({ preventScroll: true });
    },
  };
}
