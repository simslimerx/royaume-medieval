import { h } from './dom';

export interface OptionsPose {
  /** Nommé si le dessin échoue. */
  nom: string;
  /** Moment fixe, quel que soit celui de la page. */
  toujours?: 'jour' | 'nuit';
  /** Élément à guetter à la place du canevas : une rangée qui défile de côté se peint ainsi d'un bloc, sans case vide. */
  guet?: Element;
}
type Peindre = (canevas: HTMLCanvasElement, nuit: boolean) => void;

/** Peint les canevas quand ils approchent de l'écran, quelques-uns par image pour que le défilement reste fluide. */
export interface Peintre {
  /** Confie un canevas, ou change ce qu'il montre. Il doit avoir une taille fixée par la feuille de style. */
  poser(canevas: HTMLCanvasElement, peindre: Peindre, o: OptionsPose): void;
  /** Abandonne les canevas d'une partie de page qui ne servira plus. */
  oublier(racine: Element): void;
  changerNuit(nuit: boolean): void;
  /** Peint sans attendre tout ce qui est dans la page (captures d'écran). */
  toutPeindre(): void;
}

interface Dessin extends OptionsPose {
  peindre: Peindre;
  guet: Element;
  proche: boolean;
  /** Ce qui est peint (moment et taille), vide si rien. */
  etat: string;
}

export function creerPeintre(nuit: boolean, signaler: (message: string) => void): Peintre {
  const dessins = new Map<HTMLCanvasElement, Dessin>();
  let prevu = false;

  const peindre = (canevas: HTMLCanvasElement, d: Dessin): boolean => {
    const ratio = Math.min(2, window.devicePixelRatio || 1);
    const l = Math.round(canevas.clientWidth * ratio);
    const haut = Math.round(canevas.clientHeight * ratio);
    const deNuit = d.toujours ? d.toujours === 'nuit' : nuit;
    const etat = `${deNuit}-${l}x${haut}`;
    if (!l || !haut || etat === d.etat) return false;
    d.etat = etat;
    canevas.width = l;
    canevas.height = haut;
    try {
      d.peindre(canevas, deNuit);
    } catch (erreur) {
      const place = h('p', 'sans-dessin', 'Dessin à venir');
      canevas.replaceWith(place);
      dessins.delete(canevas);
      signaler(`${d.nom} : ${String(erreur)}`);
    }
    return true;
  };

  const suite = (): void => {
    prevu = false;
    const debut = performance.now();
    for (const [canevas, d] of dessins) {
      if (d.proche && canevas.isConnected && peindre(canevas, d) && performance.now() - debut > 10) return planifier();
    }
  };
  const planifier = (): void => {
    if (prevu) return;
    prevu = true;
    requestAnimationFrame(suite);
  };

  const guetteur = new IntersectionObserver(
    (vus) => {
      const etats = new Map(vus.map((v) => [v.target, v.isIntersecting]));
      for (const d of dessins.values()) d.proche = etats.get(d.guet) ?? d.proche;
      planifier();
    },
    { rootMargin: '500px 0px' },
  );
  window.addEventListener('resize', planifier);

  return {
    poser(canevas, f, o) {
      const guet = o.guet ?? canevas;
      dessins.set(canevas, { ...o, peindre: f, guet, proche: dessins.get(canevas)?.proche ?? false, etat: '' });
      guetteur.observe(guet);
      planifier();
    },
    oublier(racine) {
      for (const [canevas, d] of dessins) {
        if (!racine.contains(canevas)) continue;
        guetteur.unobserve(d.guet);
        dessins.delete(canevas);
      }
    },
    changerNuit(valeur) {
      if (nuit === valeur) return;
      nuit = valeur;
      // Vers la nuit, on efface tout de suite : aucun dessin de jour ne doit éblouir en attendant d'être repeint.
      if (nuit) {
        for (const [canevas, d] of dessins) {
          if (d.toujours) continue;
          if (d.etat) canevas.width = canevas.height = 1;
          d.etat = '';
        }
      }
      // Les dessins attendent la fin du fondu des couleurs (theme.css), qui saccaderait sinon.
      setTimeout(planifier, matchMedia('(prefers-reduced-motion: reduce)').matches ? 0 : 270);
    },
    toutPeindre() {
      for (const [canevas, d] of dessins) if (canevas.isConnected) peindre(canevas, d);
    },
  };
}
