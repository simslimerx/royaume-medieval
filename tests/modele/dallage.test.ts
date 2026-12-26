import { describe, expect, it } from 'vitest';
import { devisMaison } from '../../src/economie';
import { COTE_DALLE, type EtatJeu } from '../../src/jeu/contrat';
import * as M from '../../src/modele';
import { contientCase, nombreCases } from '../../src/modele/masque';
import { surfaceSol } from '../../src/modele/sols-dedans';
import { creerAlea } from '../../src/rendu/alea';
import { brancher } from './fausse-carte';
import { geler, ok, p, refus } from './outils';

const vide = (): EtatJeu => geler(M.etatInitial());
/** Cases d'un rectangle, en mètres. */
const zone = (x0: number, y0: number, x1: number, y1: number): M.Case[] => {
  const res: M.Case[] = [];
  for (let y = y0 * 2; y < y1 * 2; y++) for (let x = x0 * 2; x < x1 * 2; x++) res.push({ x, y });
  return res;
};
const peindre = (e: EtatJeu, sol: string, ...z: [number, number, number, number]): EtatJeu => geler(ok(M.peindreSol(e, zone(...z), sol)).etat);
const surface = (e: EtatJeu, sol: string): number => (e.dallages ?? []).filter((d) => d.sol === sol).reduce((s, d) => s + nombreCases(d.cases) / 4, 0);
const partout = (e: EtatJeu, sol: string): number => surface(e, sol) + e.maisons.reduce((t, m) => t + surfaceSol(m, sol), 0);
const chaine = (e: EtatJeu, outil: M.OutilChaine, pts: readonly [number, number][]): EtatJeu =>
  pts.reduce((r, [x, y]) => { const s = M.avancerChaine(r.etat, r.chaine, p(x, y)); if (!s.ok) throw new Error(s.raison); return s; }, { etat: e, chaine: M.nouvelleChaine(outil) }).etat;
const carre = (x0: number, y0: number, x1: number, y1: number): [number, number][] => [[x0, y0], [x1, y0], [x1, y1], [x0, y1], [x0, y0]];
const MUR: M.OutilChaine = { genre: 'mur', options: { sol: 'bois' } };
const MURET: M.OutilChaine = { genre: 'mur', options: { genre: 'muret' } };

function verifier(e: EtatJeu, contexte = ''): void {
  const { dallages } = e;
  if (dallages) expect(dallages.length, contexte).toBeGreaterThan(0);
  expect(new Set(dallages?.map((d) => d.sol)).size, contexte).toBe(dallages?.length ?? 0);
  const vues = new Set<string>();
  for (const d of dallages ?? []) {
    expect([d.cases.largeur, d.cases.hauteur], contexte).toEqual([e.terrain.largeur * 2, e.terrain.hauteur * 2]);
    expect(nombreCases(d.cases), contexte).toBeGreaterThan(0);
    d.cases.lignes.forEach((l, y) => { for (let i = 0; i < l.length; i += 2) for (let x = l[i]!; x < l[i + 1]!; x++) {
      expect(vues.has(`${x},${y}`), `deux sols en ${x}, ${y} ${contexte}`).toBe(false);
      vues.add(`${x},${y}`);
      if (e.carte) expect(contientCase(e.carte.possede, x >> 1, y >> 1), contexte).toBe(true);
    } });
  }
  const ids = M.tousLesIds(e);
  expect(new Set(ids).size, contexte).toBe(ids.length);
  expect(M.deserialiser(M.serialiser(e)), contexte).toEqual({ ok: true, etat: e, reparations: [] });
}

describe('peindre et gommer', () => {
  it('une terrasse, un autre sol par-dessus, puis la gomme', () => {
    let e = peindre(vide(), 'pierre', 2, 2, 8, 6);
    expect(surface(e, 'pierre')).toBe(24);
    expect([M.solPeintEn(e, p(2.1, 2.1)), M.solPeintEn(e, p(7.9, 5.9)), M.solPeintEn(e, p(8.1, 4))]).toEqual(['pierre', 'pierre', null]);
    expect(M.boiteDallage(e.dallages![0]!)).toEqual({ x0: 2, y0: 2, x1: 8, y1: 6 });
    verifier(e);
    e = peindre(e, 'brique', 4, 2, 6, 6);
    expect([surface(e, 'pierre'), surface(e, 'brique')]).toEqual([16, 8]);
    verifier(e);
    // Repeindre pareil, ou gommer l'herbe, ne change rien.
    expect(ok(M.peindreSol(e, zone(4, 2, 5, 3), 'brique')).etat).toBe(e);
    expect(ok(M.gommerSol(e, zone(12, 12, 13, 13))).etat).toBe(e);
    e = ok(M.gommerSol(e, zone(0, 0, 20, 20))).etat;
    expect('dallages' in e).toBe(false);
    refus(M.peindreSol(e, zone(1, 1, 2, 2), 'nuage'));
    refus(M.peindreSol(e, [{ x: -4, y: 2 }, { x: 1.5, y: 900 }], 'pierre'));
  });

  it('un trait continu, à toutes les largeurs, sans trou même si le doigt va vite', () => {
    for (const largeur of M.PINCEAUX_SOL) {
      const cases = M.casesPinceauSol(vide(), [p(2, 2), p(15, 9)], largeur);
      const aire = cases.length * COTE_DALLE ** 2;
      const attendu = Math.hypot(13, 7) * largeur + Math.PI * (largeur / 2) ** 2;
      if (largeur > 0.5) expect(Math.abs(aire - attendu) / attendu).toBeLessThan(0.1);
      const cles = new Set(cases.map((c) => `${c.x},${c.y}`));
      expect(cles.size).toBe(cases.length);
      const vues = new Set([[...cles][0]!]);
      for (const k of vues) { const [x, y] = k.split(',').map(Number) as [number, number]; for (let dx = -1; dx <= 1; dx++) for (let dy = -1; dy <= 1; dy++) { const v = `${x + dx},${y + dy}`; if (cles.has(v)) vues.add(v); } }
      expect(vues.size).toBe(cles.size);
    }
    expect(M.casesPinceauSol(vide(), [p(3.2, 3.2)], 0.5)).toEqual([{ x: 6, y: 6 }]);
    expect(M.casesPinceauSol(vide(), [p(NaN, 3)], 1)).toEqual([]);
  });

  it('autour d’un arbre, sans avis ; une pièce se peint avec le reste, pour elle', () => {
    let e = ok(M.poserExterieur(vide(), { type: 'chene', point: p(5, 5) })).etat;
    const r = ok(M.peindreSol(e, zone(2, 2, 8, 8), 'pierre'));
    expect(r.avis).toBeUndefined();
    expect(M.solPeintEn(r.etat, p(e.exterieurs[0]!.x, e.exterieurs[0]!.y))).toBeNull();
    expect(M.solPeintEn(r.etat, p(3, 3))).toBe('pierre');
    e = chaine(vide(), MUR, carre(4, 4, 10, 8));
    const s = ok(M.peindreSol(e, zone(2, 2, 12, 10), 'pierre'));
    expect([s.avis, surface(s.etat, 'pierre'), surfaceSol(s.etat.maisons[0]!, 'pierre')]).toEqual([undefined, 80 - 24, 24]);
    verifier(s.etat);
  });

  it('chaque trait est un pas, qu’on annule et qu’on refait', () => {
    let h = M.creerHistorique(vide());
    h = M.pousser(h, peindre(h.present, 'pierre', 2, 2, 5, 5));
    h = M.pousser(h, peindre(h.present, 'brique', 4, 4, 7, 7));
    const fini = h.present;
    h = M.annuler(h);
    expect(h.present.dallages).toMatchObject([{ sol: 'pierre' }]);
    h = M.annuler(h);
    expect(h.present.dallages).toBeUndefined();
    expect(M.refaire(M.refaire(h)).present.dallages).toEqual(fini.dallages);
  });
});

describe('une maison sur une terrasse', () => {
  it('cache le sol peint sans l’effacer ; seul le reste se compte', () => {
    const e = peindre(vide(), 'pierre', 2, 2, 12, 10);
    const pose = chaine(e, MUR, carre(4, 4, 10, 8));
    expect(surface(pose, 'pierre')).toBe(80);
    expect(pose.maisons[0]!.pieces[0]!.sol).toBe('bois');
    const devis = M.devisDallages(pose);
    expect(devis.lignes).toMatchObject([{ sol: 'pierre', surface: 56 }]);
    expect(devis.total.total).toBeCloseTo(M.coutSol('pierre', 56).total);
    verifier(pose);
    expect(M.devisDallages(ok(M.supprimerMaison(pose, pose.maisons[0]!.id)).etat).lignes[0]!.surface).toBe(80);
  });

  it('au même prix que le sol d’une pièce', () => {
    const e = chaine(vide(), { genre: 'mur', options: { sol: 'pierre' } }, carre(4, 4, 10, 8));
    const poste = devisMaison(e.maisons[0]!).postes.find((x) => x.poste === 'sol')!;
    expect(M.coutSol('pierre', 24).total).toBeCloseTo(poste.total);
  });

  it('le devis pendant le geste : ce qui change, ce qui est refusé, et le prix', () => {
    const e = peindre(chaine(vide(), MUR, carre(4, 4, 10, 8)), 'pierre', 1, 1, 3, 3);
    const d = M.devisSol(e, zone(1, 1, 6, 6), 'pierre');
    expect([d.surface, d.acceptees.length, d.refusees.length, d.raison]).toEqual([25 - 4, 84, 0, undefined]);
    expect(d.cout.total).toBeCloseTo(M.coutSol('pierre', 21).total);
    expect(M.devisSol(e, zone(0, 0, 2, 2), null)).toMatchObject({ surface: 1, cout: { total: 0 } });
    expect(M.devisSol(e, zone(15, 15, 16, 16), null).raison).toBe(M.RAISONS_SOL.vide);
  });

  it('meubles et objets se posent dessus', () => {
    const e = peindre(vide(), 'pierre', 2, 2, 12, 10);
    const r = ok(M.poserExterieur(ok(M.poserMeuble(e, { type: 'banc', point: p(6, 6) })).etat, { type: 'chene', point: p(9, 6) })).etat;
    expect(r.dallages).toBe(e.dallages);
    verifier(r);
  });
});

describe('remplir', () => {
  it('un jardin entre des murets, même de biais, sans fuite', () => {
    const e = chaine(vide(), MURET, [[4, 3], [11, 5], [13, 12], [5, 10], [4, 3]]);
    const r = ok(M.remplirSol(e, p(8, 8), 'pierre'));
    expect(surface(r.etat, 'pierre')).toBeGreaterThan(45);
    expect(surface(r.etat, 'pierre')).toBeLessThan(62);
    expect([p(2, 2), p(12, 4), p(4, 12)].map((q) => M.solPeintEn(r.etat, q))).toEqual([null, null, null]);
    verifier(r.etat);
    expect(ok(M.remplirSol(r.etat, p(8, 8), null)).etat.dallages).toBeUndefined();
  });

  it('contre une maison, entre des clôtures ; pas si la zone est ouverte', () => {
    let e = chaine(vide(), MUR, carre(4, 4, 10, 8));
    e = chaine(e, MURET, [[10, 4], [15, 4], [15, 8], [10, 8]]);
    expect(surface(ok(M.remplirSol(e, p(12, 6), 'brique')).etat, 'brique')).toBe(20);
    expect(ok(M.remplirSol(e, p(6, 6), 'brique')).etat.maisons[0]!.pieces[0]!.sol).toBe('brique');
    expect(refus(M.remplirSol(e, p(2, 2), 'brique')).raison).toBe(M.RAISONS_SOL.ouverte);
    const parc = chaine(vide(), { genre: 'trace', type: 'cloture_piquets' }, carre(4, 4, 10, 8));
    expect(surface(ok(M.remplirSol(parc, p(6, 6), 'pierre')).etat, 'pierre')).toBe(24);
    refus(M.remplirSol(parc, p(NaN, 6), 'pierre'));
    refus(M.remplirSol(parc, p(-3, 6), 'pierre'));
  });
});

describe('sur la carte', () => {
  const carte = (): EtatJeu => { brancher(); return geler(M.nouvellePartieCarte({ taille: 'petite', graine: 5 })); };
  it('seulement chez soi, et autour des sauvages', () => {
    const r = ok(M.peindreSol(carte(), zone(76, 90, 90, 100), 'pierre'));
    expect(r.avis).toBe(M.RAISONS_SOL.chezSoi);
    expect(M.boiteDallage(r.etat.dallages![0]!)!.x0).toBe(80);
    expect(refus(M.peindreSol(carte(), zone(60, 90, 70, 95), 'pierre')).raison).toBe(M.RAISONS_SOL.chezSoi);
    const tout = ok(M.peindreSol(carte(), zone(80, 80, 120, 120), 'pierre')).etat;
    for (const { bx, by } of M.blocsVisibles(tout, { x0: 80, y0: 80, x1: 120, y1: 120 })) for (const s of M.sauvagesDuBloc(tout, bx, by)) if (s.sorte !== 'buisson') expect(M.solPeintEn(tout, s)).toBeNull();
    verifier(tout);
  });
  it('le terrain rendu emmène son sol peint', () => {
    const e = ok(M.peindreSol(carte(), zone(80, 80, 84, 84), 'pierre')).etat;
    const avant = surface(e, 'pierre');
    const r = ok(M.rendreTerrain(e, Array.from({ length: 40 }, (_, y) => ({ x: 80, y: 80 + y }))));
    expect(r.avis).toBe('Le sol peint sur cette partie est parti avec le terrain.');
    expect(surface(r.etat, 'pierre')).toBeLessThan(avant);
    verifier(r.etat);
  });
});

it('une sauvegarde abîmée garde ce qu’elle peut', () => {
  const e = peindre(peindre(vide(), 'pierre', 2, 2, 8, 6), 'brique', 10, 2, 12, 4);
  const abimer = (f: (d: Record<string, unknown>[]) => void) => {
    const b = JSON.parse(M.serialiser(e)) as { dallages: Record<string, unknown>[] };
    f(b.dallages);
    const r = M.deserialiser(JSON.stringify(b));
    if (!r.ok) throw new Error(r.raison);
    expect(r.reparations.length).toBeGreaterThan(0);
    verifier(r.etat);
    return r.etat;
  };
  expect(abimer((d) => { d[0]!['sol'] = 'nuage'; }).dallages).toHaveLength(1);
  expect(abimer((d) => { d[0]!['cases'] = 'x'; d[1]!['cases'] = [[1, 5]]; }).dallages).toBeUndefined();
  expect(surface(abimer((d) => { d[1]!['cases'] = d[0]!['cases']; }), 'brique')).toBe(0);
  expect(abimer((d) => { d[1]!['id'] = d[0]!['id']; }).dallages).toHaveLength(2);
});

describe('au hasard', () => {
  it.each([1, 2, 3, 4, 5, 6])('120 gestes de peinture et de murs, sur la carte et en Atelier (graine %i)', { timeout: 60000 }, (graine) => {
    brancher();
    const a = creerAlea(graine);
    const surCarte = graine % 2 === 0;
    let e: EtatJeu = geler(surCarte ? M.nouvellePartieCarte({ taille: 'petite', graine }) : M.etatInitial(graine));
    const [o, l] = surCarte ? [78, 44] : [-1, 22];
    const pt = () => p(o + Math.round(a.entre(0, l) * 2) / 2, o + Math.round(a.entre(0, l) * 2) / 2);
    const sol = () => a.choix(['pierre', 'brique', 'bois', 'marbre']);
    let faits = 0;
    for (let k = 0; k < 120; k++) {
      const t = a.suivant();
      const trait = () => { const d = pt(); return M.casesPinceauSol(e, [d, p(d.x + a.entre(-8, 8), d.y + a.entre(-8, 8)), pt()], a.choix(M.PINCEAUX_SOL)); };
      const m = e.maisons.length ? a.choix(e.maisons) : null;
      const cases = trait();
      const s = sol();
      const r = t < 0.4 ? M.peindreSol(e, cases, s) : t < 0.52 ? M.gommerSol(e, cases) : t < 0.6 ? M.remplirSol(e, pt(), a.chance(0.7) ? s : null)
        : t < 0.7 && surCarte ? M.rendreTerrain(e, Array.from({ length: 12 }, (_, i) => ({ x: a.choix([80, 119]), y: 80 + i * 3 })))
          : t < 0.75 && m ? M.deplacerMaison(e, m.id, p(a.entre(-4, 4), a.entre(-4, 4)))
            : (() => { const [d, w, h] = [pt(), a.entier(3, 7), a.entier(3, 7)]; try { return { ok: true as const, etat: chaine(e, a.chance(0.5) ? MURET : MUR, carre(d.x, d.y, d.x + w, d.y + h)) }; } catch { return { ok: false as const, raison: 'Non.' }; } })();
      if (t < 0.4) {
        const devis = M.devisSol(e, cases, s);
        expect(devis.acceptees.length + devis.refusees.length).toBeLessThanOrEqual(cases.length);
        if (r.ok) expect(partout(r.etat, s) - partout(e, s), `graine ${graine}, pas ${k}`).toBeCloseTo(devis.surface);
      }
      if (!r.ok) { expect(r.raison).toMatch(/\.$/); continue; }
      if (r.etat === e) continue;
      faits++;
      e = geler(r.etat);
      verifier(e, `graine ${graine}, pas ${k}`);
    }
    expect(faits).toBeGreaterThan(30);
  });
});
