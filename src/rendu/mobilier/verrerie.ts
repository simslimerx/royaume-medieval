import type { Vec } from '../contrat';
import { contourEncre, remplir, tracer } from '../encre';
import { ovale, rectangle, rectangleArrondi } from '../formes';
import { braises, flammes } from '../meubles/feux';
import { filet, latte, moellon } from '../meubles/outils';
import { bouteille } from '../meubles/vaisselle';
import { PALETTE, alpha, assombrir, varierDe } from '../palette';
import { hacher } from '../alea';
import { bomber, ombreContact, ombreInterne, ombreVolume } from '../volume';
import { type Ctx, bloc, bosse, dans, objet, seau } from './outils';
import type { DessinPose } from './registre';
import { auTravail, chantier, fumee, lueur } from './village';

/**
 * Le four de verrier (chapitre 6) : une ruche de brique à trois ouvreaux, d'où l'on tire le verre en fusion, et à côté le banc du souffleur avec sa canne,
 * son bac de sable et ce qu'il a fait. Mêmes états que les ateliers du village (`village.ts`).
 */
const P = (x: number, y: number): Vec => ({ x, y });
const VITRE = '#bfe6e0';

/** Plaques de verre posées de biais l'une sur l'autre. */
function plaques(c: Ctx, x: number, y: number, n: number, g: number): void {
  for (let i = 0; i < n; i++) dans(c, x + i * 0.05, y - i * 0.06, (hacher(g, i, 7) - 0.5) * 0.24, () => {
    const p = rectangle(0, 0, 0.44, 0.36);
    ombreContact(c, p, 0.04, 0.35);
    remplir(c, p, alpha(VITRE, 0.92));
    remplir(c, [P(-0.16, 0.18), P(-0.06, 0.18), P(0.12, -0.18), P(0.02, -0.18)], alpha('#ffffff', 0.7));
    filet(c, p, '#1f4a4c', 0.022, true);
  });
}

export const fourVerrier: DessinPose = (d) => {
  const g = d.graine;
  if (d.atelier === 'chantier') return [chantier(3.9, 2.8, g, d.avance ?? 0.5)];
  const s = d.modele === 1 ? -1 : 1;
  const [fx, bx] = [-0.72 * s, 1.32 * s];
  const chaud = auTravail(d.atelier);
  const brique = d.modele === 1 ? '#b98a4e' : '#b0593f';
  // Au catalogue, et sur un four qui attend : un peu de tout ; sinon ce qui reste à sortir.
  const pret = d.atelier === undefined ? 1 : d.atelier === 'prete' ? (d.avance ?? 1) : 0;
  const enBouteilles = d.contenu === 'bouteilles';
  const sable = d.atelier === 'charger' ? (d.avance ?? 0) : d.atelier === undefined ? 0.7 : 0;
  const [ruche, banc] = [ovale(fx, -0.12, 1.14, 1.12), rectangle(bx, 0, 0.94, 2.1)];
  const corps = objet('exterieurBas', [ruche, banc], (c) => {
    dans(c, fx, -0.12, 0, () => {
      const D = 1.12;
      const o = ovale(0, 0, D, D * 0.98, g, 0.01, 0, 70);
      ombreContact(c, o, 0.14, 0.5);
      // Le pied de pierre dépasse sous la brique.
      for (let i = 0; i < 20; i++) { const a = (i / 20) * 6.283; const q = (r: number, b: number): Vec => P(Math.cos(b) * r, Math.sin(b) * r * 0.98); moellon(c, [q(0.96, a + 0.01), q(0.96, a + 0.3), q(D + 0.06, a + 0.3), q(D + 0.06, a + 0.01)], PALETTE.pierre, g + i, { ep: 0.022 }); }
      const dome = ovale(0, 0, 0.98, 0.96, g, 0.008, 0, 60);
      remplir(c, dome, assombrir(brique, 0.5));
      for (let k = 0; k < 6; k++) {
        const [r1, r0] = [0.97 - k * 0.145, 0.97 - k * 0.145 - 0.13];
        const m = Math.max(6, Math.round((r1 * 6.283) / 0.25));
        for (let i = 0; i < m; i++) {
          const [a0, a1] = [((i + (k % 2) * 0.5) / m) * 6.283, ((i + 0.92 + (k % 2) * 0.5) / m) * 6.283];
          const q = (r: number, a: number): Vec => P(Math.cos(a) * r, Math.sin(a) * r * 0.98);
          remplir(c, [q(r1, a0), q(r1, (a0 + a1) / 2), q(r1, a1), q(r0, a1), q(r0, a0)], varierDe(brique, hacher(g, k, i), hacher(g, i, k), 0.15));
        }
      }
      bomber(c, dome, 0.7);
      contourEncre(c, dome, { ep: 0.045, graine: g });
      // Trois ouvreaux cerclés d'argile claire : au feu, le verre y luit.
      for (const a of [Math.PI / 2, Math.PI / 2 - 1.15, Math.PI / 2 + 1.15]) dans(c, Math.cos(a) * 0.74, Math.sin(a) * 0.72, a - Math.PI / 2, () => {
        bosse(c, ovale(0, 0, 0.24, 0.18, g, 0.02), '#cdb491', g, { ep: 0.028, volume: 0.4 });
        const u = ovale(0, 0.01, 0.155, 0.105);
        remplir(c, u, chaud ? '#d9531e' : '#1c1014');
        if (chaud) { braises(c, u, 0, 0.01, 0.12, 0.08, g, 8); remplir(c, ovale(0, 0.01, 0.075, 0.05), '#ffe39a'); }
        filet(c, u, PALETTE.encre, 0.022, true);
      });
      // La cheminée, au milieu.
      bosse(c, ovale(0, -0.06, 0.25, 0.24, g, 0.015), PALETTE.pierre, g, { ep: 0.03, volume: 0.5 });
      const h = ovale(0, -0.06, 0.145, 0.135);
      remplir(c, h, '#1c1014');
      ombreInterne(c, h, 0.05, 0.6);
      filet(c, h, PALETTE.encre, 0.024, true);
    });
    dans(c, bx, 0, 0, () => {
      // Le banc du souffleur : deux longues planches, la canne roulée dessus, une goutte de verre au bout.
      for (const [i, x] of [-0.24, 0.12].entries()) latte(c, x, -0.42, 1.18, 0.33, '#a8764a', { angle: Math.PI / 2, graine: g + i, ep: 0.034, relief: 1 });
      for (const y of [-0.9, 0.06]) latte(c, -0.06, y, 0.78, 0.1, '#8a5f3a', { graine: g + 3, ep: 0.026, relief: 1 });
      latte(c, -0.05, -0.42, 1.36, 0.05, '#7b7f88', { angle: Math.PI / 2 + 0.16 * s, graine: g + 4, ep: 0.022 });
      bosse(c, ovale(-0.05 - 0.11 * s, 0.3, 0.105, 0.12, g, 0.03), chaud ? '#ffa243' : VITRE, g, { ep: 0.022, volume: 0.8 });
      seau(c, 0.32, 0.4, 0.13, '#97683f', g);
      // Le bac de sable, qui se vide dans le four.
      const bac = rectangleArrondi(-0.04, 0.8, 0.84, 0.44, 0.04);
      bloc(c, bac, '#8a5f3a', g, { ep: 0.034, biseau: 0.05 });
      const fond = rectangleArrondi(-0.04, 0.8, 0.68, 0.29, 0.03);
      remplir(c, fond, '#4a3224');
      if (sable > 0) { c.save(); tracer(c, fond); c.clip(); bosse(c, ovale(-0.04, 0.8, 0.12 + 0.28 * sable, 0.06 + 0.13 * sable, g, 0.06), '#e6cf98', g, { ep: 0.018, volume: 0.4 }); c.restore(); }
      ombreInterne(c, fond, 0.05, 0.5);
    });
    // Ce qui est prêt refroidit devant le four.
    if (pret > 0 && !enBouteilles) plaques(c, fx - 0.55 * s, 1.28, Math.max(1, Math.round(4 * pret)), g);
    if (pret > 0 && (enBouteilles || d.atelier === undefined)) for (let i = 0; i < Math.max(1, Math.round((enBouteilles ? 6 : 3) * pret)); i++) bouteille(c, fx + (0.3 + (i % 3) * 0.2) * s, 1.22 + Math.floor(i / 3) * 0.17, 0.085, ['#5c9a72', '#7fb6c4', '#8a6a34'][i % 3]!, g + i);
  }, (c, e) => { ombreVolume(c, ruche, 1.4, e); ombreVolume(c, banc, 0.45, e); });
  return chaud ? [corps, lueur(fx, 0.6, 3.6, (c, e) => { flammes(c, fx, 0.5, 0.11, 0.09, g, e.temps); fumee(c, fx, -0.3, e.temps, g); })] : [corps];
};
