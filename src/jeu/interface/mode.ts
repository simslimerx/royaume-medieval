/** Joue-t-on au doigt, ou au clavier et à la souris ? On part de l'appareil, puis on suit ce que le joueur utilise vraiment. */
export type ModeDeJeu = 'doigt' | 'clavier';

/** Après un toucher, certains navigateurs imitent une souris : on ne la croit pas tout de suite (ms). */
const DELAI_IMITATION = 900;

export class DetecteurMode {
  private dernierToucher = -Infinity;
  private souris: { x: number; y: number } | null = null;

  constructor(public mode: ModeDeJeu, private readonly change: (m: ModeDeJeu) => void = () => {}, private readonly maintenant: () => number = () => performance.now()) {}

  private passer(m: ModeDeJeu): void {
    if (m === this.mode) return;
    this.mode = m;
    this.change(m);
  }
  /** Un pointeur se pose. */
  pose(type: string): void {
    if (type === 'touch') {
      this.dernierToucher = this.maintenant();
      this.passer('doigt');
    } else if (type === 'mouse' && !this.imitation) this.passer('clavier');
  }
  /** Un pointeur bouge : une souris qui n'avance pas vraiment ne compte pas. */
  bouge(type: string, x: number, y: number): void {
    if (type === 'touch') this.dernierToucher = this.maintenant();
    if (type !== 'mouse' || this.imitation) return;
    const avant = this.souris;
    this.souris = { x, y };
    if (avant && Math.hypot(x - avant.x, y - avant.y) >= 2) this.passer('clavier');
  }
  /** Une touche. Le clavier à l'écran d'un téléphone n'a pas de `code`, ou écrit dans un champ. */
  touche(code: string, dansUnChamp: boolean): void {
    if (code && code !== 'Unidentified' && !dansUnChamp) this.passer('clavier');
  }
  private get imitation(): boolean {
    return this.maintenant() - this.dernierToucher < DELAI_IMITATION;
  }
}

/** Le mode probable de l'appareil, avant que le joueur ait touché quoi que ce soit. */
export const modeProbable = (selon: (requete: string) => boolean): ModeDeJeu => (selon('(hover: hover) and (pointer: fine)') && !selon('(pointer: coarse)') ? 'clavier' : 'doigt');

/** Suit les événements de la page et pose `mode-doigt` ou `mode-clavier` sur <html>. */
export function suivreMode(change: (m: ModeDeJeu) => void, signal?: AbortSignal): DetecteurMode {
  const habiller = (m: ModeDeJeu): void => {
    document.documentElement.classList.toggle('mode-doigt', m === 'doigt');
    document.documentElement.classList.toggle('mode-clavier', m === 'clavier');
  };
  const d = new DetecteurMode(modeProbable((r) => matchMedia(r).matches), (m) => {
    habiller(m);
    change(m);
  });
  habiller(d.mode);
  addEventListener('pointerdown', (e) => d.pose(e.pointerType), { capture: true, passive: true, ...(signal && { signal }) });
  addEventListener('pointermove', (e) => d.bouge(e.pointerType, e.clientX, e.clientY), { capture: true, passive: true, ...(signal && { signal }) });
  addEventListener('keydown', (e) => d.touche(e.code, estChampTexte(e.target)), { capture: true, ...(signal && { signal }) });
  return d;
}

/** Écrit-on dans cet élément ? Un curseur de réglage n'en est pas un. */
export function estChampTexte(e: unknown): boolean {
  const x = e as { tagName?: string; type?: string; isContentEditable?: boolean } | null;
  return x?.tagName === 'TEXTAREA' || (x?.tagName === 'INPUT' && x.type !== 'range') || !!x?.isContentEditable;
}

/** Aucun signe double ni guillemet ne se retrouve seul au début d'une ligne. */
export const insecables = (t: string): string => t.replace(/ ([:;!?»])/g, '\u00a0$1').replace(/« /g, '«\u00a0');

/** Les phrases du jeu parlent de doigt ; à la souris, on clique. */
export function selonMode(texte: string, m: ModeDeJeu): string {
  if (m === 'doigt') return insecables(texte);
  return insecables(texte)
    .replace(/Garde le doigt posé et glisse/g, 'Garde le bouton enfoncé et glisse')
    .replace(/Appui long pour modifier/g, 'Double clic pour modifier')
    .replace(/glisse le doigt/g, 'glisse la souris').replace(/Glisse le doigt/g, 'Glisse la souris')
    .replace(/touche (d’abord )?(la|le|les|un|une) /g, 'clique $1sur $2 ').replace(/Touche (d’abord )?(la|le|les|un|une) /g, 'Clique $1sur $2 ').replace(/Touche Construire/g, 'Clique sur Construire')
    .replace(/sur le terrain pour (planter|poser)\./, 'pour $1.');
}
