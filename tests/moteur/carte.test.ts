import { describe, expect, it } from 'vitest';
import type { Sauvage } from '../../src/carte/contrat';
import type { Masque } from '../../src/jeu/contrat';
import { PALIERS, cadrer, choisirPalier, echelleCarteEntiere, palierEntier, seuilsVueLointaine, trajet } from '../../src/jeu/moteur/camera';
import { ETAPES } from '../../src/jeu/moteur/etapes';
import { densiteOmbre, pointeDe } from '../../src/jeu/moteur/foret';
import type { Image } from '../../src/jeu/moteur/gl';
import { contourMasque, traitsVus, zoneDe } from '../../src/jeu/moteur/limites';
import { Pavage, casesTuiles, etatVoile, morceau, niveauPour } from '../../src/jeu/moteur/pavage';
import { portion, poseSauvage, posesTraces, saisonner } from '../../src/jeu/moteur/sujets';
import { ajouterPlages, masqueRectangle, masqueVide, plagesDe } from '../../src/modele/masque';

const rect = (x: number, y: number, l: number, h: number, n = 20): Masque => masqueRectangle(n, n, x, y, l, h);

describe('tuiles du sol', () => {
  it('choisit un niveau assez fin, sans excès', () => {
    for (const px of [2, 3, 7, 15, 40, 100, 200]) {
      const n = niveauPour('sol', px);
      expect(n).toBeGreaterThanOrEqual(px / 1.25);
      expect(n).toBeLessThan(px * 1.7);
    }
    expect(niveauPour('ancien', 0.4)).toBe(0.5);
  });
  it('couvre une zone sans trou ni chevauchement, et sans sortir de la carte', () => {
    const cases = casesTuiles({ x0: -5, y0: 30, x1: 70, y1: 900 }, 8, 200);
    expect(cases.reduce((s, c) => s + (c.r.x1 - c.r.x0) * (c.r.y1 - c.r.y0), 0)).toBeCloseTo(96 * (200 - 0));
    for (const { r } of cases) expect(r.x0 >= 0 && r.y0 >= 0 && r.x1 <= 200 && r.y1 <= 200).toBe(true);
  });
  it('remplace une tuile manquante par le bon morceau d’une plus grossière', () => {
    const u = morceau({ x0: 32, y0: 0, x1: 64, y1: 32 }, 4, 0, 0);
    expect(u.x0).toBeCloseTo((32 * 4 + 1) / 258);
    expect(u.x1).toBeCloseTo((64 * 4 + 1) / 258);
  });

  const image = { no: 1 } as Image;
  const pavage = (presentes: Set<string>, demandes: string[]): Pavage => new Pavage(200, 'x', { lire: (c) => (presentes.has(c) ? image : undefined), voir: () => undefined, vouloir: (c) => void demandes.push(c) });
  it('montre l’ancêtre en attendant, et dit où il n’y a rien', () => {
    const presentes = new Set<string>();
    const demandes: string[] = [];
    const p = pavage(presentes, demandes);
    const zone = { x0: 0, y0: 0, x1: 20, y1: 20 };
    expect(p.couvrir('sol', zone, 16, ETAPES[2]!, 2, () => false).manquent).toHaveLength(4);
    presentes.add(p.cle('sol', 4, 0, 0, ETAPES[2]!.cle));
    const r = p.couvrir('sol', zone, 16, ETAPES[2]!, 2, () => false);
    expect(r.manquent).toHaveLength(0);
    expect(r.poses.every((q) => !q.exacte)).toBe(true);
    expect(demandes).toContain(p.cle('sol', 16, 1, 1, ETAPES[2]!.cle));
  });
  it('en reculant, se sert des tuiles fines déjà là', () => {
    const presentes = new Set<string>();
    const p = pavage(presentes, []);
    for (const [i, j] of [[0, 0], [1, 0], [0, 1], [1, 1]]) presentes.add(p.cle('sol', 32, i!, j!, ETAPES[2]!.cle));
    const r = p.couvrir('sol', { x0: 0, y0: 0, x1: 15, y1: 15 }, 16, ETAPES[2]!, 2, () => false);
    expect(r.poses).toHaveLength(4);
    expect(r.manquent).toHaveLength(0);
  });
  it('mêle deux étapes seulement si les deux sont peintes', () => {
    const presentes = new Set<string>();
    const p = pavage(presentes, []);
    const zone = { x0: 0, y0: 0, x1: 15, y1: 15 };
    presentes.add(p.cle('sol', 16, 0, 0, ETAPES[2]!.cle));
    expect(p.couvrir('sol', zone, 16, ETAPES[2]!, 2, () => false, ETAPES[3]!).poses[0]!.melee).toBe(false);
    presentes.add(p.cle('sol', 16, 0, 0, ETAPES[3]!.cle));
    expect(p.couvrir('sol', zone, 16, ETAPES[2]!, 2, () => false, ETAPES[3]!).poses[0]!.melee).toBe(true);
  });
  it('ne demande rien sous le brouillard', () => {
    const demandes: string[] = [];
    const p = pavage(new Set(), demandes);
    p.couvrir('sol', { x0: 0, y0: 0, x1: 20, y1: 20 }, 16, ETAPES[2]!, 2, () => true);
    expect(demandes).toHaveLength(0);
  });
});

describe('brouillard', () => {
  it('ne change la clé que des tuiles proches de ce qu’on découvre', () => {
    const avant = rect(5, 5, 4, 4, 60);
    const apres = ajouterPlages(avant, plagesDe([{ x: 9, y: 6 }], 60, 60));
    const [pres, loin] = [{ x0: 64, y0: 32, x1: 96, y1: 64 }, { x0: 16, y0: 40, x1: 32, y1: 56 }];
    expect(etatVoile(apres, pres)).not.toBe(etatVoile(avant, pres));
    // Même ligne de cellules, mais trop loin pour que le bord s’en ressente.
    expect(etatVoile(apres, loin)).toBe(etatVoile(avant, loin));
  });
  it('reconnaît ce qui est tout caché ou tout découvert', () => {
    const m = rect(0, 0, 60, 30, 60);
    expect(etatVoile(m, { x0: 100, y0: 40, x1: 140, y1: 80 })).toBe('tout');
    expect(etatVoile(m, { x0: 100, y0: 300, x1: 140, y1: 340 })).toBe('rien');
  });
});

describe('contour du terrain', () => {
  const longueur = (t: readonly number[]): number => {
    let s = 0;
    for (let i = 0; i < t.length; i += 4) s += t[i + 2]! - t[i]! + t[i + 3]! - t[i + 1]!;
    return s;
  };
  it('fait quatre traits autour d’un rectangle, même au bord de la grille', () => {
    expect(contourMasque(rect(2, 3, 5, 4)).length / 4).toBe(4);
    expect(contourMasque(rect(0, 0, 20, 20)).length / 4).toBe(4);
    expect(contourMasque(masqueVide(9, 9))).toHaveLength(0);
  });
  it('suit les marches et les trous, sans trait à l’intérieur', () => {
    const cases = [[1, 1], [2, 1], [3, 1], [1, 2], [3, 2], [1, 3], [2, 3], [3, 3]].map(([x, y]) => ({ x: x!, y: y! }));
    const { contour, plages } = zoneDe(cases);
    expect(longueur(contour)).toBe(12 + 4); // le tour, plus le trou du milieu
    expect(plages).toHaveLength(4);
    expect(zoneDe(cases)).toBe(zoneDe(cases));
  });
  it('coupe au bord de l’écran', () => {
    const vus = [...traitsVus(contourMasque(rect(0, 0, 20, 20)), { x0: 5, y0: 5, x1: 8, y1: 8 })];
    expect(vus).toHaveLength(0);
  });
});

describe('nature partagée', () => {
  const s = (id: string, echelle = 1): Sauvage => ({ id, sorte: 'arbre', type: 'chene', modele: 1, x: 3, y: 4, angle: 1, echelle });
  it('fait tenir une forêt dans quelques dessins', () => {
    const cles = new Set(Array.from({ length: 400 }, (_, i) => poseSauvage(s(`s:1:2:${i}`, 0.8 + (i % 8) / 10)).cle));
    expect(cles.size).toBe(2);
    const p = poseSauvage(s('s:1:2:3', 1.4));
    expect(p.taille! * (p.sujet as { echelle: number }).echelle).toBeCloseTo(1.4, 2);
  });
  it('change de dessin à chaque étape de l’année, sans oublier de quelle chose il s’agit', () => {
    const p = poseSauvage(s('a'));
    const [ete, hiver] = [saisonner(p, ETAPES[2]!), saisonner(p, ETAPES[9]!)];
    expect(ete.cle).not.toBe(hiver.cle);
    expect(ete.nue).toBe(p);
    expect(hiver.nue).toBe(p);
  });
  it('distingue un sapin d’un rocher et de branches nues', () => {
    const cone = [0, 0, 5, 1, 0, 0, 0, 1, 0];
    const pilier = [1, 0, 5, 1, 0, 0, 0, 1, 5];
    expect(pointeDe(cone, 5)).toBeGreaterThan(0.8);
    expect(pointeDe(pilier, 5)).toBeLessThan(0.1);
    expect(densiteOmbre([0, 0, 0, 2, 0, 1, 2, 0.05, 1])).toBeLessThan(0.4);
  });
});

describe('ponts', () => {
  const trace = [{ x: 0, y: 0 }, { x: 10, y: 0 }, { x: 10, y: 10 }];
  it('découpe un tracé par distance parcourue', () => {
    expect(portion(trace, 4, 14)).toEqual([{ x: 4, y: 0 }, { x: 10, y: 0 }, { x: 10, y: 4 }]);
    expect(portion(trace, 20, 20)).toHaveLength(0);
  });
  const route = (id: string, pts: [number, number][], plus = {}) => ({ id, type: 'route_terre', modele: 0, graine: 1, ferme: false, trace: pts.map(([x, y]) => ({ x, y })), ...plus });
  const cles = (traces: Parameters<typeof posesTraces>[0]) => posesTraces(traces, true).map((l) => l.map((p) => p.pose.cle));

  it('peint une longue route par tronçons qui se suivent', () => {
    const [l] = posesTraces([route('r', [[0, 0], [60, 0], [60, 70]])], true);
    const parts = l!.map((p) => (p.pose.sujet as { portion: { debut: number; fin: number } }).portion);
    expect(parts[0]!.debut).toBe(0);
    expect(parts[parts.length - 1]!.fin).toBe(1);
    parts.slice(1).forEach((p, i) => expect(p.debut).toBe(parts[i]!.fin));
    expect(parts.length).toBeGreaterThan(7);
    expect(posesTraces([route('r', [[0, 0], [60, 0]])], false)[0]).toHaveLength(1);
  });
  it('ne repeint que les tronçons proches d’une route qu’on pose', () => {
    const rue = route('rue', [[0, 0], [120, 0]]);
    const [avant] = cles([rue]);
    const [apres] = cles([rue, route('b', [[60, -30], [60, 30]])]);
    const changes = avant!.filter((c, i) => c !== apres![i]);
    expect(changes.length).toBeGreaterThan(0);
    expect(changes.length).toBeLessThan(avant!.length / 2);
    expect(cles([rue, route('loin', [[0, 50], [120, 50]])])[0]).toEqual(avant);
  });
  it('coupe la route sur les rives et pose un pont entre elles', () => {
    const [l] = posesTraces([route('r', [[0, 0], [40, 0]], { ponts: [{ debut: 12, fin: 20 }] })], true);
    const ponts = l!.filter((p) => (p.pose.sujet as { pont?: object }).pont);
    expect(ponts).toHaveLength(1);
    expect((ponts[0]!.pose.sujet as { pont: object }).pont).toEqual({ a: { x: 12, y: 0 }, b: { x: 20, y: 0 } });
    for (const p of l!) if (p !== ponts[0]) expect(p.place.x0 >= 15 || p.place.x1 <= 20).toBe(true);
  });
});

describe('caméra de la carte', () => {
  it('voyage sans saut, recule pour un long trajet et arrive exactement', () => {
    const [a, b] = [{ cx: 50, cy: 50, echelle: 20 }, { cx: 800, cy: 700, echelle: 30 }];
    const v = trajet(a, b, 390, 844, 0.4);
    let avant = v.en(0);
    expect(avant).toEqual(a);
    let mini = Infinity;
    for (let t = 0; t <= v.duree + 0.05; t += 1 / 60) {
      const c = v.en(t);
      expect(Math.abs(Math.log(c.echelle / avant.echelle))).toBeLessThan(0.2);
      mini = Math.min(mini, c.echelle);
      avant = c;
    }
    expect(avant).toEqual(b);
    expect(mini).toBeLessThan(5);
    expect(trajet(a, { ...a, cx: 52 }, 390, 844).en(0.2).echelle).toBeCloseTo(20);
  });
  it('cadre une boîte dans la zone libre', () => {
    const c = cadrer({ x0: 100, y0: 100, x1: 140, y1: 140 }, 390, 844, { marges: { haut: 60, bas: 100, gauche: 0, droite: 0 } });
    expect(c.echelle * 40).toBeLessThanOrEqual(390);
    expect(422 + (120 - c.cy) * c.echelle).toBeCloseTo((60 + 744) / 2);
  });
  it('bascule de vue avec une marge, et montre la carte entière au plus loin', () => {
    const { loin, pres } = seuilsVueLointaine(390, 844);
    expect(pres).toBeGreaterThan(loin);
    expect(echelleCarteEntiere(1000, 390, 844)).toBeCloseTo(0.39);
  });
  it('laisse l’Atelier avec ses paliers', () => {
    expect(choisirPalier(8)).toBe(PALIERS[0]);
    expect(palierEntier({ x0: 0, y0: 0, x1: 30, y1: 30 }, 16)).toBe(16);
  });
});
