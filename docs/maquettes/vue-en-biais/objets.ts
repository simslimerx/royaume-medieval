/**
 * Deuxième tour : les objets refaits pour la vue en biais. Ils ont de vrais côtés, peints avec les textures et les couleurs du jeu ;
 * le dessus des meubles reste le dessin du jeu.
 */
import { EXTERIEUR } from '../../../src/donnees/exterieur';
import { MEUBLES } from '../../../src/donnees/meubles';
import type { EtatJeu } from '../../../src/jeu/contrat';
import { creerAlea } from '../../../src/rendu/alea';
import type { Env, Vec } from '../../../src/rendu/contrat';
import { creerFeuillage, peindreFeuillage, type TeintesFeuillage } from '../../../src/rendu/exterieur/feuillage';
import { rectangle } from '../../../src/rendu/formes';
import { PALETTE, assombrir, eclaircir } from '../../../src/rendu/palette';
import { blocsPierre, planches, tissu } from '../../../src/rendu/textures';

/** x, y, z, u, v, clarté, éclat propre, où lire la lumière. */
export type Sommet = [number, number, number, number, number, number, number, number, number];
/** Une image toujours tournée vers l'œil : centre, décalage à l'écran (m), u, v, clarté, éclat, lumière. */
export type Coin = [number, number, number, number, number, number, number, number, number, number, number];

const COL = 8, RANGS = 6, C = 256;
const CASES = ['bois', 'fonce', 'montant', 'pierre', 'moellon', 'suie', 'fer', 'rouge', 'linge', 'grille', 'livres', 'pots', 'eau', 'verre', 'cuite', 'douves', 'ecorce', 'cadre', 'volet', 'porte', 'vitre', 'paille', 'fleur', 'flamme', 'fougere', 'cuivre', 'chene0', 'chene1', 'chene2', 'vieux0', 'vieux1', 'vieux2', 'bleu0', 'bleu1', 'bleu2', 'haie0', 'haie1', 'haie2', 'sapin0', 'sapin1', 'sapin2', 'feu0', 'feu1', 'feu2', 'feu3'] as const;
type Case = (typeof CASES)[number];
/** Place d'un point d'une case, un peu en dedans de ses bords. */
const uv = (c: Case, u: number, v: number): [number, number] => { const i = CASES.indexOf(c), k = 7 / C; return [((i % COL) + k + u * (1 - 2 * k)) / COL, (Math.floor(i / COL) + k + v * (1 - 2 * k)) / RANGS]; };

export function peindreMatieres(c: CanvasRenderingContext2D, e: Env): void {
  c.canvas.width = COL * C; c.canvas.height = RANGS * C;
  const dans = (n: Case, f: () => void): void => { const i = CASES.indexOf(n); c.save(); c.setTransform(C, 0, 0, C, (i % COL) * C, Math.floor(i / COL) * C); c.beginPath(); c.rect(0, 0, 1, 1); c.clip(); f(); c.restore(); };
  const plein = rectangle(0.5, 0.5, 1.1, 1.1), nuit = e.nuit > 0.5;
  const aplat = (t: string, x = 0, y = 0, l = 1, h = 1): void => { c.fillStyle = t; c.fillRect(x, y, l, h); };
  const trait = (t: string, ep: number, ...p: number[][]): void => { c.strokeStyle = t; c.lineWidth = ep; c.lineJoin = c.lineCap = 'round'; c.beginPath(); p.forEach(([x, y], i) => (i ? c.lineTo(x!, y!) : c.moveTo(x!, y!))); c.stroke(); };
  const cadre = (ep = 0.03, x = 0, y = 0, l = 1, h = 1): void => { c.strokeStyle = PALETTE.encre; c.lineWidth = ep; c.strokeRect(x + ep / 2, y + ep / 2, l - ep, h - ep); };
  const bois = (t: string, large: number, debout: boolean, g = 3): void => planches(c, plein, { graine: g, teinte: t, largeur: large, longueur: 3, usure: 0.35, angle: debout ? Math.PI / 2 : 0 });
  dans('bois', () => { bois(PALETTE.bois, 0.34, false); cadre(0.02); });
  dans('fonce', () => { bois(PALETTE.boisFonce, 0.34, false); cadre(0.03); });
  dans('montant', () => { bois(PALETTE.bois, 0.5, true); cadre(0.05); });
  dans('pierre', () => { blocsPierre(c, plein, { graine: 4, teinte: '#aaa09c', hauteur: 0.25, largeur: 0.5, usure: 0.3 }); cadre(0.02); });
  dans('moellon', () => { blocsPierre(c, plein, { graine: 9, teinte: PALETTE.pierreClaire, hauteur: 0.34, largeur: 0.5, usure: 0.4 }); });
  dans('suie', () => { blocsPierre(c, plein, { graine: 6, teinte: '#4a3a36', hauteur: 0.2, largeur: 0.4, usure: 0.2 }); const g = c.createRadialGradient(0.5, 0.9, 0.05, 0.5, 0.9, 0.9); g.addColorStop(0, '#ff9a3ccc'); g.addColorStop(0.5, '#a33c1866'); g.addColorStop(1, '#15090599'); c.fillStyle = g; c.fillRect(0, 0, 1, 1); });
  dans('fer', () => { aplat('#55545c'); aplat('#77767f', 0, 0, 0.35, 1); aplat('#3a3940', 0.72, 0, 0.3, 1); cadre(0.06); });
  dans('cuivre', () => { aplat(PALETTE.cuivre); aplat(eclaircir(PALETTE.cuivre, 0.3), 0.1, 0, 0.25, 1); cadre(0.06); });
  dans('rouge', () => { tissu(c, plein, { graine: 3, teinte: PALETTE.tissuRouge, plis: 0.5 }); trait(PALETTE.or, 0.04, [0, 0.86], [1, 0.86]); cadre(0.025); });
  dans('linge', () => { tissu(c, plein, { graine: 5, teinte: PALETTE.tissuCreme, plis: 0.5 }); cadre(0.025); });
  dans('cuite', () => { aplat('#b8633f'); aplat('#d5835a', 0, 0, 0.4, 1); aplat('#8d4630', 0.75, 0, 0.25, 1); trait(PALETTE.encre, 0.03, [0, 0.2], [1, 0.2]); cadre(0.04); });
  dans('douves', () => { bois(PALETTE.bois, 0.17, true); for (const y of [0.14, 0.78]) { aplat('#4b4a50', 0, y, 1, 0.09); trait('#8b8a92', 0.015, [0, y + 0.02], [1, y + 0.02]); } cadre(0.02); });
  dans('ecorce', () => { bois('#75503a', 0.16, true, 8); for (let i = 0; i < 16; i++) { const x = (i * 0.37) % 1, y = (i * 0.61) % 1; trait(assombrir('#75503a', 0.5), 0.018, [x, y], [x + 0.02, y + 0.1], [x - 0.01, y + 0.2]); } });
  dans('paille', () => { tissu(c, plein, { graine: 2, teinte: PALETTE.paille, plis: 0.6 }); cadre(0.05); });
  const bois2 = (): void => { aplat(PALETTE.bois, 0, 0, 0.05, 1); aplat(PALETTE.bois, 0.95, 0, 0.05, 1); aplat(PALETTE.bois, 0, 0, 1, 0.03); };
  const etagere = (f: (x: number, y: number, h: number, i: number) => number): void => { aplat('#2c1a14'); for (let r = 0; r < 3; r++) { let x = 0.06, i = r * 31; while (x < 0.93) x += f(x, r / 3 + 0.03, 0.28, i++); aplat(PALETTE.boisClair, 0, r / 3 + 0.3, 1, 0.034); trait(PALETTE.encre, 0.008, [0, r / 3 + 0.3], [1, r / 3 + 0.3]); } bois2(); cadre(0.02); };
  const objet = (t: string, x: number, y: number, l: number, h: number): void => { aplat(t, x, y, l, h); aplat(eclaircir(t, 0.25), x + l * 0.15, y, l * 0.2, h); c.strokeStyle = PALETTE.encre; c.lineWidth = 0.009; c.strokeRect(x, y, l, h); };
  dans('livres', () => etagere((x, y, h, i) => { const a = creerAlea(i * 7 + 3), l = a.entre(0.035, 0.07), k = h * a.entre(0.66, 0.94); objet(a.choix([PALETTE.tissuRouge, PALETTE.tissuBleu, PALETTE.tissuVert, '#6b4a80', PALETTE.boisClair, PALETTE.or]), x, y + h - k, Math.min(l, 0.94 - x), k); return l + 0.004; }));
  dans('pots', () => etagere((x, y, h, i) => { const a = creerAlea(i * 5 + 1), l = Math.min(a.entre(0.11, 0.17), 0.93 - x), k = h * a.entre(0.5, 0.82); objet(a.choix(['#b8633f', PALETTE.tissuCreme, PALETTE.tissuTurquoise, '#8a6a4a', PALETTE.tissuVert]), x, y + h - k, l, k); aplat('#5f3a26', x + l * 0.2, y + h - k - 0.02, l * 0.6, 0.025); return l + 0.03; }));
  dans('eau', () => aplat(PALETTE.eauClaire));
  dans('verre', () => { aplat(nuit ? '#ffe9a8' : '#e9cf86'); const g = c.createRadialGradient(0.5, 0.6, 0.02, 0.5, 0.6, 0.5); g.addColorStop(0, '#fffbe0'); g.addColorStop(1, '#ffc04a00'); c.fillStyle = g; c.fillRect(0, 0, 1, 1); trait(PALETTE.encre, 0.035, [0.5, 0], [0.5, 1]); cadre(0.07); });
  dans('cadre', () => { bois(PALETTE.boisClair, 1, false); cadre(0.03); });
  dans('volet', () => { bois(PALETTE.tissuVert, 0.25, true, 4); for (const y of [0.14, 0.76]) { aplat(assombrir(PALETTE.tissuVert, 0.3), 0, y, 1, 0.1); } cadre(0.045); });
  dans('porte', () => { bois(PALETTE.bois, 0.2, true); for (const y of [0.16, 0.74]) { aplat('#3b3a40', 0, y, 0.8, 0.07); } c.fillStyle = '#3b3a40'; c.beginPath(); c.arc(0.86, 0.53, 0.05, 0, 7); c.fill(); cadre(0.04); });
  const bord = (): void => { for (const [x, y, l, h] of [[0, 0, 1, 0.08], [0, 0.92, 1, 0.08], [0, 0, 0.08, 1], [0.92, 0, 0.08, 1]] as const) aplat(PALETTE.boisClair, x, y, l, h); cadre(0.025); cadre(0.02, 0.08, 0.08, 0.84, 0.84); };
  dans('vitre', () => {
    const g = c.createLinearGradient(0, 0, 1, 1); g.addColorStop(0, nuit ? '#fff0b8' : '#dcebe8'); g.addColorStop(0.5, nuit ? PALETTE.vitreEclairee : '#9fc0c6'); g.addColorStop(1, nuit ? '#f5b75c' : '#6d96a4'); c.fillStyle = g; c.fillRect(0, 0, 1, 1);
    if (!nuit) { trait('#ffffff99', 0.05, [0.12, 0.36], [0.36, 0.08]); trait('#ffffff66', 0.04, [0.62, 0.86], [0.88, 0.56]); }
    for (const [ep, t] of [[0.1, PALETTE.encre], [0.06, PALETTE.boisClair]] as const) { trait(t, ep, [0.5, 0], [0.5, 1]); trait(t, ep, [0, 0.5], [1, 0.5]); }
    bord(); });
  const langue = (t: string, k: number, ...x: number[]): void => { c.fillStyle = t; c.beginPath(); c.moveTo(0.5 - 0.42 * k, 0.97); x.forEach((h, i) => { const a = 0.5 + (-0.42 + (0.84 * (i + 0.5)) / x.length) * k, b = 0.5 + (-0.42 + (0.84 * (i + 1)) / x.length) * k; c.quadraticCurveTo(a - 0.1 * k, 0.9 - h * k * 0.5, a + 0.03, 0.97 - h * k); c.quadraticCurveTo(a + 0.06 * k, 0.9 - h * k * 0.4, b, 0.97 - (i < x.length - 1 ? 0.2 * k : 0)); }); c.closePath(); c.fill(); };
  // Quatre images du même feu : elles se suivent, et le feu danse.
  for (let i = 0; i < 4; i++) dans(`feu${i}` as Case, () => {
    const h = (k: number, l: number): number => l * (0.86 + 0.2 * Math.sin(i * 1.571 + k * 2.1)), [a, b, c1, d] = [h(0, 0.56), h(1, 0.84), h(2, 0.72), h(3, 0.5)];
    langue('#5a1c18', 1.06, a + 0.02, b + 0.02, c1 + 0.02, d + 0.02); langue('#d64a1f', 1, a, b, c1, d); langue('#f27c2c', 0.78, h(3, 0.52), h(0, 0.84), h(1, 0.74), h(2, 0.48)); langue('#ffc14d', 0.55, h(1, 0.55), h(3, 0.82), h(0, 0.7)); langue('#fff3b8', 0.3, h(2, 0.62), h(1, 0.85));
  });
  dans('flamme', () => { for (const [t, k] of [['#d64a1f', 1], ['#ffc14d', 0.72], ['#fff8d8', 0.4]] as const) { c.fillStyle = t; c.beginPath(); c.moveTo(0.5, 0.95 - 0.9 * k); c.quadraticCurveTo(0.5 + 0.42 * k, 0.7, 0.5, 0.96); c.quadraticCurveTo(0.5 - 0.42 * k, 0.7, 0.5, 0.95 - 0.9 * k); c.fill(); } });
  dans('fleur', () => { for (let i = 0; i < 7; i++) { c.fillStyle = i % 2 ? '#e58ab0' : '#c9648f'; c.beginPath(); c.arc(0.5 + 0.24 * Math.cos(i * 0.9), 0.5 + 0.24 * Math.sin(i * 0.9), 0.2, 0, 7); c.fill(); c.strokeStyle = '#6d2a4b'; c.lineWidth = 0.03; c.stroke(); } c.fillStyle = '#f7cf6a'; c.beginPath(); c.arc(0.5, 0.5, 0.13, 0, 7); c.fill(); });
  dans('fougere', () => { for (let i = 0; i < 9; i++) { const a = -Math.PI * (0.04 + (0.92 * i) / 8), l = 0.36 + 0.1 * Math.sin(i * 2.3), x = 0.5 + Math.cos(a) * l, y = 0.86 + Math.sin(a) * l * 1.6; c.fillStyle = i % 2 ? '#4a8a34' : '#6fae35'; c.strokeStyle = '#1d3b22'; c.lineWidth = 0.02; c.beginPath(); c.moveTo(0.5, 0.9); c.quadraticCurveTo((0.5 + x) / 2 - 0.09, (0.86 + y) / 2 - 0.06, x, y); c.quadraticCurveTo((0.5 + x) / 2 + 0.09, (0.86 + y) / 2 + 0.06, 0.5, 0.9); c.fill(); c.stroke(); } });
  const teintes: Record<string, TeintesFeuillage> = { chene: { creux: '#0d353a', base: '#227048', clair: '#74b75a' }, vieux: { creux: '#20422a', base: '#4d8430', clair: '#b9cf55' }, bleu: { creux: '#1f2c57', base: '#4a69a6', clair: '#aabfe6' }, haie: { creux: '#23512b', base: '#4a8a34', clair: '#97cf45' }, sapin: { creux: '#0f3a33', base: '#2c7a3a', clair: '#8fc24a' } };
  Object.entries(teintes).forEach(([n, t], j) => { for (let i = 0; i < 3; i++) dans(`${n}${i}` as Case, () => {
    c.translate(0.5, 0.5);
    peindreFeuillage(c, { ...e, pxParM: C }, creerFeuillage([{ x: 0, y: 0.03, r: 0.37, h: 0.5 }, { x: 0.16 * (i - 1), y: -0.1, r: 0.24, h: 1 }], 11 + i * 17 + j * 5, { dent: 0.05 }), { ...t }, { ep: 0.018 });
  }); });
}

/** Clarté d'un côté selon où il regarde : la lumière peinte vient du haut à gauche. */
export const jour = (nx: number, ny: number): number => 0.79 - 0.19 * (nx * 0.7 + ny * 0.7);

interface Repere { x: number; y: number; angle: number; base?: number }
export interface Modele { murs: Sommet[]; /** Ce qui porte l'image du jeu : u, v sont la place dans le monde (m). */ dessus: Sommet[]; coins: Coin[]; poser(r: Repere): Poseur }
export interface Poseur {
  /** Un repère posé dans celui-ci, et tourné. */
  tourne(x: number, y: number, angle: number): Poseur;
  cube(x0: number, x1: number, y0: number, y1: number, z0: number, z1: number, m: Case, o?: { dessus?: Case | 'jeu' | null; devant?: Case; eclat?: number; /** Largeur et profondeur du haut, en part du bas. */ retrait?: [number, number]; fond?: number }): void;
  rond(x: number, y: number, r0: number, r1: number, z0: number, z1: number, m: Case, dessus: Case | 'jeu' | null, eclat?: number): void;
  face(x: number, y: number, z: number, l: number, h: number, m: Case, o?: { clarte?: number; eclat?: number; miroir?: boolean }): void;
}
export function creerModele(): Modele {
  const murs: Sommet[] = [], dessus: Sommet[] = [], coins: Coin[] = [];
  return { murs, dessus, coins, poser({ x: ox, y: oy, angle, base = 0 }): Poseur {
    const [co, si] = [Math.cos(angle), Math.sin(angle)];
    const monde = (x: number, y: number): Vec => ({ x: ox + x * co - y * si, y: oy + x * si + y * co });
    /** Quatre points, dans l'ordre haut-gauche, haut-droite, bas-droite, bas-gauche. */
    const quatre = (p: readonly (readonly [Vec, number])[], m: Case, k: number, eclat: number, l = 1, h = 1): void => {
      const c = { x: (p[0]![0].x + p[1]![0].x) / 2, y: (p[0]![0].y + p[1]![0].y) / 2 };
      const s = p.map(([q, z], i): Sommet => { const [u, v] = uv(m, i === 1 || i === 2 ? Math.min(1, l) : 0, i > 1 ? Math.min(1, h) : 0); return [q.x, q.y, z + base, u, v, k * (i > 1 && !eclat ? 0.82 : 1), eclat, c.x, c.y]; });
      murs.push(s[0]!, s[1]!, s[2]!, s[0]!, s[2]!, s[3]!);
    };
    const plat = (q: readonly Vec[], z: number, m: Case | 'jeu', eclat = 0): void => {
      for (let i = 1; i < q.length - 1; i++) for (const j of [0, i, i + 1]) {
        const p = q[j]!;
        if (m === 'jeu') dessus.push([p.x, p.y, z + base, p.x, p.y, 1.02, eclat, p.x, p.y]);
        else { const a = (j / q.length) * 2 * Math.PI, [u, v] = q.length === 4 ? uv(m, j === 1 || j === 2 ? 1 : 0, j > 1 ? 1 : 0) : uv(m, 0.5 + Math.cos(a) * 0.45, 0.5 + Math.sin(a) * 0.45); murs.push([p.x, p.y, z + base, u, v, 1.02, eclat, p.x, p.y]); }
      }
    };
    return {
      tourne: (x, y, a) => { const p = monde(x, y); return this.poser({ x: p.x, y: p.y, angle: angle + a, base }); },
      cube(x0, x1, y0, y1, z0, z1, m, o = {}) {
        const [rx, ry] = o.retrait ?? [1, 1], cx = (x0 + x1) / 2, cy = (y0 + y1) / 2 + (o.fond ?? 0);
        const bas = [monde(x0, y0), monde(x1, y0), monde(x1, y1), monde(x0, y1)], hx = ((x1 - x0) / 2) * rx, hy = ((y1 - y0) / 2) * ry;
        const haut = [monde(cx - hx, cy - hy), monde(cx + hx, cy - hy), monde(cx + hx, cy + hy), monde(cx - hx, cy + hy)];
        const n = [[0, -1], [1, 0], [0, 1], [-1, 0]] as const;
        n.forEach(([a, b], i) => { const j = (i + 1) % 4; quatre([[haut[j]!, z1], [haut[i]!, z1], [bas[i]!, z0], [bas[j]!, z0]], i === 2 && o.devant ? o.devant : m, jour(a * co - b * si, a * si + b * co), o.eclat ?? 0, i === 2 && o.devant ? 1 : i % 2 ? y1 - y0 : x1 - x0, i === 2 && o.devant ? 1 : z1 - z0); });
        if (o.dessus !== null) plat(haut, z1, o.dessus ?? m, o.eclat);
      },
      rond(x, y, r0, r1, z0, z1, m, d, eclat = 0) {
        const n = 16, pt = (i: number, r: number): Vec => monde(x + Math.cos((i / n) * 2 * Math.PI) * r, y + Math.sin((i / n) * 2 * Math.PI) * r);
        for (let i = 0; i < n; i++) {
          const a = ((i + 0.5) / n) * 2 * Math.PI + angle, k = jour(Math.cos(a), Math.sin(a)), j = i % 8, c = [[pt(i, r1), z1], [pt(i + 1, r1), z1], [pt(i + 1, r0), z0], [pt(i, r0), z0]] as const;
          const s = c.map(([q, z], w): Sommet => { const [u, v] = uv(m, (j + (w === 1 || w === 2 ? 1 : 0)) / 8, w > 1 ? 1 : 0); return [q.x, q.y, z + base, u, v, k, eclat, q.x, q.y]; });
          murs.push(s[0]!, s[1]!, s[2]!, s[0]!, s[2]!, s[3]!);
        }
        if (d) plat(Array.from({ length: n }, (_, i) => pt(i, r1)), z1, d, eclat);
      },
      face(x, y, z, l, h, m, o = {}) {
        const p = monde(x, y), s = ([[-1, 1], [1, 1], [1, -1], [-1, -1]] as const).map(([a, b]): Coin => [p.x, p.y, z + base, (a * l) / 2, (b * h) / 2, ...uv(m, (a * (o.miroir ? -1 : 1) + 1) / 2, (1 - b) / 2), o.clarte ?? 1, o.eclat ?? 0, p.x, p.y]);
        coins.push(s[0]!, s[1]!, s[2]!, s[0]!, s[2]!, s[3]!);
      },
    };
  } };
}

/** Un meuble refait. Faux : il garde son empilement de tranches. */
export function monterMeuble(p: Poseur, type: string, modele: number, murs: number): boolean {
  const f = MEUBLES[type]!, x = f.l / 2, y = f.h / 2, d = 'jeu' as const;
  const pieds = (l: number, h: number, ep: number, z: number): void => { for (const a of [-1, 1]) for (const b of [-1, 1]) p.cube(a * l - ep / 2, a * l + ep / 2, b * h - ep / 2, b * h + ep / 2, 0, z, 'montant', { dessus: null }); };
  switch (type) {
    case 'table_bois':
      pieds(x - 0.12, y - 0.12, 0.11, 0.68);
      p.cube(-x + 0.08, x - 0.08, -y + 0.08, y - 0.08, 0.58, 0.68, 'fonce', { dessus: null });
      p.cube(-x, x, -y, y, 0.68, 0.76, 'bois', { dessus: d });
      if (modele) p.cube(-x + 0.3, x - 0.3, -y - 0.012, y + 0.012, 0.48, 0.755, 'linge', { dessus: null });
      return true;
    case 'chaise':
      pieds(0.19, 0.19, 0.06, 0.44);
      p.cube(-0.23, 0.23, -0.23, 0.23, 0.42, 0.48, 'bois', { dessus: d });
      for (const a of [-1, 1]) p.cube(a * 0.2 - 0.03, a * 0.2 + 0.03, -0.24, -0.18, 0.48, 1, 'montant');
      for (const z of [0.6, 0.8]) p.cube(-0.18, 0.18, -0.23, -0.19, z, z + 0.12, 'bois');
      return true;
    case 'banc':
      for (const a of [-1, 1]) p.cube(a * (x - 0.25) - 0.05, a * (x - 0.25) + 0.05, -0.15, 0.15, 0, 0.4, 'montant', { dessus: null });
      p.cube(-x, x, -y, y, 0.4, 0.47, 'bois', { dessus: d });
      return true;
    case 'coffre':
      p.cube(-x, x, -y, y, 0, 0.34, 'bois', { dessus: null });
      p.cube(-x - 0.01, x + 0.01, -y - 0.01, y + 0.01, 0.34, 0.5, 'fonce', { dessus: d });
      for (const a of [-0.28, 0.28]) p.cube(a - 0.035, a + 0.035, y, y + 0.025, 0, 0.48, 'fer');
      p.cube(-0.06, 0.06, y, y + 0.04, 0.24, 0.4, 'cuivre');
      return true;
    case 'etagere':
      p.cube(-x, x, -y, y, 0, 1.5, 'fonce', { dessus: d, devant: modele ? 'pots' : 'livres' });
      return true;
    case 'lit_bois':
      pieds(x - 0.05, y - 0.05, 0.1, 0.3);
      p.cube(-x, x, -y, y, 0.18, 0.34, 'bois', { dessus: null });
      p.cube(-x + 0.05, x - 0.05, -y + 0.06, y - 0.06, 0.34, 0.54, 'linge', { dessus: d });
      p.cube(-x + 0.03, x - 0.03, -y + 0.6, y - 0.04, 0.26, 0.535, 'rouge', { dessus: null });
      p.cube(-x, x, -y - 0.02, -y + 0.07, 0, 1, 'bois'); p.cube(-x, x, y - 0.07, y + 0.02, 0, 0.62, 'bois');
      return true;
    case 'souche': p.rond(0, 0, 0.32, 0.28, 0, 0.45, 'ecorce', d); return true;
    case 'tonneau': p.rond(0, 0, 0.29, 0.35, 0, 0.42, 'douves', null); p.rond(0, 0, 0.35, 0.3, 0.42, 0.85, 'douves', d); return true;
    case 'baquet': p.rond(0, 0, 0.44, 0.5, 0, 0.58, 'douves', d); return true;
    case 'plante_pot':
      p.rond(0, 0, 0.13, 0.2, 0, 0.32, 'cuite', 'ecorce');
      p.face(0, 0, 0.58, 0.85, 0.7, 'fougere');
      return true;
    case 'bougie': p.rond(0, 0, 0.09, 0.11, 0, 0.03, 'cuivre', 'cuivre'); p.rond(0, 0, 0.035, 0.03, 0.03, 0.17, 'linge', 'linge'); p.face(0, 0, 0.23, 0.08, 0.14, 'flamme', { eclat: 1 }); return true;
    case 'lanterne': lanterne(p, 0, 0, 0, 0.24); return true;
    case 'foyer':
      for (let i = 0; i < 10; i++) { const a = (i / 10) * 2 * Math.PI, r = 0.1 + (i % 3) * 0.015; p.rond(Math.cos(a) * 0.36, Math.sin(a) * 0.36, r, r * 0.7, 0, 0.13 + (i % 2) * 0.03, 'pierre', 'pierre'); }
      p.rond(0, 0, 0.3, 0.3, 0, 0.03, 'suie', 'suie', 0.5);
      for (const a of [-1, 1]) { p.cube(-0.26, 0.26, a * 0.09 - 0.045, a * 0.09 + 0.045, 0.03, 0.12, 'ecorce'); p.cube(a * 0.1 - 0.04, a * 0.1 + 0.04, -0.24, 0.24, 0.1, 0.18, 'ecorce'); }
      p.face(0, 0, 0.42, 0.6, 0.62, 'feu0', { eclat: 2 });
      return true;
    case 'atre_pierre': {
      // Dalle, deux piliers, fond noirci, poutre, puis la hotte qui monte vers le toit.
      const haut = Math.max(1.72, murs + 0.3);
      p.cube(-x - 0.06, x + 0.06, -y, y + 0.16, 0, 0.1, 'pierre');
      for (const a of [-1, 1]) p.cube(a * (x - 0.14) - 0.14, a * (x - 0.14) + 0.14, -y, y, 0.1, 0.86, 'pierre');
      p.cube(-x + 0.28, x - 0.28, -y, -y + 0.1, 0.1, 0.86, 'suie', { eclat: 0.35, dessus: null });
      p.cube(-x - 0.05, x + 0.05, -y, y + 0.06, 0.86, 1, 'fonce', { dessus: 'bois' });
      p.cube(-x + 0.06, x - 0.06, -y, y - 0.08, 1, haut - 0.25, 'pierre', { retrait: [0.6, 0.62], fond: -0.1, dessus: null });
      p.cube((-x + 0.06) * 0.6, (x - 0.06) * 0.6, -0.34, 0.1, haut - 0.25, haut, 'pierre', { dessus: 'fer' });
      for (const b of [-0.02, 0.14]) p.cube(-0.34, 0.34, b - 0.05, b + 0.05, 0.1, 0.2, 'ecorce');
      p.face(0, 0.16, 0.47, 0.62, 0.52, 'feu0', { eclat: 2 });
      // La marmite, sur le devant de la dalle : on comprend d'un coup d'œil que l'on y cuisine.
      p.rond(0.5, 0.42, 0.1, 0.16, 0.1, 0.24, 'fer', null); p.rond(0.5, 0.42, 0.16, 0.13, 0.24, 0.34, 'fer', 'fonce');
      return true;
    }
    default: return false;
  }
}

/** Petite lanterne : socle et chapeau de fer, verre qui luit. */
function lanterne(p: Poseur, x: number, y: number, z: number, l: number): void {
  const d = l / 2;
  p.cube(x - d, x + d, y - d, y + d, z, z + 0.03, 'fer');
  p.cube(x - d * 0.8, x + d * 0.8, y - d * 0.8, y + d * 0.8, z + 0.03, z + 0.03 + l, 'verre', { eclat: 0.9, dessus: null });
  p.cube(x - d * 1.15, x + d * 1.15, y - d * 1.15, y + d * 1.15, z + 0.03 + l, z + 0.03 + l * 1.5, 'fer', { retrait: [0.25, 0.25] });
}

/** Boule de feuillage : des touffes du jeu, tournées vers l'œil, claires en haut et sombres en bas. */
function boule(p: Poseur, sorte: string, c: [number, number, number], r: number, h: number, touffe: number, nb: number, g: number, bas = 0.52): void {
  const a = creerAlea(g);
  for (let i = 0; i < nb; i++) {
    const v = (i + 0.5) / nb, s = 1 - v * 1.45, t = i * 2.39996 + g, q = Math.sqrt(Math.max(0, 1 - s * s)), [nx, ny] = [Math.cos(t) * q, Math.sin(t) * q];
    const k = bas + (1.1 - bas) * (0.5 + 0.5 * s) - 0.12 * (nx + ny) * 0.7;
    p.face(c[0] + nx * r, c[1] + ny * r, c[2] + s * h, touffe * a.entre(0.88, 1.14) * 2, touffe * a.entre(0.88, 1.1) * 2, `${sorte}${i % 3}` as Case, { clarte: k, miroir: a.chance(0.5) });
  }
}

/** Arbres, buissons et lampadaires. Faux : l'objet garde son empilement (massifs de fleurs). */
export function monterExterieur(m: Modele, e: EtatJeu['exterieurs'][number]): boolean {
  const f = EXTERIEUR[e.type as keyof typeof EXTERIEUR] as { categorie: string; rayon: number; hauteur: number; rayonPied?: number }, k = e.echelle ?? 1, a = creerAlea(e.graine);
  // Sans tourner : la boule garde le haut à gauche clair.
  const p = m.poser({ x: e.x, y: e.y, angle: 0 });
  if (f.categorie === 'arbre') {
    const R = f.rayon * k, H = f.hauteur * k, t = (f.rayonPied ?? 0.3) * k * 0.72, sorte = e.type === 'arbre_bleu' ? 'bleu' : e.modele === 2 ? 'vieux' : e.modele === 1 ? 'chene' : 'sapin';
    p.rond(0, 0, t * 1.7, t, 0, H * 0.1, 'ecorce', null); p.rond(0, 0, t, t * 0.75, H * 0.1, H * 0.62, 'ecorce', null);
    for (let i = 0; i < 5; i++) { const b = i * 1.257 + e.graine; p.rond(Math.cos(b) * t * 1.6, Math.sin(b) * t * 1.6, t * 0.55, t * 0.15, 0, H * 0.05, 'ecorce', 'ecorce'); }
    boule(p, sorte, [0, 0, H * 0.74], R * 0.5, H * 0.24, R * 0.4, 20, e.graine);
    const n = e.modele === 1 ? 5 : 4;
    for (let i = 0; i < n; i++) { const b = (i / n) * 2 * Math.PI + e.graine, d = R * a.entre(0.46, 0.56); boule(p, sorte, [Math.cos(b) * d, Math.sin(b) * d, H * a.entre(0.58, 0.68)], R * 0.32, H * 0.13, R * 0.32, 11, e.graine + i * 7, 0.46); }
    return true;
  }
  if (f.categorie === 'vegetation') {
    const R = f.rayon * k;
    boule(p, e.modele === 1 ? 'vieux' : 'haie', [0, 0, 0.42 * k], R * 0.55, 0.42 * k, R * 0.5, 16, e.graine);
    if (e.modele === 2) for (let i = 0; i < 16; i++) { const t = i * 2.4, s = 1 - (i / 16) * 1.1, q = Math.sqrt(Math.max(0, 1 - s * s)); p.face(Math.cos(t) * q * R * 0.95, Math.sin(t) * q * R * 0.95, 0.5 * k + s * 0.72 * k, 0.24, 0.24, 'fleur'); }
    return true;
  }
  if (e.type === 'lampadaire') {
    const q = m.poser({ x: e.x, y: e.y, angle: e.angle });
    q.rond(0, 0, 0.3, 0.26, 0, 0.14, 'pierre', 'pierre'); q.rond(0, 0, 0.18, 0.13, 0.14, 0.34, 'pierre', 'pierre');
    if (e.modele === 1) { q.rond(0, 0, 0.06, 0.045, 0.3, 2.5, 'fer', 'fer'); q.cube(-0.58, 0.58, -0.03, 0.03, 2.42, 2.48, 'fer'); for (const s of [-1, 1]) { q.cube(s * 0.55 - 0.012, s * 0.55 + 0.012, -0.012, 0.012, 2.3, 2.42, 'fer'); lanterne(q, s * 0.55, 0, 1.9, 0.27); } }
    else { q.cube(-0.07, 0.07, -0.07, 0.07, 0.3, 2.6, 'montant'); q.cube(0.05, 0.68, -0.04, 0.04, 2.42, 2.5, 'bois'); q.cube(0.598, 0.622, -0.012, 0.012, 2.28, 2.42, 'fer'); lanterne(q, 0.61, 0, 1.85, 0.3); }
    return true;
  }
  return false;
}

/** Haie, muret et clôture, le long de leur tracé. `muret` : dessus à l'image du jeu. */
export function monterTrace(m: Modele, t: EtatJeu['traces'][number]): boolean {
  const f = EXTERIEUR[t.type as keyof typeof EXTERIEUR] as { hauteur: number; largeur: number }, L: number[] = [0];
  t.trace.forEach((p, i) => { if (i) L.push(L[i - 1]! + Math.hypot(p.x - t.trace[i - 1]!.x, p.y - t.trace[i - 1]!.y)); });
  const total = L.at(-1)!;
  const en = (s: number): Vec & { a: number } => { let i = 1; while (i < L.length - 1 && L[i]! < s) i++; const [p, q] = [t.trace[i - 1]!, t.trace[i]!], k = Math.min(1, Math.max(0, (s - L[i - 1]!) / (L[i]! - L[i - 1]! || 1))); return { x: p.x + (q.x - p.x) * k, y: p.y + (q.y - p.y) * k, a: Math.atan2(q.y - p.y, q.x - p.x) }; };
  if (t.type === 'haie') {
    const n = Math.round(total / 0.3), a = creerAlea(t.graine);
    for (let i = 0; i <= n; i++) { const o = en((i / n) * total), p = m.poser({ x: o.x, y: o.y, angle: o.a }); for (const [y, z, k] of [[-0.26, 0.3, 0.62], [0.26, 0.3, 0.55], [-0.24, 0.75, 0.9], [0.24, 0.75, 0.8], [0, 1.02, 1.08]] as const) p.face(a.entre(-0.05, 0.05), y, z, 0.66, 0.66, `haie${(i + Math.round(z * 10)) % 3}` as Case, { clarte: k, miroir: a.chance(0.5) }); }
    return true;
  }
  const pas = t.type === 'cloture_piquets' ? 1.25 : 0.5, n = Math.max(1, Math.round(total / pas));
  if (t.type !== 'cloture_piquets' && t.type !== 'muret_pierre') return false;
  for (let i = 0; i < n; i++) {
    const [o, q] = [en((i / n) * total), en(((i + 1) / n) * total)], l = Math.hypot(q.x - o.x, q.y - o.y), p = m.poser({ x: o.x, y: o.y, angle: Math.atan2(q.y - o.y, q.x - o.x) });
    if (t.type === 'muret_pierre') { p.cube(-0.02, l + 0.02, -0.22, 0.22, 0, 0.72, 'moellon', { dessus: 'jeu' }); continue; }
    for (const z of [0.4, 0.78]) p.cube(0, l, -0.035, 0.035, z, z + 0.1, 'bois');
  }
  const bouts = t.type === 'muret_pierre' ? [0, total] : Array.from({ length: n + 1 }, (_, i) => (i / n) * total);
  for (const s of bouts) { const o = en(s), p = m.poser({ x: o.x, y: o.y, angle: o.a }); if (t.type === 'muret_pierre') p.rond(0, 0, 0.3, 0.3, 0, 0.8, 'moellon', 'jeu'); else { p.cube(-0.075, 0.075, -0.075, 0.075, 0, 1, 'montant', { dessus: null }); p.cube(-0.075, 0.075, -0.075, 0.075, 1, 1.14, 'montant', { retrait: [0.15, 0.15] }); } }
  return true;
}

/** Une fenêtre : appui de pierre, tableau profond, vitre en retrait, linteau ; et ses volets ouverts, dehors. Repère : x le long du mur, y vers dehors. */
export function monterFenetre(p: Poseur, l: number, e: number, bas: number, haut: number, allume: boolean, volets: [number, number] | null): void {
  const d = l / 2;
  p.cube(-d, d, -e * 0.55, e * 0.55, bas, haut, 'vitre', { dessus: null, eclat: allume ? 0.95 : 0, devant: 'vitre' });
  for (const a of [-1, 1]) p.cube(a * d - 0.05, a * d + 0.05, -e - 0.02, e + 0.02, bas, haut, 'cadre', { dessus: null });
  p.cube(-d - 0.12, d + 0.12, -e - 0.07, e + 0.11, bas - 0.1, bas, 'moellon');
  p.cube(-d - 0.1, d + 0.1, -e - 0.025, e + 0.025, haut, haut + 0.1, 'fonce', { dessus: null });
  // Chaque volet tourne sur son gond, devant le mur : presque à plat s'il a la place, sinon il reste ouvert vers le dehors.
  if (volets) volets.forEach((place, i) => {
    const a = i ? 1 : -1, l = d * 0.96, ecart = place > l + 0.3 ? 0.3 : 1.25, v = p.tourne(a * (d + 0.06), e + 0.07, i ? ecart : Math.PI - ecart);
    v.cube(0, l, -0.025, 0.025, bas + 0.01, haut + 0.04, 'volet');
    for (const z of [bas + 0.12, haut - 0.12]) p.cube(a * (d + 0.06) - 0.03, a * (d + 0.06) + 0.03, e, e + 0.09, z, z + 0.05, 'fer');
  });
}
/** Une porte en retrait dans son cadre. */
export function monterPorte(p: Poseur, l: number, e: number, haut: number): void {
  const d = l / 2;
  p.cube(-d, d, -e * 0.5, e * 0.5, 0, haut, 'porte', { dessus: null, devant: 'porte' });
  for (const a of [-1, 1]) p.cube(a * d - 0.06, a * d + 0.06, -e - 0.02, e + 0.02, 0, haut, 'cadre', { dessus: null });
  p.cube(-d - 0.1, d + 0.1, -e - 0.025, e + 0.025, haut, haut + 0.12, 'fonce', { dessus: null });
}
