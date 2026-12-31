import type { ObjetScene, Vec } from '../contrat';
import { remplir } from '../encre';
import { courbe, ovale, polygoneRegulier, rectangle } from '../formes';
import { type Ctx, bloc, bosse, dans } from '../mobilier/outils';
import { PALETTE, alpha, assombrir, eclaircir } from '../palette';
import { ombreContact, ombreVolume } from '../volume';
import { type Plan, etoffe, filet, latte, plateau, rondin } from './outils';
import { pelote } from './vaisselle';

/**
 * La table de couture (chapitre 6) : le drap que l'on coupe, les ciseaux, les bobines et les coupons roulés qui attendent. `stock.etape` : 0 rien dessus, 1 on la
 * garnit, 2 au travail, 3 c'est prêt ; `stock.part` : 0..1. Sans cela (catalogue, Construire), on la montre au travail.
 */
const P = (x: number, y: number): Vec => ({ x, y });
const R = rectangle;

/** Une paire de ciseaux ouverte, vue du dessus. */
function ciseaux(c: Ctx, x: number, y: number, a: number, g: number): void {
  dans(c, x, y, a, () => {
    for (const s of [-1, 1]) {
      filet(c, [P(-0.02, 0), P(0.15, s * 0.028)], PALETTE.encre, 0.034);
      filet(c, [P(-0.02, 0), P(0.145, s * 0.027)], '#c3c7cf', 0.018);
      filet(c, [P(0, 0), P(-0.06, s * 0.03)], PALETTE.encre, 0.026);
      const anneau = ovale(-0.095, s * 0.045, 0.036, 0.027, g + s, 0.02, 0, 20);
      filet(c, anneau, PALETTE.encre, 0.026, true);
      filet(c, anneau, '#6b6f78', 0.012, true);
    }
    bosse(c, ovale(0, 0, 0.013, 0.013, g, 0, 0, 12), '#e0b550', g, { ep: 0.008 });
  });
}
/** Une tunique étalée, manches ouvertes ; `part` : ce qui est déjà cousu, du col à l'ourlet. */
const TUNIQUE: readonly Vec[] = [[-0.09, -0.27], [0, -0.235], [0.09, -0.27], [0.18, -0.235], [0.33, -0.05], [0.24, 0.02], [0.155, -0.08], [0.15, 0.06], [0.21, 0.27], [0, 0.29], [-0.21, 0.27], [-0.15, 0.06], [-0.155, -0.08], [-0.24, 0.02], [-0.33, -0.05], [-0.18, -0.235]].map(([x, y]) => P(x!, y!));

export function tableCouture(p: Plan): ObjetScene[] {
  const { graine: g, l, h } = p;
  const [etape, part] = [p.stock?.['etape'] ?? 2, p.stock?.['part'] ?? 0.6];
  const [drap, autre] = p.modele === 1 ? ['#a63a34', '#d9b45a'] : ['#3f6696', '#c9a24a'];
  const pied = R(0, 0, l, h);
  return [{
    couche: 'meuble',
    dessinerOmbre: (c, e) => ombreVolume(c, pied, 0.8, e),
    dessiner(c) {
      ombreContact(c, pied, 0.14, 0.4);
      for (const s of [-1, 1]) latte(c, s * (l / 2 - 0.12), 0, h, 0.09, '#7c5636', { angle: Math.PI / 2, graine: g + s, ep: 0.028, relief: 1 });
      plateau(c, 0, 0, l, h - 0.06, 4, '#b98a58', { graine: g });
      // Les coupons roulés, au fond, et la corbeille à fil.
      for (const [i, t] of [autre, '#e6d9b8', '#6d8f5e'].entries()) {
        rondin(c, -l / 2 + 0.36, -h / 2 + 0.12 + i * 0.085, 0.52, 0.08, t!, { graine: g + i });
        filet(c, [P(-l / 2 + 0.18, -h / 2 + 0.105 + i * 0.085), P(-l / 2 + 0.52, -h / 2 + 0.105 + i * 0.085)], alpha(eclaircir(t!, 0.5), 0.7), 0.012);
      }
      const [kx, ky] = [-l / 2 + 0.24, h / 2 - 0.2];
      bosse(c, ovale(kx, ky, 0.135, 0.12, g, 0.02, 0, 28), '#c79f63', g, { ep: 0.024 });
      remplir(c, ovale(kx, ky, 0.1, 0.087, g, 0.02, 0, 24), '#5b3d28');
      for (const [i, t] of [drap, '#efe0bf', autre].entries()) pelote(c, kx - 0.045 + i * 0.045, ky + (i % 2 ? -0.03 : 0.025), 0.042, t!, g + i);
      const x = 0.22;
      if (etape > 0) {
        // Le drap étalé, tracé à la craie ; puis l'habit qui en sort.
        const nappe = etape === 1 ? R(x, 0, 0.5 + 0.36 * part, h - 0.2) : R(x, 0, 0.86, h - 0.2);
        if (etape < 3) etoffe(c, nappe, { teinte: assombrir(drap, 0.12), graine: g, ep: 0.02 });
        dans(c, x, 0.01, 0, () => {
          if (etape === 1) { filet(c, TUNIQUE, alpha('#f6efdf', 0.85), 0.012, true); return; }
          etoffe(c, TUNIQUE, { teinte: drap, graine: g + 2, ep: 0.022 });
          filet(c, courbe([P(-0.09, -0.26), P(0, -0.22), P(0.09, -0.26)], 6), autre, 0.022);
          const bas = -0.2 + 0.46 * (etape === 3 ? 1 : part);
          // Les points avancent du col à l'ourlet.
          for (let y = -0.2; y < bas; y += 0.05) filet(c, [P(-0.006, y), P(0.006, y + 0.024)], '#f6efdf', 0.011);
          if (etape === 3) { filet(c, [P(-0.2, 0.245), P(0, 0.265), P(0.2, 0.245)], autre, 0.02); return; }
          // L'aiguille, et son fil.
          filet(c, courbe([P(0, bas), P(0.09, bas + 0.03), P(0.13, bas - 0.05)], 6), '#f6efdf', 0.009);
          filet(c, [P(0.13, bas - 0.05), P(0.17, bas - 0.1)], '#e4e7ec', 0.012);
        });
      } else {
        // Une règle et un bout de craie, sur la table nue.
        latte(c, x, 0.12, 0.6, 0.045, '#d9b077', { angle: -0.08, graine: g + 5, ep: 0.016 });
        for (let i = 0; i < 9; i++) filet(c, [P(x - 0.26 + i * 0.065, 0.12 - (i - 4) * 0.005), P(x - 0.26 + i * 0.065, 0.137 - (i - 4) * 0.005)], alpha(PALETTE.encre, 0.7), 0.008);
        bloc(c, polygoneRegulier(x + 0.1, -0.05, 0.035, 5, 0.4), '#f4efe2', g, { ep: 0.012 });
      }
      ciseaux(c, l / 2 - 0.15, h / 2 - 0.16, -2.2, g);
    },
  }];
}
