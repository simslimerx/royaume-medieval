/**
 * Le deuxième toucher d'un double toucher. Le premier fait souvent disparaître son bouton (« Bâtir » devient « Terminer », la barre redevient celle
 * de tous les jours) : le deuxième tombe alors sur ce qui vient de prendre la place, que personne n'a voulu toucher. Sans DOM.
 */

/** Entre deux touchers d'un même élan (ms), et à quelle distance l'un de l'autre (px). */
const ELAN = 400;
const PRES = 28;

export class Rebond {
  private dernier: { t: number; x: number; y: number; cle: string } | null = null;
  constructor(private readonly maintenant: () => number = () => performance.now()) {}

  /** Un toucher sur ce bouton ; `cle` : ce qu'il fait. Vrai s'il faut l'avaler. Retoucher le même (« Tourner », la largeur) reste permis. */
  toucher(x: number, y: number, cle: string): boolean {
    const t = this.maintenant();
    const d = this.dernier;
    const avale = this.suit(x, y) && cle !== d!.cle;
    // Avalé, il prolonge l'élan : un troisième toucher l'est aussi.
    this.dernier = { t, x, y, cle: avale ? d!.cle : cle };
    return avale;
  }
  /** Un doigt posé ici, hors d'un bouton : suit-il de trop près le bouton que l'on vient de toucher ? */
  suit(x: number, y: number): boolean {
    const d = this.dernier;
    return !!d && this.maintenant() - d.t < ELAN && Math.hypot(x - d.x, y - d.y) < PRES;
  }
}

/** Ce que fait un bouton : sa commande, sa clé, ou son nom. */
const cleDe = (b: HTMLElement): string => b.dataset.commande ?? b.dataset.cle ?? b.getAttribute('aria-label') ?? b.textContent ?? '';
/** Les boutons de Construire et de la barre du bas ; et la carte dessous, quand le tiroir s'en va. */
export function garderDuRebond(racine: HTMLElement, options: AddEventListenerOptions): void {
  const r = new Rebond();
  const arreter = (e: Event): void => {
    e.stopPropagation();
    e.preventDefault();
  };
  racine.addEventListener('click', (e) => {
    // `detail` à zéro : le clavier.
    if (!e.detail) return;
    const b = (e.target as Element).closest<HTMLElement>('button');
    if (b?.closest('.pied-jeu, .construire, .modif-k, .question-terrain') && r.toucher(e.clientX, e.clientY, cleDe(b))) arreter(e);
  }, { ...options, capture: true });
  racine.addEventListener('pointerdown', (e) => {
    if ((e.target as Element).closest('.scene') && r.suit(e.clientX, e.clientY)) arreter(e);
  }, { ...options, capture: true });
}

/** Un petit menu paraît parfois sous le doigt qui l'appelle : le « clic » que le navigateur envoie quand le doigt se lève n'est pas pour lui. Rend ce qu'il faut appeler quand le menu paraît. */
export function ignorerLeClicDuDoigtLeve(menu: HTMLElement): () => void {
  let commence = false;
  menu.addEventListener('pointerdown', () => { commence = true; }, true);
  menu.addEventListener('click', (e) => {
    // `detail` à zéro : le clavier.
    if (e.detail > 0 && !commence) {
      e.stopPropagation();
      e.preventDefault();
    }
    commence = false;
  }, true);
  return () => { commence = false; };
}

/**
 * Un doigt posé sur la carte n'a touché que la carte. Ce qui paraît quand il se lève (la fenêtre d'un atelier, une fiche, une page), ou ce qui
 * reparaît quand une fenêtre se referme, se trouve parfois sous lui : le « clic » que le navigateur envoie ensuite n'est pas pour elles.
 * Ici pour tout le jeu : une nouvelle fenêtre n'a rien à faire. `ignorerLeClicDuDoigtLeve` reste pour un menu né d'ailleurs que de la carte.
 */
export function garderLesTouchersDeLaCarte(carte: EventTarget, options: AddEventListenerOptions, fenetre: EventTarget = window): void {
  let surLaCarte = false;
  fenetre.addEventListener('pointerdown', (e) => { surLaCarte = e.target === carte; }, { ...options, capture: true });
  fenetre.addEventListener('click', (e) => {
    // `detail` à zéro : le clavier.
    if (!surLaCarte || !(e as MouseEvent).detail || e.target === carte) return;
    e.stopPropagation();
    e.preventDefault();
  }, { ...options, capture: true });
}
