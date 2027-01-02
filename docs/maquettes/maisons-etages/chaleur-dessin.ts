import type { Vec } from './rendu/contrat';

/** MAQUETTE SEULEMENT. La chaleur de chaque étage et de chaque pièce : des nombres d'exemple, pour juger la présentation. Rien ici n'est une règle. */
export interface Temps { hiver: boolean; feu: boolean; foin: boolean }
const ZONES: Record<number, { x: number; y: number; p: [number, number][]; ecart: number }[]> = (() => {
  const salle: [number, number][] = [[0, 0], [5.5, 0], [5.5, 4.5], [0, 4.5]];
  const chambre: [number, number][] = [[5.5, 0], [8, 0], [9, 1], [9, 4.5], [5.5, 4.5]];
  return {
    2: [{ x: 2.6, y: 3.1, p: salle, ecart: 1 }, { x: 7.2, y: 3.1, p: chambre, ecart: -2 }],
    1: [{ x: 2.6, y: 3.3, p: salle, ecart: 1 }, { x: 7.2, y: 3.3, p: chambre, ecart: -2 }],
    0: [{ x: 2.6, y: 3.5, p: salle, ecart: 2 }, { x: 7.2, y: 2.9, p: chambre, ecart: -2 }, { x: 2, y: 5.5, p: [[0, 4.5], [4, 4.5], [4, 7], [3, 8], [1, 8], [0, 7]], ecart: -4 }],
    [-1]: [{ x: 2.6, y: 3.2, p: salle, ecart: 0 }, { x: 7.2, y: 3, p: chambre, ecart: 0 }, { x: 2, y: 6.6, p: [[0, 4.5], [4, 4.5], [4, 8], [0, 8]], ecart: 0 }, { x: 6.5, y: 7.6, p: [[4, 4.5], [9, 4.5], [9, 9.5], [4, 9.5]], ecart: 0 }, { x: 6.5, y: 12.6, p: [[4, 9.5], [9, 9.5], [9, 14], [4, 14]], ecart: 0 }],
  };
})();
/** La moyenne d'un étage, en degrés. */
export function degres(n: number, t: Temps): number {
  if (n < 0) return t.hiver ? 10 : 13;
  if (!t.hiver) return n === 2 ? 31 : (n === 1 ? 24 : 21) + (t.feu ? 3 : 0);
  const garde = t.foin ? 3 : 0;
  return n === 2 ? (t.feu ? 8 : -3) + (t.foin ? 2 : 0) : n === 1 ? (t.feu ? 14 : 1) + garde : (t.feu ? 17 : 2) + garde;
}
export const mot = (d: number): string => (d < 5 ? 'Glacial' : d < 9 ? 'Froid' : d < 15 ? 'Frais' : d < 26 ? 'Bon' : 'Trop chaud');
const COULEURS: readonly [number, [number, number, number]][] = [[-4, [52, 92, 178]], [4, [78, 132, 205]], [9, [110, 180, 205]], [14, [214, 190, 92]], [19, [232, 148, 48]], [25, [220, 96, 36]], [32, [190, 38, 28]]];
export function couleur(d: number): string {
  const i = Math.max(1, COULEURS.findIndex(([x]) => x >= d) === -1 ? COULEURS.length - 1 : COULEURS.findIndex(([x]) => x >= d));
  const [[a, p], [b, q]] = [COULEURS[i - 1]!, COULEURS[i]!];
  const k = Math.max(0, Math.min(1, (d - a) / (b - a)));
  return `rgb(${p.map((v, u) => Math.round(v + (q[u]! - v) * k)).join()})`;
}
export function conseil(t: Temps, n: number): string {
  if (n < 0) return 'Le sous-sol reste frais toute l’année.';
  if (!t.hiver) return n === 2 ? 'L’été, il fait trop chaud sous le toit.' : 'L’été, pas besoin de feu.';
  if (!t.feu) return 'Aucun feu : allume l’âtre du bas.';
  if (n === 2) return 'Un peu de chaleur monte du feu d’en bas.';
  return t.foin ? 'Le foin du grenier garde la chaleur en dessous.' : 'Du foin au grenier garderait mieux la chaleur.';
}
function etiquette(c: CanvasRenderingContext2D, x: number, y: number, texte: string, px: number): void {
  c.save(); c.translate(x, y); c.scale(1 / px, 1 / px); c.font = '700 15px system-ui,sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle';
  const l = c.measureText(texte).width + 18; c.fillStyle = '#f5ecd2'; c.strokeStyle = '#2a1a16'; c.lineWidth = 1.5; c.beginPath(); c.roundRect(-l / 2, -13, l, 26, 13); c.fill(); c.stroke(); c.fillStyle = '#2a1a16'; c.fillText(texte, 0, 1); c.restore();
}
/** `c` est en mètres, dans le repère de la maison. `px` : pixels par mètre, pour garder un texte lisible. */
export function colorier(c: CanvasRenderingContext2D, n: number, t: Temps, px: number, enDegres: boolean): void {
  const moyenne = degres(n, t);
  for (const z of ZONES[n] ?? []) {
    const d = moyenne + (t.hiver && t.feu ? z.ecart : 0);
    c.save(); c.beginPath(); z.p.forEach(([x, y], i) => (i ? c.lineTo(x, y) : c.moveTo(x, y))); c.closePath(); c.clip();
    c.globalAlpha = 0.46; c.fillStyle = couleur(d); c.fillRect(-1, -1, 12, 17);
    const feu: Vec = { x: 2.8, y: 0.7 };
    if (t.feu && n >= 0 && z.p[0]![0] === 0 && z.p[0]![1] === 0) { const r = n === 0 ? 3.6 : 2.6; const g = c.createRadialGradient(feu.x, feu.y, 0.2, feu.x, feu.y, r); g.addColorStop(0, couleur(d + (n === 0 ? 11 : 6))); g.addColorStop(1, 'rgba(220,96,36,0)'); c.globalAlpha = 0.6; c.fillStyle = g; c.fillRect(-1, -1, 8, 8); }
    c.restore();
    const texte = enDegres ? `${Math.round(d)}°` : mot(d);
    etiquette(c, z.x, z.y, texte, px);
  }
}
/** Une petite maison : ses pièces telles que le jeu les connaît, sans cheminée à part. Repère : la maison, en mètres. */
export function colorierPieces(c: CanvasRenderingContext2D, pieces: readonly (readonly Vec[])[], t: Temps, px: number): void {
  const moyenne = degres(0, t);
  pieces.forEach((p, i) => {
    const d = moyenne + (t.hiver && t.feu && i ? -3 : 0);
    c.save(); c.beginPath(); p.forEach((q, j) => (j ? c.lineTo(q.x, q.y) : c.moveTo(q.x, q.y))); c.closePath(); c.globalAlpha = 0.42; c.fillStyle = couleur(d); c.fill(); c.restore();
    const [X, Y] = [p.reduce((a, q) => a + q.x, 0) / p.length, p.reduce((a, q) => a + q.y, 0) / p.length];
    etiquette(c, X, Y, mot(d), px);
  });
}
