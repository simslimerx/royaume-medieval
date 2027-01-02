import type { Vec } from './rendu/contrat';
import { contourEncre, ligneEncre, polygoneEncre, polyligneEncre, TRAIT, tracer } from './rendu/encre';
import { courbe, ovale, rectangle, rectangleArrondi } from './rendu/formes';
import { envPourHeure } from './rendu/env';
import { creerMeuble } from './rendu/meubles';
import { PALETTE, alpha, assombrir, eclaircir } from './rendu/palette';
import { blocsPierre, carreaux, paille, planches, tissu } from './rendu/textures';
import { biseau, bomber, ombreContact } from './rendu/volume';

/** MAQUETTE SEULEMENT. Sept meubles proposés pour les étages, le grenier et le sous-sol, avec les pinceaux du jeu. Centrés sur (0, 0), en mètres. */
type Ctx = CanvasRenderingContext2D;
const env = { ...envPourHeure(13), pxParM: 56 };
export const RICHESSES = ['Simple', 'Bon', 'Beau', 'Superbe'] as const;
/** Chaque meuble en quatre richesses : son niveau, et ce qui le distingue. */
export const NEUFS: readonly { nom: string; dit: string; rangs: readonly (readonly [niveau: number, dit: string])[] }[] = [
  { nom: 'Lits superposés', dit: 'Deux personnes dorment dans la place d’un seul lit.', rangs: [[4, 'Planches brutes, paille et couvertures de bure.'], [7, 'Bois ciré, vrais draps et couvertures de laine.'], [11, 'Poteaux tournés, courtepointes à carreaux et laiton.'], [15, 'Bois précieux, velours galonné d’or et fleurons dorés.']] },
  { nom: 'Malle basse', dit: 'Un rangement assez bas pour aller sous la pente du toit.', rangs: [[5, 'Planches brutes, poignées de corde.'], [8, 'Bois ciré et trois bandes de fer.'], [12, 'Gainée de cuir, cloutée de laiton.'], [16, 'Marqueterie, coins d’or et serrure ornée d’un rubis.']] },
  { nom: 'Banc-coffre', dit: 'On s’assoit dessus, on range dedans.', rangs: [[6, 'Des planches brutes et une corde pour lever le siège.'], [9, 'Bois ciré, accoudoirs et coussins de laine.'], [13, 'Dossier sculpté, velours capitonné et laiton.'], [17, 'Marqueterie, velours galonné d’or et glands.']] },
  { nom: 'Poêle', dit: 'Il chauffe un étage entier avec peu de bois.', rangs: [[9, 'En brique et en terre, sur une dalle de pierre.'], [12, 'Carreaux vernis verts, tout unis.'], [16, 'Faïence bleue et blanche, peinte à la main.'], [20, 'Faïence de couleurs, moulure dorée et dalle de marbre.']] },
  { nom: 'Paravent', dit: 'Il sépare une chambre en deux et arrête la lumière.', rangs: [[8, 'Un cadre de bois brut et de la toile de jute.'], [11, 'Bois ciré et toile de lin.'], [15, 'Toile verte brodée et charnières de laiton.'], [19, 'Laque noire, soie rouge et or.']] },
  { nom: 'Panier du chat', dit: 'Le chat y dort, et les souris restent loin du grain.', rangs: [[3, 'Une caissette et un peu de paille.'], [6, 'Un panier d’osier garni de paille.'], [10, 'Osier fin et coussin de laine.'], [14, 'Bois doré, velours et glands : un vrai trône.']] },
  { nom: 'Poulie', dit: 'Dehors, elle monte les grosses charges au grenier.', rangs: [[7, 'Deux bras, une roue et une corde tirée à la main.'], [10, 'Un treuil et sa manivelle : c’est moins dur.'], [14, 'Chêne, ferrures et corde de réserve.'], [18, 'Chêne sombre, ferrures de laiton : la plus solide.']] },
];
/** Le bois et le métal de chaque richesse. */
const BOISERIE = ['#a58a66', '#8a5230', '#6e3722', '#54271f'] as const;
const FERRURE = ['#5f5d68', '#7d7b86', '#d1a044', '#ecc25a'] as const;
const bois = (c: Ctx, x: number, y: number, l: number, h: number, a: number, t: string, g: number, ombre = 0.1): void => { const q = rectangle(x, y, l, h); if (ombre) ombreContact(c, q, ombre, 0.5); planches(c, q, { angle: a, teinte: t, largeur: 0.22, longueur: 3, graine: g, usure: 0.2 }); biseau(c, q, 0.04, 0.9); contourEncre(c, q, { ep: TRAIT.moyen, graine: g }); };
const drap = (c: Ctx, x: number, y: number, l: number, h: number, t: string, g: number): void => { const q = rectangleArrondi(x, y, l, h, 0.06); tissu(c, q, { teinte: t, graine: g, plis: 0.15 }); contourEncre(c, q, { ep: TRAIT.moyen, graine: g }); };
const oreiller = (c: Ctx, x: number, y: number, l: number): void => { const q = rectangleArrondi(x, y, l, 0.34, 0.1); polygoneEncre(c, q, PALETTE.tissuCreme, { ep: TRAIT.moyen }); biseau(c, q, 0.06, 0.7); };
const [CH, FO] = [Math.PI / 2, 0];
/** Les plis du paravent, d'un bout à l'autre : ils arrêtent la lumière comme un mur. */
export const PLIS: readonly Vec[] = [{ x: -1.15, y: 0.2 }, { x: -0.58, y: -0.14 }, { x: 0, y: 0.18 }, { x: 0.58, y: -0.14 }, { x: 1.15, y: 0.2 }];
const DESSINS: readonly ((c: Ctx, richesse: number) => void)[] = [
  // Lits superposés, vus d'en haut : celui du bas dépasse d'un côté, dans l'ombre ; celui du haut le couvre.
  (c, r) => {
    const [t, or] = [BOISERIE[r]!, FERRURE[r]!]; const [haut1, bas1] = [['#8c7a5c', '#7d6c52'], ['#a8362f', '#33608c'], ['#a8362f', '#33608c'], ['#5b2352', '#1f4f4a']][r]!;
    /** La literie : paillasse, draps, courtepointe ou velours. */
    const literie = (x: number, y: number, l: number, teinte: string, g: number): void => {
      const m = rectangleArrondi(x, y, l, 1.94, 0.05); if (r) polygoneEncre(c, m, '#e9dfc6', { ep: TRAIT.fin, graine: 2 }); else { paille(c, m, { graine: g, teinte: '#d8b964', desordre: 0.9 }); contourEncre(c, m, { ep: TRAIT.fin, graine: 2 }); }
      const d = rectangleArrondi(x, y + 0.3, l, 1.32, 0.06); tissu(c, d, { teinte, graine: g, plis: r ? 0.15 : 0.35, ...(r === 2 && { motif: 'carreaux' as const, teinte2: '#e6d7b0', pas: 0.16 }) }); contourEncre(c, d, { ep: TRAIT.fin, graine: g });
      if (!r) { for (const [px, py] of [[-0.2, 0.1], [0.18, 0.62]] as const) { const z = rectangle(x + px, y + py, 0.17, 0.15, 0.1); polygoneEncre(c, z, '#a08c66', { ep: 0.008, graine: 2 }); } }
      if (r) { const pli = rectangleArrondi(x, y - 0.33, l, 0.15, 0.04); polygoneEncre(c, pli, '#efe6cf', { ep: TRAIT.fin, graine: 3 }); }
      if (r === 3) { c.strokeStyle = or; for (const [e, w] of [[0.05, 0.028], [0.1, 0.01]] as const) { c.lineWidth = w; tracer(c, rectangleArrondi(x, y + 0.3, l - 2 * e, 1.32 - 2 * e, 0.05)); c.stroke(); } for (let i = 0; i < 6; i++) { const [px, py] = [x + (i % 2 ? 0.17 : -0.17), y - 0.08 + Math.floor(i / 2) * 0.38]; polygoneEncre(c, [{ x: px - 0.05, y: py }, { x: px, y: py - 0.07 }, { x: px + 0.05, y: py }, { x: px, y: py + 0.07 }], or, { ep: 0.006 }); } }
      if (r) oreiller(c, x, y - 0.72, l * 0.75); else { const z = rectangleArrondi(x, y - 0.72, l * 0.7, 0.28, 0.07); tissu(c, z, { teinte: '#b9a67e', graine: 3, plis: 0.3 }); contourEncre(c, z, { ep: TRAIT.fin, graine: 3 }); }
      if (r === 3) { c.strokeStyle = or; c.lineWidth = 0.018; tracer(c, rectangleArrondi(x, y - 0.72, l * 0.75 - 0.05, 0.28, 0.08)); c.stroke(); }
    };
    bois(c, 0.24, 0.05, 1.08, 2.08, CH, assombrir(t, 0.24), 2, 0.16); literie(0.3, 0.05, 0.9, bas1!, 5);
    const o = rectangle(0.36, 0.08, 0.95, 2.1); c.save(); tracer(c, rectangle(0.24, 0.05, 1.08, 2.08)); c.clip(); c.fillStyle = alpha('#1a1030', 0.34); tracer(c, o); c.fill(); c.restore();
    // Le lit du haut : son cadre et sa literie.
    const haut = rectangle(-0.13, 0, 1.06, 2.12); ombreContact(c, haut, 0.26, 0.65); planches(c, haut, { angle: CH, teinte: t, largeur: 0.2, longueur: 3, graine: 4, usure: r ? 0.1 : 0.9 }); contourEncre(c, haut, { ep: TRAIT.moyen, graine: 4 }); literie(-0.13, 0, 0.88, haut1!, 7);
    // Les barrières : d'en haut, on ne voit que leur tranche, mince, et leur ombre sur le matelas. Un passage reste libre pour l'échelle.
    const barriere = (x: number, y: number, l: number, h: number, g: number): void => { const q = rectangle(x, y, l, h); ombreContact(c, q, 0.06, 0.5); planches(c, q, { angle: h > l ? CH : FO, teinte: eclaircir(t, r === 3 ? 0.08 : 0.2), largeur: 0.06, longueur: 3, graine: g, usure: r ? 0.1 : 0.8 }); contourEncre(c, q, { ep: TRAIT.fin, graine: g }); if (r === 3) ligneEncre(c, h > l ? { x, y: y - h / 2 + 0.05 } : { x: x - l / 2 + 0.05, y }, h > l ? { x, y: y + h / 2 - 0.05 } : { x: x + l / 2 - 0.05, y }, { ep: 0.014, graine: 1, couleur: or }); };
    barriere(-0.63, 0, 0.055, 2.06, 11); barriere(0.37, -0.52, 0.055, 1.02, 12); barriere(0.37, 0.86, 0.055, 0.34, 13); barriere(-0.13, 1.03, 1.0, 0.055, 14); barriere(-0.13, -1.03, 1.0, 0.055, 15);
    for (const [x, y] of [[-0.63, -1.03], [0.37, -1.03], [-0.63, 1.03], [0.37, 1.03]] as const) { const q = r > 1 ? ovale(x, y, 0.085, 0.085, 1, 0, 0, 22) : rectangle(x, y, 0.13, 0.13); ombreContact(c, q, 0.05, 0.6); polygoneEncre(c, q, eclaircir(t, 0.06), { ep: TRAIT.fin, graine: 3 }); biseau(c, q, 0.02, 1); if (r > 1) polygoneEncre(c, ovale(x, y, 0.045, 0.045, 1, 0, 0, 16), or, { ep: 0.01 }); if (r === 3) polygoneEncre(c, ovale(x - 0.012, y - 0.014, 0.016, 0.014, 1, 0, 0, 10), '#fff0c0', { ep: 0.001 }); }
    // L'échelle, appuyée au bord : presque debout, on n'en voit qu'un court morceau.
    for (const [x, w] of [[0.45, 0.07], [0.55, 0.06], [0.64, 0.055], [0.72, 0.05]] as const) { const q = rectangle(x, 0.35, w * 0.7, 0.42); ombreContact(c, q, 0.03, 0.5); planches(c, q, { angle: CH, teinte: PALETTE.boisClair, largeur: 0.06, longueur: 2, graine: 6 }); contourEncre(c, q, { ep: TRAIT.detail, graine: 6 }); }
    for (const y of [0.14, 0.56]) { const q = rectangle(0.58, y, 0.42, 0.065); ombreContact(c, q, 0.05, 0.55); planches(c, q, { angle: FO, teinte: PALETTE.boisClair, largeur: 0.07, longueur: 2, graine: 7 }); contourEncre(c, q, { ep: TRAIT.fin, graine: 7 }); }
  },
  // Malle basse vue d'en haut : son couvercle, ses poignées et sa serrure.
  (c, r) => {
    const [t, or] = [BOISERIE[r]!, FERRURE[r]!]; const [l, h] = [1.5, 0.66];
    for (const s of [-1, 1]) { const q = [{ x: s * 0.74, y: -0.14 }, { x: s * 0.86, y: -0.07 }, { x: s * 0.86, y: 0.07 }, { x: s * 0.74, y: 0.14 }]; polyligneEncre(c, q, { couleur: '#2b2018', ep: 0.066 }); polyligneEncre(c, q, { couleur: r ? (r === 1 ? '#8d8b97' : or) : '#c9a873', ep: 0.042 }); }
    const q = rectangleArrondi(0, 0, l, h, r > 1 ? 0.05 : 0.02); ombreContact(c, q, 0.16, 0.6);
    if (r === 2) { tissu(c, q, { teinte: '#7d4526', graine: 4, plis: 0.02 }); } else planches(c, q, { angle: FO, teinte: t, largeur: r ? 0.21 : 0.15, longueur: 3, graine: 4, usure: r ? 0.1 : 0.9 });
    // Le couvercle est bombé : clair au milieu, sombre aux deux bords.
    const g = c.createLinearGradient(0, -h / 2, 0, h / 2); g.addColorStop(0, alpha('#1a0e08', 0.45)); g.addColorStop(0.35, alpha('#ffe9c0', 0.2)); g.addColorStop(0.65, alpha('#1a0e08', 0)); g.addColorStop(1, alpha('#1a0e08', 0.5)); c.fillStyle = g; tracer(c, q); c.fill(); biseau(c, q, 0.022, 1); contourEncre(c, q, { ep: TRAIT.moyen, graine: 5 });
    const clou = (x: number, y: number, s = 0.016): void => polygoneEncre(c, ovale(x, y, s, s, 1, 0, 0, 10), eclaircir(or, 0.25), { ep: 0.005 });
    const bandes = [[], [-0.5, 0, 0.5], [-0.42, 0.42], []][r]!; for (const x of bandes) { const z = rectangle(x, 0, 0.1, h + 0.03); ombreContact(c, z, 0.03, 0.5); polygoneEncre(c, z, r === 1 ? '#5d5b67' : '#54291a', { ep: TRAIT.fin, graine: 3 }); for (const y of [-0.25, -0.12, 0.12, 0.25]) clou(x, y); }
    if (!r) { for (const x of [-0.6, 0.6]) { const z = rectangle(x, 0, 0.12, h + 0.02); ombreContact(c, z, 0.03, 0.45); planches(c, z, { angle: CH, teinte: eclaircir(t, 0.1), largeur: 0.12, longueur: 2, graine: 6, usure: 0.9 }); contourEncre(c, z, { ep: TRAIT.fin, graine: 3 }); for (const y of [-0.22, 0, 0.22]) polygoneEncre(c, ovale(x, y, 0.014, 0.014, 1, 0, 0, 8), '#4a4650', { ep: 0.004 }); } }
    if (r === 2) { for (let i = 0; i <= 24; i++) for (const s of [-1, 1]) clou(-0.7 + i * 0.0583, s * 0.285, 0.011); for (let i = 1; i < 10; i++) for (const s of [-1, 1]) clou(s * 0.7, -0.285 + i * 0.057, 0.011); }
    if (r === 3) { for (const [e, w] of [[0.05, 0.02], [0.085, 0.008]] as const) { c.strokeStyle = or; c.lineWidth = w; tracer(c, rectangleArrondi(0, 0, l - 2 * e, h - 2 * e, 0.03)); c.stroke(); } for (let i = -3; i <= 3; i++) { const x = i * 0.185; polygoneEncre(c, [{ x: x - 0.085, y: 0 }, { x, y: -0.14 }, { x: x + 0.085, y: 0 }, { x, y: 0.14 }], i % 2 ? '#e3c88c' : '#96452c', { ep: 0.008 }); polygoneEncre(c, [{ x: x - 0.042, y: 0 }, { x, y: -0.07 }, { x: x + 0.042, y: 0 }, { x, y: 0.07 }], i % 2 ? '#6e3722' : '#f0dcaa', { ep: 0.005 }); } }
    if (r > 1) for (const sx of [-1, 1]) for (const sy of [-1, 1]) { const z = [{ x: sx * l / 2, y: sy * h / 2 }, { x: sx * (l / 2 - 0.17), y: sy * h / 2 }, { x: sx * (l / 2 - 0.13), y: sy * (h / 2 - 0.05) }, { x: sx * (l / 2 - 0.05), y: sy * (h / 2 - 0.13) }, { x: sx * l / 2, y: sy * (h / 2 - 0.17) }]; polygoneEncre(c, z, or, { ep: 0.014, graine: 2 }); clou(sx * (l / 2 - 0.05), sy * (h / 2 - 0.05), 0.014); }
    const z = rectangleArrondi(0, h / 2 - 0.01, r ? 0.17 : 0.1, 0.12, 0.02); ombreContact(c, z, 0.04, 0.55); polygoneEncre(c, z, r ? or : '#8a6d4a', { ep: TRAIT.fin, graine: 2 }); if (r === 3) { polygoneEncre(c, ovale(0, h / 2 - 0.01, 0.034, 0.034, 1, 0, 0, 8), '#bf2440', { ep: 0.008 }); polygoneEncre(c, ovale(-0.01, h / 2 - 0.02, 0.011, 0.01, 1, 0, 0, 8), '#ffc2cc', { ep: 0.001 }); } else if (r) polygoneEncre(c, ovale(0, h / 2 - 0.01, 0.016, 0.02, 1, 0, 0, 10), '#231813', { ep: 0.003 });
  },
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
  // Poêle de faïence vu d'en haut : sa dalle de pierre, ses carreaux peints un à un, sa couronne, sa cheminée ronde au milieu, et le milieu de chaque face ouvert sur le feu.
  (c, r) => {
    const or = ['#6a6873', '#7d7b86', '#dba947', '#f0c24e'][r]!; const couleurs = [['#a8593a', '#a8593a'], ['#4f7f4a', '#5d8f55'], ['#3d6c9c', '#f2ecdd'], ['#2f5f93', '#f6efdc']][r]!;
    const dalle = rectangleArrondi(0, 0.1, 1.62, 1.66, 0.05); ombreContact(c, dalle, 0.06, 0.45); blocsPierre(c, dalle, { teinte: r === 3 ? '#ece6da' : '#a89d8c', largeur: r === 3 ? 0.55 : 0.42, hauteur: r === 3 ? 0.55 : 0.28, graine: 6 }); if (r === 3) { c.strokeStyle = or; c.lineWidth = 0.016; tracer(c, rectangleArrondi(0, 0.1, 1.52, 1.56, 0.04)); c.stroke(); } biseau(c, dalle, 0.025, 1); contourEncre(c, dalle, { ep: TRAIT.fin, graine: 2 });
    /** Les quatre faces du corps : le milieu du bord, l'angle qui met le dehors vers +y, et la profondeur de l'ouverture. */
    const FACES = [[0, 0.48, 0, 0.17], [0.6, -0.06, -CH, 0.15], [0, -0.6, Math.PI, 0.115], [-0.6, -0.06, CH, 0.15]] as const;
    const face = (f: (d: number) => void): void => { for (const [x, y, a, d] of FACES) { c.save(); c.translate(x, y); c.rotate(a); f(d); c.restore(); } };
    // Le feu brûle sous le bord : d'en haut, on ne voit que sa lumière, qui s'étale en éventail sur la dalle et le plancher, coupée par les barreaux.
    face(() => {
      for (let i = 0; i < 7; i++) { const w = 0.2 + i * 0.018; const W = 0.4 + i * 0.07; const D = 0.95 - i * 0.03; const g = c.createLinearGradient(0, -0.02, 0, D); g.addColorStop(0, alpha('#ffdf8e', 0.3)); g.addColorStop(0.3, alpha('#ffab45', 0.17)); g.addColorStop(0.7, alpha('#ff8a2a', 0.06)); g.addColorStop(1, alpha('#ff8a2a', 0)); c.fillStyle = g; tracer(c, courbe([{ x: -w, y: -0.03 }, { x: -W, y: D * 0.75 }, { x: 0, y: D }, { x: W, y: D * 0.75 }, { x: w, y: -0.03 }], 8)); c.fill(); }
      for (const u of [-0.6, 0, 0.6]) { const g = c.createLinearGradient(0, 0, 0, 0.5); g.addColorStop(0, alpha('#4a1f0c', 0.2)); g.addColorStop(1, alpha('#4a1f0c', 0)); c.fillStyle = g; tracer(c, [{ x: u * 0.2 - 0.008, y: 0 }, { x: u * 0.2 + 0.008, y: 0 }, { x: u * 0.52 + 0.03, y: 0.5 }, { x: u * 0.52 - 0.03, y: 0.5 }]); c.fill(); }
    });
    /** Une braise tombée, avec sa petite lueur. */
    const braise = (x: number, y: number, s: number, g: number): void => { const h = c.createRadialGradient(x, y, 0, x, y, s * 3); h.addColorStop(0, alpha('#ffb04a', 0.7)); h.addColorStop(1, alpha('#ff7a26', 0)); c.fillStyle = h; c.fillRect(x - s * 3, y - s * 3, s * 6, s * 6); polygoneEncre(c, ovale(x, y, s, s * 0.78, g, 0.2, g, 10), '#7a2a12', { ep: 0.005 }); polygoneEncre(c, ovale(x - s * 0.15, y - s * 0.15, s * 0.5, s * 0.36, g, 0.2, g, 8), '#ffc35a', { ep: 0.001 }); };
    const cendres = (x: number, y: number, l: number, h: number, g: number): void => { for (let i = 0; i < 4; i++) { c.fillStyle = alpha(i % 2 ? '#d8d0c6' : '#8f877f', 0.38); tracer(c, ovale(x + (i - 1.5) * l * 0.16, y + (i % 2 ? 0.006 : -0.004), l * (0.34 - i * 0.04), h * (0.8 - i * 0.1), g + i, 0.18, 0, 20)); c.fill(); } };
    /** Un étage carrelé : chaque carreau a son motif bleu, ses joints et son reflet. */
    const carrelage = (x: number, y: number, l: number, h: number, n: number, m: number, g: number): void => {
      if (!r) { const q = rectangleArrondi(x, y, l, h, 0.04); blocsPierre(c, q, { teinte: '#b0603e', largeur: 0.2, hauteur: 0.1, graine: g }); contourEncre(c, q, { ep: TRAIT.moyen, graine: g }); return; }
      const q = rectangleArrondi(x, y, l, h, 0.03); polygoneEncre(c, q, '#c9c0ac', { ep: TRAIT.moyen, graine: g }); const [u, v] = [l / n, h / m];
      for (let i = 0; i < n; i++) for (let j = 0; j < m; j++) {
        const [px, py] = [x - l / 2 + (i + 0.5) * u, y - h / 2 + (j + 0.5) * v]; const s = Math.min(u, v) * 0.44; const bleu = (i + j + g) % 2 === 1;
        const k = rectangleArrondi(px, py, u * 0.92, v * 0.92, 0.014); polygoneEncre(c, k, r === 1 ? (bleu ? couleurs[0]! : couleurs[1]!) : bleu ? (r === 3 ? ['#2f5f93', '#9c3a2c', '#2f7a63'][(i + 2 * j) % 3]! : couleurs[0]!) : ['#f2ecdd', '#ebe4d2', '#f6f1e5'][(i * 3 + j) % 3]!, { ep: 0.008, graine: i + j }); const t = r === 3 ? (bleu ? '#f3d98a' : ['#2f5f93', '#9c3a2c', '#2f7a63'][(i + j) % 3]!) : bleu ? '#e9eef0' : '#2f5f93';
        if (r === 1) { polygoneEncre(c, rectangleArrondi(px, py, u * 0.56, v * 0.56, 0.02), eclaircir(bleu ? couleurs[0]! : couleurs[1]!, 0.1), { ep: 0.005, graine: i }); ligneEncre(c, { x: px - u * 0.36, y: py - v * 0.36 }, { x: px + u * 0.12, y: py - v * 0.36 }, { ep: 0.014, graine: 1, couleur: alpha('#e9ffe0', 0.7) }); continue; }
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
    const moulure = rectangleArrondi(0, -0.1, 0.84, 0.74, 0.06); ombreContact(c, moulure, 0.14, 0.65); polygoneEncre(c, moulure, ['#8f4a30', '#3f6a3c', '#f4eedf', '#eebf4c'][r]!, { ep: TRAIT.moyen, graine: 3 }); biseau(c, moulure, 0.03, 1); carrelage(0, -0.1, 0.7, 0.6, 5, 4, 2);
    for (const sx of [-1, 1]) for (const sy of [-1, 1]) { const z = ovale(sx * 0.38, -0.1 + sy * 0.33, 0.05, 0.05, 1, 0, 0, 20); ombreContact(c, z, 0.05, 0.6); polygoneEncre(c, z, or, { ep: 0.014 }); polygoneEncre(c, ovale(sx * 0.38 - 0.012, -0.1 + sy * 0.33 - 0.014, 0.018, 0.016, 1, 0, 0, 10), '#fbe7ab', { ep: 0.002 }); }
    // Le linteau de chaque ouverture : une pierre dans l'épaisseur du mur, chauffée par-dessous, et un mince fil de feu au ras du bord.
    face((d) => {
      const z = rectangleArrondi(0, -d * 0.36, 0.52, d * 0.68, 0.02); ombreContact(c, z, 0.025, 0.45); blocsPierre(c, z, { teinte: ['#9a7a64', '#a89d8c', '#d9d0bf', '#ece6da'][r]!, largeur: 0.18, hauteur: 0.3, graine: 4 }); const g = c.createLinearGradient(0, -d * 0.7, 0, 0); g.addColorStop(0, alpha('#3a1a0c', 0.05)); g.addColorStop(0.6, alpha('#3a1a0c', 0.3)); g.addColorStop(1, alpha('#1c0c08', 0.6)); c.fillStyle = g; tracer(c, z); c.fill(); biseau(c, z, 0.01, 0.9); contourEncre(c, z, { ep: 0.014, graine: 3 });
      ligneEncre(c, { x: -0.215, y: 0.006 }, { x: 0.215, y: 0.006 }, { ep: 0.032, graine: 2, couleur: alpha('#ff8a2a', 0.75) }); ligneEncre(c, { x: -0.19, y: 0.008 }, { x: 0.19, y: 0.008 }, { ep: 0.012, graine: 3, couleur: '#ffe9a6' });
    });
    // Chaque foyer a sa vie : des cendres, des braises tombées, une bûche qui dépasse, un cendrier de fer.
    { const q = rectangleArrondi(0, 0.545, 0.46, 0.14, 0.02); ombreContact(c, q, 0.04, 0.55); polygoneEncre(c, q, '#4a4852', { ep: 0.014, graine: 3 }); const d = rectangleArrondi(0, 0.55, 0.39, 0.09, 0.015); polygoneEncre(c, d, '#2a2428', { ep: 0.008, graine: 2 }); cendres(0, 0.55, 0.36, 0.05, 3); for (const [x, y] of [[-0.11, 0.545], [0.03, 0.56], [0.13, 0.54]] as const) braise(x, y, 0.016, 4); polygoneEncre(c, rectangleArrondi(0, 0.635, 0.13, 0.035, 0.012), or, { ep: 0.01, graine: 2 }); }
    cendres(-0.66, -0.02, 0.1, 0.16, 7); for (const [x, y, s] of [[-0.655, -0.12, 0.02], [-0.7, 0.03, 0.015], [-0.645, 0.08, 0.018]] as const) braise(x, y, s, 5);
    { c.save(); c.translate(0.745, -0.1); c.rotate(0.22); const z = rectangleArrondi(0.02, 0, 0.3, 0.09, 0.025); ombreContact(c, z, 0.05, 0.6); planches(c, z, { angle: FO, teinte: '#7a4e2e', largeur: 0.09, longueur: 1, graine: 4 }); const g = c.createLinearGradient(-0.12, 0, 0.08, 0); g.addColorStop(0, '#ff9a30'); g.addColorStop(0.35, alpha('#5a1f0a', 0.9)); g.addColorStop(1, alpha('#2a120a', 0)); c.fillStyle = g; tracer(c, z); c.fill(); contourEncre(c, z, { ep: 0.013, graine: 3 }); polygoneEncre(c, ovale(0.165, 0, 0.018, 0.042, 1, 0, 0, 16), '#d3a26a', { ep: 0.008 }); c.restore(); cendres(0.66, 0.06, 0.1, 0.07, 9); braise(0.68, 0.07, 0.015, 6); }
    cendres(0.04, -0.655, 0.3, 0.045, 11); for (const [x, y] of [[-0.09, -0.65], [0.12, -0.665]] as const) braise(x, y, 0.014, 8);
    // La sortie de cheminée, vue d'en haut : un collier, un rebord rond, et le noir du conduit.
    const collier = ovale(0, -0.1, 0.235, 0.235, 1, 0, 0, 44); ombreContact(c, collier, 0.12, 0.62); polygoneEncre(c, collier, '#57555f', { ep: TRAIT.fin, graine: 2 }); biseau(c, collier, 0.02, 1); for (let i = 0; i < 8; i++) { const a = i * 0.785 + 0.39; polygoneEncre(c, ovale(Math.cos(a) * 0.207, -0.1 + Math.sin(a) * 0.207, 0.014, 0.014, 1, 0, 0, 10), '#c9c7d2', { ep: 0.004 }); }
    const bordRond = ovale(0, -0.1, 0.175, 0.175, 1, 0, 0, 40); ombreContact(c, bordRond, 0.07, 0.6); polygoneEncre(c, bordRond, '#3d3b44', { ep: TRAIT.fin, graine: 2 }); c.strokeStyle = alpha('#d8d6e2', 0.6); c.lineWidth = 0.016; c.beginPath(); c.arc(0, -0.1, 0.155, 2.9, 4.9); c.stroke(); if (r > 1) { c.strokeStyle = or; c.lineWidth = 0.014; c.beginPath(); c.arc(0, -0.1, 0.172, 0, 7); c.stroke(); }
    const conduit = ovale(0, -0.1, 0.128, 0.128, 1, 0, 0, 36); const fond = c.createRadialGradient(0.03, -0.06, 0, 0, -0.1, 0.13); fond.addColorStop(0, '#4a2412'); fond.addColorStop(0.45, '#1a0e0a'); fond.addColorStop(1, '#050304'); tracer(c, conduit); c.fillStyle = fond; c.fill(); contourEncre(c, conduit, { ep: 0.014, graine: 2 });
    // Un peu de fumée qui en sort et s'étale.
    for (const [x, y, s, f] of [[0.01, -0.12, 0.1, 0.34], [0.07, -0.23, 0.13, 0.26], [0.16, -0.36, 0.16, 0.18], [0.27, -0.52, 0.2, 0.11]] as const) { const g = c.createRadialGradient(x, y, 0, x, y, s); g.addColorStop(0, alpha('#e9e4dc', f)); g.addColorStop(0.6, alpha('#cfc9c0', f * 0.7)); g.addColorStop(1, alpha('#cfc9c0', 0)); c.fillStyle = g; c.fillRect(x - s, y - s, 2 * s, 2 * s); }
    // Le petit bois qui attend, et le tisonnier.
    for (let i = 0; i < 5; i++) { const z = rectangleArrondi(-0.62 + (i % 3) * 0.075, 0.74 + (i > 2 ? -0.06 : 0), 0.07, 0.34, 0.02, 0.06 * (i - 2)); ombreContact(c, z, 0.03, 0.5); planches(c, z, { angle: CH, teinte: ['#8a5f3c', '#a37447', '#76502f'][i % 3]!, largeur: 0.07, longueur: 1, graine: i }); contourEncre(c, z, { ep: 0.012, graine: i }); }
    ligneEncre(c, { x: 0.5, y: 0.62 }, { x: 0.68, y: 0.88 }, { ep: 0.04, graine: 2, couleur: '#1c1a20' }); ligneEncre(c, { x: 0.5, y: 0.62 }, { x: 0.68, y: 0.88 }, { ep: 0.02, graine: 2, couleur: '#8d8b97' }); polygoneEncre(c, ovale(0.5, 0.62, 0.03, 0.03, 1, 0, 0, 14), or, { ep: 0.01 });
  },
  // Paravent vu d'en haut : quatre panneaux pliés, dont on ne voit que la tranche du cadre et la toile tendue dedans.
  (c, r) => {
    const [cadreT, toileT, motif, or] = [['#a58a66', '#b59c6e', '', '#6a6873'], ['#8a5230', '#e2d6b8', '', '#8d8b97'], ['#7c4328', '#3b8a6e', '#e9c766', '#d8a645'], ['#26191c', '#a8242c', '#f0c95c', '#f0c24e']][r]!;
    for (const q of [0, 1, 2, 3]) { const [a, b] = [PLIS[q]!, PLIS[q + 1]!]; const l = Math.hypot(b.x - a.x, b.y - a.y);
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
    PLIS.forEach((p, i) => { const bout = i === 0 || i === PLIS.length - 1; const z = ovale(p.x, p.y, bout ? 0.08 : 0.055, bout ? 0.08 : 0.055, 1, 0, 0, 24); ombreContact(c, z, 0.06, 0.6); polygoneEncre(c, z, bout ? cadreT! : or!, { ep: 0.016 }); polygoneEncre(c, ovale(p.x - 0.008, p.y - 0.01, bout ? 0.045 : 0.022, bout ? 0.045 : 0.022, 1, 0, 0, 16), bout ? or! : eclaircir(or!, 0.3), { ep: 0.008 }); });
  },
  // Le panier du chat, vu d'en haut : caissette, osier, coussin, ou petit trône.
  (c, r) => {
    const or = FERRURE[r]!;
    if (!r) {
      const q = rectangle(0, 0, 1.1, 0.88); ombreContact(c, q, 0.15, 0.55); planches(c, q, { angle: FO, teinte: '#a58a66', largeur: 0.14, longueur: 2, graine: 3, usure: 0.9 }); contourEncre(c, q, { ep: TRAIT.moyen, graine: 3 }); const d = rectangle(0, 0, 0.94, 0.72); polygoneEncre(c, d, '#4a3826', { ep: TRAIT.fin, graine: 2 }); paille(c, rectangle(0, 0, 0.9, 0.68), { graine: 4, teinte: '#d8b964', desordre: 0.9 }); for (const s of [-1, 1]) for (const y of [-0.38, 0.38]) polygoneEncre(c, ovale(s * 0.5, y, 0.014, 0.014, 1, 0, 0, 8), '#4a4650', { ep: 0.004 });
    } else {
      const q = ovale(0, 0, 0.6, 0.5, 3, 0.02, 0, 44); ombreContact(c, q, 0.16, 0.55);
      if (r === 3) { polygoneEncre(c, q, '#54271f', { ep: TRAIT.moyen, graine: 2 }); biseau(c, q, 0.03, 1); c.strokeStyle = or; c.lineWidth = 0.026; tracer(c, ovale(0, 0, 0.545, 0.445, 3, 0.02, 0, 44)); c.stroke(); for (let i = 0; i < 16; i++) { const a = (i / 16) * 6.283; polygoneEncre(c, ovale(Math.cos(a) * 0.575, Math.sin(a) * 0.476, 0.02, 0.02, 1, 0, 0, 10), or, { ep: 0.006 }); } }
      else {
        // L'osier tressé : des brins couchés, l'un par-dessus l'autre, sur trois rangs.
        polygoneEncre(c, q, r === 2 ? '#c79a58' : '#b98a4c', { ep: TRAIT.moyen }); for (let k = 0; k < 3; k++) { const n = 40; for (let i = 0; i < n; i++) { const a = (i / n) * 6.283 + k * 0.07; const [u, v] = [0.565 - k * 0.045, 0.468 - k * 0.042]; ligneEncre(c, { x: Math.cos(a) * u, y: Math.sin(a) * v }, { x: Math.cos(a + 0.19) * (u - 0.02), y: Math.sin(a + 0.19) * (v - 0.02) }, { ep: 0.024, graine: i, couleur: '#5d3f1c' }); ligneEncre(c, { x: Math.cos(a) * u, y: Math.sin(a) * v }, { x: Math.cos(a + 0.19) * (u - 0.02), y: Math.sin(a + 0.19) * (v - 0.02) }, { ep: 0.014, graine: i, couleur: (i + k) % 2 ? '#e0b873' : '#c99a54' }); } }
      }
      const d = ovale(0, 0, 0.45, 0.35, 4, 0.03, 0, 36);
      if (r === 1) { paille(c, d, { graine: 4, teinte: '#e3c676' }); contourEncre(c, d, { ep: TRAIT.fin }); }
      else { tissu(c, d, { teinte: r === 2 ? '#3f6f8f' : '#7a1f4a', graine: 5, plis: 0.15, ...(r === 2 && { motif: 'carreaux' as const, teinte2: '#dfe3d8', pas: 0.1 }) }); bomber(c, d, 0.5); contourEncre(c, d, { ep: TRAIT.fin, graine: 4 }); if (r === 3) { c.strokeStyle = or; c.lineWidth = 0.022; tracer(c, ovale(0, 0, 0.415, 0.315, 4, 0.03, 0, 36)); c.stroke(); for (const a of [0.6, 2.54, 3.74, 5.68]) { const [x, y] = [Math.cos(a) * 0.44, Math.sin(a) * 0.34]; polygoneEncre(c, ovale(x, y, 0.028, 0.028, 1, 0, 0, 14), or, { ep: 0.008 }); for (const e of [-0.35, 0, 0.35]) ligneEncre(c, { x, y }, { x: x + Math.cos(a + e) * 0.085, y: y + Math.sin(a + e) * 0.085 }, { ep: 0.011, graine: 1, couleur: or }); } } }
    }
    // Le chat roux du jeu, roulé en boule.
    c.save(); c.scale(1.35, 1.35); for (const o of creerMeuble('chat', 0, 0, 0, { modele: 0, graine: 4 })) o.dessiner(c, env); c.restore();
  },
  // La poulie vue d'en haut : le treuil contre le mur, les deux bras, la roue de chant au bout, et le sac qui monte juste dessous.
  (c, r) => {
    const fer = ['#5d5b67', '#5d5b67', '#4b4955', '#c9973f'][r]!; const or = ['#8f8d9a', '#8f8d9a', '#d8a645', '#f0c24e'][r]!; const t = BOISERIE[r]!;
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
    const mur = rectangle(0, -0.92, 1.66, 0.24); ombreContact(c, mur, 0.12, 0.6); planches(c, mur, { angle: FO, teinte: assombrir(t, 0.1), usure: r ? 0.1 : 0.9, largeur: 0.24, longueur: 4, graine: 3 }); biseau(c, mur, 0.025, 1); contourEncre(c, mur, { ep: TRAIT.moyen, graine: 3 });
    if (r) for (const s of [-1, 1]) { const q = rectangleArrondi(s * 0.64, -0.92, 0.1, 0.28, 0.015); ombreContact(c, q, 0.03, 0.5); polygoneEncre(c, q, fer, { ep: 0.014, graine: 2 }); boulon(s * 0.64, -1.0); boulon(s * 0.64, -0.84); }
    const jambe = (s: number): void => { c.save(); c.translate(s * 0.31, -0.5); c.rotate(s * 0.6); const q = rectangle(0, 0, 0.1, 0.72); ombreContact(c, q, 0.07, 0.55); planches(c, q, { angle: CH, teinte: eclaircir(t, 0.08), largeur: 0.1, longueur: 2, graine: 6 }); biseau(c, q, 0.014, 1); contourEncre(c, q, { ep: TRAIT.fin, graine: 6 }); for (const y of [-0.27, 0.27]) polygoneEncre(c, ovale(0, y, 0.021, 0.021, 1, 0, 0, 12), '#c69a62', { ep: 0.009 }); c.restore(); }; jambe(-1); jambe(1);
    if (r) {
    const tambour = rectangleArrondi(0, -0.66, 0.5, 0.17, 0.05); ombreContact(c, tambour, 0.08, 0.6); planches(c, tambour, { angle: FO, teinte: PALETTE.boisClair, largeur: 0.06, longueur: 2, graine: 8 }); contourEncre(c, tambour, { ep: TRAIT.fin, graine: 2 });
    for (let i = -3; i <= 3; i++) { const q = rectangleArrondi(i * 0.034, -0.66, 0.032, 0.19, 0.014); polygoneEncre(c, q, i % 2 ? '#d6b87c' : '#c4a366', { ep: 0.008, graine: i + 4 }); for (const y of [-0.05, 0, 0.05]) ligneEncre(c, { x: i * 0.034 - 0.011, y: -0.66 + y + 0.01 }, { x: i * 0.034 + 0.011, y: -0.66 + y - 0.008 }, { ep: 0.005, graine: 1, couleur: '#8a6a38' }); }
    const ombreTambour = c.createLinearGradient(0, -0.75, 0, -0.57); ombreTambour.addColorStop(0, alpha('#1a1030', 0.35)); ombreTambour.addColorStop(0.35, alpha('#fff4d0', 0.22)); ombreTambour.addColorStop(1, alpha('#1a1030', 0.5)); c.fillStyle = ombreTambour; tracer(c, tambour); c.fill();
    // La manivelle, sur le côté, avec sa roue à cliquet.
    const roueD = rectangleArrondi(0.28, -0.66, 0.045, 0.24, 0.01); ombreContact(c, roueD, 0.05, 0.55); polygoneEncre(c, roueD, fer, { ep: 0.012, graine: 2 }); for (let i = 0; i < 6; i++) ligneEncre(c, { x: 0.26, y: -0.76 + i * 0.04 }, { x: 0.3, y: -0.76 + i * 0.04 }, { ep: 0.008, graine: 1, couleur: '#2b2932' });
    for (const [q, g] of [[rectangleArrondi(0.36, -0.66, 0.16, 0.036, 0.012), 1], [rectangleArrondi(0.435, -0.58, 0.036, 0.19, 0.012), 2]] as const) { ombreContact(c, q, 0.05, 0.55); polygoneEncre(c, q, fer, { ep: 0.012, graine: g }); } const poignee = rectangleArrondi(0.5, -0.495, 0.15, 0.055, 0.025); ombreContact(c, poignee, 0.06, 0.55); polygoneEncre(c, poignee, '#b47b46', { ep: 0.014, graine: 3 }); ligneEncre(c, { x: 0.45, y: -0.507 }, { x: 0.55, y: -0.507 }, { ep: 0.01, graine: 1, couleur: '#e5b982' });
    } else { const q = rectangleArrondi(0, -0.7, 0.34, 0.07, 0.03); ombreContact(c, q, 0.05, 0.55); planches(c, q, { angle: FO, teinte: eclaircir(t, 0.1), largeur: 0.07, longueur: 1, graine: 3 }); contourEncre(c, q, { ep: 0.014, graine: 2 }); for (const s of [-0.03, 0.03]) ligneEncre(c, { x: s - 0.05, y: -0.745 }, { x: s + 0.05, y: -0.655 }, { ep: 0.03, graine: 2, couleur: '#d6b87c' }); }
    // La corde, du treuil à la roue.
    corde(0, -0.57, 0.42, 0.034);
    // Les deux bras, chevillés, tenus par des entretoises.
    for (const s of [-1, 1]) { const q = rectangle(s * 0.125, -0.06, 0.095, 1.5); ombreContact(c, q, 0.07, 0.45); planches(c, q, { angle: CH, teinte: t, usure: r ? 0.1 : 0.9, largeur: 0.095, longueur: 3, graine: 5 + s }); biseau(c, q, 0.016, 1); contourEncre(c, q, { ep: TRAIT.fin, graine: 4 }); for (let i = 0; i < 4; i++) ligneEncre(c, { x: s * 0.125 + (i % 2 ? 0.018 : -0.02), y: -0.7 + i * 0.32 }, { x: s * 0.125 + (i % 2 ? 0.022 : -0.016), y: -0.5 + i * 0.32 }, { ep: 0.007, graine: i, couleur: alpha('#3d2314', 0.6) }); }
    for (const y of [-0.34, 0.14]) { const q = rectangle(0, y, 0.38, 0.075); ombreContact(c, q, 0.05, 0.55); planches(c, q, { angle: FO, teinte: eclaircir(t, 0.14), largeur: 0.075, longueur: 2, graine: 9 }); contourEncre(c, q, { ep: 0.016, graine: 3 }); for (const s of [-1, 1]) polygoneEncre(c, ovale(s * 0.125, y, 0.019, 0.019, 1, 0, 0, 12), '#cfa56c', { ep: 0.008 }); }
    // La roue, vue par la tranche : deux joues de bois, la gorge où passe la corde, l'axe de fer et ses écrous.
    if (r) for (const s of [-1, 1]) { const q = rectangleArrondi(s * 0.125, 0.55, 0.115, 0.3, 0.015); ombreContact(c, q, 0.04, 0.5); polygoneEncre(c, q, fer, { ep: 0.014, graine: 2 }); boulon(s * 0.125, 0.44, 0.016); boulon(s * 0.125, 0.66, 0.016); }
    const gorge = rectangleArrondi(0, 0.55, 0.13, 0.4, 0.03); ombreContact(c, gorge, 0.08, 0.6); polygoneEncre(c, gorge, '#9a6a3c', { ep: 0.018, graine: 3 }); for (const s of [-1, 1]) { const q = rectangleArrondi(s * 0.052, 0.55, 0.034, 0.42, 0.012); planches(c, q, { angle: CH, teinte: PALETTE.boisClair, largeur: 0.04, longueur: 1, graine: 4 }); contourEncre(c, q, { ep: 0.011, graine: 2 }); } corde(0, 0.36, 0.74, 0.036);
    const rond = c.createLinearGradient(0, 0.34, 0, 0.76); rond.addColorStop(0, alpha('#1a1030', 0.5)); rond.addColorStop(0.4, alpha('#fff4d0', 0.2)); rond.addColorStop(1, alpha('#1a1030', 0.6)); c.fillStyle = rond; tracer(c, gorge); c.fill();
    const axe = rectangleArrondi(0, 0.55, 0.43, 0.044, 0.012); ombreContact(c, axe, 0.03, 0.55); polygoneEncre(c, axe, '#7f7d8a', { ep: 0.012, graine: 2 }); ligneEncre(c, { x: -0.19, y: 0.54 }, { x: 0.19, y: 0.54 }, { ep: 0.008, graine: 1, couleur: '#d5d3de' }); for (const s of [-1, 1]) { const q = Array.from({ length: 6 }, (_, i) => ({ x: s * 0.205 + Math.cos(i * 1.047) * 0.034, y: 0.55 + Math.sin(i * 1.047) * 0.038 })); ombreContact(c, q, 0.03, 0.55); polygoneEncre(c, q, or, { ep: 0.01, graine: 2 }); }
    // Le bout de corde en réserve, lové au pied du mur.
    if (r > 1) for (const e of [0.15, 0.115, 0.08, 0.045]) { const q = ovale(-0.55, -0.56, e, e * 0.94, 3, 0.02, 0, 34); if (e === 0.15) ombreContact(c, q, 0.06, 0.55); c.strokeStyle = '#3a2a18'; c.lineWidth = 0.042; tracer(c, q); c.stroke(); c.strokeStyle = e === 0.115 || e === 0.045 ? '#c4a366' : '#d6b87c'; c.lineWidth = 0.028; c.stroke(); for (let a = 0; a < 6.2; a += 0.032 / e) ligneEncre(c, { x: -0.55 + Math.cos(a) * (e - 0.011), y: -0.56 + Math.sin(a) * (e - 0.011) * 0.94 }, { x: -0.55 + Math.cos(a + 0.06) * (e + 0.011), y: -0.56 + Math.sin(a + 0.06) * (e + 0.011) * 0.94 }, { ep: 0.005, graine: 1, couleur: '#8a6a38' }); }
  },
];
export function dessinerNeuf(c: Ctx, i: number, x: number, y: number, k: number, richesse = 1): void { c.save(); c.translate(x, y); c.scale(k, k); c.lineJoin = c.lineCap = 'round'; DESSINS[i]!(c, richesse); c.restore(); }
export const [BANC, PARAVENT] = [2, 4];
/** Un seul de près, ou les sept ensemble ; les quatre bancs côte à côte quand on regarde le banc. */
export function dessinerNeufs(c: Ctx, modele: number, richesse: number): void {
  if (modele >= 0) return dessinerNeuf(c, modele, 2.75, 2.3, modele === BANC ? 1.9 : modele === 3 ? 1.6 : modele === 6 ? 1.9 : 1.45, richesse);
  for (let i = 0; i < 7; i++) dessinerNeuf(c, i, i < 4 ? 0.85 + i * 1.25 : 1.1 + (i - 4) * 1.6, i < 4 ? 1.35 : 3.3, [0.72, 0.68, 0.6, 0.68, 0.56, 0.8, 0.66][i]!, richesse);
}