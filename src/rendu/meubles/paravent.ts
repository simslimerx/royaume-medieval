import { PLIS_PARAVENT, type Richesse } from '../../donnees/richesses-meubles';
import type { ObjetScene } from '../contrat';
import { contourEncre, ligneEncre, polygoneEncre } from '../encre';
import { ovale, rectangleArrondi } from '../formes';
import { assombrir, eclaircir } from '../palette';
import { planches, tissu } from '../textures';
import { biseau, ombreContact, ombreVolume } from '../volume';
import { CH, FO, richesseDe } from './meubles-riches';
import type { Ctx, Plan } from './outils';

/** Paravent vu d'en haut : quatre panneaux pliés, dont on ne voit que la tranche du cadre et la toile tendue dedans. */
function dessiner(c: Ctx, r: Richesse): void {
  const [cadreT, toileT, motif, or] = [['#a58a66', '#b59c6e', '', '#6a6873'], ['#8a5230', '#e2d6b8', '', '#8d8b97'], ['#7c4328', '#3b8a6e', '#e9c766', '#d8a645'], ['#26191c', '#a8242c', '#f0c95c', '#f0c24e']][r]!;
  for (const q of [0, 1, 2, 3]) { const [a, b] = [PLIS_PARAVENT[q]!, PLIS_PARAVENT[q + 1]!]; const l = Math.hypot(b.x - a.x, b.y - a.y);
    c.save(); c.translate((a.x + b.x) / 2, (a.y + b.y) / 2); c.rotate(Math.atan2(b.y - a.y, b.x - a.x));
    for (const s of [-1, 1]) { const z = rectangleArrondi(s * l * 0.34, 0, 0.07, 0.24, 0.025); ombreContact(c, z, 0.05, 0.5); planches(c, z, { angle: CH, teinte: assombrir(cadreT!, 0.15), largeur: 0.07, longueur: 1, graine: 3 }); contourEncre(c, z, { ep: 0.014, graine: 2 }); }
    const cadre = rectangleArrondi(0, 0, l - 0.05, 0.1, 0.025); ombreContact(c, cadre, 0.14, 0.6); planches(c, cadre, { angle: FO, teinte: cadreT!, usure: r ? 0.1 : 0.9, largeur: 0.1, longueur: 2, graine: q + 4 }); biseau(c, cadre, 0.014, 1); contourEncre(c, cadre, { ep: 0.02, graine: 3 });
    // La toile brodée, prise dans la rainure du cadre.
    const toile = rectangleArrondi(0, 0, l - 0.2, 0.042, 0.012); tissu(c, toile, { teinte: q % 2 ? assombrir(toileT!, 0.08) : toileT!, graine: q, plis: r ? 0.05 : 0.3 }); contourEncre(c, toile, { ep: 0.01, graine: 2 });
    if (motif) for (let i = -2; i <= 2; i++) { polygoneEncre(c, [{ x: i * 0.09 - 0.022, y: 0 }, { x: i * 0.09, y: -0.014 }, { x: i * 0.09 + 0.022, y: 0 }, { x: i * 0.09, y: 0.014 }], motif, { ep: 0.003 }); }
    for (const s of [-1, 1]) for (const u of [0.36, 0.43]) polygoneEncre(c, ovale(s * l * u, 0, 0.012, 0.012, 1, 0, 0, 10), or!, { ep: 0.004 });
    if (r === 3) for (const s of [-1, 1]) ligneEncre(c, { x: -l / 2 + 0.07, y: s * 0.036 }, { x: l / 2 - 0.07, y: s * 0.036 }, { ep: 0.009, graine: 1, couleur: or! });
    c.restore(); }
  // Les charnières de laiton, et un fleuron tourné à chaque bout.
  PLIS_PARAVENT.forEach((p, i) => { const bout = i === 0 || i === PLIS_PARAVENT.length - 1; const z = ovale(p.x, p.y, bout ? 0.08 : 0.055, bout ? 0.08 : 0.055, 1, 0, 0, 24); ombreContact(c, z, 0.06, 0.6); polygoneEncre(c, z, bout ? cadreT! : or!, { ep: 0.016 }); polygoneEncre(c, ovale(p.x - 0.008, p.y - 0.01, bout ? 0.045 : 0.022, bout ? 0.045 : 0.022, 1, 0, 0, 16), bout ? or! : eclaircir(or!, 0.3), { ep: 0.008 }); });
}

/** Ses quatre panneaux, l'un après l'autre : leur ombre tombe de chacun, pas d'un grand rectangle. */
export const paravent = (p: Plan): ObjetScene[] => [{
  couche: 'meuble',
  dessiner: (c) => { c.save(); c.lineJoin = c.lineCap = 'round'; dessiner(c, richesseDe(p)); c.restore(); },
  dessinerOmbre: (c, env) => { for (const i of [0, 1, 2, 3]) { const [a, b] = [PLIS_PARAVENT[i]!, PLIS_PARAVENT[i + 1]!]; ombreVolume(c, rectangleArrondi((a.x + b.x) / 2, (a.y + b.y) / 2, Math.hypot(b.x - a.x, b.y - a.y), 0.1, 0.02, Math.atan2(b.y - a.y, b.x - a.x)), 0.6, env); } },
}];
