import { describe, expect, it } from 'vitest';
import type { EtatJeu } from '../../src/jeu/contrat';
import * as M from '../../src/modele';
import { peindreChemin } from '../../src/modele/dallage';
import * as S from '../../src/simulation';
import { OUVRAGES } from '../../src/simulation/donnees/chantiers';
import { coutEn, grilleDe, voieLibre } from '../../src/simulation/grille';
import { lireLigne } from '../../src/jeu/interface/construire/ligne';
import { telephone } from '../interface/outils';
import { avec, brancher, ok, refus } from './joueur';
import { verifierComptes, verifierPas } from './verifier';

brancher();
type Pt = { x: number; y: number };
/** Donne des matériaux, en le notant. */
const riche = (e: EtatJeu, c: Record<string, number>): EtatJeu => {
  const s = e.simulation!;
  const somme = (a: object, b: object): Record<string, number> => Object.entries(b).reduce((r, [k, q]) => ({ ...r, [k]: (r[k] ?? 0) + q }), { ...a } as Record<string, number>);
  return { ...e, simulation: { ...s, stocks: [{ ...s.stocks[0]!, contenu: somme(s.stocks[0]!.contenu, c) }, ...s.stocks.slice(1)], bilan: { ...s.bilan, depart: somme(s.bilan.depart, c) } } };
};
const TOUT = { bois: 400, pierre: 400, planches: 200, clous: 100, graines_plants: 100, pain: 80, osier: 60, paille: 120, argile: 60 };
const depart = (): { e: EtatJeu; p: Pt } => {
  const { e, d } = avec();
  return { e: riche(ok(S.activerOuvrages(e)).etat, TOUT), p: { x: d.x + 22, y: d.y + 14 } };
};
const jusqua = (e: EtatJeu, fini: (e: EtatJeu) => boolean, max = 30): EtatJeu => {
  e = S.avancer(e, 0.5); // le temps d'ouvrir les chantiers
  for (let i = 0; i < max * 8 && !fini(e); i++) e = S.avancer(e, 3);
  return e;
};
const sansChantier = (e: EtatJeu): boolean => !e.simulation!.chantiers.length;
const tracer = (e: EtatJeu, pts: Pt[], o: M.OptionsMur = {}): EtatJeu => pts.slice(1).reduce((r, q, i) => ok(M.poserMur(r, pts[i]!, q, o)).etat, e);
const carre = ({ x, y }: Pt, l: number, h = l): Pt[] => [{ x, y }, { x: x + l, y }, { x: x + l, y: y + h }, { x, y: y + h }, { x, y }];
const cloture = (e: EtatJeu, type: string, pts: Pt[], ferme = false): EtatJeu => ok(M.creerTraceObjet(e, { type, points: pts, ferme })).etat;
const relue = (e: EtatJeu): EtatJeu => JSON.parse(JSON.stringify(ok(M.deserialiser(M.serialiser(e)) as { ok: true; etat: EtatJeu }).etat)) as EtatJeu;
const quantite = (e: EtatJeu, r: 'bois'): number => S.quantiteDe(e, r) + (e.simulation!.personnes[0]!.porte[r] ?? 0);

describe('le réglage', () => {
  it('sans lui, rien ne change : tracer est immédiat et gratuit', () => {
    const { e: e0, d } = avec();
    let e = cloture(tracer(e0, [{ x: d.x + 20, y: d.y + 10 }, { x: d.x + 26, y: d.y + 10 }]), 'palissade', [{ x: d.x + 20, y: d.y + 16 }, { x: d.x + 26, y: d.y + 16 }]);
    e = S.avancer(e, 1);
    expect(e.simulation!.ouvrages).toBeUndefined();
    expect(e.simulation!.chantiers).toEqual([]);
    expect(voieLibre(grilleDe(e), { x: d.x + 23, y: d.y + 9 }, { x: d.x + 23, y: d.y + 11 })).toBe(false);
    expect(S.troncons(e, e.traces[0]!.id)).toBeNull();
    expect(S.solsDehors(e)).toBeNull();
    expect(S.devisAuMetre(e, { genre: 'trace', type: 'palissade' }, 10).materiaux).toEqual([]);
  });
  it('ce qui est déjà tracé est tenu pour bâti, et ne rend rien une fois effacé', () => {
    const { e: e0, d } = avec();
    let e = cloture(tracer(e0, carre({ x: d.x + 20, y: d.y + 10 }, 5), { genre: 'muret' }), 'palissade', [{ x: d.x + 20, y: d.y + 20 }, { x: d.x + 26, y: d.y + 20 }]);
    e = ok(peindreChemin(e, { x: d.x + 20, y: d.y + 23 }, { x: d.x + 28, y: d.y + 23 }, 2, 'gravier')).etat;
    e = S.avancer(ok(S.activerOuvrages(e)).etat, 1);
    expect(ok(S.activerOuvrages(e)).etat).toBe(e);
    expect(e.simulation!.chantiers).toEqual([]);
    expect(S.troncons(e, e.traces[0]!.id)).toBeNull();
    expect(S.solsDehors(e)).toBeNull();
    expect(voieLibre(grilleDe(e), { x: d.x + 22, y: d.y + 19 }, { x: d.x + 22, y: d.y + 21 })).toBe(false);
    const bois = quantite(e, 'bois');
    e = S.avancer(ok(M.supprimerTrace(e, e.traces[0]!.id)).etat, 24);
    expect(e.simulation!.ouvrages!.bouts.some((b) => b.cle === 'trace/palissade')).toBe(false);
    expect(quantite(e, 'bois')).toBeLessThanOrEqual(bois);
    expect(e.simulation!.bilan.rendu).toEqual({});
  });
  it('refusé tant que le jeu entier ne tourne pas', () => {
    const { e } = avec();
    refus(S.activerOuvrages({ ...e, simulation: { ...e.simulation!, seulement: 'recolte' } }));
  });
});

describe('au mètre', () => {
  it('un mur libre se monte mètre par mètre, et n’arrête que là où il est', () => {
    const { e: e0, p } = depart();
    let e = tracer(e0, [p, { x: p.x + 8, y: p.y }], { mur: 'bois' });
    const id = e.enceintes![0]!.id;
    const travers = (s: EtatJeu, x: number): boolean => voieLibre(grilleDe(s), { x: p.x + x, y: p.y - 1 }, { x: p.x + x, y: p.y + 1 });
    e = S.avancer(e, 1);
    const [c] = S.chantiers(e);
    expect(c).toMatchObject({ id: `${id}/murs`, genre: 'mur', ouvrage: { fait: 0, total: 8, unite: 'm' } });
    expect(S.ouvragesDe(e, id)).toEqual([c!.id]);
    expect(travers(e, 4)).toBe(true);
    const parts: number[] = [];
    let milieu = false;
    for (let i = 0; i < 400 && !sansChantier(e); i++) {
      const avant = e;
      e = S.avancer(e, 1);
      if (i % 9 === 0) for (let k = 0, q = avant; k < 60; k++) { const r = S.avancer(q, 1 / 60); verifierPas(q, r); q = r; }
      const t = S.troncons(e, id);
      const v = S.chantiers(e)[0];
      if (!t || !v) continue;
      parts.push(v.avancement);
      const faits = t.filter((x) => x.etat === 'fait').reduce((s, x) => s + Math.hypot(x.b.x - x.a.x, x.b.y - x.a.y), 0);
      expect(faits).toBeCloseTo(v.ouvrage!.fait, 4);
      for (const x of t) { const au = (x.a.x + x.b.x) / 2 - p.x; expect(travers(e, au)).toBe(x.etat !== 'fait'); }
      if (faits > 2 && faits < 6) milieu = true;
    }
    expect(milieu).toBe(true);
    expect(parts).toEqual([...parts].sort((a, b) => a - b));
    expect(S.troncons(e, id)).toBeNull();
    expect(e.simulation!.ouvrages!.bouts).toHaveLength(1);
    verifierComptes(e);
    expect(e.simulation!.bilan.utilise.bois).toBeCloseTo(S.devisAuMetre(e, { genre: 'mur_libre', type: 'bois' }, 8).materiaux.find((x) => x.ressource === 'bois')!.voulu, 4);
  }, 60_000);

  it('une palissade à portail : à moitié, elle ne ferme pas ; finie, on n’entre que par le portail', () => {
    const { e: e0, p } = depart();
    let e = cloture(e0, 'palissade', carre(p, 6).slice(0, 4), true);
    e = ok(M.poserPortail(e, { traceId: e.traces[0]!.id, ou: { x: p.x + 3, y: p.y } })).etat;
    e = S.avancer(e, 2);
    const dedans = { x: p.x + 3, y: p.y + 3 };
    e = jusqua(e, sansChantier);
    expect(sansChantier(e)).toBe(true);
    expect(S.troncons(e, e.traces[0]!.id)).toBeNull();
    const g = grilleDe(e);
    expect(voieLibre(g, dedans, { x: p.x + 8, y: p.y + 3 })).toBe(false);
    e = S.avancer(e, 34 - e.horloge.heure); // au matin
    const j = ok(S.allerA(e, dedans) as { ok: true; etat: EtatJeu }).etat;
    const la = S.avancer(j, 0.7).simulation!.personnes[0]!;
    expect(Math.hypot(la.x - dedans.x, la.y - dedans.y)).toBeLessThan(1);
    verifierComptes(e);
  }, 60_000);

  it('il ne s’enferme pas : sans portail, il pose le dernier pieu du dehors', () => {
    const { e: e0, p } = depart();
    let e = cloture(e0, 'palissade', carre({ x: p.x - 1, y: p.y - 1 }, 5).slice(0, 4), true);
    const s = e.simulation!;
    e = { ...e, simulation: { ...s, personnes: [{ ...s.personnes[0]!, x: p.x + 1.5, y: p.y + 1.5 }], stocks: [{ ...s.stocks[0]!, x: p.x + 2.5, y: p.y + 2.5 }] } };
    e = jusqua(e, sansChantier);
    expect(sansChantier(e)).toBe(true);
    const j = e.simulation!.personnes[0]!;
    expect(j.x > p.x - 1 && j.x < p.x + 4 && j.y > p.y - 1 && j.y < p.y + 4).toBe(false);
  }, 60_000);

  it('une haie se plante, puis pousse : elle n’arrête personne avant dix jours', () => {
    const { e: e0, p } = depart();
    let e = jusqua(cloture(e0, 'haie', [p, { x: p.x + 4, y: p.y }]), (x) => sansChantier(x) && x.simulation!.ouvrages!.bouts.length > 0);
    const id = e.traces[0]!.id;
    const passe = (s: EtatJeu): boolean => voieLibre(grilleDe(s), { x: p.x + 2, y: p.y - 1 }, { x: p.x + 2, y: p.y + 1 });
    expect(passe(e)).toBe(true);
    expect(S.troncons(e, id)!.every((t) => t.etat === 'pousse')).toBe(true);
    const f = ok(M.supprimerTrace(S.avancer(e, 24 * 11), id));
    e = S.avancer(e, 24 * 11);
    expect(passe(e)).toBe(false);
    expect(S.troncons(e, id)).toBeNull();
    expect(e.simulation!.ouvrages!.bouts).toHaveLength(1);
    expect(S.avancer(f.etat, 24).simulation!.bilan.rendu).toEqual({});
  }, 60_000);

  it('un chemin en chantier ne compte pas encore pour la marche', () => {
    const { e: e0, p } = depart();
    let e = ok(peindreChemin(e0, p, { x: p.x + 8, y: p.y }, 2, 'gravier')).etat;
    e = S.avancer(e, 1);
    const cout = (s: EtatJeu, x: number): number => coutEn(grilleDe(s), { x: p.x + x, y: p.y + 0.3 });
    const herbe = [1, 3, 5, 7].map((x) => coutEn(grilleDe(e0), { x: p.x + x, y: p.y + 0.3 }));
    expect([1, 3, 5, 7].map((x) => cout(e, x))).toEqual(herbe);
    const [c] = S.chantiers(e);
    expect(c!.ouvrage).toMatchObject({ unite: 'm²', fait: 0 });
    expect(S.ouvragesDe(e, p)).toEqual([c!.id]);
    let partiel = false;
    e = jusqua(e, (s) => {
      const v = S.solsDehors(s);
      if (v?.poses.length && v.traces.length) partiel = true;
      return sansChantier(s);
    });
    expect(partiel).toBe(true);
    expect(S.solsDehors(e)).toBeNull();
    expect([1, 3, 5, 7].every((x, i) => cout(e, x) < herbe[i]!)).toBe(true);
    verifierComptes(e);
  }, 60_000);

  it('peindre un autre sol par-dessus : l’ancien reste jusqu’au nouveau, puis rend la moitié', () => {
    const { e: e0, p } = depart();
    let e = jusqua(ok(peindreChemin(e0, p, { x: p.x + 4, y: p.y }, 1, 'gravier')).etat, (s) => sansChantier(s) && !!s.simulation!.ouvrages!.sols.length);
    const n = M.nombreCases(e.simulation!.ouvrages!.sols[0]!.cases);
    e = ok(peindreChemin(e, p, { x: p.x + 4, y: p.y }, 1, 'terre_battue')).etat;
    e = S.avancer(e, 0.5);
    expect(e.simulation!.ouvrages!.sols.find((s) => s.id === 'gravier')).toBeDefined();
    e = jusqua(e, sansChantier);
    expect(e.simulation!.ouvrages!.sols.map((s) => s.id)).toEqual(['terre_battue']);
    expect(e.simulation!.bilan.rendu.pierre).toBeCloseTo((n * 0.25) / 2, 4);
    verifierComptes(e);
  }, 60_000);

  it('deux chemins qui se rejoignent font un seul chantier, avec ce qui y était apporté', () => {
    const { e: e0, p } = depart();
    let e = ok(peindreChemin(e0, p, { x: p.x + 2, y: p.y }, 1, 'gravier')).etat;
    e = ok(peindreChemin(e, { x: p.x + 7, y: p.y }, { x: p.x + 9, y: p.y }, 1, 'gravier')).etat;
    e = S.avancer(e, 0.05);
    expect(e.simulation!.chantiers).toHaveLength(2);
    e = ok(peindreChemin(e, p, { x: p.x + 9, y: p.y }, 1, 'gravier')).etat;
    e = S.avancer(e, 0.05);
    expect(e.simulation!.chantiers).toHaveLength(1);
    verifierComptes(e);
  });
});

describe('un pont', () => {
  it('ne se traverse qu’une fois fini, et se bâtit depuis la rive', () => {
    const { e: e0, d } = avec(4);
    let e = riche(ok(S.activerOuvrages(e0)).etat, TOUT);
    const c = M.carteDe(e)!;
    // Une rivière étroite, d'ouest en est, la plus proche.
    let ici: { a: Pt; b: Pt } | null = null;
    for (let r = 5; r < 160 && !ici; r++) for (let y = Math.max(8, d.y - r); y <= d.y + r && !ici; y++) for (const x of [d.x - r, d.x + r]) {
      if (x < 8 || y >= c.cote - 8 || x >= c.cote - 20) continue;
      const eau = (u: number, v = y): boolean => c.eaux[v * c.cote + u] !== 0;
      let l = 0;
      while (l < 9 && eau(x + 1 + l)) l++;
      if (!eau(x) && l > 2 && l < 9 && [0, 1, 2, 3].every((k) => M.constructible(c, x - k, y) && M.constructible(c, x + 1 + l + k, y)) && [y - 1, y + 1].every((v) => !eau(x - 1, v) && !eau(x + l + 2, v))) { ici = { a: { x: x - 1.5, y: y + 0.5 }, b: { x: x + l + 3, y: y + 0.5 } }; break; }
    }
    expect(ici).not.toBeNull();
    const { a, b } = ici!;
    // Ses deux rives sont à lui ; l'eau n'est à personne.
    const terre = (y: number): number[] => {
      const l: number[] = [];
      for (let x = Math.floor(a.x) - 4; x < b.x + 4; x++) if (!c.eaux[y * c.cote + x]) { if (l.at(-1) === x) l[l.length - 1] = x + 1; else l.push(x, x + 1); }
      return l;
    };
    const lignes = e.carte!.possede.lignes.map((l, y) => (Math.abs(y - Math.floor(a.y)) < 4 ? terre(y) : l));
    e = { ...e, carte: { ...e.carte!, possede: { ...e.carte!.possede, lignes } } };
    const s = e.simulation!;
    e = { ...e, simulation: { ...s, personnes: [{ ...s.personnes[0]!, x: a.x - 1, y: a.y }], stocks: [{ ...s.stocks[0]!, x: a.x - 2, y: a.y }] } };
    // Le prix annoncé par « Pont » est ce qui sera pris, le sol de ses deux bouts compris.
    const t = telephone(e);
    t.s.prendrePont('bois');
    for (const p of [a, b]) t.s.pont!.toucher(p);
    const dit = Object.fromEntries(lireLigne(t.s)!.morceaux.flatMap((x) => (x.ressource ? [[x.ressource, Number(x.texte.replace(/\s/g, ''))]] : [])));
    t.s.batirIci();
    const tout = (x: EtatJeu, r: string): number => [...x.simulation!.stocks.map((q) => q.contenu), ...x.simulation!.personnes.map((q) => q.porte)].reduce((n, c) => n + ((c as Record<string, number>)[r] ?? 0), 0);
    const fini = jusqua(t.s.partie.etat, sansChantier, 60);
    expect(sansChantier(fini)).toBe(true);
    for (const r of ['bois', 'planches', 'clous']) expect(dit[r], r).toBe(Math.ceil(tout(e, r) - tout(fini, r) - 1e-6));
    const trace = ok(peindreChemin(e, a, b, 1.5, 'terre_battue'));
    expect(trace.avis).toMatch(/pont passera/);
    e = trace.etat;
    expect(e.ponts).toHaveLength(1);
    const milieu = { x: (e.ponts![0]!.a.x + e.ponts![0]!.b.x) / 2, y: a.y };
    e = S.avancer(e, 1);
    expect(coutEn(grilleDe(e), milieu)).toBe(0);
    let moitie = false;
    e = jusqua(e, (x) => {
      const t = S.troncons(x, e.ponts![0]!.id);
      if (t?.some((q) => q.etat === 'fait')) { moitie = true; expect(coutEn(grilleDe(x), milieu)).toBe(0); }
      return !x.simulation!.chantiers.some((k) => k.genre === 'pont');
    });
    expect(moitie).toBe(true);
    expect(S.troncons(e, e.ponts![0]!.id)).toBeNull();
    expect(coutEn(grilleDe(e), milieu)).toBeGreaterThan(0);
    verifierComptes(e);
  }, 60_000);
});

describe('changer d’avis', () => {
  it('temps arrêté, tracer puis effacer ne coûte rien', () => {
    const { e, p } = depart();
    const f = cloture(tracer(e, carre(p, 6), { genre: 'muret' }), 'palissade', [{ x: p.x, y: p.y + 9 }, { x: p.x + 6, y: p.y + 9 }]);
    const g = ok(S.prioriser(f, e.simulation!.chantiers[0]?.id ?? f.traces[0]!.id, 3)).etat; // un ordre donné pendant la pause ouvre les chantiers
    expect(g.simulation!.chantiers.length).toBeGreaterThan(0);
    const h = { ...e, simulation: g.simulation! };
    const fin = S.avancer(h, 24);
    expect(fin.simulation!.chantiers).toEqual([]);
    expect(fin.simulation!.bilan.utilise).toEqual({});
    verifierComptes(fin);
  });
  it('effacer ce qui est bâti rend la moitié après quelques heures ; le remettre avant ne coûte rien', () => {
    const { e: e0, p } = depart();
    const e = jusqua(cloture(e0, 'cloture_piquets', [p, { x: p.x + 6, y: p.y }]), (s) => sansChantier(s) && !!s.simulation!.ouvrages!.bouts.length);
    const sans = ok(M.supprimerTrace(e, e.traces[0]!.id)).etat;
    const tard = S.avancer(sans, 3);
    expect(S.bientotDemolis(tard)).toHaveLength(1);
    const remis = S.avancer({ ...tard, traces: e.traces }, 12);
    expect(remis.simulation!.chantiers).toEqual([]);
    expect(S.bientotDemolis(remis)).toEqual([]);
    expect(remis.simulation!.bilan.rendu).toEqual({});
    const parti = S.avancer(sans, 12);
    expect(parti.simulation!.ouvrages!.bouts).toEqual([]);
    expect(parti.simulation!.bilan.rendu.bois).toBeCloseTo((6 * 1.5 * OUVRAGES.matiere['trace/cloture_piquets']!) / 2, 4);
    verifierComptes(parti);
  }, 60_000);
  it('prolonger un mur ne refait que le bout neuf ; changer sa matière le remplace peu à peu', () => {
    const { e: e0, p } = depart();
    let e = jusqua(tracer(e0, [p, { x: p.x + 4, y: p.y }], { mur: 'bois' }), (s) => sansChantier(s) && !!s.simulation!.ouvrages!.bouts.length);
    const long = S.avancer(tracer(e, [{ x: p.x + 4, y: p.y }, { x: p.x + 6, y: p.y }], { mur: 'bois' }), 0.05);
    expect(S.chantiers(long)[0]!.ouvrage).toMatchObject({ fait: 4, total: 6 });
    const h = e.enceintes![0]!;
    e = ok(M.changerMateriauMur(e, h.id, 'torchis')).etat;
    e = S.avancer(e, 10);
    expect(voieLibre(grilleDe(e), { x: p.x + 2, y: p.y - 1 }, { x: p.x + 2, y: p.y + 1 })).toBe(false);
    e = jusqua(e, sansChantier);
    expect(S.chantiers(e)).toEqual([]);
    expect(e.simulation!.ouvrages!.bouts.map((b) => b.cle)).toEqual(['mur/plein/torchis']);
    expect(e.simulation!.bilan.rendu.bois).toBeGreaterThan(1);
    verifierComptes(e);
  }, 60_000);
});

describe('un enclos devient une maison, et l’inverse', () => {
  it('fermer trois murs bâtis : la maison ne demande que le quatrième', () => {
    const { e: e0, p } = depart();
    const c = carre(p, 3);
    let e = jusqua(tracer(e0, c.slice(0, 4), { mur: 'bois' }), (s) => sansChantier(s) && !!s.simulation!.ouvrages!.bouts.length);
    const id = e.enceintes![0]!.id;
    const paye = e.simulation!.bilan.utilise.bois!;
    e = S.avancer(tracer(e, c.slice(3), { mur: 'bois' }), 0.05);
    expect(e.maisons.map((h) => h.id)).toEqual([id]);
    expect(e.simulation!.ouvrages!.bouts).toEqual([]);
    const b = e.simulation!.batis!.find((x) => x.id === id)!;
    expect(b.postes['murs/mur/bois']).toBeCloseTo(9, 3);
    // Un mur ôté : l'enclos retrouve ses murs, sans rien payer.
    const h = e.maisons[0]!;
    const dernier = h.murs!.find((m) => { const [a, z] = [m.a, m.b].map((q) => h.coins!.find((k) => k.id === q)!); return Math.abs(a!.x - z!.x) < 0.01 && Math.min(a!.x, z!.x) === Math.min(...h.coins!.map((k) => k.x)); })!;
    const f = S.avancer(ok(M.supprimerMur(e, h.id, dernier.id)).etat, 12);
    expect(f.enceintes!.map((x) => x.id)).toEqual([id]);
    // (La maison ouverte, elle, attend qu'on la referme.)
    expect(S.chantiers(f)).toEqual([]);
    expect(f.simulation!.ouvrages!.bouts.reduce((s, x) => s + Math.hypot(x.a.x - x.b.x, x.a.y - x.b.y), 0)).toBeCloseTo(9, 3);
    expect(f.simulation!.bilan.utilise.bois).toBeCloseTo(paye, 5);
    expect(f.simulation!.bilan.rendu).toEqual({});
  }, 60_000);
  it('repeindre une pièce finie demande du travail et des matériaux', () => {
    const { e: e0, p } = depart();
    let e = tracer(e0, carre(p, 3), { mur: 'bois' });
    e = ok(M.poserOuvertureAuPoint(e, 'porte', { x: p.x + 1.5, y: p.y + 3 }, 1)).etat;
    e = jusqua(e, sansChantier, 40);
    expect(sansChantier(e)).toBe(true);
    const h = e.maisons[0]!;
    e = S.avancer(ok(M.changerSol(e, h.id, h.pieces[0]!.id, 'gravier')).etat, 0.05);
    expect(S.chantierDe(e, h.id)).toMatchObject({ etape: 'sols', transforme: true });
  }, 90_000);
});

describe('le reste', () => {
  it('le temps se découpe et la partie se relit sans rien changer', () => {
    const { e: e0, p } = depart();
    let e = cloture(tracer(e0, [p, { x: p.x + 5, y: p.y }], { genre: 'muret', mur: 'pierre' }), 'haie', [{ x: p.x, y: p.y + 4 }, { x: p.x + 5, y: p.y + 4 }]);
    e = ok(peindreChemin(e, { x: p.x, y: p.y + 7 }, { x: p.x + 6, y: p.y + 7 }, 1.5, 'gravier')).etat;
    const grand = S.avancer(e, 40);
    let petit = e;
    for (let i = 0; i < 80; i++) petit = S.avancer(i % 20 === 7 ? relue(petit) : petit, 0.5);
    expect(petit.simulation).toEqual(grand.simulation);
    expect(relue(grand).simulation).toEqual(grand.simulation);
  }, 60_000);
  it('devis et conseil avant de tracer', () => {
    const { e } = depart();
    const d = S.devisAuMetre(e, { genre: 'muret', type: 'pierre' }, 12);
    expect(d.heures).toBeGreaterThan(0);
    expect(d.materiaux.find((m) => m.ressource === 'pierre')!.voulu).toBeGreaterThan(5);
    expect(S.faisable(e, { genre: 'trace', type: 'palissade' }).possible).toBe(true);
    expect(S.faisable(e, { genre: 'trace', type: 'grille_fer' }).possible).toBe(false);
    expect(S.devisAuMetre(e, { genre: 'pont', type: 'terre_battue', largeur: 2 }, 5).materiaux.map((m) => m.ressource)).toEqual(expect.arrayContaining(['bois', 'planches']));
  });
});

describe('au hasard', () => {
  it.each([1, 2, 3, 4, 5, 6, 7, 8])('tracer, effacer, défaire : les comptes tombent juste, et tout découpage du temps donne pareil (%i)', (graine) => {
    let n = graine * 7919;
    const de = (k: number): number => { n = (n * 48271) % 2147483647; return n % k; };
    const { e: e0, p } = depart();
    let e = e0;
    let avant = e;
    const essayer = (r: { ok: boolean; etat?: EtatJeu }): void => { if (r.ok) { avant = e; e = r.etat!; } };
    const pt = (): Pt => ({ x: p.x - 6 + de(28) / 2, y: p.y - 6 + de(28) / 2 });
    const types = ['palissade', 'haie', 'cloture_piquets', 'cloture_tressee', 'bordure_fleurs'];
    for (let i = 0; i < 40; i++) {
      const [a, b] = [pt(), pt()];
      const bati = [...e.maisons, ...(e.enceintes ?? [])];
      switch (de(9)) {
        case 0: case 1: essayer(M.poserMur(e, a, { x: b.x, y: a.y }, { mur: 'bois', ...(de(3) === 0 && { genre: 'muret' as const }) })); break;
        case 2: case 3: essayer(M.creerTraceObjet(e, { type: types[de(5)]!, points: [a, { x: b.x, y: a.y }, b], ferme: de(3) === 0 })); break;
        case 4: essayer(peindreChemin(e, a, b, 1 + de(2), ['gravier', 'terre_battue'][de(2)]!)); break;
        case 5: if (e.traces.length) essayer(M.supprimerTrace(e, e.traces[de(e.traces.length)]!.id)); break;
        case 6: { const h = bati[de(bati.length || 1)]; if (h?.murs) essayer(M.supprimerMur(e, h.id, h.murs[de(h.murs.length)]!.id)); break; }
        case 7: essayer(M.gommerSol(e, M.casesPinceauSol(e, [a, b], 2))); break;
        // « Annuler » : le plan d'avant, avec les gens de maintenant.
        default: e = { ...avant, simulation: e.simulation!, horloge: e.horloge };
      }
      const h = 1 + de(14);
      const suite = S.avancer(e, h);
      if (i % 5 === 0) {
        let petit = relue(e);
        for (let k = 0; k < h * 2; k++) petit = S.avancer(petit, 0.5);
        expect(petit.simulation, `pas ${i}`).toEqual(suite.simulation);
      }
      e = suite;
      verifierComptes(e, `graine ${graine}, pas ${i}`);
      for (const c of S.chantiers(e)) { expect(c.avancement).toBeGreaterThanOrEqual(0); expect(c.avancement).toBeLessThanOrEqual(1 + 1e-9); }
    }
    expect(Object.keys(e.simulation!.bilan.utilise).length).toBeGreaterThan(0);
  }, 120_000);
});
