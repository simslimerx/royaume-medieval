import { type Case, gommerSol } from '../../modele';
import { solDehorsEn } from '../../modele/dallage';
import type { Vec } from '../../rendu/contrat';
import type { EtatJeu } from '../contrat';

/** Côté d'une case de sol peint (m), et plus grande nappe que l'on enlève d'un coup : 2 500 m². */
const COTE = 0.5;
const MAX = 10_000;
/** Toutes les cases d'un même sol peint dehors, de proche en proche autour de ce point. */
export function nappeDeSol(etat: EtatJeu, p: Vec, sol: string): Case[] {
  const file: Case[] = [{ x: Math.floor(p.x / COTE), y: Math.floor(p.y / COTE) }];
  const vues = new Set([`${file[0]!.x},${file[0]!.y}`]);
  for (let i = 0; i < file.length && file.length < MAX; i++) for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]] as const) {
    const c = { x: file[i]!.x + dx, y: file[i]!.y + dy };
    const cle = `${c.x},${c.y}`;
    if (vues.has(cle) || solDehorsEn(etat, { x: (c.x + 0.5) * COTE, y: (c.y + 0.5) * COTE }) !== sol) continue;
    vues.add(cle);
    file.push(c);
  }
  return file.map((c) => ({ ...c, lieu: '' }));
}
export { gommerSol, solDehorsEn };
