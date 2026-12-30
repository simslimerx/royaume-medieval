import type { Boite } from '../../rendu/formes';

/** Côté (points de la tuile) des carreaux dont on dit s'il y reste du voile. */
const CARREAU = 16;
/** Un point de la tuile se lit aussi depuis ses voisins, et les places sont arrondies aux points de l'écran : on garde un peu autour. */
const MARGE = 3;

/**
 * Les places d'une tuile de brume (`n` points de côté, bord compris) qui ne sont pas entièrement transparentes : des rectangles qui se touchent sans se
 * recouvrir, en points de la tuile. Dessiner le reste coûtait à la carte graphique presque un écran de mélange à chaque image, sans rien changer.
 */
export function placesVoilees(pixels: Uint8ClampedArray, n: number): Boite[] {
  const c = Math.ceil(n / CARREAU);
  const pleins = new Uint8Array(c * c);
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
    if (!pixels[(y * n + x) * 4 + 3]) continue;
    for (let j = Math.max(0, Math.floor((y - MARGE) / CARREAU)); j * CARREAU <= y + MARGE && j < c; j++) for (let i = Math.max(0, Math.floor((x - MARGE) / CARREAU)); i * CARREAU <= x + MARGE && i < c; i++) pleins[j * c + i] = 1;
  }
  const res: Boite[] = [];
  let dessus = new Map<string, Boite>();
  for (let j = 0; j < c; j++) {
    const ligne = new Map<string, Boite>();
    for (let i = 0; i < c; i++) {
      if (!pleins[j * c + i]) continue;
      const debut = i;
      while (i + 1 < c && pleins[j * c + i + 1]) i++;
      const cle = `${debut}/${i}`;
      let q = dessus.get(cle);
      const y1 = Math.min(n, (j + 1) * CARREAU);
      if (q) q.y1 = y1;
      else res.push((q = { x0: debut * CARREAU, y0: j * CARREAU, x1: Math.min(n, (i + 1) * CARREAU), y1 }));
      ligne.set(cle, q);
    }
    dessus = ligne;
  }
  return res;
}
