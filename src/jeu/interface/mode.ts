import { enBureau } from './bureau';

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
    courant = m;
    document.documentElement.classList.toggle('mode-doigt', m === 'doigt');
    document.documentElement.classList.toggle('mode-clavier', m === 'clavier');
  };
  // Le premier toucher d'un ordinateur tactile : la page ne change d'habit qu'une fois le doigt levé et son clic parti. Sinon la barre
  // rétrécirait sous le doigt, et il toucherait à côté.
  let attente: ReturnType<typeof setTimeout> | undefined;
  const appliquer = (): void => {
    clearTimeout(attente);
    attente = undefined;
    if (courant === d.mode) return;
    habiller(d.mode);
    change(d.mode);
  };
  const bientot = (delai: number) => (): void => { if (courant !== d.mode) { clearTimeout(attente); attente = setTimeout(appliquer, delai); } };
  const d = new DetecteurMode(modeProbable((r) => matchMedia(r).matches), (m) => { if (m === 'clavier') appliquer(); });
  habiller(d.mode);
  addEventListener('pointerdown', (e) => d.pose(e.pointerType), { capture: true, passive: true, ...(signal && { signal }) });
  const o = { capture: true, passive: true, ...(signal && { signal }) };
  addEventListener('click', bientot(0), o);
  // Un doigt qui glisse ou qui s'attarde ne fait pas de clic.
  for (const fin of ['pointerup', 'pointercancel'] as const) addEventListener(fin, bientot(400), o);
  addEventListener('pointermove', (e) => d.bouge(e.pointerType, e.clientX, e.clientY), { capture: true, passive: true, ...(signal && { signal }) });
  addEventListener('keydown', (e) => d.touche(e.code, estChampTexte(e.target)), { capture: true, ...(signal && { signal }) });
  return d;
}

/** Écrit-on dans cet élément ? Un curseur de réglage n'en est pas un. */
export function estChampTexte(e: unknown): boolean {
  const x = e as { tagName?: string; type?: string; isContentEditable?: boolean } | null;
  return x?.tagName === 'TEXTAREA' || (x?.tagName === 'INPUT' && x.type !== 'range') || !!x?.isContentEditable;
}

/** Le mode du moment, pour les phrases écrites loin de la barre : fiches, alertes, page Royaume. */
let courant: ModeDeJeu = 'doigt';
const espaces = (t: string): string => t.replace(/ ([:;!?»])/g, '\u00a0$1').replace(/« /g, '«\u00a0');
/** Sur ordinateur, un clic simple ouvre la fenêtre d'une chose (`bureau.ts`). Sur l'herbe, une porte, une maison ou une galerie, il envoie le personnage ou ouvre : là, c'est le clic droit. */
const SAUF = '(?!(?:l’|les |des |la |une |le )(?:herbe|sol|porte|maison|galerie))';
const auClic = (t: string): string => t
  .replace(new RegExp(`en tenant le doigt sur ${SAUF}`, 'g'), 'en cliquant sur ')
  .replace(new RegExp(`\\b([Tt])iens( ensuite| de nouveau)? le doigt (dessus(?!, puis choisis Quantités)|sur ${SAUF})`, 'g'), (_, t0: string, quand = '', ou: string) => `${t0 === 'T' ? 'Clique' : 'clique'}${quand} ${ou}`);
/** Tenir le doigt sur une chose, c'est à la souris un clic droit (`souris.ts`), ou un clic simple quand il suffit. */
export const auClicDroit = (t: string): string => (enBureau() ? auClic(t) : t)
  .replace(/en tenant le doigt sur/g, 'd’un clic droit sur')
  .replace(/\b([Tt])iens( ensuite| de nouveau)? le doigt\b/g, (_, t0: string, quand = '') => `${t0 === 'T' ? 'Fais' : 'fais'}${quand} un clic droit`)
  .replace(/garde le doigt dessus/g, 'fais un clic droit dessus')
  .replace(/Pose le doigt au milieu du coin, puis éloigne-le/g, 'Appuie au milieu du coin, puis glisse, bouton enfoncé,')
  .replace(/quand le doigt s’arrête/g, 'quand la souris s’arrête');
/** Aucun signe double ni guillemet ne se retrouve seul au début d'une ligne ; et, à la souris, on ne parle pas de tenir le doigt. */
export const insecables = (t: string): string => (courant === 'clavier' ? auClicDroit(espaces(t)) : espaces(t));

/** Dans un petit menu, étroit : un nombre reste aussi avec son signe et ce qu'il compte, « −6 % », « 12 h », « 7 bûches ». */
export const nouer = (t: string): string => insecables(t).replace(/([−+]) (?=\d)/g, '$1\u00a0').replace(/(\d) (?=[%\d\p{L}])(?!(?:à|et|ou|sur|pour|dans|de|par|en)(?!\p{L}))/gu, '$1\u00a0');

/** Les phrases du jeu parlent de doigt ; à la souris, on clique. */
export function selonMode(texte: string, m: ModeDeJeu): string {
  if (m === 'doigt') return espaces(texte);
  return auClicDroit(espaces(texte))
    .replace(/Garde le doigt posé et glisse/g, 'Garde le bouton enfoncé et glisse')
    .replace(/Appui long pour modifier/g, 'Double clic pour modifier')
    .replace(/glisse le doigt/g, 'glisse la souris').replace(/Glisse le doigt/g, 'Glisse la souris')
    .replace(/touche (d’abord )?(la|le|les|un|une) /g, 'clique $1sur $2 ').replace(/Touche (d’abord )?(la|le|les|un|une) /g, 'Clique $1sur $2 ').replace(/Touche (Construire|Agir)/g, 'Clique sur $1')
    .replace(/sur le terrain pour (planter|poser)\./, 'pour $1.');
}
