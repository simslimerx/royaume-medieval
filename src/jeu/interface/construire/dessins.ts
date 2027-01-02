import type { Peintre } from '../../../catalogue/peintre';
import { estPont } from '../../../catalogue/chemins';
import { catalogueComplet } from '../../../catalogue/complet';
import { entreesDe } from '../../../catalogue/index';
import { dessinerVignette } from '../../../catalogue/vignette';
import { h } from '../dom';
import { peindreOuNeutre } from '../incidents';
import { sceneDeZone } from './scenesZones';

/** Les images de Terrain et de Zones, composées avec l'herbe, l'eau, la forêt et la roche du jeu. */
export type DessinTerrain = 'agrandir' | 'rendre' | 'commun' | 'perso' | 'louer' | 'vendre' | 'debroussailler' | 'creuser' | 'remblayer' | 'galerie' | 'carriere' | 'salle' | 'pont_bois' | 'pont_pierre';
type G = CanvasRenderingContext2D;
/** Les dessins se pensent sur cent points. */
const N = 100;
let fiches: ReturnType<typeof entreesDe> | null = null;
const fiche = (cle: string) => {
  fiches ??= catalogueComplet().sections.flatMap(entreesDe);
  const e = cle === 'pont' ? fiches.find(estPont) : fiches.find((x) => x.cle === cle) ?? fiches.find((x) => x.id === cle);
  if (!e) throw new Error(`Pas de dessin pour ${cle}`);
  return e;
};
/** Un morceau du jeu, peint à part. */
function morceau(cle: string, modele: number, nuit: boolean): HTMLCanvasElement {
  const c = document.createElement('canvas');
  c.width = c.height = 200;
  dessinerVignette(c, fiche(cle), modele, nuit);
  return c;
}
/** Une tache aux bords irréguliers, toujours la même. */
function tache(g: G, x: number, y: number, rx: number, ry: number): void {
  g.beginPath();
  for (let i = 0; i <= 28; i++) {
    const a = (i / 28) * Math.PI * 2;
    const k = 1 + 0.08 * Math.sin(a * 3 + 1) + 0.05 * Math.sin(a * 5 + 2);
    g.lineTo(x + Math.cos(a) * rx * k, y + Math.sin(a) * ry * k);
  }
  g.closePath();
}
function limite(g: G, x: number, y: number, l: number, ht: number, tirets = false): void {
  g.save();
  g.lineWidth = 3;
  g.strokeStyle = '#fff3cf';
  g.shadowColor = 'rgb(0 0 0 / 0.6)';
  g.shadowBlur = 3;
  if (tirets) g.setLineDash([7, 5]);
  g.strokeRect(x, y, l, ht);
  g.restore();
}
function signe(g: G, x: number, y: number, plus: boolean): void {
  g.fillStyle = '#8f3a26';
  g.beginPath();
  g.arc(x, y, 12, 0, 7);
  g.fill();
  g.fillStyle = '#fff6e0';
  g.fillRect(x - 6, y - 1.5, 12, 3);
  if (plus) g.fillRect(x - 1.5, y - 6, 3, 12);
}
function creux(g: G, fond: HTMLCanvasElement): void {
  tache(g, 50, 53, 39, 31);
  g.fillStyle = '#6b4a2c';
  g.fill();
  g.save();
  tache(g, 50, 54, 33, 25);
  g.clip();
  g.drawImage(fond, 0, 0, N, N);
  g.lineWidth = 6;
  g.strokeStyle = 'rgb(30 18 8 / 0.45)';
  tache(g, 50, 52, 35, 27);
  g.stroke();
  g.restore();
}
function entree(g: G, porte: boolean): void {
  const voute = (x: number, haut: number): void => { g.beginPath(); g.moveTo(50 - x, 88); g.lineTo(50 - x, 56); g.quadraticCurveTo(50, haut, 50 + x, 56); g.lineTo(50 + x, 88); };
  voute(20, 26);
  g.fillStyle = '#17100b';
  g.fill();
  g.lineWidth = 6;
  g.strokeStyle = '#8a5a30';
  g.stroke();
  if (!porte) return;
  voute(15, 34);
  g.fillStyle = '#7a4a26';
  g.fill();
  g.strokeStyle = '#4b2b14';
  g.lineWidth = 1.6;
  for (const x of [43, 50, 57]) { g.beginPath(); g.moveTo(x, 46); g.lineTo(x, 88); g.stroke(); }
}
function peindre(g: G, quoi: DessinTerrain, nuit: boolean): void {
  const tout = (cle: string, modele = 0): void => g.drawImage(morceau(cle, modele, nuit), 0, 0, N, N);
  /** De la roche vue de près. */
  const roche = (cle: string): void => g.drawImage(morceau(cle, 0, nuit), 45, 45, 95, 95, 0, 0, N, N);
  switch (quoi) {
    case 'agrandir': case 'rendre':
      tout('terrain-sol-plaine');
      g.fillStyle = 'rgb(255 243 207 / 0.18)';
      g.fillRect(9, 28, 48, 58);
      if (quoi === 'rendre') limite(g, 57, 28, 34, 58, true);
      limite(g, 9, 28, 48, 58);
      if (quoi === 'agrandir') limite(g, 57, 28, 34, 58, true);
      return signe(g, 74, 57, quoi === 'agrandir');
    case 'commun': case 'perso': case 'louer': case 'vendre':
      g.drawImage(sceneDeZone(quoi === 'commun' ? 'commune' : quoi === 'perso' ? 'personnelle' : quoi, nuit), 0, 0, N, N);
      return limite(g, 7, 7, 86, 86, true);
    case 'creuser': tout('terrain-sol-plaine'); return creux(g, morceau('terrain-eau-lac', 0, nuit));
    case 'remblayer': tout('terrain-sol-plaine'); return creux(g, morceau('sol-terre_battue', 0, nuit));
    case 'debroussailler':
      tout('terrain-sol-plaine');
      g.save();
      g.beginPath();
      g.moveTo(0, 0);
      g.lineTo(66, 0);
      g.quadraticCurveTo(44, 52, 32, N);
      g.lineTo(0, N);
      g.closePath();
      g.clip();
      tout('terrain-foret-feuillus');
      g.restore();
      for (const [x, y, r] of [[75, 30, 7], [60, 66, 8], [85, 76, 6.5]] as const) for (const [q, c] of [[r, '#6d4526'], [r * 0.75, '#d3a469'], [r * 0.35, '#b98650']] as const) { g.fillStyle = c; g.beginPath(); g.arc(x, y, q, 0, 7); g.fill(); }
      return;
    case 'galerie': roche('terrain-montagne-granit'); return entree(g, false);
    case 'salle': roche('terrain-montagne-gres_rouge'); return entree(g, true);
    case 'carriere':
      roche('terrain-montagne-calcaire');
      for (const [x, y, l, t, f] of [[12, 22, 76, 60, 0.18], [23, 33, 54, 40, 0.22], [34, 43, 32, 22, 0.3]] as const) {
        g.fillStyle = `rgb(0 0 0 / ${f})`;
        g.fillRect(x, y, l, t);
        g.lineWidth = 2;
        g.strokeStyle = 'rgb(255 248 224 / 0.45)';
        g.strokeRect(x, y, l, t);
      }
      return;
    case 'pont_bois': return tout('pont', 0);
    case 'pont_pierre': return tout('pont', 2);
  }
}
export function dessinTerrain(peintre: Peintre, quoi: DessinTerrain): HTMLCanvasElement {
  const c = h('canvas', 'vignette');
  c.setAttribute('aria-hidden', 'true');
  peintre.poser(c, (canevas, nuit) => peindreOuNeutre(canevas, quoi, () => {
    const g = canevas.getContext('2d')!;
    g.setTransform(canevas.width / N, 0, 0, canevas.height / N, 0, 0);
    peindre(g, quoi, nuit);
    g.setTransform(1, 0, 0, 1, 0, 0);
  }), { nom: quoi, cle: `terrain/${quoi}` });
  return c;
}
