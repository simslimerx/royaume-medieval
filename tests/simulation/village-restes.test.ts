import { beforeAll, describe, expect, it, vi } from 'vitest';
import { climatPour, generateur } from '../../src/carte';
import type { EtatJeu } from '../../src/jeu/contrat';
import { domaine, familles } from '../../src/jeu/banc/domaine';
import { batiTout } from '../../src/jeu/banc/ferme';
import { auDebutDe, auRang, unVillage, uneVille, village } from '../../src/jeu/banc/village';
import * as M from '../../src/modele';
import * as S from '../../src/simulation';
import { constructible, estEau, sauvagesPres } from '../../src/modele/monde';
import { essaiDeplacer } from '../../src/jeu/interface/outils/deplacer';
import { telephone } from '../interface/outils';
import type { ExterieurPose } from '../../src/jeu/contrat';
import { avecSim, engager } from './ferme';

/** La part du meunier, la planche de vente, l'atelier au travail, la roue qui cherche l'eau. Méthode : un vrai village, une heure après l'autre. */
beforeAll(() => { M.brancherCarte(generateur, climatPour); S.lecturesSeveres(true); });
vi.setConfig({ testTimeout: 600_000 });
const seuls = (e: EtatJeu): EtatJeu => avecSim(e, { familles: { ...e.simulation!.familles!, prochaine: Number.MAX_SAFE_INTEGER } });
/** Pose un objet au plus près d'un point. */
function poser(e: EtatJeu, type: string, x: number, y: number): EtatJeu {
  for (let r = 0; r < 26; r += 0.5) for (let k = 0; k < 24; k++) { const a = (k * Math.PI) / 12; const q = M.poserExterieur(e, { type, point: { x: x + r * Math.cos(a), y: y + r * Math.sin(a) } }); if (q.ok) return q.etat; }
  throw new Error(`pas de place pour ${type}`);
}

describe('la part du meunier', () => {
  const avec = (rang: number, meunier: boolean): EtatJeu => {
    const { pre, o } = domaine();
    let e = auRang(seuls(auDebutDe(unVillage(1), 'ordinaire')), rang, rang * 4);
    e = batiTout(poser(e, 'moulin_vent', pre.x + 14, pre.y + 14));
    return meunier ? engager(e, 'meunier', { x: o.x + 10, y: o.y + 8 }) : e;
  };
  /** Une année du village sans les gens : seuls les comptes tournent, le grain des familles compris. */
  const jours = (e: EtatJeu, n: number): EtatJeu => { let q = e; for (let j = 0; j < n; j++) q = S.avancer(q, 24); return q; };
  it('un sac sur dix reste à ton moulin, à partir du niveau 11 et avec un meunier ; leurs comptes le disent', () => {
    const e = avec(3, true);
    expect(village(e).mouture ?? 0).toBe(0);
    const q = jours(e, 8);
    // 7,2 sacs par famille et par an, un sur dix : 0,015 sac par jour et par famille.
    expect(village(q).mouture).toBeCloseTo((8 * 7.2 * 0.1) / 48, 6);
    expect(village(q).livre.verse - village(e).livre.verse).toBeGreaterThan(0);
    // Le premier sac entier est posé devant le moulin.
    const presque = avecSim(q, { familles: { ...q.simulation!.familles!, village: { ...village(q), mouture: 0.999 } } });
    // Le soir même, on le porte et on le mange : on regarde heure par heure.
    const farine = (x: EtatJeu): number => x.simulation!.stocks.reduce((n, y) => n + ((y.contenu as { farine?: number }).farine ?? 0), 0);
    let sac = presque;
    for (let h = 0; h < 24 && !farine(sac); h++) sac = S.avancer(sac, 1);
    expect([farine(presque), farine(sac)]).toEqual([0, 1]);
    expect(village(sac).mouture).toBeLessThan(0.1);
  });
  it('sans meunier, ou avant le niveau 11 : rien', () => {
    for (const e of [avec(3, false), avec(2, true)]) expect(village(jours(e, 4)).mouture ?? 0).toBe(0);
  });
});

describe('la planche de vente et l’atelier', () => {
  it('une planche le jour devant la porte, dans la parcelle, jamais sur un objet ; aucune la nuit', () => {
    const e = unVillage(6);
    const vus = new Set<string>();
    let q = e;
    for (let h = 0; h < 48; h++) {
      q = S.avancer(q, 1);
      const l = S.planchesDeVente(q);
      if (q.horloge.heure < 7 || q.horloge.heure > 18.5) expect(l).toEqual([]);
      for (const p of l) {
        vus.add(p.id);
        const f = familles(q).find((x) => x.id === p.id)!;
        const t = f.terre!.parcelle!;
        expect(p.x > t.x && p.x < t.x + t.l && p.y > t.y && p.y < t.y + t.h).toBe(true);
        for (const x of f.exterieurs!) expect(Math.hypot(x.x - p.x, x.y - p.y)).toBeGreaterThan(1.2);
        expect(M.pieceSous({ ...q, maisons: [f.maison!] }, p)).toBeNull();
      }
    }
    expect(vus.size).toBeGreaterThanOrEqual(3);
  });
  it('l’atelier travaille quand le père s’y tient, et s’arrête quand il part', () => {
    let q = unVillage(6);
    const vus = new Map<string, Set<boolean>>();
    for (let h = 0; h < 72; h++) {
      q = S.avancer(q, 1);
      for (const a of S.ateliersDesFamilles(q)) {
        vus.set(a.id, (vus.get(a.id) ?? new Set()).add(a.au));
        const g = S.gens(q).find((x) => a.id.startsWith(`${x.famille}/`) && x.id.endsWith('/1'))!;
        if (a.au) expect(['marche', 'dort']).not.toContain(g.pose);
      }
      if (q.horloge.heure < 5) expect(S.ateliersDesFamilles(q).some((a) => a.au)).toBe(false);
    }
    expect(vus.size).toBeGreaterThanOrEqual(2);
    for (const [id, l] of vus) expect(l.size, id).toBe(2);
  });
});

describe('la roue du moulin cherche l’eau', () => {
  it('à portée d’un canal, elle se tourne et s’approche toute seule ; loin, on le dit', () => {
    const { o } = domaine();
    const at = { x: o.x + 14, y: o.y + 36 };
    let e = domaine().e;
    e = { ...e, exterieurs: e.exterieurs.filter((x) => Math.hypot(x.x - at.x, x.y - at.y) > 24), simulation: { ...e.simulation!, terrassement: { canaux: Array.from({ length: 24 }, (_, i) => ({ x: Math.floor(at.x) + (i % 2), y: Math.floor(at.y) - 6 + Math.floor(i / 2), depuis: 0 })), fosses: [], remblais: [] } as never } };
    const eau = (p: { x: number; y: number }): boolean => p.x >= Math.floor(at.x) && p.x < Math.floor(at.x) + 2 && p.y >= Math.floor(at.y) - 6 && p.y < Math.floor(at.y) + 6;
    for (const dx of [-4, 5]) {
      const r = S.versLEau(e, 'moulin_eau', { x: at.x + dx, y: at.y }, 0, () => true)!;
      expect(r, `${dx}`).not.toBeNull();
      expect(eau({ x: r.point.x + 2.6 * Math.cos(r.angle), y: r.point.y + 2.6 * Math.sin(r.angle) })).toBe(true);
    }
    expect(S.versLEau(e, 'moulin_eau', { x: at.x + 20, y: at.y }, 0, () => true)).toBeNull();
    expect(S.versLEau(e, 'moulin_vent', at, 0, () => true)).toBeNull();
  });
  it('au doigt : posé près d’un canal ou d’une vraie rivière, le moulin y met sa roue ; ses murs restent au sec', () => {
    const { e, o } = domaine();
    const roue = (m: ExterieurPose): { x: number; y: number } => ({ x: m.x + 2.4 * Math.cos(m.angle), y: m.y + 2.4 * Math.sin(m.angle) });
    const poserAuDoigt = (q: EtatJeu, p: { x: number; y: number }): ExterieurPose | undefined => {
      const t = telephone(q);
      t.s.changerOnglet('jardin');
      t.s.ouvrir(null);
      t.s.camera.recadrer({ x0: p.x - 8, y0: p.y - 8, x1: p.x + 8, y1: p.y + 8 }, { marge: 0, anime: false });
      t.s.prendre({ genre: 'exterieur', type: 'moulin_eau', modele: 0 });
      t.s.toucher(t.s.camera.versEcran(p), { double: false });
      return t.s.partie.etat.exterieurs.find((x) => x.type === 'moulin_eau');
    };
    const nue = { ...e, exterieurs: [] };
    const at = { x: o.x + 14, y: o.y + 30 };
    const coupe = (q: EtatJeu, p: { x: number; y: number }): EtatJeu => ({ ...q, carte: { ...q.carte!, sauvages: [...q.carte!.sauvages, ...sauvagesPres(q, { x0: p.x - 14, y0: p.y - 14, x1: p.x + 14, y1: p.y + 14 }).map((x) => ({ id: x.id }))] } });
    const canaux = Array.from({ length: 20 }, (_, i) => ({ x: at.x + (i % 2), y: at.y - 5 + Math.floor(i / 2), depuis: 0 }));
    const canal = coupe({ ...nue, simulation: { ...e.simulation!, terrassement: { canaux, fosses: [], remblais: [], projets: [], deblais: 0 } as never } }, at);
    const m = poserAuDoigt(canal, { x: at.x - 5, y: at.y })!;
    expect(m).toBeDefined();
    expect(canaux.some((c) => c.x === Math.floor(roue(m).x) && c.y === Math.floor(roue(m).y))).toBe(true);
    // Poussé de l'autre côté du canal, il se retourne.
    const t = telephone({ ...canal, exterieurs: [m] });
    t.s.selection.choisir({ genre: 'exterieur', exterieurId: m.id });
    const pousse = essaiDeplacer(t.s, t.s.partie.etat, { genre: 'exterieur', exterieurId: m.id }, { x: at.x + 5 - m.x, y: 0 }, false)!.r;
    if (!pousse.ok) throw new Error(pousse.raison);
    const n = pousse.etat.exterieurs[0]!;
    expect(n.x).toBeGreaterThan(at.x + 2);
    expect(canaux.some((c) => c.x === Math.floor(roue(n).x) && c.y === Math.floor(roue(n).y))).toBe(true);
    // Une vraie rive du pays, toute la terre ferme autour étant au joueur.
    const carte = M.carteDe(nue)!;
    const lignes = Array.from({ length: carte.cote }, (_, y) => { const l: number[] = []; for (let x = 0; x < carte.cote; x++) { const la = constructible(carte, x, y); if (la !== (l.length % 2 === 1)) l.push(x); } if (l.length % 2) l.push(carte.cote); return l; });
    const chezLui: EtatJeu = { ...nue, carte: { ...nue.carte!, possede: { ...nue.carte!.possede, lignes } } };
    let [essais, poses] = [0, 0];
    for (let y = 12; y < carte.cote - 12 && essais < 8; y += 9) for (let x = 12; x < carte.cote - 12 && essais < 8; x++) {
      if (!estEau(carte, x, y) || !constructible(carte, x - 1, y) || !constructible(carte, x - 6, y)) continue;
      essais++;
      const r = poserAuDoigt(coupe(chezLui, { x, y }), { x: x - 3.5, y: y + 0.5 });
      if (r && estEau(carte, roue(r).x, roue(r).y)) poses++;
      break;
    }
    console.info(`moulin posé au doigt au bord de l’eau : ${poses} rives sur ${essais}`);
    expect(essais).toBeGreaterThan(2);
    expect(poses / essais).toBeGreaterThan(0.6);
  });
});

describe('la ville de trente-cinq familles', () => {
  it('dix jours joués en la regardant, ou en regardant ailleurs : la même partie, au caractère près', () => {
    const e = uneVille(auDebutDe(unVillage(6), 'ordinaire'), 35);
    expect(familles(e)).toHaveLength(35);
    let [vue, ailleurs] = [e, e];
    for (let h = 0; h < 240; h++) {
      vue = S.avancer(vue, 1);
      // Tout ce que lit l'écran, à chaque heure.
      S.gens(vue); S.ateliersDesFamilles(vue); S.planchesDeVente(vue); S.lireFamilles(vue); S.lireAuVillage(vue); S.alertes(vue); S.lirePrets(vue);
      if (h % 24 === 23) ailleurs = S.avancer(ailleurs, 24);
    }
    expect(M.serialiser(vue)).toBe(M.serialiser(ailleurs));
    expect(familles(vue).filter((f) => f.compte)).toHaveLength(35);
  });
});
