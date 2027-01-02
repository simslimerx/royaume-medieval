import type { Atelier } from './atelier';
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
  /** Le même dessin décrit par des données, pour le confier à un ouvrier. */
  demande?: unknown;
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
  /** Trop loin pour garder son image. */
  eloigne?: boolean;
  /** Ce qui est peint (moment et taille), vide si rien. */
  etat: string;
  /** Ce qu'un ouvrier est en train de peindre. */
  enCours?: string;
}

/** Temps de dessin accordé à chaque image (ms) ; un dessin commencé va jusqu'au bout. */
const BUDGET = 6;
/** Sans défilement depuis ce temps (ms), la page est au repos : c'est là que l'on dessine. */
const REPOS = 90;
/** Le même délai quand la page dessine elle-même : plus long que la pause entre deux coups de doigt, car un dessin la fige un instant. */
const REPOS_ICI = 280;
/** Pendant un défilement, au plus un dessin par période (ms), et seulement pour combler une case vide à l'écran. */
const SECOURS = 120;
/** Distance à l'écran (px) où une case vide mérite d'être comblée sans attendre le repos. */
const PRES = 500;
/** Distance (px) au-delà de laquelle un dessin rend sa mémoire : une quinzaine d'écrans, pour revenir en arrière sans attendre. */
const GARDE = 12000;

/**
 * `avance` : pour les longues pages. Rien ne se dessine pendant le défilement, sauf une case restée vide ; au repos, les dessins
 * se préparent un à un jusqu'à cette distance de l'écran (px), et ceux qui s'en éloignent rendent leur mémoire. Absent : seulement ce qui approche, sans attendre le repos.
 * `atelier` (avec `avance`) : des ouvriers font les dessins qui ont une `demande` ; la page ne fait que poser leurs images.
 */
export function creerPeintre(nuit: boolean, signaler: (message: string) => void, { avance, atelier }: { avance?: number; atelier?: Atelier<never> } = {}): Peintre {
  const dessins = new Map<HTMLCanvasElement, Dessin>();
  /** Canevas à examiner à la prochaine image. */
  const attente = new Set<HTMLCanvasElement>();
  /** Dernier canevas peint pour chaque clé et moment, et ce que chacun montre encore vraiment. */
  const faits = new Map<string, HTMLCanvasElement>();
  const montre = new WeakMap<HTMLCanvasElement, string>();
  let prevu = false;
  let dernierDefilement = -Infinity;
  let dernierSecours = -Infinity;
  /** Une distance finie : seuls les canevas proches sont examinés, les autres sont vidés au repos. */
  const borne = avance !== undefined && Number.isFinite(avance);
  const aVider = new Set<HTMLCanvasElement>();
  if (avance !== undefined) document.addEventListener('scroll', () => { dernierDefilement = performance.now(); }, { passive: true, capture: true });

  const recopier = (canevas: HTMLCanvasElement, cle: string): boolean => {
    const source = faits.get(cle);
    if (!source || montre.get(source) !== cle || source.width < canevas.width || Math.abs(source.width * canevas.height - source.height * canevas.width) > source.width) return false;
    const ctx = canevas.getContext('2d')!;
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(source, 0, 0, canevas.width, canevas.height);
    return true;
  };

  /** Moment et taille que doit avoir un dessin ; rien si le canevas n'a pas de place. */
  const viser = (canevas: HTMLCanvasElement, d: Dessin, ratioMax = 2): { l: number; haut: number; deNuit: boolean; etat: string } | undefined => {
    const ratio = Math.min(ratioMax, window.devicePixelRatio || 1);
    const l = Math.round(canevas.clientWidth * ratio);
    const haut = Math.round(canevas.clientHeight * ratio);
    const deNuit = d.toujours ? d.toujours === 'nuit' : nuit;
    return l && haut ? { l, haut, deNuit, etat: `${deNuit}-${l}x${haut}` } : undefined;
  };
  const tailler = (canevas: HTMLCanvasElement, d: Dessin, v: { l: number; haut: number; etat: string }): void => {
    d.etat = v.etat;
    montre.delete(canevas);
    canevas.width = v.l;
    canevas.height = v.haut;
  };

  const peindre = (canevas: HTMLCanvasElement, d: Dessin, ratioMax?: number): void => {
    const v = viser(canevas, d, ratioMax);
    if (!v || v.etat === d.etat) return;
    const { deNuit } = v;
    tailler(canevas, d, v);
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
  const eloignement = (canevas: HTMLCanvasElement, guet: Element = canevas): number => {
    const distance = (e: Element): number => {
      const r = e.getBoundingClientRect();
      return Math.max(0, r.top - innerHeight, -r.bottom) + Math.max(0, r.left - innerWidth, -r.right) / 4;
    };
    // De loin, l'élément guetté suffit : mesurer le canevas obligerait le navigateur à mettre en page une carte qu'il a mise de côté.
    const large = guet === canevas ? 0 : distance(guet);
    return large > PRES ? large : distance(canevas);
  };
  /** Rend la mémoire des dessins éloignés ; ils seront refaits à leur retour. Leur place vient de la feuille de style : rien ne bouge. */
  const vider = (): void => {
    for (const canevas of aVider) {
      const d = dessins.get(canevas);
      if (!d?.eloigne || !d.etat) continue;
      canevas.width = canevas.height = 1;
      montre.delete(canevas);
      d.etat = '';
    }
    aVider.clear();
  };

  /** Donne aux ouvriers les dessins les plus proches de l'écran ; ce qui existe déjà est simplement recopié. */
  const confier = (liste: readonly { canevas: HTMLCanvasElement; d: Dessin }[]): void => {
    const commandes = new Set([...dessins.values()].flatMap((d) => (d.enCours && d.cle ? [`${d.cle}|${d.enCours}`] : [])));
    for (const { canevas, d } of liste) {
      const v = viser(canevas, d);
      if (!v || v.etat === d.etat) {
        attente.delete(canevas);
        continue;
      }
      const cle = d.cle && `${d.cle}|${v.deNuit}`;
      if (cle && faits.has(cle)) {
        const avant = d.etat;
        tailler(canevas, d, v);
        if (recopier(canevas, cle)) {
          attente.delete(canevas);
          continue;
        }
        d.etat = avant;
      }
      // Le même dessin est déjà commandé : on le recopiera.
      if (d.cle && commandes.has(`${d.cle}|${v.etat}`)) continue;
      if (!atelier!.libre()) return;
      d.enCours = v.etat;
      if (d.cle) commandes.add(`${d.cle}|${v.etat}`);
      atelier!.demander(d.demande as never, v.l, v.haut, v.deNuit).then((image) => {
        d.enCours = undefined;
        // Entre-temps, le canevas a pu changer de dessin, de taille ou de moment : l'image ne sert plus.
        if (image && dessins.get(canevas) === d && (!canevas.isConnected || viser(canevas, d)?.etat === v.etat)) {
          tailler(canevas, d, v);
          canevas.getContext('2d')!.drawImage(image, 0, 0);
          if (cle) {
            montre.set(canevas, cle);
            faits.set(cle, canevas);
          }
          attente.delete(canevas);
        }
        image?.close();
        planifier();
      }, (erreur: unknown) => {
        d.enCours = undefined;
        if (dessins.get(canevas) === d) signalerEchec(canevas, d, erreur);
        planifier();
      });
    }
  };

  const suite = (): void => {
    prevu = false;
    const debut = performance.now();
    const aPeindre: { canevas: HTMLCanvasElement; d: Dessin; loin: number }[] = [];
    const enMouvement = debut - dernierDefilement < REPOS;
    if (aVider.size && !enMouvement) vider();
    for (const canevas of attente) {
      const d = dessins.get(canevas);
      if (borne && !d?.proche) {
        attente.delete(canevas);
        continue;
      }
      if (d && avance !== undefined) {
        // Une vue rangée de côté garde ses dessins en attente : le guetteur relance le travail à son retour.
        const loin = canevas.isConnected && (d.guet !== canevas || canevas.clientWidth) ? eloignement(canevas, d.guet) : Infinity;
        if (!d.enCours && loin <= avance && loin < Infinity) aPeindre.push({ canevas, d, loin });
        continue;
      }
      // Hors de vue : le guetteur le remettra en attente à son retour.
      if (!d?.proche || !canevas.isConnected) attente.delete(canevas);
      else aPeindre.push({ canevas, d, loin: eloignement(canevas) });
    }
    aPeindre.sort((a, b) => a.loin - b.loin);
    if (!aPeindre.length) return aVider.size ? planifier(REPOS) : undefined;
    if (atelier && atelier.etat !== 'absent') {
      const confies = aPeindre.filter((x) => x.d.demande);
      if (confies.length && debut - dernierDefilement >= REPOS) return confier(confies);
      if (confies.length) {
        // Pendant le défilement, les ouvriers aussi laissent la place : seulement les cases vides à l'écran ou tout près, une à la fois.
        const vides = confies.filter((x) => !x.d.etat && x.loin < PRES);
        if (vides.length && ![...dessins.values()].some((d) => d.enCours)) confier(vides.slice(0, 1));
        return planifier(REPOS / 2);
      }
    }
    if (avance !== undefined && debut - dernierDefilement < REPOS_ICI) {
      const vide = aPeindre.find((x) => x.loin === 0 && !x.d.etat);
      if (!vide || debut - dernierSecours < SECOURS) return planifier(REPOS / 2);
      // Vite fait, à demi-finesse : il reste en attente, et sera affiné au repos.
      dernierSecours = debut;
      peindre(vide.canevas, vide.d, 1);
      return planifier(REPOS / 2);
    }
    // Le tri ne compte pas dans le budget : sur une page très longue, il l'épuiserait à lui seul et rien ne serait jamais peint.
    const depart = performance.now();
    const tropLong = (): boolean => performance.now() - depart > BUDGET;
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
    if (avance !== undefined) planifier();
  };
  /** `delai` : attendre un peu (ms) au lieu de la prochaine image. */
  const planifier = (delai = 0): void => {
    if (prevu || (!attente.size && !aVider.size)) return;
    prevu = true;
    if (delai) setTimeout(suite, delai);
    else requestAnimationFrame(suite);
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
    { rootMargin: `${borne ? avance : 500}px 0px` },
  );
  const gardien = borne ? new IntersectionObserver((vus) => {
    const etats = new Map(vus.map((v) => [v.target, v.isIntersecting]));
    for (const [canevas, d] of dessins) {
      const garde = etats.get(d.guet);
      if (garde === undefined) continue;
      d.eloigne = !garde;
      if (!garde && d.etat) aVider.add(canevas);
    }
    planifier();
  }, { rootMargin: `${GARDE}px 0px` }) : undefined;
  window.addEventListener('resize', toutRevoir);
  if (atelier) atelier.auChangement = () => planifier();

  return {
    poser(canevas, f, o) {
      const guet = o.guet ?? canevas;
      dessins.set(canevas, { ...o, peindre: f, guet, proche: dessins.get(canevas)?.proche ?? false, etat: '' });
      guetteur.observe(guet);
      gardien?.observe(guet);
      attente.add(canevas);
      planifier();
    },
    oublier(racine) {
      for (const [canevas, d] of dessins) {
        if (!racine.contains(canevas)) continue;
        guetteur.unobserve(d.guet);
        gardien?.unobserve(d.guet);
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
