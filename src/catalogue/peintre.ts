import { h } from './dom';

export interface OptionsPose {
  /** Nommé si le dessin échoue. */
  nom: string;
  /** Moment fixe, quel que soit celui de la page. */
  toujours?: 'jour' | 'nuit';
  /** Élément à guetter à la place du canevas : une rangée qui défile de côté se peint ainsi d'un bloc, sans case vide. */
  guet?: Element;
  /** Deux canevas de même clé et de même forme montrent le même dessin : le second est recopié du premier au lieu d'être repeint. */
  cle?: string;
  /** Travail préalable, fait morceau par morceau ; rend vrai quand le dessin peut commencer. */
  preparer?: () => boolean;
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

/** Temps de dessin accordé à chaque image (ms) ; un dessin commencé va jusqu'au bout. */
const BUDGET = 6;

export function creerPeintre(nuit: boolean, signaler: (message: string) => void): Peintre {
  const dessins = new Map<HTMLCanvasElement, Dessin>();
  /** Canevas à examiner à la prochaine image. */
  const attente = new Set<HTMLCanvasElement>();
  /** Dernier canevas peint pour chaque clé et moment, et ce que chacun montre encore vraiment. */
  const faits = new Map<string, HTMLCanvasElement>();
  const montre = new WeakMap<HTMLCanvasElement, string>();
  let prevu = false;

  const recopier = (canevas: HTMLCanvasElement, cle: string): boolean => {
    const source = faits.get(cle);
    if (!source || montre.get(source) !== cle || source.width < canevas.width || Math.abs(source.width * canevas.height - source.height * canevas.width) > source.width) return false;
    const ctx = canevas.getContext('2d')!;
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(source, 0, 0, canevas.width, canevas.height);
    return true;
  };

  const peindre = (canevas: HTMLCanvasElement, d: Dessin): void => {
    const ratio = Math.min(2, window.devicePixelRatio || 1);
    const l = Math.round(canevas.clientWidth * ratio);
    const haut = Math.round(canevas.clientHeight * ratio);
    const deNuit = d.toujours ? d.toujours === 'nuit' : nuit;
    const etat = `${deNuit}-${l}x${haut}`;
    if (!l || !haut || etat === d.etat) return;
    d.etat = etat;
    montre.delete(canevas);
    canevas.width = l;
    canevas.height = haut;
    try {
      const cle = d.cle && `${d.cle}|${deNuit}`;
      if (cle && recopier(canevas, cle)) return;
      d.peindre(canevas, deNuit);
      if (cle) {
        montre.set(canevas, cle);
        faits.set(cle, canevas);
      }
    } catch (erreur) {
      signalerEchec(canevas, d, erreur);
    }
  };

  const signalerEchec = (canevas: HTMLCanvasElement, d: Dessin, erreur: unknown): void => {
    canevas.replaceWith(h('p', 'sans-dessin', 'Dessin indisponible'));
    dessins.delete(canevas);
    signaler(`${d.nom} : ${String(erreur)}`);
  };

  /** Pixels entre un canevas et l'écran ; 0 s'il est visible. */
  const eloignement = (canevas: HTMLCanvasElement): number => {
    const r = canevas.getBoundingClientRect();
    return Math.max(0, r.top - innerHeight, -r.bottom) + Math.max(0, r.left - innerWidth, -r.right) / 4;
  };

  const suite = (): void => {
    prevu = false;
    const debut = performance.now();
    const aPeindre: { canevas: HTMLCanvasElement; d: Dessin; loin: number }[] = [];
    for (const canevas of attente) {
      const d = dessins.get(canevas);
      // Hors de vue : le guetteur le remettra en attente à son retour.
      if (!d?.proche || !canevas.isConnected) attente.delete(canevas);
      else aPeindre.push({ canevas, d, loin: eloignement(canevas) });
    }
    aPeindre.sort((a, b) => a.loin - b.loin);
    const tropLong = (): boolean => performance.now() - debut > BUDGET;
    for (const { canevas, d } of aPeindre) {
      if (tropLong()) return planifier();
      try {
        while (d.preparer && !d.preparer()) if (tropLong()) return planifier();
      } catch (erreur) {
        attente.delete(canevas);
        signalerEchec(canevas, d, erreur);
        continue;
      }
      if (tropLong()) return planifier();
      attente.delete(canevas);
      peindre(canevas, d);
    }
  };
  const planifier = (): void => {
    if (prevu || !attente.size) return;
    prevu = true;
    requestAnimationFrame(suite);
  };
  const toutRevoir = (): void => {
    for (const canevas of dessins.keys()) attente.add(canevas);
    planifier();
  };

  const guetteur = new IntersectionObserver(
    (vus) => {
      const etats = new Map(vus.map((v) => [v.target, v.isIntersecting]));
      for (const [canevas, d] of dessins) {
        const proche = etats.get(d.guet);
        if (proche === undefined) continue;
        d.proche = proche;
        if (proche) attente.add(canevas);
      }
      planifier();
    },
    { rootMargin: '500px 0px' },
  );
  window.addEventListener('resize', toutRevoir);

  return {
    poser(canevas, f, o) {
      const guet = o.guet ?? canevas;
      dessins.set(canevas, { ...o, peindre: f, guet, proche: dessins.get(canevas)?.proche ?? false, etat: '' });
      guetteur.observe(guet);
      attente.add(canevas);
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
          montre.delete(canevas);
          d.etat = '';
        }
      }
      // Les dessins attendent la fin du fondu des couleurs (theme.css), qui saccaderait sinon.
      setTimeout(toutRevoir, matchMedia('(prefers-reduced-motion: reduce)').matches ? 0 : 270);
    },
    toutPeindre() {
      for (const [canevas, d] of dessins) if (canevas.isConnected) peindre(canevas, d);
    },
  };
}
