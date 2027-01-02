import type { Vec } from './rendu/contrat';
import { contourEncre, ligneEncre, polygoneEncre, polyligneEncre, TRAIT, tracer } from './rendu/encre';
import { ovale, rectangle, rectangleArrondi } from './rendu/formes';
import { envPourHeure } from './rendu/env';
import { creerMeuble } from './rendu/meubles';
import { PALETTE, alpha, assombrir, eclaircir } from './rendu/palette';
import { blocsPierre, carreaux, paille, planches, tissu } from './rendu/textures';
import { biseau, bomber, ombreContact } from './rendu/volume';

/** MAQUETTE SEULEMENT. Sept meubles proposés pour les étages, le grenier et le sous-sol, avec les pinceaux du jeu. Centrés sur (0, 0), en mètres. */
type Ctx = CanvasRenderingContext2D;
const env = { ...envPourHeure(13), pxParM: 56 };
export const NEUFS = [
  { nom: 'Lits superposés', niveau: 2, dit: 'Deux personnes dorment dans la place d’un seul lit.' },
  { nom: 'Malle basse', niveau: 2, dit: 'Un rangement assez bas pour aller sous la pente du toit.' },
  { nom: 'Banc-coffre', niveau: 3, dit: 'On s’assoit dessus, on range dedans.' },
  { nom: 'Poêle de faïence', niveau: 5, dit: 'Il chauffe un étage entier avec peu de bois.' },
  { nom: 'Paravent', niveau: 4, dit: 'Il sépare une chambre en deux et coupe les courants d’air.' },
  { nom: 'Panier du chat', niveau: 1, dit: 'Le chat y dort, et les souris restent loin du grain.' },
  { nom: 'Poulie', niveau: 3, dit: 'Dehors, elle monte les grosses charges au grenier.' },
] as const;
const bois = (c: Ctx, x: number, y: number, l: number, h: number, a: number, t: string, g: number, ombre = 0.1): void => { const q = rectangle(x, y, l, h); if (ombre) ombreContact(c, q, ombre, 0.5); planches(c, q, { angle: a, teinte: t, largeur: 0.22, longueur: 3, graine: g, usure: 0.2 }); biseau(c, q, 0.04, 0.9); contourEncre(c, q, { ep: TRAIT.moyen, graine: g }); };
const drap = (c: Ctx, x: number, y: number, l: number, h: number, t: string, g: number): void => { const q = rectangleArrondi(x, y, l, h, 0.06); tissu(c, q, { teinte: t, graine: g, plis: 0.15 }); contourEncre(c, q, { ep: TRAIT.moyen, graine: g }); };
const oreiller = (c: Ctx, x: number, y: number, l: number): void => { const q = rectangleArrondi(x, y, l, 0.34, 0.1); polygoneEncre(c, q, PALETTE.tissuCreme, { ep: TRAIT.moyen }); biseau(c, q, 0.06, 0.7); };
const [CH, FO] = [Math.PI / 2, 0];
/** Les plis du paravent, d'un bout à l'autre : ils arrêtent la lumière comme un mur. */
export const PLIS: readonly Vec[] = [{ x: -1.15, y: 0.2 }, { x: -0.58, y: -0.14 }, { x: 0, y: 0.18 }, { x: 0.58, y: -0.14 }, { x: 1.15, y: 0.2 }];
/** Les quatre richesses du banc-coffre. */
export const RICHESSES = [{ nom: 'Simple', niveau: 2, dit: 'Des planches brutes et une corde pour lever le siège.' }, { nom: 'Bon', niveau: 4, dit: 'Bois ciré, accoudoirs et coussins de laine.' }, { nom: 'Beau', niveau: 6, dit: 'Dossier sculpté, velours capitonné et laiton.' }, { nom: 'Superbe', niveau: 8, dit: 'Marqueterie, velours galonné d’or et glands.' }] as const;
const DESSINS: readonly ((c: Ctx, richesse: number) => void)[] = [
  // Lits superposés, vus d'en haut : celui du bas dépasse d'un côté, dans l'ombre ; celui du haut le couvre.
  (c) => {
    bois(c, 0.24, 0.05, 1.08, 2.08, CH, assombrir(PALETTE.bois, 0.28), 2, 0.16); drap(c, 0.3, 0.42, 0.9, 1.28, PALETTE.tissuBleu, 5); oreiller(c, 0.3, -0.72, 0.8);
    const o = rectangle(0.36, 0.08, 0.95, 2.1); c.save(); tracer(c, rectangle(0.24, 0.05, 1.08, 2.08)); c.clip(); c.fillStyle = alpha('#1a1030', 0.34); tracer(c, o); c.fill(); c.restore();
    // Le lit du haut : son cadre, son matelas, sa couverture et son oreiller.
    const haut = rectangle(-0.13, 0, 1.06, 2.12); ombreContact(c, haut, 0.26, 0.65); planches(c, haut, { angle: CH, teinte: PALETTE.bois, largeur: 0.2, longueur: 3, graine: 4 }); contourEncre(c, haut, { ep: TRAIT.moyen, graine: 4 });
    const matelas = rectangleArrondi(-0.13, 0, 0.88, 1.94, 0.05); polygoneEncre(c, matelas, '#e9dfc6', { ep: TRAIT.fin, graine: 2 }); drap(c, -0.13, 0.3, 0.88, 1.32, PALETTE.tissuRouge, 7); const pli = rectangleArrondi(-0.13, -0.33, 0.88, 0.15, 0.04); polygoneEncre(c, pli, '#efe6cf', { ep: TRAIT.fin, graine: 3 }); oreiller(c, -0.13, -0.72, 0.66);
    // Les barrières : d'en haut, on ne voit que leur tranche, mince, et leur ombre sur le matelas. Un passage reste libre pour l'échelle.
    const barriere = (x: number, y: number, l: number, h: number, g: number): void => { const q = rectangle(x, y, l, h); ombreContact(c, q, 0.06, 0.5); planches(c, q, { angle: h > l ? CH : FO, teinte: eclaircir(PALETTE.bois, 0.22), largeur: 0.06, longueur: 3, graine: g }); contourEncre(c, q, { ep: TRAIT.fin, graine: g }); };
    barriere(-0.63, 0, 0.055, 2.06, 11); barriere(0.37, -0.52, 0.055, 1.02, 12); barriere(0.37, 0.86, 0.055, 0.34, 13); barriere(-0.13, 1.03, 1.0, 0.055, 14); barriere(-0.13, -1.03, 1.0, 0.055, 15);
    for (const [x, y] of [[-0.63, -1.03], [0.37, -1.03], [-0.63, 1.03], [0.37, 1.03]] as const) { const q = rectangle(x, y, 0.13, 0.13); ombreContact(c, q, 0.05, 0.6); polygoneEncre(c, q, '#8a5230', { ep: TRAIT.fin, graine: 3 }); biseau(c, q, 0.02, 1); }
    // L'échelle, appuyée au bord : presque debout, on n'en voit qu'un court morceau.
    for (const [x, w] of [[0.45, 0.07], [0.55, 0.06], [0.64, 0.055], [0.72, 0.05]] as const) { const q = rectangle(x, 0.35, w * 0.7, 0.42); ombreContact(c, q, 0.03, 0.5); planches(c, q, { angle: CH, teinte: PALETTE.boisClair, largeur: 0.06, longueur: 2, graine: 6 }); contourEncre(c, q, { ep: TRAIT.detail, graine: 6 }); }
    for (const y of [0.14, 0.56]) { const q = rectangle(0.58, y, 0.42, 0.065); ombreContact(c, q, 0.05, 0.55); planches(c, q, { angle: FO, teinte: PALETTE.boisClair, largeur: 0.07, longueur: 2, graine: 7 }); contourEncre(c, q, { ep: TRAIT.fin, graine: 7 }); }
  },
  (c) => { bois(c, 0, 0, 1.5, 0.62, FO, PALETTE.bois, 4, 0.16); for (const x of [-0.5, 0, 0.5]) { const q = rectangle(x, 0, 0.1, 0.66); polygoneEncre(c, q, PALETTE.fer, { ep: TRAIT.fin }); for (const y of [-0.2, 0.2]) polygoneEncre(c, ovale(x, y, 0.025, 0.025, 1, 0, 0, 8), eclaircir(PALETTE.fer, 0.4), { ep: TRAIT.detail }); } polygoneEncre(c, rectangle(0.25, 0.3, 0.16, 0.1), PALETTE.or, { ep: TRAIT.fin }); for (const s of [-1, 1]) polyligneEncre(c, [{ x: s * 0.76, y: -0.13 }, { x: s * 0.88, y: 0 }, { x: s * 0.76, y: 0.13 }], { couleur: '#c9a265', ep: 0.05 }); },
  // Banc-coffre vu d'en haut, en quatre richesses : planches brutes, bois ciré, bois sculpté, marqueterie et or.
  (c, r) => {
    const [l, h] = [1.8, 0.66]; const t = ['#a58a66', '#8a5230', '#6e3722', '#54271f'][r]!; const or = ['#6a6873', '#7d7b86', '#d1a044', '#ecc25a'][r]!;
    const pieds = (x: number, y: number): void => { const q = r > 1 ? ovale(x, y, 0.085, 0.085, 1, 0, 0, 20) : rectangle(x, y, 0.13, 0.13); ombreContact(c, q, 0.06, 0.55); polygoneEncre(c, q, assombrir(t, 0.1), { ep: TRAIT.fin, graine: 2 }); if (r > 1) polygoneEncre(c, ovale(x, y, 0.045, 0.045, 1, 0, 0, 16), or, { ep: 0.012 }); };
    for (const s of [-1, 1]) pieds(s * (l / 2 - 0.03), h / 2 - 0.02);
    const q = rectangleArrondi(0, 0.02, l, h, r > 1 ? 0.06 : 0.02); ombreContact(c, q, 0.16, 0.6); planches(c, q, { angle: FO, teinte: t, largeur: r ? 0.3 : 0.17, longueur: 3, graine: 6, usure: r ? 0.1 : 0.9 }); biseau(c, q, 0.026, 1); contourEncre(c, q, { ep: TRAIT.moyen, graine: 5 });
    // Le couvercle du coffre, c'est le siège : sa fente et ses deux charnières se voient au fond.
    const siege = rectangleArrondi(0, 0.1, l - 0.2, h - 0.22, 0.025); planches(c, siege, { angle: FO, teinte: eclaircir(t, 0.1), largeur: r ? 0.22 : 0.15, longueur: 3, graine: 9, usure: r ? 0.1 : 0.8 }); contourEncre(c, siege, { ep: TRAIT.fin, graine: 7 });
    for (const s of [-1, 1]) { const z = rectangleArrondi(s * 0.52, -0.1, 0.16, 0.1, 0.02); ombreContact(c, z, 0.02, 0.5); polygoneEncre(c, z, or, { ep: 0.012, graine: 2 }); for (const d of [-0.05, 0.05]) polygoneEncre(c, ovale(s * 0.52 + d, -0.1, 0.012, 0.012, 1, 0, 0, 10), assombrir(or, 0.35), { ep: 0.005 }); }
    // Le dossier, vu par la tranche, et les deux accoudoirs.
    const dos = rectangleArrondi(0, -0.265, l + 0.04, 0.1 + 0.015 * r, r > 1 ? 0.04 : 0.01); ombreContact(c, dos, 0.1, 0.6); planches(c, dos, { angle: FO, teinte: assombrir(t, 0.06), largeur: 0.14, longueur: 3, graine: 3, usure: r ? 0.1 : 0.9 }); biseau(c, dos, 0.02, 1); contourEncre(c, dos, { ep: TRAIT.moyen, graine: 4 });
    if (r) for (const s of [-1, 1]) { const a = rectangleArrondi(s * (l / 2 - 0.04), 0.03, 0.11, 0.56, 0.05); ombreContact(c, a, 0.08, 0.6); planches(c, a, { angle: CH, teinte: assombrir(t, 0.02), largeur: 0.12, longueur: 2, graine: 8 }); biseau(c, a, 0.02, 1); contourEncre(c, a, { ep: TRAIT.fin, graine: 4 }); if (r > 1) { const v = ovale(s * (l / 2 - 0.04), 0.3, 0.07, 0.07, 1, 0, 0, 22); ombreContact(c, v, 0.03, 0.5); polygoneEncre(c, v, assombrir(t, 0.02), { ep: TRAIT.fin }); polygoneEncre(c, ovale(s * (l / 2 - 0.04), 0.3, 0.035, 0.035, 1, 0, 0, 16), or, { ep: 0.01 }); } }
    if (!r) { for (const s of [-1, 1]) for (const y of [-0.05, 0.24]) polygoneEncre(c, ovale(s * 0.72, y, 0.018, 0.018, 1, 0, 0, 10), '#4a4650', { ep: 0.006 }); ligneEncre(c, { x: -0.3, y: 0.02 }, { x: 0.15, y: 0.035 }, { ep: 0.014, graine: 2, couleur: '#4a3522' }); }
    // Sculptures du dossier : des rosaces ; en marqueterie, un filet d'or et des losanges.
    if (r > 1) for (let i = -3; i <= 3; i++) { const x = i * 0.25; if (r === 2) { polygoneEncre(c, ovale(x, -0.265, 0.042, 0.036, 1, 0, 0, 18), eclaircir(t, 0.16), { ep: 0.01 }); polygoneEncre(c, ovale(x, -0.265, 0.014, 0.012, 1, 0, 0, 10), assombrir(t, 0.3), { ep: 0.005 }); } else { polygoneEncre(c, [{ x: x - 0.07, y: -0.265 }, { x, y: -0.307 }, { x: x + 0.07, y: -0.265 }, { x, y: -0.223 }], i % 2 ? '#e6cf9a' : '#8d3f2a', { ep: 0.008 }); polygoneEncre(c, ovale(x, -0.265, 0.014, 0.014, 1, 0, 0, 10), or, { ep: 0.005 }); } }
    if (r === 3) for (const e of [0.03, 0.055]) { const z = rectangleArrondi(0, 0.02, l - e * 2, h - e * 2, 0.05); c.strokeStyle = e < 0.04 ? or : alpha('#3a1a14', 0.8); c.lineWidth = 0.012; tracer(c, z); c.stroke(); }
    // Les coussins : de la laine, puis du velours capitonné, puis du velours galonné d'or avec ses glands.
    if (r) for (const s of [-1, 1]) {
      const x = s * 0.385; const teinte = ['', '#8a6a48', '#9c2b34', '#5b2352'][r]!; const z = rectangleArrondi(x, 0.1, 0.7, 0.36, 0.07); ombreContact(c, z, 0.06, 0.6); tissu(c, z, { teinte, graine: 4 + s, plis: 0.12, ...(r === 1 && { motif: 'rayures' as const, teinte2: '#c9b184', pas: 0.07 }) }); bomber(c, z, 0.45); contourEncre(c, z, { ep: TRAIT.fin, graine: 5 });
      if (r > 1) { for (const u of [-0.2, 0, 0.2]) for (const v of [-0.07, 0.07]) { const bx = x + u + (v > 0 ? 0.05 : -0.05) * 0.6; for (const a of [0.8, 2.3, 3.9, 5.4]) ligneEncre(c, { x: bx, y: 0.1 + v }, { x: bx + Math.cos(a) * 0.075, y: 0.1 + v + Math.sin(a) * 0.05 }, { ep: 0.008, graine: 1, couleur: alpha('#1c0810', 0.5) }); polygoneEncre(c, ovale(bx, 0.1 + v, 0.016, 0.014, 1, 0, 0, 10), r === 3 ? or : eclaircir(teinte, 0.2), { ep: 0.006 }); } }
      if (r === 3) { c.strokeStyle = or; c.lineWidth = 0.02; tracer(c, rectangleArrondi(x, 0.1, 0.66, 0.32, 0.06)); c.stroke(); for (const sx of [-1, 1]) for (const sy of [-1, 1]) { polygoneEncre(c, ovale(x + sx * 0.335, 0.1 + sy * 0.165, 0.024, 0.024, 1, 0, 0, 14), or, { ep: 0.008 }); for (const d of [-0.3, 0, 0.3]) { const a = Math.atan2(sy, sx) + d; ligneEncre(c, { x: x + sx * 0.335, y: 0.1 + sy * 0.165 }, { x: x + sx * 0.335 + Math.cos(a) * 0.055, y: 0.1 + sy * 0.165 + Math.sin(a) * 0.055 }, { ep: 0.009, graine: 2, couleur: or }); } } }
    }
    // La serrure, devant.
    if (r) { const z = rectangleArrondi(0, h / 2 + 0.015, 0.12, 0.06, 0.015); ombreContact(c, z, 0.03, 0.5); polygoneEncre(c, z, or, { ep: 0.012, graine: 3 }); polygoneEncre(c, ovale(0, h / 2 + 0.015, 0.014, 0.014, 1, 0, 0, 10), '#2a1a14', { ep: 0.004 }); }
    else { c.strokeStyle = '#3a2a1c'; c.lineWidth = 0.05; c.beginPath(); c.arc(0, h / 2, 0.07, 0.1, 3.04); c.stroke(); c.strokeStyle = '#c9a873'; c.lineWidth = 0.028; c.stroke(); }
  },
  // Poêle de faïence vu d'en haut : sa dalle de pierre, ses carreaux peints un à un, sa couronne et son tuyau qui part vers le mur.
  (c) => {
    const dalle = rectangleArrondi(0, 0.1, 1.62, 1.66, 0.05); ombreContact(c, dalle, 0.06, 0.45); blocsPierre(c, dalle, { teinte: '#a89d8c', largeur: 0.42, hauteur: 0.28, graine: 6 }); biseau(c, dalle, 0.025, 1); contourEncre(c, dalle, { ep: TRAIT.fin, graine: 2 });
    // La lueur de la porte tombe sur la dalle.
    const lueur = c.createRadialGradient(0, 0.62, 0, 0, 0.72, 0.5); lueur.addColorStop(0, alpha('#ffb04a', 0.75)); lueur.addColorStop(0.5, alpha('#ff8a2a', 0.3)); lueur.addColorStop(1, alpha('#ff8a2a', 0)); c.fillStyle = lueur; c.fillRect(-0.5, 0.48, 1, 0.5);
    /** Un étage carrelé : chaque carreau a son motif bleu, ses joints et son reflet. */
    const carrelage = (x: number, y: number, l: number, h: number, n: number, m: number, g: number): void => {
      const q = rectangleArrondi(x, y, l, h, 0.03); polygoneEncre(c, q, '#c9c0ac', { ep: TRAIT.moyen, graine: g }); const [u, v] = [l / n, h / m];
      for (let i = 0; i < n; i++) for (let j = 0; j < m; j++) {
        const [px, py] = [x - l / 2 + (i + 0.5) * u, y - h / 2 + (j + 0.5) * v]; const s = Math.min(u, v) * 0.44; const bleu = (i + j + g) % 2 === 1;
        const k = rectangleArrondi(px, py, u * 0.92, v * 0.92, 0.014); polygoneEncre(c, k, bleu ? '#3d6c9c' : ['#f2ecdd', '#ebe4d2', '#f6f1e5'][(i * 3 + j) % 3]!, { ep: 0.008, graine: i + j }); const t = bleu ? '#e9eef0' : '#2f5f93';
        if ((i * 2 + j + g) % 3 === 0) { for (let a = 0; a < 4; a++) { const b = a * 1.571 + 0.785; polygoneEncre(c, ovale(px + Math.cos(b) * s * 0.45, py + Math.sin(b) * s * 0.45, s * 0.32, s * 0.16, 1, 0, b, 12), t, { ep: 0.003 }); } }
        else if ((i * 2 + j + g) % 3 === 1) { polygoneEncre(c, [{ x: px - s * 0.7, y: py }, { x: px, y: py - s * 0.7 }, { x: px + s * 0.7, y: py }, { x: px, y: py + s * 0.7 }], t, { ep: 0.003 }); polygoneEncre(c, ovale(px, py, s * 0.24, s * 0.24, 1, 0, 0, 12), bleu ? '#3d6c9c' : '#f2ecdd', { ep: 0.003 }); }
        else { for (let a = 0; a < 6; a++) { const b = a * 1.047; polygoneEncre(c, ovale(px + Math.cos(b) * s * 0.5, py + Math.sin(b) * s * 0.5, s * 0.17, s * 0.17, 1, 0, 0, 10), t, { ep: 0.002 }); } polygoneEncre(c, ovale(px, py, s * 0.2, s * 0.2, 1, 0, 0, 10), '#d9a441', { ep: 0.003 }); }
        for (const sx of [-1, 1]) for (const sy of [-1, 1]) { c.fillStyle = alpha(t, 0.75); c.beginPath(); c.arc(px + sx * u * 0.38, py + sy * v * 0.38, 0.011, 0, 7); c.fill(); }
        ligneEncre(c, { x: px - u * 0.36, y: py - v * 0.37 }, { x: px + u * 0.1, y: py - v * 0.37 }, { ep: 0.01, graine: 1, couleur: alpha('#ffffff', 0.75) });
      }
    };
    const corps = rectangleArrondi(0, -0.06, 1.2, 1.08, 0.05); ombreContact(c, corps, 0.24, 0.65);
    carrelage(0, -0.06, 1.2, 1.08, 7, 6, 1);
    // La couronne, un étage plus haut, bordée d'une moulure blanche.
    const moulure = rectangleArrondi(0, -0.1, 0.84, 0.74, 0.06); ombreContact(c, moulure, 0.14, 0.65); polygoneEncre(c, moulure, '#f4eedf', { ep: TRAIT.moyen, graine: 3 }); biseau(c, moulure, 0.03, 1); carrelage(0, -0.1, 0.7, 0.6, 5, 4, 2);
    for (const sx of [-1, 1]) for (const sy of [-1, 1]) { const z = ovale(sx * 0.38, -0.1 + sy * 0.33, 0.05, 0.05, 1, 0, 0, 20); ombreContact(c, z, 0.05, 0.6); polygoneEncre(c, z, '#dba947', { ep: 0.014 }); polygoneEncre(c, ovale(sx * 0.38 - 0.012, -0.1 + sy * 0.33 - 0.014, 0.018, 0.016, 1, 0, 0, 10), '#fbe7ab', { ep: 0.002 }); }
    // Le tuyau de fonte : il monte au milieu, puis tourne vers le mur du fond.
    const tuyau = rectangle(0, -0.53, 0.21, 0.74); ombreContact(c, tuyau, 0.12, 0.6); polygoneEncre(c, tuyau, '#4b4952', { ep: TRAIT.moyen, graine: 2 }); const g = c.createLinearGradient(-0.105, 0, 0.105, 0); g.addColorStop(0, alpha('#15131a', 0.6)); g.addColorStop(0.3, alpha('#d8d6e2', 0.45)); g.addColorStop(0.55, alpha('#4b4952', 0)); g.addColorStop(1, alpha('#15131a', 0.65)); c.fillStyle = g; c.fillRect(-0.105, -0.9, 0.21, 0.74);
    for (const y of [-0.84, -0.52]) { const z = rectangleArrondi(0, y, 0.26, 0.055, 0.015); polygoneEncre(c, z, '#6a6873', { ep: 0.014, graine: 2 }); for (const s of [-0.1, 0.1]) polygoneEncre(c, ovale(s, y, 0.011, 0.011, 1, 0, 0, 8), '#c9c7d2', { ep: 0.004 }); }
    const coude = ovale(0, -0.16, 0.145, 0.145, 1, 0, 0, 32); ombreContact(c, coude, 0.07, 0.6); polygoneEncre(c, coude, '#57555f', { ep: TRAIT.fin, graine: 2 }); bomber(c, coude, 0.8); polygoneEncre(c, ovale(0, -0.16, 0.04, 0.04, 1, 0, 0, 16), '#dba947', { ep: 0.01 });
    // La porte du foyer, devant : on n'en voit que le haut, ses gonds, sa poignée, et le feu par la fente.
    const porte = rectangleArrondi(0, 0.515, 0.5, 0.09, 0.02); ombreContact(c, porte, 0.06, 0.55); polygoneEncre(c, porte, '#3b3942', { ep: 0.018, graine: 2 }); ligneEncre(c, { x: -0.2, y: 0.5 }, { x: 0.2, y: 0.5 }, { ep: 0.02, graine: 2, couleur: '#ffb648' }); ligneEncre(c, { x: -0.16, y: 0.5 }, { x: 0.14, y: 0.5 }, { ep: 0.009, graine: 3, couleur: '#fff0b8' });
    for (const s of [-1, 1]) polygoneEncre(c, rectangleArrondi(s * 0.24, 0.52, 0.05, 0.11, 0.012), '#dba947', { ep: 0.01, graine: 2 }); polygoneEncre(c, ovale(0.11, 0.57, 0.024, 0.024, 1, 0, 0, 14), '#dba947', { ep: 0.01 });
    // Le petit bois qui attend, et le tisonnier.
    for (let i = 0; i < 5; i++) { const z = rectangleArrondi(-0.62 + (i % 3) * 0.075, 0.74 + (i > 2 ? -0.06 : 0), 0.07, 0.34, 0.02, 0.06 * (i - 2)); ombreContact(c, z, 0.03, 0.5); planches(c, z, { angle: CH, teinte: ['#8a5f3c', '#a37447', '#76502f'][i % 3]!, largeur: 0.07, longueur: 1, graine: i }); contourEncre(c, z, { ep: 0.012, graine: i }); }
    ligneEncre(c, { x: 0.5, y: 0.62 }, { x: 0.68, y: 0.88 }, { ep: 0.04, graine: 2, couleur: '#1c1a20' }); ligneEncre(c, { x: 0.5, y: 0.62 }, { x: 0.68, y: 0.88 }, { ep: 0.02, graine: 2, couleur: '#8d8b97' }); polygoneEncre(c, ovale(0.5, 0.62, 0.03, 0.03, 1, 0, 0, 14), '#dba947', { ep: 0.01 });
  },
  // Paravent vu d'en haut : quatre panneaux pliés, dont on ne voit que la tranche du cadre et la toile tendue dedans.
  (c) => {
    for (const q of [0, 1, 2, 3]) { const [a, b] = [PLIS[q]!, PLIS[q + 1]!]; const l = Math.hypot(b.x - a.x, b.y - a.y);
      c.save(); c.translate((a.x + b.x) / 2, (a.y + b.y) / 2); c.rotate(Math.atan2(b.y - a.y, b.x - a.x));
      for (const s of [-1, 1]) { const z = rectangleArrondi(s * l * 0.34, 0, 0.07, 0.24, 0.025); ombreContact(c, z, 0.05, 0.5); planches(c, z, { angle: CH, teinte: '#5c3120', largeur: 0.07, longueur: 1, graine: 3 }); contourEncre(c, z, { ep: 0.014, graine: 2 }); }
      const cadre = rectangleArrondi(0, 0, l - 0.05, 0.1, 0.025); ombreContact(c, cadre, 0.14, 0.6); planches(c, cadre, { angle: FO, teinte: '#7c4328', largeur: 0.1, longueur: 2, graine: q + 4 }); biseau(c, cadre, 0.014, 1); contourEncre(c, cadre, { ep: 0.02, graine: 3 });
      // La toile brodée, prise dans la rainure du cadre.
      const toile = rectangleArrondi(0, 0, l - 0.2, 0.042, 0.012); tissu(c, toile, { teinte: q % 2 ? '#2f7a63' : '#3b8a6e', graine: q, plis: 0.05 }); contourEncre(c, toile, { ep: 0.01, graine: 2 });
      for (let i = -2; i <= 2; i++) { polygoneEncre(c, [{ x: i * 0.09 - 0.022, y: 0 }, { x: i * 0.09, y: -0.014 }, { x: i * 0.09 + 0.022, y: 0 }, { x: i * 0.09, y: 0.014 }], '#e9c766', { ep: 0.003 }); }
      for (const s of [-1, 1]) for (const u of [0.36, 0.43]) polygoneEncre(c, ovale(s * l * u, 0, 0.012, 0.012, 1, 0, 0, 10), '#e3b555', { ep: 0.004 });
      c.restore(); }
    // Les charnières de laiton, et un fleuron tourné à chaque bout.
    PLIS.forEach((p, i) => { const bout = i === 0 || i === PLIS.length - 1; const z = ovale(p.x, p.y, bout ? 0.08 : 0.055, bout ? 0.08 : 0.055, 1, 0, 0, 24); ombreContact(c, z, 0.06, 0.6); polygoneEncre(c, z, bout ? '#6a3822' : '#d8a645', { ep: 0.016 }); polygoneEncre(c, ovale(p.x - 0.008, p.y - 0.01, bout ? 0.045 : 0.022, bout ? 0.045 : 0.022, 1, 0, 0, 16), bout ? '#d8a645' : '#f7dd97', { ep: 0.008 }); });
  },
  (c) => { const q = ovale(0, 0, 0.6, 0.48, 3, 0.03, 0, 30); ombreContact(c, q, 0.16, 0.5); polygoneEncre(c, q, '#b98a4c', { ep: TRAIT.fort }); for (let i = 0; i < 26; i++) { const a = (i / 26) * 6.283; ligneEncre(c, { x: Math.cos(a) * 0.47, y: Math.sin(a) * 0.36 }, { x: Math.cos(a + 0.12) * 0.59, y: Math.sin(a + 0.12) * 0.47 }, { ep: TRAIT.fin, graine: i }); } const d = ovale(0, 0, 0.45, 0.34, 4, 0.04, 0, 26); paille(c, d, { graine: 4, teinte: '#e3c676' }); contourEncre(c, d, { ep: TRAIT.moyen });
    // Le chat roux du jeu, roulé en boule.
    c.save(); c.scale(1.35, 1.35); for (const o of creerMeuble('chat', 0, 0, 0, { modele: 0, graine: 4 })) o.dessiner(c, env); c.restore(); },
  // La poulie vue d'en haut : le treuil contre le mur, les deux bras, la roue de chant au bout, et le sac qui monte juste dessous.
  (c) => {
    const fer = '#5d5b67'; const or = '#d8a645';
    /** Une corde tressée, droite, de (x, y0) à (x, y1). */
    const corde = (x: number, y0: number, y1: number, e: number): void => { ligneEncre(c, { x, y: y0 }, { x, y: y1 }, { ep: e + 0.014, graine: 2, couleur: '#3a2a18' }); ligneEncre(c, { x, y: y0 }, { x, y: y1 }, { ep: e, graine: 2, couleur: '#d6b87c' }); for (let y = y0 + 0.01; y < y1 - 0.01; y += 0.026) ligneEncre(c, { x: x - e * 0.42, y: y + 0.012 }, { x: x + e * 0.42, y: y - 0.006 }, { ep: 0.006, graine: 1, couleur: '#8a6a38' }); };
    const boulon = (x: number, y: number, r = 0.02): void => { const q = ovale(x, y, r, r, 1, 0, 0, 14); ombreContact(c, q, 0.02, 0.6); polygoneEncre(c, q, '#8f8d9a', { ep: 0.008 }); polygoneEncre(c, ovale(x - r * 0.25, y - r * 0.3, r * 0.4, r * 0.35, 1, 0, 0, 10), '#d5d3de', { ep: 0.001 }); };
    c.save(); c.filter = 'blur(5px)'; c.fillStyle = alpha('#1a1030', 0.38); c.beginPath(); c.ellipse(0.22, 0.78, 0.37, 0.33, 0, 0, 7); c.fill(); c.restore();
    // Le sac de jute : sa toile, ses plis, son col noué par la corde, et la marque du grain.
    const sac = ovale(0, 0.55, 0.37, 0.34, 4, 0.05, 0, 44); ombreContact(c, sac, 0.12, 0.55); tissu(c, sac, { teinte: '#ecca86', graine: 4, plis: 0.2 }); bomber(c, sac, 0.4); contourEncre(c, sac, { ep: TRAIT.fin, graine: 4 });
    for (let i = 0; i < 18; i++) { const a = i * 0.349; const r = 0.2 + (i % 3) * 0.045; ligneEncre(c, { x: Math.cos(a) * 0.1, y: 0.55 + Math.sin(a) * 0.09 }, { x: Math.cos(a + 0.1) * r, y: 0.55 + Math.sin(a + 0.1) * r * 0.92 }, { ep: i % 2 ? 0.012 : 0.02, graine: i, couleur: alpha('#6e5430', 0.75) }); }
    for (const [x, y, a] of [[0.25, 0.73, 0.5], [0.285, 0.68, 0.9], [0.21, 0.77, 0.2]] as const) polygoneEncre(c, ovale(x, y, 0.035, 0.014, 1, 0, a, 12), '#8a3b2a', { ep: 0.004 });
    const col = Array.from({ length: 20 }, (_, i) => ({ x: Math.cos(i * 0.314) * (i % 2 ? 0.1 : 0.15), y: 0.55 + Math.sin(i * 0.314) * (i % 2 ? 0.09 : 0.14) })); polygoneEncre(c, col, '#b89656', { ep: 0.014, graine: 2 });
    // La poutre scellée au mur, ses deux brides de fer, et le treuil avec sa manivelle.
    const mur = rectangle(0, -0.92, 1.66, 0.24); ombreContact(c, mur, 0.12, 0.6); planches(c, mur, { angle: FO, teinte: assombrir(PALETTE.bois, 0.15), largeur: 0.24, longueur: 4, graine: 3 }); biseau(c, mur, 0.025, 1); contourEncre(c, mur, { ep: TRAIT.moyen, graine: 3 });
    for (const s of [-1, 1]) { const q = rectangleArrondi(s * 0.64, -0.92, 0.1, 0.28, 0.015); ombreContact(c, q, 0.03, 0.5); polygoneEncre(c, q, fer, { ep: 0.014, graine: 2 }); boulon(s * 0.64, -1.0); boulon(s * 0.64, -0.84); }
    const jambe = (s: number): void => { c.save(); c.translate(s * 0.31, -0.5); c.rotate(s * 0.6); const q = rectangle(0, 0, 0.1, 0.72); ombreContact(c, q, 0.07, 0.55); planches(c, q, { angle: CH, teinte: eclaircir(PALETTE.bois, 0.1), largeur: 0.1, longueur: 2, graine: 6 }); biseau(c, q, 0.014, 1); contourEncre(c, q, { ep: TRAIT.fin, graine: 6 }); for (const y of [-0.27, 0.27]) polygoneEncre(c, ovale(0, y, 0.021, 0.021, 1, 0, 0, 12), '#c69a62', { ep: 0.009 }); c.restore(); }; jambe(-1); jambe(1);
    const tambour = rectangleArrondi(0, -0.66, 0.5, 0.17, 0.05); ombreContact(c, tambour, 0.08, 0.6); planches(c, tambour, { angle: FO, teinte: PALETTE.boisClair, largeur: 0.06, longueur: 2, graine: 8 }); contourEncre(c, tambour, { ep: TRAIT.fin, graine: 2 });
    for (let i = -3; i <= 3; i++) { const q = rectangleArrondi(i * 0.034, -0.66, 0.032, 0.19, 0.014); polygoneEncre(c, q, i % 2 ? '#d6b87c' : '#c4a366', { ep: 0.008, graine: i + 4 }); for (const y of [-0.05, 0, 0.05]) ligneEncre(c, { x: i * 0.034 - 0.011, y: -0.66 + y + 0.01 }, { x: i * 0.034 + 0.011, y: -0.66 + y - 0.008 }, { ep: 0.005, graine: 1, couleur: '#8a6a38' }); }
    const ombreTambour = c.createLinearGradient(0, -0.75, 0, -0.57); ombreTambour.addColorStop(0, alpha('#1a1030', 0.35)); ombreTambour.addColorStop(0.35, alpha('#fff4d0', 0.22)); ombreTambour.addColorStop(1, alpha('#1a1030', 0.5)); c.fillStyle = ombreTambour; tracer(c, tambour); c.fill();
    // La manivelle, sur le côté, avec sa roue à cliquet.
    const roueD = rectangleArrondi(0.28, -0.66, 0.045, 0.24, 0.01); ombreContact(c, roueD, 0.05, 0.55); polygoneEncre(c, roueD, fer, { ep: 0.012, graine: 2 }); for (let i = 0; i < 6; i++) ligneEncre(c, { x: 0.26, y: -0.76 + i * 0.04 }, { x: 0.3, y: -0.76 + i * 0.04 }, { ep: 0.008, graine: 1, couleur: '#2b2932' });
    for (const [q, g] of [[rectangleArrondi(0.36, -0.66, 0.16, 0.036, 0.012), 1], [rectangleArrondi(0.435, -0.58, 0.036, 0.19, 0.012), 2]] as const) { ombreContact(c, q, 0.05, 0.55); polygoneEncre(c, q, fer, { ep: 0.012, graine: g }); } const poignee = rectangleArrondi(0.5, -0.495, 0.15, 0.055, 0.025); ombreContact(c, poignee, 0.06, 0.55); polygoneEncre(c, poignee, '#b47b46', { ep: 0.014, graine: 3 }); ligneEncre(c, { x: 0.45, y: -0.507 }, { x: 0.55, y: -0.507 }, { ep: 0.01, graine: 1, couleur: '#e5b982' });
    // La corde, du treuil à la roue.
    corde(0, -0.57, 0.42, 0.034);
    // Les deux bras, chevillés, tenus par des entretoises.
    for (const s of [-1, 1]) { const q = rectangle(s * 0.125, -0.06, 0.095, 1.5); ombreContact(c, q, 0.07, 0.45); planches(c, q, { angle: CH, teinte: PALETTE.bois, largeur: 0.095, longueur: 3, graine: 5 + s }); biseau(c, q, 0.016, 1); contourEncre(c, q, { ep: TRAIT.fin, graine: 4 }); for (let i = 0; i < 4; i++) ligneEncre(c, { x: s * 0.125 + (i % 2 ? 0.018 : -0.02), y: -0.7 + i * 0.32 }, { x: s * 0.125 + (i % 2 ? 0.022 : -0.016), y: -0.5 + i * 0.32 }, { ep: 0.007, graine: i, couleur: alpha('#3d2314', 0.6) }); }
    for (const y of [-0.34, 0.14]) { const q = rectangle(0, y, 0.38, 0.075); ombreContact(c, q, 0.05, 0.55); planches(c, q, { angle: FO, teinte: eclaircir(PALETTE.bois, 0.16), largeur: 0.075, longueur: 2, graine: 9 }); contourEncre(c, q, { ep: 0.016, graine: 3 }); for (const s of [-1, 1]) polygoneEncre(c, ovale(s * 0.125, y, 0.019, 0.019, 1, 0, 0, 12), '#cfa56c', { ep: 0.008 }); }
    // La roue, vue par la tranche : deux joues de bois, la gorge où passe la corde, l'axe de fer et ses écrous.
    for (const s of [-1, 1]) { const q = rectangleArrondi(s * 0.125, 0.55, 0.115, 0.3, 0.015); ombreContact(c, q, 0.04, 0.5); polygoneEncre(c, q, fer, { ep: 0.014, graine: 2 }); boulon(s * 0.125, 0.44, 0.016); boulon(s * 0.125, 0.66, 0.016); }
    const gorge = rectangleArrondi(0, 0.55, 0.13, 0.4, 0.03); ombreContact(c, gorge, 0.08, 0.6); polygoneEncre(c, gorge, '#9a6a3c', { ep: 0.018, graine: 3 }); for (const s of [-1, 1]) { const q = rectangleArrondi(s * 0.052, 0.55, 0.034, 0.42, 0.012); planches(c, q, { angle: CH, teinte: PALETTE.boisClair, largeur: 0.04, longueur: 1, graine: 4 }); contourEncre(c, q, { ep: 0.011, graine: 2 }); } corde(0, 0.36, 0.74, 0.036);
    const rond = c.createLinearGradient(0, 0.34, 0, 0.76); rond.addColorStop(0, alpha('#1a1030', 0.5)); rond.addColorStop(0.4, alpha('#fff4d0', 0.2)); rond.addColorStop(1, alpha('#1a1030', 0.6)); c.fillStyle = rond; tracer(c, gorge); c.fill();
    const axe = rectangleArrondi(0, 0.55, 0.43, 0.044, 0.012); ombreContact(c, axe, 0.03, 0.55); polygoneEncre(c, axe, '#7f7d8a', { ep: 0.012, graine: 2 }); ligneEncre(c, { x: -0.19, y: 0.54 }, { x: 0.19, y: 0.54 }, { ep: 0.008, graine: 1, couleur: '#d5d3de' }); for (const s of [-1, 1]) { const q = Array.from({ length: 6 }, (_, i) => ({ x: s * 0.205 + Math.cos(i * 1.047) * 0.034, y: 0.55 + Math.sin(i * 1.047) * 0.038 })); ombreContact(c, q, 0.03, 0.55); polygoneEncre(c, q, or, { ep: 0.01, graine: 2 }); }
    // Le bout de corde en réserve, lové au pied du mur.
    for (const r of [0.15, 0.115, 0.08, 0.045]) { const q = ovale(-0.55, -0.56, r, r * 0.94, 3, 0.02, 0, 34); if (r === 0.15) ombreContact(c, q, 0.06, 0.55); c.strokeStyle = '#3a2a18'; c.lineWidth = 0.042; tracer(c, q); c.stroke(); c.strokeStyle = r === 0.115 || r === 0.045 ? '#c4a366' : '#d6b87c'; c.lineWidth = 0.028; c.stroke(); for (let a = 0; a < 6.2; a += 0.032 / r) ligneEncre(c, { x: -0.55 + Math.cos(a) * (r - 0.011), y: -0.56 + Math.sin(a) * (r - 0.011) * 0.94 }, { x: -0.55 + Math.cos(a + 0.06) * (r + 0.011), y: -0.56 + Math.sin(a + 0.06) * (r + 0.011) * 0.94 }, { ep: 0.005, graine: 1, couleur: '#8a6a38' }); }
  },
];
export function dessinerNeuf(c: Ctx, i: number, x: number, y: number, k: number, richesse = 1): void { c.save(); c.translate(x, y); c.scale(k, k); c.lineJoin = c.lineCap = 'round'; DESSINS[i]!(c, richesse); c.restore(); }
export const [BANC, PARAVENT] = [2, 4];
/** Un seul de près, ou les sept ensemble ; les quatre bancs côte à côte quand on regarde le banc. */
export function dessinerNeufs(c: Ctx, modele: number, richesse: number): void {
  if (modele >= 0) return dessinerNeuf(c, modele, 2.75, 2.3, modele === BANC ? 1.9 : modele === 3 ? 1.6 : modele === 6 ? 1.9 : 1.45, richesse);
  for (let i = 0; i < 7; i++) dessinerNeuf(c, i, i < 4 ? 0.85 + i * 1.25 : 1.1 + (i - 4) * 1.6, i < 4 ? 1.35 : 3.3, [0.72, 0.68, 0.6, 0.68, 0.56, 0.8, 0.66][i]!, richesse);
}