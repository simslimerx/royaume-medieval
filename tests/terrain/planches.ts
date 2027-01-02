import { type Carte, type Climat, ESSENCES, ROCHES, type Roche } from '../../src/carte/contrat';
import { genererCarte, guesDe } from '../../src/carte';
import type { Masque } from '../../src/jeu/contrat';
import { contourDentele, rectangle, ruban } from '../../src/rendu/formes';
import { dallesIrregulieres, herbe, lisiere } from '../../src/rendu/textures';
import { peindreAplats, peindreSymboles } from '../../src/rendu/terrain/ancien';
import { Champs, pasDuReseau } from '../../src/rendu/terrain/champs';
import { bruitDoux } from '../../src/rendu/terrain/bruit';
import { carteTerrassee, clesEauxCreusees, clesRoche, dessinerEauxCreusees, lumieresRoche, dessinerBrouillard, dessinerCarriere, dessinerDeblais, dessinerEntreeMine, dessinerGues, dessinerPont, dessinerProjetsRoche, dessinerRepousse, dessinerRocheDehors, dessinerSousRoche, dessinerTerrain, dessinerWagonnet } from '../../src/rendu/terrain';
import type { ObjetScene } from '../../src/rendu/contrat';
import { envPourHeure } from '../../src/rendu/env';
import { creerMeuble } from '../../src/rendu/meubles';
import { rendreScene } from '../../src/rendu/pipeline';
import { vallee, vueEaux } from './eaux-essai';
import { FILONS_ESSAI, falaise, vueEssai } from './roche-essai';
import { poserHeure } from '../../src/apercu/heure';
import { type CaseEssai, carteEssai, climatEssai, paysage } from './cartes';

/** Planches de contrôle, regardées à l'œil (scripts/apercu-terrain.mjs). */

const toile = (l: number, h: number): CanvasRenderingContext2D => {
  const c = document.createElement('canvas');
  c.width = l;
  c.height = h;
  return c.getContext('2d', { willReadFrequently: true })!;
};

export const CLIMATS = {
  printemps: climatEssai({ printemps: 1 }),
  ete: climatEssai({ ete: 1 }),
  automne: climatEssai({ automne: 1 }),
  hiver: climatEssai({ hiver: 1 }, 1, 1),
};

interface Vue {
  carte: Carte;
  x: number;
  y: number;
  e: number;
  climat?: Climat;
  simplifie?: boolean;
  titre?: string;
  /** Peindre les gués de la carte. */
  gues?: boolean;
  /** Dessin ajouté par-dessus, en mètres du monde. */
  apres?: (ctx: CanvasRenderingContext2D, e: number) => void;
}

/** Peint une vue par blocs de 254 px, comme le moteur : une couture se verrait. */
export function vue(ctx: CanvasRenderingContext2D, v: Vue, X: number, Y: number, l: number, h: number, bloc = 254): void {
  const { e } = v;
  const [px, py] = [Math.round(v.x * e), Math.round(v.y * e)];
  ctx.save();
  ctx.beginPath();
  ctx.rect(X, Y, l, h);
  ctx.clip();
  for (let j = Math.floor(py / bloc); j * bloc < py + h; j++) {
    for (let i = Math.floor(px / bloc); i * bloc < px + l; i++) {
      ctx.save();
      ctx.translate(X + i * bloc - px, Y + j * bloc - py);
      ctx.scale(e, e);
      dessinerTerrain(ctx, v.carte, (i * bloc) / e, (j * bloc) / e, bloc / e, bloc / e, { echelle: e, climat: v.climat ?? CLIMATS.printemps, simplifie: v.simplifie });
      if (v.gues) dessinerGues(ctx, v.carte, guesDe(v.carte), (i * bloc) / e, (j * bloc) / e, bloc / e, bloc / e, { echelle: e, climat: v.climat ?? CLIMATS.printemps, simplifie: v.simplifie });
      ctx.restore();
    }
  }
  if (v.apres) {
    ctx.save();
    ctx.translate(X - px, Y - py);
    ctx.scale(e, e);
    v.apres(ctx, e);
    ctx.restore();
  }
  ctx.restore();
  if (v.titre) {
    ctx.font = '600 15px sans-serif';
    ctx.fillStyle = 'rgba(255,248,230,0.85)';
    ctx.fillRect(X, Y, ctx.measureText(v.titre).width + 12, 22);
    ctx.fillStyle = '#2a1a16';
    ctx.fillText(v.titre, X + 6, Y + 16);
  }
}

export function planche(vues: Vue[], colonnes: number, l: number, h: number): HTMLCanvasElement {
  const lignes = Math.ceil(vues.length / colonnes);
  const ctx = toile(colonnes * (l + 6) - 6, lignes * (h + 6) - 6);
  vues.forEach((v, i) => vue(ctx, v, (i % colonnes) * (l + 6), Math.floor(i / colonnes) * (h + 6), l, h));
  return ctx.canvas;
}

const PAYS = paysage();
const GRANDE = paysage(600, 8);
const plat = (sol: CaseEssai): Carte => carteEssai(48, 7, () => sol);

/** Un massif isolé de 60 m dans une prairie, d'une seule roche. */
export const massif = (roche: Roche): Carte =>
  carteEssai(64, 11, (x, y) => {
    const c = 1 - Math.hypot((x - 32) / 25, (y - 31) / 21) + (bruitDoux(x / 9, y / 9, 3) - 0.5) * 0.5;
    const relief = 40 + Math.max(0, c + 0.2) * 120;
    return c > 0 ? { sol: 'montagne', roche, relief } : c > -0.22 ? { sol: 'coteau', relief } : { sol: 'plaine', relief };
  });

export const masqueEssai = (cote: number, dedans: (x: number, y: number) => boolean): Masque => ({
  largeur: cote,
  hauteur: cote,
  lignes: Array.from({ length: cote }, (_, y) => {
    const l: number[] = [];
    for (let x = 0; x <= cote; x++) if ((x < cote && dedans(x, y)) !== (l.length % 2 === 1)) l.push(x);
    return l;
  }),
});

export const PLANCHES: Record<string, () => HTMLCanvasElement | null> = {
  prairie() {
    const ctx = toile(1206, 1206);
    const pre = plat({ sol: 'plaine' });
    for (const [n, e] of [[0, 40], [1, 14]] as const) {
      ctx.save();
      ctx.translate(0, n * 606);
      ctx.beginPath();
      ctx.rect(0, 0, 600, 600);
      ctx.clip();
      ctx.scale(e, e);
      herbe(ctx, rectangle(22, 22, 44, 44), { graine: 9 });
      ctx.restore();
      vue(ctx, { carte: pre, x: 2, y: 2, e, titre: 'carte' }, 606, n * 606, 600, 600);
    }
    return ctx.canvas;
  },
  paysage: () => planche([{ carte: PAYS, x: 0, y: 0, e: 6 }], 1, 1200, 1200),
  moyen: () => planche([{ carte: PAYS, x: 0, y: 20, e: 16 }], 1, 1200, 1200),
  bord: () => planche([{ carte: PAYS, x: 90, y: 98, e: 24 }], 1, 1200, 1200),
  forets: () => planche(ESSENCES.map((essence, n) => ({ carte: plat({ sol: 'foret', essence }), x: 6 + n, y: 6, e: 40, titre: essence.replace('_', ' ') })).concat({ carte: PAYS, x: 48, y: 150, e: 40, titre: 'plaine' }), 3, 500, 500),
  montagnes: () => planche(ROCHES.map((roche) => ({ carte: massif(roche), x: 4, y: 4, e: 14, titre: roche.replace('_', ' ') })), 2, 780, 780),
  loin: () => planche([{ carte: PAYS, x: 0, y: 0, e: 6, simplifie: true, titre: '6 px/m' }], 1, 1200, 1200),
  loin2: () => planche([1, 2, 4].map((e) => ({ carte: GRANDE, x: 0, y: 0, e, simplifie: true, titre: `${e} px/m` })).concat({ carte: GRANDE, x: 0, y: 0, e: 2, simplifie: true, titre: 'automne, première neige', climat: climatEssai({ automne: 0.4, hiver: 0.6 }, 0.45, 0.4) } as never), 2, 600, 600),
  monde: () => planche([{ carte: genererCarte(3, 'moyenne'), x: 0, y: 0, e: 3, simplifie: true }], 1, 1500, 1500),
  mondepres: () => planche([{ carte: genererCarte(3, 'moyenne'), x: 0, y: 0, e: 3 }], 1, 1500, 1500),
  saisons: () => planche([
      ['printemps', CLIMATS.printemps], ['été', CLIMATS.ete], ['automne', CLIMATS.automne],
      ['automne → hiver 1/3', climatEssai({ automne: 0.7, hiver: 0.3 }, 0.25, 0.15)], ['2/3', climatEssai({ automne: 0.35, hiver: 0.65 }, 0.55, 0.45)], ['presque', climatEssai({ automne: 0.1, hiver: 0.9 }, 0.82, 0.8)],
      ['hiver', CLIMATS.hiver], ['dégel', climatEssai({ hiver: 0.5, printemps: 0.5 }, 0.4, 0.5)], ['printemps suivant', climatEssai({ hiver: 0.1, printemps: 0.9 }, 0.08, 0.1)],
    ].map(([titre, climat]) => ({ carte: PAYS, x: 62, y: 84, e: 12, climat: climat as Climat, titre: titre as string })), 3, 560, 560),
  brouillard() {
    const c = genererCarte(3, 'moyenne');
    const [cx, cy] = [20, 20];
    const m = masqueEssai(63, (i, j) => Math.hypot(i - cx, j - cy) < 8.5 || Math.hypot(i - cx - 9, j - cy - 6) < 4);
    const voile = (e: number, l: number) => (ctx: CanvasRenderingContext2D): void => {
      const cote = 254 / e;
      for (let j = 0; j * cote < l; j++) for (let i = 0; i * cote < l; i++) {
        ctx.save();
        ctx.translate(i * cote, j * cote);
        dessinerBrouillard(ctx, m, i * cote, j * cote, cote, cote, { echelle: e, graine: 3 });
        ctx.restore();
      }
    };
    return planche([
      { carte: c, x: 60, y: 60, e: 3, simplifie: true, titre: 'de loin', apres: voile(3, 420) },
      { carte: c, x: 90, y: 60, e: 12, titre: 'de près', apres: voile(12, 200) },
    ], 2, 800, 800);
  },
  ponts() {
    const riviere = carteEssai(40, 4, (x, y) => {
      const d = Math.abs(y - 20 - Math.sin(x / 9) * 2.5);
      return d < 4 ? { sol: 'eau', eau: 'riviere' } : d < 5.5 ? { sol: 'rive' } : { sol: 'plaine' };
    });
    const apres = (materiau: 'bois' | 'pierre', climat: Climat) => (ctx: CanvasRenderingContext2D): void => {
      const [a, b] = materiau === 'bois' ? [{ x: 19, y: 14.6 }, { x: 21.5, y: 26.8 }] : [{ x: 20.6, y: 14.8 }, { x: 19.6, y: 26.6 }];
      const dir = { x: (b.x - a.x) / 12, y: (b.y - a.y) / 12 };
      for (const [p, s] of [[a, -1], [b, 1]] as const) {
        const route = contourDentele(ruban([{ x: p.x - dir.x * s, y: p.y - dir.y * s }, { x: p.x + dir.x * 12 * s, y: p.y + dir.y * 12 * s }], 2.1), 0.09, 3, 0.3);
        lisiere(ctx, route, { graine: 4 });
        dallesIrregulieres(ctx, route, { graine: 3 });
      }
      dessinerPont(ctx, { a, b }, 2.1, materiau, { graine: 5, climat });
    };
    return planche([
      { carte: riviere, x: 10.5, y: 10.5, e: 40, titre: 'bois', apres: apres('bois', CLIMATS.printemps) },
      { carte: riviere, x: 10.5, y: 10.5, e: 40, titre: 'pierre', climat: CLIMATS.automne, apres: apres('pierre', CLIMATS.automne) },
      { carte: riviere, x: 10.5, y: 10.5, e: 40, titre: 'bois, hiver', climat: CLIMATS.hiver, apres: apres('bois', CLIMATS.hiver) },
      { carte: riviere, x: 10.5, y: 10.5, e: 40, titre: 'pierre, demi-neige', climat: climatEssai({ automne: 0.4, hiver: 0.6 }, 0.5, 0.4), apres: apres('pierre', climatEssai({ hiver: 1 }, 0.5)) },
    ], 2, 760, 760);
  },
  carrieres() {
    const zone = masqueEssai(64, (x, y) => ((x - 36) / 15) ** 2 + ((y - 47) / 15) ** 2 < 1 || (x > 28 && x < 45 && y > 40));
    return planche(ROCHES.map((roche, n) => {
      const c = massif(roche);
      const climat = n === 3 ? CLIMATS.hiver : CLIMATS.ete;
      return { carte: c, x: 14, y: 18, e: 20, climat, titre: roche.replace('_', ' '), apres: (ctx: CanvasRenderingContext2D, e: number) => {
        const cote = 254 / e;
        for (let j = 0; j * cote < 64; j++) for (let i = 0; i * cote < 64; i++) {
          ctx.save();
          ctx.translate(i * cote, j * cote);
          dessinerCarriere(ctx, c, zone, i * cote, j * cote, cote, cote, { echelle: e, climat });
          ctx.restore();
        }
        dessinerEntreeMine(ctx, 22.5, 45.2, 2, { roche, graine: 4, climat });
        dessinerDeblais(ctx, 18.5, 48.5, 1.5, n === 3 ? '#b26548' : '#a59c90', 5);
        dessinerWagonnet(ctx, 21.6, 47.2, 2, 0.8, '#8c6a4a', 3);
      } };
    }), 2, 800, 800);
  },
  sols() {
    const c = genererCarte(3, 'moyenne');
    const v = (x: number, y: number, titre: string): Vue => ({ carte: c, x, y, e: 24, titre });
    return planche([v(116, 28, 'océan, plage, bois'), v(284, 58, 'côte'), v(196, 200, 'rivière et marais'), v(255, 335, 'coteau et bois'), v(162, 380, 'torrent'), v(268, 368, 'pied de montagne'), v(45, 215, 'calcaire et conifères'), v(405, 330, 'vieille forêt'), v(250, 140, 'terrain humide')], 3, 560, 560);
  },
  hiver() {
    const c = genererCarte(3, 'moyenne');
    const v = (x: number, y: number, titre: string, climat = CLIMATS.hiver): Vue => ({ carte: c, x, y, e: 24, titre, climat });
    return planche([v(116, 28, 'océan, plage, bois'), v(284, 85, 'prairie'), v(196, 200, 'rivière et marais'), v(255, 335, 'coteau, prairie, conifères'), v(162, 380, 'torrent'), v(405, 330, 'vieille forêt'), v(45, 215, 'calcaire, conifères, bouleaux'), v(173, 300, 'rivière'), v(173, 300, 'à moitié pris', climatEssai({ automne: 0.35, hiver: 0.65 }, 0.5, 0.5))], 3, 560, 560);
  },
  repousse() {
    const c = plat({ sol: 'plaine' });
    const zone = masqueEssai(48, (x, y) => ((x - 21) / 9) ** 2 + ((y - 20) / 7) ** 2 < 1);
    return planche([0, 0.2, 0.4, 0.6, 0.8, 1].map((r) => ({ carte: c, x: 9, y: 10, e: 22, titre: `repousse ${r}`, apres: (ctx: CanvasRenderingContext2D, e: number) => {
      const cote = 254 / e;
      for (let j = 0; j * cote < 40; j++) for (let i = 0; i * cote < 40; i++) {
        ctx.save();
        ctx.translate(i * cote, j * cote);
        dessinerRepousse(ctx, zone, r, i * cote, j * cote, cote, cote, { echelle: e, climat: CLIMATS.printemps, graine: 7 });
        ctx.restore();
      }
    } })), 3, 540, 440);
  },
  mesures() {
    const pays = paysage();
    const t0 = performance.now();
    const ctx = toile(256, 256);
    const un = (x: number, y: number, e: number, climat: Climat, simplifie = false): number => {
      ctx.setTransform(e, 0, 0, e, 0, 0);
      const t = performance.now();
      dessinerTerrain(ctx, pays, x, y, 256 / e, 256 / e, { echelle: e, climat, simplifie });
      ctx.getImageData(0, 0, 1, 1);
      return performance.now() - t;
    };
    un(10, 10, 20, CLIMATS.hiver);
    console.log(`premier bloc : ${(performance.now() - t0).toFixed(0)} ms`);
    for (const [e, simplifie] of [[1, true], [2, true], [4, true], [6, true], [4, false], [8, false], [12, false], [20, false], [48, false], [100, false]] as const) {
      const ligne: string[] = [];
      for (const [nom, climat] of [['printemps', CLIMATS.printemps], ['hiver', CLIMATS.hiver]] as const) {
        const temps: number[] = [];
        for (let n = 0; n < 60; n++) {
          const [x, y] = [((n * 37) % 100) / 100, ((n * 61) % 100) / 100];
          temps.push(un(x * Math.max(0, 200 - 256 / e), y * Math.max(0, 200 - 256 / e), e, climat, simplifie));
        }
        temps.sort((a, b) => a - b);
        ligne.push(`${nom} médiane ${temps[30]!.toFixed(1)} · 9/10 ${temps[54]!.toFixed(1)} · max ${temps[59]!.toFixed(1)}`);
      }
      console.log(`${e} px/m${simplifie ? ' simplifié' : ''} : ${ligne.join(' | ')} ms`);
    }
    return null;
  },
};

/** Les gués : avant, après, au fil de l'année, de nuit et de loin. */
PLANCHES.gues = () => {
  const c = genererCarte(3, 'moyenne');
  const tous = guesDe(c);
  const cadre = (g: { x: number; y: number }, e: number, titre: string, climat: Climat, gues = true, simplifie = false): Vue => ({ carte: c, x: g.x - 210 / e, y: g.y - 210 / e, e, titre, climat, gues, simplifie });
  const [g, h] = [tous[0]!, tous[1] ?? tous[0]!];
  const degel = climatEssai({ hiver: 0.05, printemps: 0.95 }, 0.05, 0.28);
  const prise = climatEssai({ automne: 0.35, hiver: 0.65 }, 0.5, 0.5);
  const vues: Vue[] = [
    cadre(g, 24, 'avant, printemps', CLIMATS.printemps, false), cadre(g, 24, 'après, printemps', CLIMATS.printemps), cadre(g, 24, 'été', CLIMATS.ete), cadre(g, 24, 'automne', CLIMATS.automne),
    cadre(g, 24, 'début d’hiver, gel 0,5', prise), cadre(g, 24, 'avant, plein hiver', CLIMATS.hiver, false), cadre(g, 24, 'plein hiver, gel 1', CLIMATS.hiver), cadre(g, 24, 'dégel, eau haute, gel 0,28', degel),
    cadre(h, 48, 'été, 48 px/m', CLIMATS.ete), cadre(h, 14, 'printemps, 14 px/m', CLIMATS.printemps), cadre(h, 8, 'été, 8 px/m', CLIMATS.ete), cadre(g, 24, 'été, nuit', CLIMATS.ete),
    cadre(g, 24, 'plein hiver, nuit', CLIMATS.hiver), cadre(g, 5, 'vue de loin, 5 px/m', CLIMATS.ete, true, true), cadre(g, 2, 'vue de loin, 2 px/m', CLIMATS.ete, true, true), cadre(g, 2, 'vue de loin, hiver', CLIMATS.hiver, true, true),
  ];
  const image = planche(vues, 4, 420, 420);
  const ctx = image.getContext('2d')!;
  vues.forEach((v, i) => {
    if (!v.titre!.includes('nuit')) return;
    const [X, Y] = [(i % 4) * 426, Math.floor(i / 4) * 426 + 22];
    const nuit = toile(420, 398);
    nuit.drawImage(image, X, Y, 420, 398, 0, 0, 420, 398);
    poserHeure(nuit, 23, [], (x) => x, (y) => y, v.e, 1);
    ctx.drawImage(nuit.canvas, X, Y);
  });
  return image;
};

/** Ce qu'un gué ajoute à un bloc de 256 px, et ce que coûte un bloc sans gué. */
PLANCHES.mesuresgues = () => {
  const c = genererCarte(3, 'moyenne');
  const t0 = performance.now();
  const tous = guesDe(c);
  console.log(`guesDe : ${tous.length} gués, ${(performance.now() - t0).toFixed(1)} ms`);
  // Raccords, détails compris : une image d'un seul tenant contre des blocs de 100 px.
  for (const [e, simplifie] of [[3, true], [8, false], [20, false], [48, false]] as const) {
    for (const climat of [CLIMATS.ete, climatEssai({ hiver: 0.5, printemps: 0.5 }, 0.4, 0.5)]) {
      const [a, b] = [400, 100].map((bloc) => {
        const f = toile(400, 400);
        for (let j = 0; j < 400; j += bloc) for (let i = 0; i < 400; i += bloc) {
          f.setTransform(e, 0, 0, e, i, j);
          dessinerGues(f, c, tous, (Math.round(tous[0]!.x * e) - 200 + i) / e, (Math.round(tous[0]!.y * e) - 200 + j) / e, bloc / e, bloc / e, { echelle: e, climat, simplifie });
        }
        return f.getImageData(0, 0, 400, 400).data;
      }) as [Uint8ClampedArray, Uint8ClampedArray];
      let [max, nb] = [0, 0];
      for (let i = 0; i < a.length; i += 4) {
        // Comparés une fois posés sur un fond gris : la couleur d'un pixel transparent ne compte pas.
        const d = Math.abs((a[i]! - 128) * a[i + 3]! - (b[i]! - 128) * b[i + 3]!) / 255;
        max = Math.max(max, d);
        if (d > 8) nb++;
      }
      console.log(`raccord ${e} px/m, gel ${climat.gel} : max ${max.toFixed(0)}, pixels au-delà de 8 : ${nb} sur 160000`);
    }
  }
  const ctx = toile(256, 256);
  for (const [e, simplifie] of [[2, true], [8, false], [20, false], [48, false]] as const) {
    for (const [nom, climat] of [['été', CLIMATS.ete], ['hiver', CLIMATS.hiver]] as const) {
      const [sol, gue, vide] = [[] as number[], [] as number[], [] as number[]];
      for (let n = 0; n < 24; n++) {
        const g = tous[n % tous.length]!;
        const [x, y, l] = [Math.round(g.x * e - 128) / e, Math.round(g.y * e - 128) / e, 256 / e];
        ctx.setTransform(e, 0, 0, e, 0, 0);
        const chrono = (ou: number[], faire: () => void): void => {
          const t = performance.now();
          faire();
          ctx.getImageData(0, 0, 1, 1);
          if (n >= 4) ou.push(performance.now() - t);
        };
        chrono(sol, () => dessinerTerrain(ctx, c, x, y, l, l, { echelle: e, climat, simplifie }));
        chrono(gue, () => dessinerGues(ctx, c, tous, x, y, l, l, { echelle: e, climat, simplifie }));
        chrono(vide, () => {
          for (let q = 0; q < 1000; q++) dessinerGues(ctx, c, tous, -500, -500, l, l, { echelle: e, climat, simplifie });
        });
      }
      const m = (a: number[]): string => a.sort((p, q) => p - q)[a.length >> 1]!.toFixed(2);
      console.log(`${e} px/m ${nom} : terrain ${m(sol)} ms, gué ${m(gue)} ms, bloc sans gué ${m(vide)} µs`);
    }
  }
  return null;
};

/** Où passe le temps d'un bloc vu de loin. */
PLANCHES.profil = () => {
  const c = genererCarte(3, 'moyenne');
  for (const e of [1, 2, 4]) {
    const t = [0, 0, 0];
    const ctx = toile(256, 256);
    for (let n = 0; n < 12; n++) {
      const [x, y] = [(n * 97) % (500 - 256 / e), (n * 61) % (500 - 256 / e)];
      const m = 70 / e + 2;
      const a = performance.now();
      const ch = new Champs(c, x - m, y - m, x + 256 / e + m, y + 256 / e + m, pasDuReseau(e));
      const b = performance.now();
      peindreAplats(ch, x * e, y * e, 256, 256, e, CLIMATS.printemps);
      const d = performance.now();
      ctx.setTransform(e, 0, 0, e, -x * e, -y * e);
      peindreSymboles(ctx, ch, { x0: x, y0: y, x1: x + 256 / e, y1: y + 256 / e }, e, CLIMATS.printemps, 3);
      ctx.getImageData(0, 0, 1, 1);
      t[0]! += b - a;
      t[1]! += d - b;
      t[2]! += performance.now() - d;
    }
    console.log(e, 'champs', (t[0]! / 12).toFixed(1), 'aplats', (t[1]! / 12).toFixed(1), 'symboles', (t[2]! / 12).toFixed(1));
  }
  return null;
};

/** Détails compris : une image d'un seul tenant contre quatre blocs, puis le climat qui glisse d'un cheveu. */
PLANCHES.raccords = () => {
  const c = genererCarte(3, 'moyenne');
  const pixels = (e: number, x: number, y: number, bloc: number, climat: Climat, simplifie: boolean): Uint8ClampedArray => {
    const ctx = toile(508, 508);
    vue(ctx, { carte: c, x: (Math.round((x * e) / 508) * 508) / e, y: (Math.round((y * e) / 508) * 508) / e, e, climat, simplifie }, 0, 0, 508, 508, bloc);
    return ctx.getImageData(0, 0, 508, 508).data;
  };
  const ecart = (a: Uint8ClampedArray, b: Uint8ClampedArray): string => {
    let [max, nb, somme, ou] = [0, 0, 0, 0];
    for (let i = 0; i < a.length; i++) {
      const d = Math.abs(a[i]! - b[i]!);
      somme += d;
      if (d > 3) nb++;
      if (d > max) [max, ou] = [d, i >> 2];
    }
    return `max ${max} en ${ou % 508},${Math.floor(ou / 508)}, moyenne ${(somme / a.length).toFixed(3)}, au-delà de 3 : ${nb}`;
  };
  for (const [e, simplifie] of [[1, true], [2, true], [5, true], [8, false], [14, false], [31.7, false], [60, false]] as const) {
    for (const [x, y] of [[190, 190], [175, 390], [120, 34]] as const) {
      const climat = climatEssai({ automne: 0.6, hiver: 0.4 }, 0.4, 0.4);
      const a = pixels(e, x, y, 508, climat, simplifie);
      console.log(`${e} px/m (${x}, ${y}) raccord : ${ecart(a, pixels(e, x, y, 254, climat, simplifie))} | climat + 0,002 : ${ecart(a, pixels(e, x, y, 508, climatEssai({ automne: 0.598, hiver: 0.402 }, 0.402, 0.402), simplifie))}`);
    }
  }
  return null;
};

/** Les deux glaces : la rivière avant et après le seuil où elle porte, à la prise et au dégel. */
PLANCHES.glaces = () => {
  const c = genererCarte(3, 'moyenne');
  const g = guesDe(c)[0]!;
  const mer = { x: guesDe(c)[1]!.x, y: guesDe(c)[1]!.y - 24 };
  const prise = (gel: number): Climat => climatEssai({ automne: Math.max(0, 0.5 - gel), hiver: Math.min(1, 0.5 + gel) }, Math.min(1, 0.15 + gel * 1.1), gel);
  const degel = (gel: number): Climat => climatEssai({ hiver: gel * 0.6, printemps: 1 - gel * 0.6 }, Math.max(0, gel * 0.75 - 0.15), gel);
  const ici = (e: number, titre: string, climat: Climat, p: { x: number; y: number } = g, simplifie = false): Vue => ({ carte: c, x: p.x - 200 / e, y: p.y - 60 / e, e, titre, climat, gues: true, simplifie });
  return planche([
    ici(20, 'prise, gel 0,26', prise(0.26)), ici(20, 'prise, gel 0,74 : ne porte pas', prise(0.74)), ici(20, 'gel 0,90 : ne porte pas', prise(0.9)), ici(20, 'gel 0,95 : porte', prise(0.95)),
    ici(20, 'plein hiver, gel 1', prise(1)), ici(20, 'dégel, gel 0,95 : porte', degel(0.95)), ici(20, 'dégel, gel 0,90 : ne porte plus', degel(0.9)), ici(20, 'dégel, gel 0,5', degel(0.5)),
    ici(8, 'embouchure, gel 0,74', prise(0.74), mer), ici(8, 'embouchure, gel 1 : la mer ne porte pas', prise(1), mer), ici(48, '48 px/m, gel 0,74', prise(0.74)), ici(48, '48 px/m, gel 1', prise(1)),
    ici(5, 'de loin, gel 0,74', prise(0.74), g, true), ici(5, 'de loin, gel 1', prise(1), g, true), ici(2, 'de loin, gel 0,90', prise(0.9), g, true), ici(2, 'de loin, gel 1', prise(1), g, true),
  ], 4, 400, 400);
};

/** Coût du terrain d'hiver, bloc de 256 px sur une rivière et ailleurs. */
PLANCHES.mesuresglaces = () => {
  const c = genererCarte(3, 'moyenne');
  const g = guesDe(c)[0]!;
  const ctx = toile(256, 256);
  const cas = [['été', CLIMATS.ete], ['gel 0,74', climatEssai({ hiver: 1 }, 0.97, 0.74)], ['gel 1', CLIMATS.hiver]] as const;
  // Première lecture des lits de rivière, une fois par carte.
  const autour = new Champs(c, g.x, g.y, g.x + 4, g.y + 4, 1);
  const t0 = performance.now();
  autour.rivieres();
  console.log(`lits de la carte : ${(performance.now() - t0).toFixed(1)} ms`);
  for (const [e, simplifie] of [[2, true], [8, false], [20, false], [48, false]] as const) {
    const temps = cas.map(() => [] as number[]);
    for (let n = 0; n < 30; n++) cas.forEach(([, climat], q) => {
      const t = performance.now();
      ctx.setTransform(e, 0, 0, e, 0, 0);
      dessinerTerrain(ctx, c, g.x - 128 / e, g.y - 128 / e + 6, 256 / e, 256 / e, { echelle: e, climat, simplifie });
      ctx.getImageData(0, 0, 1, 1);
      if (n > 5) temps[q]!.push(performance.now() - t);
    });
    console.log(`${e} px/m : ` + cas.map(([nom], q) => `${nom} ${temps[q]!.sort((a, b) => a - b)[12]!.toFixed(1)} ms`).join(', '));
  }
  return null;
};

/** La montagne creusée : fermée, ouverte, en travaux, l'hiver, la nuit, de loin. */
interface VueMontagne {
  titre: string;
  x: number;
  y: number;
  e: number;
  climat?: Climat;
  ouvert?: boolean;
  heure?: number;
  roche?: Roche;
  part?: number;
  loin?: boolean;
}
const MEUBLES: readonly [string, number, number, number, object][] = [
  ['atre_pierre', 25.5, 21.35, 0, { graine: 3 }], ['lit_rideaux', 23.2, 25.4, 0, { graine: 5 }], ['table_cuisine', 26.6, 25.7, 0.05, { graine: 5 }], ['tapis', 25, 27.6, 0, { l: 2.4, h: 1.5, graine: 9, teinte: '#8f3a3a' }], ['coffre', 28.4, 24.5, 1.57, { graine: 4 }],
];
function peindreMontagne(ctx: CanvasRenderingContext2D, v: VueMontagne, X: number, Y: number, l: number, h: number): void {
  const [carte, roche, e] = [falaise(v.roche), vueEssai(v.part), v.e];
  const climat = v.climat ?? CLIMATS.ete;
  const heure = v.heure ?? 12;
  const env = envPourHeure(heure, { pxParM: e });
  const objets: ObjetScene[] = [];
  const BLOC = 254 / e;
  const meubles = MEUBLES.flatMap(([t, x, y, a, o]) => creerMeuble(t, x, y, a, o));
  const lumieres = v.ouvert ? lumieresRoche(carte, roche, meubles.flatMap((m) => m.lumieres?.(env) ?? [])) : [];
  const o = { echelle: e, climat, filons: FILONS_ESSAI, nuit: env.nuit, simplifie: v.loin };
  const blocs = (couche: ObjetScene['couche'], faire: (c: CanvasRenderingContext2D, x: number, y: number) => void): void => void objets.push({
    couche,
    dessiner(c) {
      for (let j = Math.floor(v.y / BLOC); j * BLOC < v.y + h / e; j++) for (let i = Math.floor(v.x / BLOC); i * BLOC < v.x + l / e; i++) {
        c.save();
        c.translate(i * BLOC, j * BLOC);
        faire(c, i * BLOC, j * BLOC);
        c.restore();
      }
    },
  });
  blocs('sol', (c, x, y) => {
    dessinerTerrain(c, carte, x, y, BLOC, BLOC, o);
    dessinerRocheDehors(c, carte, roche, x, y, BLOC, BLOC, o);
  });
  if (v.ouvert) {
    blocs('plancher', (c, x, y) => dessinerSousRoche(c, carte, roche, x, y, BLOC, BLOC, { ...o, lumieres }));
    objets.push(...meubles.map((m) => ({ ...m, lumieres: undefined })), { couche: 'meuble', dessiner() {}, lumieres: () => lumieres });
  }
  blocs('exterieurHaut', (c, x, y) => dessinerProjetsRoche(c, roche, x, y, BLOC, BLOC, o));
  const f = toile(l, h);
  rendreScene(f, objets, env, { cx: v.x + l / e / 2, cy: v.y + h / e / 2, echelle: e, px: 0, py: 0, largeur: l, hauteur: h });
  ctx.drawImage(f.canvas, X, Y);
  ctx.font = '600 15px sans-serif';
  ctx.fillStyle = 'rgba(255,248,230,0.85)';
  ctx.fillRect(X, Y, ctx.measureText(v.titre).width + 12, 22);
  ctx.fillStyle = '#2a1a16';
  ctx.fillText(v.titre, X + 6, Y + 16);
}
PLANCHES.roche = () => {
  const hiver = CLIMATS.hiver;
  const vues: VueMontagne[] = [
    { titre: 'mine et demeure, montagne fermée', x: 6, y: 16, e: 20 }, { titre: 'montagne ouverte', x: 6, y: 16, e: 20, ouvert: true }, { titre: 'carrière, front qui recule', x: 32, y: 17, e: 20 },
    { titre: 'hiver, fermée', x: 6, y: 16, e: 20, climat: hiver }, { titre: 'hiver, ouverte', x: 6, y: 16, e: 20, climat: hiver, ouvert: true }, { titre: 'carrière, hiver', x: 32, y: 17, e: 20, climat: hiver },
    { titre: 'nuit, ouverte', x: 6, y: 16, e: 20, heure: 23, ouvert: true }, { titre: 'galerie, 44 px/m', x: 9.5, y: 17, e: 44, ouvert: true }, { titre: 'bouche de mine, 60 px/m', x: 6.5, y: 26.3, e: 60 }, { titre: 'porte et première entaille, 50 px/m', x: 22.5, y: 26, e: 50 }, { titre: 'nuit, fermée', x: 6, y: 16, e: 20, heure: 23 }, { titre: 'demeure, 44 px/m', x: 19.5, y: 20, e: 44, ouvert: true },
    { titre: 'grès rouge, case ouverte aux trois quarts', x: 8, y: 17, e: 30, roche: 'gres_rouge', ouvert: true, part: 0.8 }, { titre: '8 px/m', x: 0, y: 5, e: 8, ouvert: true }, { titre: 'vue de loin, 4 px/m', x: -20, y: -10, e: 4, loin: true },
  ];
  const [l, h] = [520, 400];
  const ctx = toile(3 * (l + 6) - 6, 5 * (h + 6) - 6);
  vues.forEach((v, i) => peindreMontagne(ctx, v, (i % 3) * (l + 6), Math.floor(i / 3) * (h + 6), l, h));
  return ctx.canvas;
};

/** Coût de la montagne creusée par bloc de 256 px, et raccords entre blocs, détails compris. */
PLANCHES.mesuresroche = () => {
  const [carte, vueR] = [falaise(), vueEssai()];
  const bloc = (c: CanvasRenderingContext2D, quoi: string, x: number, y: number, l: number, o: { echelle: number; climat: Climat; filons: typeof FILONS_ESSAI; simplifie: boolean; nuit?: number }): void => {
    if (quoi === 'terrain') dessinerTerrain(c, carte, x, y, l, l, o);
    else if (quoi === 'projets') dessinerProjetsRoche(c, vueR, x, y, l, l, o);
    else if (quoi === 'dessous') dessinerSousRoche(c, carte, vueR, x, y, l, l, { ...o, lumieres: o.nuit ? lumieresRoche(carte, vueR) : [] });
    else dessinerRocheDehors(c, carte, vueR, x, y, l, l, o);
  };
  const cas = [['terrain', 10, 25], ['mine', 10, 28], ['porte', 24, 28], ['carrière', 41, 25], ['dessous', 12, 24], ['dessous', 25, 25], ['projets', 19, 22]] as const;
  for (const [e, simplifie] of [[4, true], [8, false], [20, false], [48, false]] as const) {
    const o = { echelle: e, climat: CLIMATS.ete, filons: FILONS_ESSAI, simplifie };
    const ctx = toile(256, 256);
    const textes = cas.map(([quoi, x, y]) => {
      const t: number[] = [];
      for (let n = 0; n < 16; n++) {
        const a = performance.now();
        ctx.setTransform(e, 0, 0, e, 0, 0);
        bloc(ctx, quoi, x - 128 / e, y - 128 / e, 256 / e, o);
        ctx.getImageData(0, 0, 1, 1);
        if (n > 4) t.push(performance.now() - a);
      }
      return `${quoi} ${t.sort((p, q) => p - q)[5]!.toFixed(1)}`;
    });
    console.log(`${e} px/m : ${textes.join(', ')} ms`);
    for (const quoi of ['dehors', 'dessous', 'projets']) {
      for (const [cx, cy] of [[12, 25], [41, 24]] as const) {
        const [a, b] = [400, 100].map((n) => {
          const f = toile(400, 400);
          for (let j = 0; j < 400; j += n) for (let i = 0; i < 400; i += n) {
            f.setTransform(e, 0, 0, e, i, j);
            bloc(f, quoi, (Math.round(cx * e) - 200 + i) / e, (Math.round(cy * e) - 200 + j) / e, n / e, o);
          }
          return f.getImageData(0, 0, 400, 400).data;
        }) as [Uint8ClampedArray, Uint8ClampedArray];
        let [max, nb] = [0, 0];
        for (let i = 0; i < a.length; i += 4) {
          const d = Math.abs((a[i]! - 128) * a[i + 3]! - (b[i]! - 128) * b[i + 3]!) / 255;
          max = Math.max(max, d);
          if (d > 12) nb++;
        }
        console.log(`  raccord ${quoi} en ${cx},${cy} : max ${max.toFixed(0)}, au-delà de 12 : ${nb} sur 160000`);
      }
    }
  }
  const t0 = performance.now();
  for (let n = 0; n < 1000; n++) clesRoche(carte, vueR, FILONS_ESSAI, 5, 20, 12.8, 12.8);
  const t1 = performance.now();
  for (let n = 0; n < 1000; n++) {
    dessinerRocheDehors(toileVide, carte, vueR, 0, 45, 12, 12, { echelle: 20, climat: CLIMATS.ete });
    dessinerSousRoche(toileVide, carte, vueR, 0, 45, 12, 12, { echelle: 20, climat: CLIMATS.ete });
  }
  console.log(`clés ${(t1 - t0).toFixed(1)} µs, bloc sans rien ${(performance.now() - t1).toFixed(2)} µs`);
  return null;
};
const toileVide = toile(4, 4);

/** Eaux creusées : canal, étang, fossé, remblai, chantiers, front d'eau. */
PLANCHES.eaux = () => {
  const c = vallee();
  const v = vueEaux(c);
  const poser = (climat: Climat, simplifie = false) => (ctx: CanvasRenderingContext2D, e: number): void => {
    const b = 200 / e;
    for (let j = 0; j * b < 72; j++) for (let i = 0; i * b < 72; i++) {
      ctx.save();
      ctx.translate(i * b, j * b);
      dessinerEauxCreusees(ctx, c, v, i * b, j * b, b, b, { echelle: e, climat, simplifie });
      ctx.restore();
    }
  };
  const la = (titre: string, x: number, y: number, e: number, climat = CLIMATS.ete, simplifie = false): Vue => ({ carte: c, x, y, e, titre, climat, simplifie, apres: poser(climat, simplifie) });
  const mince = climatEssai({ hiver: 1 }, 0.95, 0.74);
  return planche([
    { carte: c, x: 6, y: 8, e: 13, titre: 'avant', climat: CLIMATS.ete }, la('dérivation, étang (été)', 6, 8, 13), la('la jonction, 40 px/m', 14, 10, 40),
    la('un biais, 40 px/m', 24, 16, 40), la('étang, 24 px/m', 30, 20, 24), la('front d’eau, 40 px/m', 32, 13, 40),
    la('fossé sec, 24 px/m', 25, 42, 24), la('en cours de creusement, 48 px/m', 39, 51, 48), la('remblai et versement, 32 px/m', 7, 46, 32),
    la('automne', 6, 8, 13, CLIMATS.automne), la('gel 0,74 : ne porte pas', 6, 8, 13, mince), la('plein hiver : porte', 6, 8, 13, CLIMATS.hiver),
    la('fossé, plein hiver', 25, 42, 24, CLIMATS.hiver), la('de loin, 5 px/m', 0, 0, 6, CLIMATS.ete, true), la('de loin, 2 px/m', 0, 0, 2, CLIMATS.ete, true),
  ], 3, 520, 460);
};

PLANCHES.mesureseaux = () => {
  const c = vallee();
  const v = vueEaux(c);
  const cas = [['canal', 31, 22], ['étang', 42, 28], ['fossé', 34, 49], ['remblai', 14, 52], ['rien', 66, 5]] as const;
  for (const [nom, climat] of [['été', CLIMATS.ete], ['hiver', CLIMATS.hiver]] as const) for (const [e, simplifie] of [[4, true], [8, false], [20, false], [48, false]] as const) {
    const o = { echelle: e, climat, simplifie };
    const ctx = toile(256, 256);
    const chrono = (faire: () => void): string => {
      const t: number[] = [];
      for (let n = 0; n < 16; n++) {
        const a = performance.now();
        ctx.setTransform(e, 0, 0, e, 0, 0);
        faire();
        ctx.getImageData(0, 0, 1, 1);
        if (n > 4) t.push(performance.now() - a);
      }
      return t.sort((p, q) => p - q)[5]!.toFixed(1);
    };
    const l = 256 / e;
    const coin = (a: number): number => Math.round(a * e - 128) / e;
    const seul = carteTerrassee(c, v);
    console.log(`${nom}, ${e} px/m : terrain ${chrono(() => dessinerTerrain(ctx, c, coin(31), coin(22), l, l, o))}, terrain sur carteTerrassee ${chrono(() => dessinerTerrain(ctx, seul, coin(31), coin(22), l, l, o))}, ${cas.map(([n, x, y]) => `${n} ${chrono(() => dessinerEauxCreusees(ctx, c, v, coin(x), coin(y), l, l, o))} (sans terrain ${chrono(() => dessinerEauxCreusees(ctx, c, v, coin(x), coin(y), l, l, { ...o, terrain: false }))})`).join(', ')} ms`);
    if (climat !== CLIMATS.ete) continue;
    for (const [cx, cy] of [[31, 22], [18, 15], [14, 52], [40, 53]] as const) {
      // Un seul tenant, blocs de 100 px, et le chemin rapide : tout doit se ressembler.
      const rendu = (n: number, rapide: boolean): Uint8ClampedArray => {
        const f = toile(400, 400);
        for (let j = 0; j < 400; j += n) for (let i = 0; i < 400; i += n) {
          f.setTransform(e, 0, 0, e, i, j);
          const [x, y] = [(Math.round(cx * e) - 200 + i) / e, (Math.round(cy * e) - 200 + j) / e];
          dessinerTerrain(f, rapide ? seul : c, x, y, n / e, n / e, o);
          dessinerEauxCreusees(f, c, v, x, y, n / e, n / e, { ...o, terrain: !rapide });
        }
        return f.getImageData(0, 0, 400, 400).data;
      };
      const a = rendu(400, false);
      const ecart = (b: Uint8ClampedArray): string => {
        let [max, nb] = [0, 0];
        for (let i = 0; i < a.length; i++) {
          const d = Math.abs(a[i]! - b[i]!);
          max = Math.max(max, d);
          if (d > 12) nb++;
        }
        return `max ${max}, ${nb} au-delà de 12`;
      };
      console.log(`  ${cx},${cy} blocs : ${ecart(rendu(100, false))} | chemin rapide : ${ecart(rendu(400, true))}`);
    }
  }
  const t0 = performance.now();
  for (let n = 0; n < 1000; n++) clesEauxCreusees(c, v, 25, 16, 12.8, 12.8);
  const t1 = performance.now();
  for (let n = 0; n < 1000; n++) clesEauxCreusees(c, v, 60, 60, 12.8, 12.8);
  const t2 = performance.now();
  for (let n = 0; n < 50; n++) carteTerrassee(c, { ...v });
  console.log(`clé ${(t1 - t0).toFixed(1)} µs, clé vide ${(t2 - t1).toFixed(2)} µs, lecture d'une vue neuve ${((performance.now() - t2) / 50).toFixed(2)} ms`);
  return null;
};
