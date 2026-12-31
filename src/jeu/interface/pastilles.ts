import { type Appui, type Disposition, apprise, probable, toucheDe } from './clavier';
import type { ModeDeJeu } from './mode';

/** Pastilles de touche et infobulles des boutons : montrées au clavier, absentes au doigt. */
let disposition: Disposition | null = null;
let mode: ModeDeJeu = 'doigt';
export const surMac = (): boolean => /Mac|iPhone|iPad/.test(navigator.platform);
export const dispositionClavier = (): Disposition | null => disposition;

/** Attache une commande à un bouton : c'est elle qui donne sa touche. */
export function marquer<B extends HTMLElement>(b: B, commande: string, nom?: string): B {
  b.dataset.commande = commande;
  if (nom) b.dataset.nom = nom;
  etiqueter(b);
  return b;
}

function etiqueter(b: HTMLElement): void {
  const touche = toucheDe(b.dataset.commande!, disposition, surMac());
  b.classList.toggle('longue', mode === 'clavier' && touche.length > 2);
  if (mode === 'doigt' || !touche) {
    delete b.dataset.touche;
    b.removeAttribute('title');
    b.removeAttribute('aria-keyshortcuts');
    return;
  }
  b.dataset.touche = touche;
  b.title = `${b.dataset.nom ?? b.textContent?.trim() ?? ''} (${touche})`;
  b.setAttribute('aria-keyshortcuts', touche.replace('Ctrl', 'Control').replace('Maj', 'Shift').replace('Cmd', 'Meta'));
}

export function etiqueterTout(racine: ParentNode, m: ModeDeJeu): void {
  mode = m;
  for (const b of racine.querySelectorAll<HTMLElement>('[data-commande]')) etiqueter(b);
}

/** Une lettre vient d'être écrite : si elle n'est pas là où on la croyait, les pastilles changent de disposition. */
export function apprendre(e: Appui): boolean {
  const d = disposition && apprise(e, disposition);
  if (d) disposition = d;
  return !!d;
}

/** Demande au navigateur ce qui est gravé sur les touches ; à défaut (Firefox, Safari), on le devine d'après sa langue, puis d'après ce que le joueur écrit. */
export async function lireDisposition(): Promise<void> {
  disposition ??= probable(navigator.language ?? '');
  try {
    const lue = await (navigator as Navigator & { keyboard?: { getLayoutMap?(): Promise<Disposition> } }).keyboard?.getLayoutMap?.();
    if (lue?.get('KeyW')) disposition = lue;
  } catch { /* refusé dans un cadre isolé : on garde ce que l'on a deviné */ }
}
