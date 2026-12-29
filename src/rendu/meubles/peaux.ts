import { hacher } from '../alea';
import { contourEncre, remplir } from '../encre';
import { rectangle, rectangleArrondi } from '../formes';
import { PALETTE, assombrir, eclaircir } from '../palette';
import { bomber, ombreContact } from '../volume';
import { boiseries, metalBati, metalDe } from './finir';
import { fourrure } from './lits-ouvrages';
import { dorure, rinceau } from './ornements';
import { type Ctx, type Plan, boule, combien, etoffe, ferrure, filet, objetMeuble, onduler, patine, rondin } from './outils';
import { rayonnage, rouleau } from './reserves';

/** Peaux, cuirs, fourrures et étoffes : de la perche du premier chasseur à l'armoire d'apparat. L'armoire à étoffes est dans `reserves.ts`. */

const POILS = ['#9a6b42', '#b98a58', '#7a5236', '#a77a4e', '#8b8378', '#c7a071'];
const CORDE = '#cdb27c';

/** Une peau tendue à la perche par deux liens. */
function pendue(ctx: Ctx, x: number, y: number, l: number, h: number, teinte: string, graine: number): void {
  fourrure(ctx, x, y + h / 2, l, h, teinte, graine);
  for (const s of [-1, 1]) {
    const lien = [{ x: x + s * l * 0.3, y: y - 0.035 }, { x: x + s * l * 0.27, y: y + h * 0.1 }];
    filet(ctx, lien, PALETTE.encre, 0.03);
    filet(ctx, lien, CORDE, 0.017);
  }
}

export function perchePeaux(p: Plan) {
  const { l, h, modele, graine } = p;
  const bois = p.nuance('#a57a4b', 1, 0.12);
  const places = modele ? 4 : 2;
  const n = combien(p, places);
  const y = -h / 2 + 0.1;
  return [objetMeuble(p, rectangleArrondi(0, 0, l - 0.04, h - 0.04, 0.04), (ctx) => {
    // Deux chevalets en croix, la perche liée dessus.
    for (const s of [-1, 1]) for (const d of [-1, 1]) rondin(ctx, s * (l / 2 - 0.08), 0, h - 0.04, 0.055, assombrir(bois, 0.12), { graine: graine + s * 3 + d, angle: Math.PI / 2 + d * 0.13 });
    ombreContact(ctx, rectangle(0, y, l, 0.06), 0.05, 0.4);
    rondin(ctx, 0, y, l, 0.062, bois, { graine: graine + 11 });
    const w = (l - 0.26) / places;
    for (let i = 0; i < n; i++) pendue(ctx, (i - (places - 1) / 2) * w, y, w * (modele ? 0.98 : 1.04), h - 0.17, p.nuance(POILS[(i + graine) % POILS.length]!, 20 + i, 0.06), graine + i * 7);
    for (const s of [-1, 1]) for (const k of [-0.014, 0.014]) {
      const lien = [{ x: s * (l / 2 - 0.08) - 0.034, y: y + k * 2.4 }, { x: s * (l / 2 - 0.08) + 0.034, y: y - k * 2.4 }];
      filet(ctx, lien, PALETTE.encre, 0.03);
      filet(ctx, lien, CORDE, 0.015);
    }
  })];
}

/** Une pile de peaux ou de cuirs pliés. */
function pliee(ctx: Ctx, x: number, y: number, l: number, h: number, teintes: readonly string[], graine: number): void {
  teintes.forEach((t, i) => {
    const f = onduler(rectangleArrondi(x + (hacher(graine, i) - 0.5) * 0.02, y - i * 0.03, l - i * 0.03, h - i * 0.02, 0.03), 0.006, graine + i);
    ombreContact(ctx, f, 0.03, 0.45);
    remplir(ctx, f, t);
    bomber(ctx, f, 0.4);
    contourEncre(ctx, f, { ep: 0.018, graine: graine + i });
  });
}

export function armoirePeaux(p: Plan) {
  const { l, h, modele, graine } = p;
  const { bois, moulure } = boiseries(p, [1, 2], [0.09, 0.07]);
  const s = modele ? 1 : -1;
  return [objetMeuble(p, rectangle(0, 0, l, h), (ctx, env) => {
    const fer = metalBati(p, env, 3);
    rayonnage(ctx, p, bois, moulure, fer, () => {
      const n = combien(p, 5);
      // D'un côté, les fourrures pendues ; de l'autre, les cuirs pliés et un rouleau de laine.
      if (n > 0) fourrure(ctx, s * l * 0.33, 0.02, 0.44, h - 0.16, p.nuance(POILS[(graine + 4) % POILS.length]!, 21, 0.05), graine);
      if (n > 1) fourrure(ctx, s * l * 0.12, 0.02, 0.42, h - 0.18, p.nuance(POILS[graine % POILS.length]!, 22, 0.05), graine + 5);
      if (n > 2) pliee(ctx, -s * l * 0.14, 0.03, 0.32, h - 0.24, ['#7d4a2c', '#99603a', '#b87b4c'], graine + 9);
      if (n > 3) pliee(ctx, -s * l * 0.35, -0.12, 0.32, 0.22, ['#d9cba8', '#efe6cf'], graine + 13);
      if (n > 4) pliee(ctx, -s * l * 0.35, 0.16, 0.32, 0.2, ['#5a3a2a', '#7a5236'], graine + 17);
    });
    for (const k of [-1, 1]) ferrure(ctx, k * (l / 2 - 0.13), h / 2 - 0.026, 0.16, 0.036, { couleur: fer, graine: graine + k });
    patine(ctx, rectangle(0, 0, l, h), p, 0.05);
  })];
}

export function armoireApparat(p: Plan) {
  const { l, h, modele, graine } = p;
  const { bois, moulure } = boiseries(p, [1, 2], [0.06, 0.05]);
  const velours = modele ? '#2b4a86' : '#8e1f33';
  return [objetMeuble(p, rectangle(0, 0, l, h), (ctx, env) => {
    const fer = metalBati(p, env, 3);
    const or = metalDe(p, env, 3);
    rayonnage(ctx, p, bois, moulure, fer, () => {
      const n = combien(p, 7);
      // Au milieu, l'hermine sur son velours ; de chaque côté, des rouleaux brodés.
      if (n > 0) {
        const fond = onduler(rectangleArrondi(0, 0.01, 0.62, h - 0.15, 0.04), 0.008, graine);
        etoffe(ctx, fond, { graine, teinte: p.nuance(velours, 20, 0.04), plis: 0.8, usure: 0 });
        fourrure(ctx, 0, 0.01, 0.5, h - 0.2, '#f1ece0', graine + 2);
        for (let i = 0; i < 9; i++) {
          const [x, y] = [((i % 3) - 1) * 0.1, (Math.floor(i / 3) - 1) * 0.12 + (i % 2) * 0.03];
          filet(ctx, [{ x, y }, { x: x + 0.004, y: y + 0.036 }], PALETTE.encre, 0.018);
        }
      }
      const teintes = [velours, '#d9b45a', '#3f6b52'];
      for (let i = 0; i < 6; i++) if (n > i + 1) {
        const k = Math.floor(i / 2);
        rouleau(ctx, (i % 2 ? 1 : -1) * (0.38 + k * 0.125), 0.01 + (k % 2) * 0.012, h - 0.17, 0.115, p.nuance(teintes[k]!, 30 + i, 0.05), k === 1 ? eclaircir(teintes[k]!, 0.5) : or, k !== 1, graine + i);
      }
    });
    // Le devant doré : rinceaux, et une boule à chaque coin.
    dorure(ctx, [{ x: -l / 2 + 0.07, y: -h / 2 + 0.028 }, { x: l / 2 - 0.07, y: -h / 2 + 0.028 }], or, 0.014);
    for (const s of [-1, 1]) rinceau(ctx, s * 0.06, h / 2 - 0.026, s * (l / 2 - 0.09), h / 2 - 0.026, 0.018, 5, or);
    for (const s of [-1, 1]) for (const t of [-1, 1]) boule(ctx, s * (l / 2 - 0.03), t * (h / 2 - 0.03), 0.034, or, graine);
    boule(ctx, 0, h / 2 - 0.026, 0.032, modele ? '#c23b45' : '#3a63b0', graine + 3);
  })];
}
