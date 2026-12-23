import { type EntreeCatalogue, texteNiveau, texteTaille } from './index';
import { dessinerVignette } from './vignette';

function element<K extends keyof HTMLElementTagNameMap>(nom: K, classe: string, texte = ''): HTMLElementTagNameMap[K] {
  const e = document.createElement(nom);
  if (classe) e.className = classe;
  if (texte) e.textContent = texte;
  return e;
}

export interface Vignettes {
  /** Fiche complète d'un élément : nom, niveau, taille, et tous ses modèles. Les dessins suivent quand ils approchent de l'écran. */
  creerFiche(e: EntreeCatalogue): HTMLElement;
  /** Passe du jour à la nuit : redessine ce qui est à l'écran, le reste au fil du défilement. */
  changerNuit(nuit: boolean): void;
  /** Dessine tout sans attendre (captures d'écran). */
  toutDessiner(): void;
}

interface Dessin {
  e: EntreeCatalogue;
  modele: number;
  proche: boolean;
  /** Ce qui est peint actuellement (heure et taille), vide si rien. */
  etat: string;
}

/** Gère les fiches et leurs dessins ; `signaler` reçoit les dessins qui échouent. */
export function creerVignettes(nuit: boolean, signaler: (message: string) => void): Vignettes {
  const dessins = new Map<HTMLCanvasElement, Dessin>();
  let prevu = false;

  const peindre = (canevas: HTMLCanvasElement, d: Dessin): boolean => {
    const ratio = Math.min(2, window.devicePixelRatio || 1);
    const l = Math.round(canevas.clientWidth * ratio);
    const h = Math.round(canevas.clientHeight * ratio);
    const etat = `${nuit}-${l}x${h}`;
    if (!l || !h || etat === d.etat) return false;
    d.etat = etat;
    canevas.width = l;
    canevas.height = h;
    try {
      dessinerVignette(canevas, d.e, d.modele, nuit);
    } catch (erreur) {
      canevas.replaceWith(element('p', 'sans-dessin', 'Dessin à venir'));
      dessins.delete(canevas);
      signaler(`${d.e.nom}, ${d.e.modeles[d.modele]} : ${String(erreur)}`);
    }
    return true;
  };

  /** Quelques dessins par image, pour que le défilement reste fluide. */
  const suite = (): void => {
    prevu = false;
    const debut = performance.now();
    for (const [canevas, d] of dessins) {
      if (d.proche && peindre(canevas, d) && performance.now() - debut > 10) return planifier();
    }
  };
  const planifier = (): void => {
    if (prevu) return;
    prevu = true;
    requestAnimationFrame(suite);
  };

  const guetteur = new IntersectionObserver(
    (vus) => {
      for (const v of vus) {
        const d = dessins.get(v.target as HTMLCanvasElement);
        if (d) d.proche = v.isIntersecting;
      }
      planifier();
    },
    { rootMargin: '500px 0px' },
  );
  window.addEventListener('resize', planifier);

  return {
    creerFiche(e) {
      const fiche = element('article', 'fiche');
      const titre = element('div', 'fiche-titre');
      titre.append(element('h4', '', e.nom));
      if (e.niveau !== undefined) titre.append(element('span', 'niveau', texteNiveau(e.niveau)));
      fiche.append(titre);
      if (e.taille) fiche.append(element('p', 'taille', texteTaille(e.taille)));
      if (e.eclaireLaNuit) fiche.append(element('p', 'eclaire', 'Éclaire la nuit'));
      const modeles = element('div', 'modeles');
      e.modeles.forEach((nom, modele) => {
        const figure = element('figure', '');
        const canevas = element('canvas', '');
        canevas.setAttribute('role', 'img');
        canevas.setAttribute('aria-label', nom === e.nom ? nom : `${e.nom} : ${nom}`);
        figure.append(canevas);
        // Un matériau n'a qu'un modèle, qui porte déjà son nom en titre.
        if (nom !== e.nom) figure.append(element('figcaption', '', nom));
        modeles.append(figure);
        dessins.set(canevas, { e, modele, proche: false, etat: '' });
        guetteur.observe(canevas);
      });
      fiche.append(modeles);
      return fiche;
    },
    changerNuit(valeur) {
      if (nuit === valeur) return;
      nuit = valeur;
      // Vers la nuit, on efface tout de suite : aucun dessin de jour ne doit éblouir en attendant d'être repeint.
      if (nuit) {
        for (const [canevas, d] of dessins) {
          if (d.etat) canevas.width = canevas.height = 1;
          d.etat = '';
        }
      }
      // Les dessins attendent la fin du fondu des couleurs (theme.css), qui saccaderait sinon.
      setTimeout(planifier, matchMedia('(prefers-reduced-motion: reduce)').matches ? 0 : 270);
    },
    toutDessiner() {
      for (const [canevas, d] of dessins) peindre(canevas, d);
    },
  };
}
