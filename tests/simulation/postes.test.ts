import { describe, expect, it } from 'vitest';
import type { EtatJeu } from '../../src/jeu/contrat';
import * as M from '../../src/modele';
import { contient } from '../../src/modele/geometrie';
import * as S from '../../src/simulation';
import { champDans } from '../../src/simulation/champs';
import { avec, brancher, depart, ok, pret, rect } from './joueur';
import { tracerPiece } from '../modele/outils';
import { verifierComptes } from './verifier';
import { POSES } from '../../src/rendu/personnages/poses';

brancher();
type G = S.Gens;
const relue = (e: EtatJeu): EtatJeu => ok(M.deserialiser(M.serialiser(e)) as { ok: true; etat: EtatJeu }).etat;
/** Tant de personnes, de tout sous la main, et une maison à bâtir. */
function chantier(n: number, o: { l?: number; h?: number; mur?: string; toit?: string; metiers?: Record<string, number>[]; caravane?: boolean } = {}): { e: EtatJeu; id: string; o: { x: number; y: number } } {
  const { l = 5, h = 4, mur = 'bois', toit = 'chaume' } = o;
  const e0 = o.caravane ? depart(1) : avec(1).e;
  const d = M.carteDe(e0)!.depart;
  const [x, y] = [d.x + 14, d.y + 12];
  let e = ok(tracerPiece(e0, { x, y }, { x: x + l, y: y + h }, { mur, toit, sol: 'terre_battue' })).etat;
  e = ok(M.poserOuvertureAuPoint(e, 'porte', { x: x + l / 2, y: y + h }, 1, undefined, 'porte_planches')).etat;
  e = ok(M.poserOuvertureAuPoint(e, 'fenetre', { x: x + 1, y }, 1, undefined, 'volet_bois')).etat;
  return { e: equipe(e, n, o.metiers), id: e.maisons[0]!.id, o: { x, y } };
}
function equipe(e: EtatJeu, n: number, metiers: Record<string, number>[] = []): EtatJeu {
  const s = e.simulation!;
  const p = s.personnes[0]!;
  const plus = { bois: 400, paille: 400, pierre: 300, argile: 300, planches: 100, sable: 100, pain: 300, outils: 9, graines_plants: 60 };
  const contenu = Object.fromEntries([...new Set([...Object.keys(plus), ...Object.keys(s.stocks[0]!.contenu)])].map((k) => [k, ((s.stocks[0]!.contenu as Record<string, number>)[k] ?? 0) + ((plus as Record<string, number>)[k] ?? 0)]));
  const depart_ = Object.fromEntries([...new Set([...Object.keys(plus), ...Object.keys(s.bilan.depart)])].map((k) => [k, ((s.bilan.depart as Record<string, number>)[k] ?? 0) + ((plus as Record<string, number>)[k] ?? 0)]));
  return { ...e, simulation: { ...s, bilan: { ...s.bilan, depart: depart_ }, stocks: s.stocks.map((q, i) => (i ? q : { ...q, contenu })), personnes: Array.from({ length: n }, (_, i) => ({ ...p, x: p.x + i, metiers: { ...p.metiers, ...metiers[i] }, ...(i && { id: `o${i}`, nom: `Ouvrier ${i}`, statut: 'solde' as const, contrat: { salaire: 0, payeJusqua: 1e9, depuis: 0, abrite: 0 } }) })) } };
}
const auPoste = (e: EtatJeu): G[] => S.gens(e).filter((g) => g.poste && g.dessin.pose !== 'marcher' && g.dessin.pose !== 'porter');
/** Joue le chantier minute par minute, et montre chaque instant. */
function batir(e: EtatJeu, id: string, voir: (e: EtatJeu, etape: string) => void, max = 24 * 12): EtatJeu {
  for (let i = 0; i < max * 60; i++) {
    e = S.avancer(e, 1 / 60);
    const c = S.chantierDe(e, id);
    if (!c && i > 60) return e;
    if (c && i % 3 === 0) voir(e, c.etape);
  }
  return e;
}
const ETAPES = ['piquets', 'fondations', 'murs_bas', 'murs', 'charpente', 'toit_bas', 'toit', 'portes', 'fenetres', 'sols'];

describe('seul, il monte sur le toit', () => {
  it('il grimpe à l’échelle, travaille à l’endroit qui se pose, et redescend ; jamais de saut', { timeout: 60_000 }, () => {
    const { e: e0, id, o } = chantier(1);
    const la = { x0: o.x - 0.6, y0: o.y - 0.6, x1: o.x + 5.6, y1: o.y + 4.6 };
    const vus = new Map<string, { x: number; y: number }[]>();
    let avant: G | null = null;
    let grimpe = 0;
    let fautes = 0;
    batir(e0, id, () => undefined, 1);
    let e = e0;
    for (let i = 0; i < 24 * 60 * 12 && (S.chantierDe(e, id) || i < 60); i++) {
      e = S.avancer(e, 1 / 60);
      const g = S.gens(e)[0]!;
      const etape = S.chantierDe(e, id)?.etape;
      if (avant && Math.hypot(g.x - avant.x, g.y - avant.y) > 1.2) fautes++;
      if (g.perche) {
        expect(g.lieu).toBe('dehors');
        expect(g.hauteur!).toBeGreaterThanOrEqual(0);
        if (g.perche === 'toit') {
          expect(g.hauteur!).toBeGreaterThan(1.7);
          expect(g.x > la.x0 && g.x < la.x1 && g.y > la.y0 && g.y < la.y1).toBe(true);
          if (etape && g.poste?.role === 'toit' && g.dessin.pose !== 'marcher' && g.dessin.pose !== 'porter') vus.set(etape, [...(vus.get(etape) ?? []), { x: g.x, y: g.y }]);
        } else grimpe++;
      }
      avant = g;
    }
    expect(fautes).toBe(0);
    expect(S.chantierDe(e, id)).toBeNull();
    expect(e.simulation!.personnes[0]!.perche).toBeUndefined();
    expect(grimpe).toBeGreaterThan(20);
    for (const etape of ['charpente', 'toit_bas', 'toit']) {
      const l = vus.get(etape)!;
      // Il parcourt le toit : pas toujours au même endroit.
      expect(Math.max(...l.map((p) => p.x)) - Math.min(...l.map((p) => p.x)), etape).toBeGreaterThan(1.5);
    }
    verifierComptes(e);
  });
  it('entre deux minutes, là-haut, il glisse ; découpé ou relu, rien ne change', { timeout: 60_000 }, () => {
    const { e: e0, id } = chantier(2);
    let e = batir(e0, id, () => undefined, 1);
    while (!S.gens(e).some((g) => g.perche === 'echelle')) e = S.avancer(e, 1 / 60);
    const suite = S.avancer(e, 8);
    let petit = e;
    let avant = S.gens(petit);
    for (let i = 0; i < 8 * 60 * 5; i++) {
      petit = S.avancer(petit, 1 / 300);
      const ici = S.gens(petit);
      ici.forEach((g, k) => expect(Math.hypot(g.x - avant[k]!.x, g.y - avant[k]!.y)).toBeLessThan(0.75));
      avant = ici;
      if (i % 211 === 0) petit = relue(petit);
    }
    expect(petit.simulation).toEqual(suite.simulation);
  });
  it('envoyé ailleurs, il redescend d’abord par l’échelle', { timeout: 60_000 }, () => {
    const { e: e0, id, o } = chantier(1);
    let e = e0;
    for (let i = 0; i < 60 * 24 * 8 && S.gens(e)[0]!.perche !== 'toit'; i++) e = S.avancer(e, 1 / 60);
    void id;
    e = ok(S.allerA(e, { x: o.x - 8, y: o.y + 2 })).etat;
    const vues: (string | undefined)[] = [];
    let avant = S.gens(e)[0]!;
    let pres = Infinity;
    // Jusqu'à ce qu'il arrive : ensuite, il reprend son chantier.
    for (let i = 0; i < 60 && !e.simulation!.personnes[0]!.activite.halte; i++) {
      e = S.avancer(e, 1 / 60);
      const g = S.gens(e)[0]!;
      expect(Math.hypot(g.x - avant.x, g.y - avant.y)).toBeLessThan(1.2);
      pres = Math.hypot(g.x - o.x + 8, g.y - o.y - 2);
      if (vues.at(-1) !== g.perche) vues.push(g.perche);
      avant = g;
    }
    expect(vues.at(-1)).toBeUndefined();
    expect(vues).toContain('echelle');
    expect(e.simulation!.personnes[0]!.activite.halte).toBe(true);
    expect(pres).toBeLessThan(4);
  });
  it('l’échelle est là où le dessin la met', () => {
    const { e, id } = chantier(1);
    const s = S.avancer(e, 0.1).simulation!;
    const la = { ...e, simulation: { ...s, chantiers: s.chantiers.map((c) => ({ ...c, etape: 'toit' as const })) } };
    const { echelle } = S.appuisDuChantier(la, id)!;
    expect(Math.hypot(echelle!.pied.x - echelle!.tete.x, echelle!.pied.y - echelle!.tete.y)).toBeCloseTo(1.9, 1);
    expect(M.contoursMonde(e.maisons[0]!).some((c) => contient(c, echelle!.tete))).toBe(true);
    expect(M.contoursMonde(e.maisons[0]!).some((c) => contient(c, echelle!.pied))).toBe(false);
    expect(S.appuisDuChantier(e, id)).toBeNull();
  });
});

describe('à plusieurs, chacun son poste', () => {
  it.each([2, 3, 5])('%i personnes sur une maison : des rôles distincts à chaque étape, personne sur personne', { timeout: 120_000 }, (n) => {
    const { e: e0, id } = chantier(n);
    const ensemble = new Map<string, Set<string>>();
    const plus = new Map<string, number>();
    let proches = 0;
    let instants = 0;
    const fin = batir(e0, id, (e, etape) => {
      const l = auPoste(e);
      const roles = l.map((g) => g.poste!.role);
      if (l.length > 1) {
        instants++;
        // Deux à la porte ou deux scieurs, jamais au même endroit.
        for (const [i, a] of l.entries()) for (const b of l.slice(i + 1)) if (Math.hypot(a.x - b.x, a.y - b.y) < 0.55) proches++;
        const uniques = new Set(roles);
        if (uniques.size > (plus.get(etape) ?? 0)) plus.set(etape, uniques.size);
      }
      for (const r of roles) ensemble.set(etape, (ensemble.get(etape) ?? new Set()).add(r));
    });
    expect(S.chantierDe(fin, id)).toBeNull();
    expect(instants).toBeGreaterThan(100);
    expect(proches / instants).toBeLessThan(0.02);
    for (const etape of ETAPES.filter((x) => ensemble.has(x) && plus.has(x))) expect(plus.get(etape), etape).toBeGreaterThanOrEqual(Math.min(n, 2));
    expect([...plus.values()].some((k) => k >= Math.min(n, 3))).toBe(true);
    const toit = new Set([...ensemble.get('toit_bas')!, ...ensemble.get('toit')!]);
    expect(toit).toContain('toit');
    expect(toit).toContain('passeur');
    if (n > 2) expect([...toit].some((r) => r === 'matiere')).toBe(true);
    // Rien de gagné ni de perdu : les mêmes heures, et des comptes justes.
    verifierComptes(fin);
  });
  it('avec la caravane, l’un apporte les pièces pendant que l’autre monte', { timeout: 60_000 }, () => {
    const { e: e0, id } = chantier(2, { l: 4, h: 3, caravane: true });
    const roles = new Set<string>();
    const pres: number[] = [];
    const c = S.caravane(e0)!;
    batir(e0, id, (e) => { for (const g of S.gens(e)) if (g.poste) { roles.add(g.poste.role); if (g.poste.role === 'navette') pres.push(Math.hypot(g.x - c.x, g.y - c.y)); } });
    expect(roles).toContain('navette');
    expect(roles).not.toContain('scier');
    expect(Math.min(...pres)).toBeLessThan(4);
    expect(Math.max(...pres)).toBeGreaterThan(6);
  });
  it('le métier choisit le poste : le menuisier au chevalet', { timeout: 60_000 }, () => {
    const { e: e0, id } = chantier(3, { metiers: [{}, { macon: 1 }, { menuisier: 1 }] });
    const vus = new Set<string>();
    batir(e0, id, (e, etape) => { if (etape !== 'charpente' && etape !== 'murs') return; const l = S.gens(e); if (l.filter((g) => g.poste).length === 3) vus.add(l[2]!.poste!.role); });
    expect([...vus][0]).toBe('scier');
  });
  it('des murs de pierre se montent d’un échafaudage, avec un maçon et un tailleur de pierre', { timeout: 60_000 }, () => {
    const { e: e0, id } = chantier(3, { l: 6, h: 5, mur: 'pierre', metiers: [{ macon: 1 }, { macon: 1 }, { macon: 1 }] });
    const s = e0.simulation!;
    const riche = { ...e0, simulation: { ...s, stocks: s.stocks.map((q, i) => (i ? q : { ...q, contenu: { ...q.contenu, pierre: 900, chaux: 400, sable: 400, pierre_taillee: 400 } })) } };
    const vus = new Set<string>();
    batir(riche, id, (e) => { for (const g of S.gens(e)) if (g.perche) vus.add(g.perche); }, 24 * 9);
    expect(vus).toContain('echafaudage');
  });
});

describe('aux champs et au bois', () => {
  it('l’un bêche, l’autre passe derrière ; ils ne se marchent pas dessus', { timeout: 60_000 }, () => {
    const { e: e0, d } = avec(1);
    let e = equipe(ok(S.creerChamp(e0, rect(d.x + 8, d.y + 24, 10, 8), 'legumes')).etat, 2);
    const gestes = new Set<string>();
    let pres = 0;
    let n = 0;
    for (let i = 0; i < 60 * 40; i++) {
      e = S.avancer(e, 1 / 60);
      const l = S.gens(e).filter((g) => g.travail === 'becher' && g.poste);
      if (l.length < 2) continue;
      n++;
      gestes.add(l.map((g) => g.poste!.geste).sort().join('+'));
      if (Math.hypot(l[0]!.x - l[1]!.x, l[0]!.y - l[1]!.y) < 0.6) pres++;
    }
    expect(gestes).toContain('becher+rateler');
    expect(pres / n).toBeLessThan(0.05);
  });
});

/** Un potager posé et fini, sans maison ni champ, et tant de personnes. Lui n'a pas de cases : il se travaille du bord. */
function auPotager(n: number, o: { angle?: number; mur?: boolean } = {}): EtatJeu {
  const { e: e0, d } = avec(1);
  let e = ok(M.poserExterieur(e0, { type: 'potager', point: { x: d.x + 8.5, y: d.y + 12.5 } })).etat;
  if (o.angle) e = { ...e, exterieurs: e.exterieurs.map((x) => (x.type === 'potager' ? { ...x, angle: o.angle! } : x)) };
  if (o.mur) e = ok(tracerPiece(e, { x: d.x + 6, y: d.y + 14 }, { x: d.x + 11, y: d.y + 18 }, { mur: 'bois', toit: 'chaume', sol: 'terre_battue' })).etat;
  return equipe(pret(e), n);
}
const TRAVAUX_POTAGER = ['becher', 'semer', 'desherber', 'recolter'];

describe('au potager', () => {
  for (const n of [2, 3, 4, 5]) it(`à ${n}, il se bêche et se sème sans panne, chacun à sa place`, { timeout: 60_000 }, () => {
    let e = auPotager(n);
    const p = e.exterieurs.find((x) => x.type === 'potager')!;
    let [ensemble, serres, loin] = [0, 0, 0];
    const gestes = new Set<string>();
    for (let i = 0; i < 60 * 24 * 3; i++) {
      e = S.avancer(e, 1 / 60);
      const l = S.gens(e).filter((g) => TRAVAUX_POTAGER.includes(g.travail ?? '') && g.poste);
      for (const g of l) if (Math.hypot(g.x - p.x, g.y - p.y) > 3.5) loin++;
      if (l.length < 2) continue;
      ensemble++;
      for (const g of l) gestes.add(g.poste!.geste);
      if (l.some((a, j) => l.some((b, k) => k > j && Math.hypot(a.x - b.x, a.y - b.y) < 0.6))) serres++;
    }
    expect(ensemble).toBeGreaterThan(20);
    expect([...gestes]).toEqual(expect.arrayContaining(['becher', 'rateler', 'semer']));
    expect(serres / ensemble).toBeLessThan(0.05);
    expect(loin).toBe(0);
    expect(S.champs(e)[0]!.phase).toBe('pousse');
    verifierComptes(e);
  });

  it('tourné, contre un mur de maison : personne n’entre dans la maison pour le travailler', { timeout: 60_000 }, () => {
    let e = auPotager(4, { angle: 0.4, mur: true });
    let vus = 0;
    for (let i = 0; i < 60 * 24 * 2; i++) {
      e = S.avancer(e, 1 / 60);
      for (const g of S.gens(e)) if (g.travail && TRAVAUX_POTAGER.includes(g.travail) && g.poste) { vus++; expect(g.lieu).toBe('dehors'); }
    }
    expect(vus).toBeGreaterThan(20);
    expect(S.champs(e)[0]!.phase).toBe('pousse');
  });

  it('à deux, de la terre nue à la récolte', { timeout: 120_000 }, () => {
    let e = auPotager(2);
    const phases = new Set<string>();
    for (let i = 0; i < 24 * 60 && !e.simulation!.bilan.recolte.legumes; i++) {
      e = S.avancer(e, 1);
      phases.add(S.champs(e)[0]!.phase);
    }
    expect([...phases]).toEqual(expect.arrayContaining(['bechee', 'pousse', 'mure']));
    expect(e.simulation!.bilan.recolte.legumes).toBeGreaterThan(0);
    verifierComptes(e);
  });

  it('sans cases, il tient quand même sa place : ni caravane, ni marchand, ni puits dessus', () => {
    const p = S.avancer(auPotager(1), 1 / 60).simulation!.parcelles[0]!;
    const carre = (x: number, y: number) => ({ x0: x - 1, y0: y - 1, x1: x + 1, y1: y + 1 });
    expect(p.cases).toEqual([]);
    expect(champDans(p, carre(p.x + 2, p.y))).toBe(true);
    expect(champDans(p, carre(p.x + 4, p.y))).toBe(false);
  });

  it('une partie enregistrée au moment de la panne se rouvre et continue', () => {
    // L'instant d'avant la panne : l'un travaille au potager, l'autre y va. C'est ce que gardait l'enregistrement.
    let e = auPotager(2);
    const [a, b] = e.simulation!.personnes as [S.Personne, S.Personne];
    e = S.avancer(e, 1 / 60);
    const cle = `p:${S.champs(e)[0]!.id}`;
    const p = e.exterieurs.find((x) => x.type === 'potager')!;
    const la = (q: S.Personne, dx: number, etape: 'faire' | 'aller', role: string): S.Personne => ({ ...q, x: p.x + dx, y: p.y, chemin: [], activite: { genre: 'travailler', etape, cle }, poste: { cle: `${cle}/becher`, role } });
    for (const etape of ['aller', 'faire'] as const) {
      let r = relue({ ...e, simulation: { ...e.simulation!, personnes: [la(a, 1, 'faire', '0'), la(b, -1, etape, '1')] } });
      expect(r.simulation!.parcelles[0]!.cases).toEqual([]);
      expect(S.gens(r)).toHaveLength(2);
      r = S.avancer(r, 48);
      expect(S.champs(r)[0]!.phase).toBe('pousse');
    }
  });
});

it('les poses du chantier sont celles que le dessin connaît', () => {
  for (const pose of ['grimper_echelle', 'monter_piece', 'couvrir_toit', 'clouer_charpente', 'tailler_pierre', 'gacher_torchis', 'maconner'] as const) expect(Object.hasOwn(POSES, pose), pose).toBe(true);
  const { e: e0, id } = chantier(3);
  const poses = new Map<string, Set<unknown>>();
  batir(e0, id, (e) => { for (const g of S.gens(e)) poses.set(g.dessin.pose!, (poses.get(g.dessin.pose!) ?? new Set()).add(g.dessin.objetPorte)); });
  for (const pose of ['grimper_echelle', 'monter_piece', 'couvrir_toit', 'clouer_charpente', 'scier', 'becher']) expect([...poses.keys()], pose).toContain(pose);
  expect([...poses.get('monter_piece')!].sort()).toEqual(['chevron', 'gerbe']);
}, 60_000);
