import { describe, expect, it, vi } from 'vitest';
import type { IdRessource } from '../../src/donnees/ressources';
import { domaine } from '../../src/jeu/banc/domaine';
import { type P, avecSim, batiTout, batirPiece, donner, engager } from '../../src/jeu/banc/ferme';
import type { EtatJeu } from '../../src/jeu/contrat';
import { aFaireDuJour } from '../../src/jeu/interface/royaume/jour';
import { guesDe } from '../../src/carte/gues';
import * as M from '../../src/modele';
import { batirPonts } from '../../src/modele/tabliers';
import * as S from '../../src/simulation';
import { atelierFerme, destination, horsDAtteinte } from '../../src/simulation/atteindre';
import { caseDeDepart, chercherChemin } from '../../src/simulation/chemin';
import { coutCase, grilleDe, peutEtreRelie } from '../../src/simulation/grille';
import { rejoindre } from '../../src/simulation/gens';
import { type Monde, ouvrir } from '../../src/simulation/monde';
import { chevaletDe } from '../../src/simulation/travaux';
import { brancher, ok, phrases } from './joueur';
import { verifierComptes } from './verifier';

/** Décision du créateur : « ils n'essaient plus ». Ce que personne ne peut rejoindre ne fait porter ni travailler personne, l'alerte dit pourquoi, et tout repart dès qu'un chemin existe. */
brancher();
S.lecturesSeveres(true);
vi.setConfig({ testTimeout: 120_000 });

const base = (graine = 1): { e: EtatJeu; p: (x: number, y: number) => P } => {
  const d = domaine({ graine });
  return { e: donner(d.e, 'pain', 400, { x: d.o.x + 9, y: d.o.y + 9 }), p: (x, y) => ({ x: d.o.x + x, y: d.o.y + y }) };
};
const cour = (e: EtatJeu, c: P, r: number, type = 'muret_pierre'): EtatJeu =>
  ok(M.creerTraceObjet(e, { type, points: ([[-1, -1], [1, -1], [1, 1], [-1, 1], [-1, -1]] as const).map(([x, y]) => ({ x: c.x + x * r, y: c.y + y * r })) })).etat;
/** Joue minute par minute ; combien de fois quelqu'un s'est mis en route, chargé, vers ce qu'on lui a demandé. */
function jouer(e: EtatJeu, heures: number, res: readonly IdRessource[], pendant: (e: EtatJeu) => void = () => {}): { e: EtatJeu; livraisons: number; porte: number } {
  let [livraisons, porte] = [0, 0];
  const avant = new Map<string, boolean>();
  for (let i = 0; i < heures * 60; i++) {
    e = S.avancer(e, 1 / 60);
    for (const p of e.simulation!.personnes) {
      const livre = p.activite.genre === 'porter' && p.activite.etape === 'livrer' && res.some((r) => (p.porte[r] ?? 0) > 0);
      if (livre && !avant.get(p.id)) livraisons++;
      avant.set(p.id, livre);
      if (res.some((r) => (p.porte[r] ?? 0) > 0)) porte++;
    }
    pendant(e);
  }
  verifierComptes(e);
  return { e, livraisons, porte };
}
/** Un rouet dans une pièce, avec ou sans porte ; la laine et la fileuse dehors. */
function filature(porte: boolean): { e: EtatJeu; a: P; maison: string } {
  const { e: e0, p } = base();
  const a = p(14, 18);
  let e = batirPiece(e0, a, { x: a.x + 6, y: a.y + 5 });
  const maison = e.maisons.at(-1)!.id;
  if (porte) e = ok(M.poserOuvertureAuPoint(e, 'porte', { x: a.x + 3, y: a.y + 5 }, 1)).etat;
  e = batiTout(ok(M.poserMeuble(e, { type: 'rouet', point: { x: a.x + 1.5, y: a.y + 1.5 }, angle: 0 })).etat);
  e = donner(e, 'laine', 60, { x: a.x + 14, y: a.y - 2 });
  return { e: engager(e, 'fileuse', { x: a.x + 3, y: a.y + 9 }), a, maison };
}
/** Un four de potier dehors, l'argile et le potier à douze mètres. */
function poterie(fermer: (e: EtatJeu, c: P) => EtatJeu, r = 12): { e: EtatJeu; c: P } {
  const { e: e0, p } = base();
  const c = p(18, 24);
  let e = batiTout(fermer(ok(M.poserExterieur(e0, { type: 'four_potier', point: c })).etat, c));
  e = donner(donner(e, 'argile', 40, { x: c.x - r, y: c.y }), 'bois', 60, { x: c.x - r, y: c.y + 4 });
  e = engager(e, 'potier', { x: c.x - r, y: c.y - 4 });
  e = avecSim(e, { personnes: e.simulation!.personnes.map((q) => ({ ...q, x: c.x - r, y: c.y - 5, chemin: [] })) });
  return { e: ok(S.lancerFournee(e, { objetId: e.exterieurs.find((x) => x.type === 'four_potier')!.id, recette: 'poterie' })).etat, c };
}
const eauAutour = (e: EtatJeu, c: P): EtatJeu => {
  const canaux = [];
  for (let y = -6; y <= 6; y++) for (let x = -6; x <= 6; x++) if (Math.max(Math.abs(x), Math.abs(y)) >= 5) canaux.push({ x: Math.floor(c.x) + x, y: Math.floor(c.y) + y, depuis: 0 });
  return avecSim(e, { terrassement: { ...e.simulation!.terrassement!, canaux } });
};

describe('un atelier que personne ne peut atteindre', () => {
  it('dans une pièce sans porte : personne n’y porte rien, et l’alerte le dit', () => {
    const { e } = filature(false);
    const r = jouer(e, 48, ['laine']);
    expect([r.livraisons, r.porte]).toEqual([0, 0]);
    expect(phrases(r.e)).toContain('Le rouet est enfermé : perce une porte.');
    expect(r.e.simulation!.stocks.reduce((n, s) => n + (s.contenu.laine ?? 0), 0)).toBe(60);
  });
  it('la porte percée ensuite, tout repart sans un geste de plus', () => {
    const { e: e0, a } = filature(false);
    let e = jouer(e0, 24, ['laine']).e;
    e = ok(M.poserOuvertureAuPoint(e, 'porte', { x: a.x + 3, y: a.y + 5 }, 1)).etat;
    e = donner(donner(e, 'planches', 30, { x: a.x + 3, y: a.y + 8 }), 'bois', 30, { x: a.x + 5, y: a.y + 8 });
    const r = jouer(e, 72, ['laine']);
    expect(r.livraisons).toBeGreaterThan(0);
    expect(r.e.simulation!.bilan.fabrique.fil ?? 0).toBeGreaterThan(0);
    expect(phrases(r.e).some((x) => /Le rouet est enfermé/.test(x))).toBe(false);
  });
  it.each([
    ['un muret', (e: EtatJeu, c: P) => cour(e, c, 5), 12, 'Le four de potier est enfermé : pose un portail dans la clôture.'],
    ['une palissade', (e: EtatJeu, c: P) => cour(e, c, 5, 'palissade'), 12, 'Le four de potier est enfermé : pose un portail dans la clôture.'],
    ['une grande cour de 28 m', (e: EtatJeu, c: P) => cour(e, c, 14), 18, 'Le four de potier est enfermé : pose un portail dans la clôture.'],
    ['de l’eau', eauAutour, 12, 'Le four de potier est de l’autre côté de l’eau ou de la montagne : bâtis un pont.'],
  ] as const)('dehors, entouré par %s', (_nom, fermer, r, phrase) => {
    const x = jouer(poterie(fermer, r).e, 48, ['argile']);
    expect([x.livraisons, x.porte]).toEqual([0, 0]);
    expect(phrases(x.e)).toContain(phrase);
  });
  it('sur l’autre rive, sans pont ni gué', () => {
    const { e: e0 } = base(5);
    const moi = e0.simulation!.personnes[0]!;
    const g = grilleDe(e0);
    const k = (q: P): number => Math.floor(q.y) * g.cote + Math.floor(q.x);
    let la: P | null = null;
    for (let y = 4; y < g.cote - 4; y += 2) for (let x = 4; x < g.cote - 4; x += 2) {
      const q = { x: x + 0.5, y: y + 0.5 };
      if (la && Math.hypot(q.x - moi.x, q.y - moi.y) >= Math.hypot(la.x - moi.x, la.y - moi.y)) continue;
      let libre = true;
      for (let j = -3; j <= 3; j++) for (let i = -3; i <= 3; i++) if (!coutCase(g, x + i, y + j)) libre = false;
      if (libre && !peutEtreRelie(g, k(moi), k(q), true)) la = q;
    }
    expect(la).not.toBeNull();
    let e = batiTout({ ...e0, exterieurs: [...e0.exterieurs, { ...e0.exterieurs.find((x) => x.type === 'puits')!, id: 'objet-9999', type: 'four_potier', x: la!.x, y: la!.y, angle: 0 }] });
    e = engager(donner(donner(e, 'argile', 40, { x: moi.x + 4, y: moi.y }), 'bois', 60, { x: moi.x + 4, y: moi.y + 4 }), 'potier', { x: moi.x + 2, y: moi.y });
    const x = jouer(ok(S.lancerFournee(e, { objetId: 'objet-9999', recette: 'poterie' })).etat, 48, ['argile']);
    expect([x.livraisons, x.porte]).toEqual([0, 0]);
    expect(phrases(x.e)).toContain('Le four de potier est de l’autre côté de l’eau ou de la montagne : bâtis un pont.');
  });
  it('rien ne le ferme : on y travaille comme avant', () => {
    const x = jouer(poterie((e) => e).e, 48, ['argile']);
    expect(x.livraisons).toBeGreaterThan(0);
    expect(phrases(x.e).some((p) => /enfermé|autre côté/.test(p))).toBe(false);
  });
});

describe('dans « Aujourd’hui »', () => {
  it('un atelier enfermé n’est pas pris pour quelqu’un : chacun garde sa phrase', () => {
    const dit = (id: string, phrase: string): Parameters<typeof aFaireDuJour>[0][number] => ({ id, niveau: 'attention', phrase }) as Parameters<typeof aFaireDuJour>[0][number];
    const l = aFaireDuJour([dit('travail:d:four/a', 'Le rouet est enfermé : perce une porte.'), dit('travail:d:four/b', 'L’égouttoir est enfermé : perce une porte.'), dit('enferme:a', 'Aubin est enfermé : ouvre un passage dans ce qui l’entoure.'), dit('enferme:b', 'Alix est enfermée : ouvre un passage dans ce qui l’entoure.')]);
    expect(l.map((x) => x.titre ?? x.phrase)).toEqual(['Le rouet est enfermé : perce une porte.', 'L’égouttoir est enfermé : perce une porte.', '2 personnes sont enfermées']);
  });
});

describe('on ferme la porte pendant l’ouvrage', () => {
  const fermer = (e: EtatJeu, maison: string): EtatJeu => batiTout({ ...e, maisons: e.maisons.map((h) => (h.id === maison ? { ...h, ouvertures: [] } : h)) });
  const elle = (e: EtatJeu): S.Personne => e.simulation!.personnes.find((p) => p.vocation === 'fileuse')!;
  const dedans = (e: EtatJeu, maison: string): boolean => M.pieceSous(e, elle(e))?.maison.id === maison;
  it('la fileuse est dedans : elle finit son ouvrage, puis sort quand elle a faim ou soif', () => {
    const { e: e0, maison } = filature(true);
    let e = e0;
    for (let i = 0; i < 48 * 60 && !(elle(e).activite.genre === 'travailler' && elle(e).activite.etape === 'faire' && dedans(e, maison)); i++) e = S.avancer(e, 1 / 60);
    expect(dedans(e, maison)).toBe(true);
    const fil = e.simulation!.bilan.fabrique.fil ?? 0;
    e = fermer(e, maison);
    let sortie = false;
    const r = jouer(e, 72, ['laine'], (x) => { sortie ||= !dedans(x, maison); });
    expect(r.e.simulation!.bilan.fabrique.fil ?? 0).toBeGreaterThan(fil);
    expect(sortie).toBe(true);
    expect(elle(r.e).sante).toBeGreaterThan(0.5);
  });
  it('elle arrive les bras chargés : elle pose la laine une fois, et n’y revient plus', () => {
    const { e: e0, maison } = filature(true);
    let e = e0;
    for (let i = 0; i < 48 * 60 && !((elle(e).porte.laine ?? 0) > 0 && !dedans(e, maison)); i++) e = S.avancer(e, 1 / 60);
    expect(elle(e).porte.laine).toBeGreaterThan(0);
    const r = jouer(fermer(e, maison), 48, ['laine']);
    expect(r.livraisons).toBeLessThanOrEqual(1);
    expect(r.e.simulation!.personnes.every((p) => !p.porte.laine)).toBe(true);
    expect(phrases(r.e)).toContain('Le rouet est enfermé : perce une porte.');
  });
});

describe('tout ce où l’on porte suit la même règle', () => {
  const dehors = (type: string, clos: boolean): { e: EtatJeu; c: P } => { const { e, p } = base(); const c = p(18, 24); const x = ok(M.poserExterieur(e, { type, point: c })).etat; return { c, e: batiTout(clos ? cour(x, c, 4) : x) }; };
  it('un bûcher enfermé : le bois reste où il est, et l’on ne conseille pas d’en poser un autre', () => {
    const { e, c } = dehors('bucher', true);
    const r = jouer(engager(donner(e, 'bois', 80, { x: c.x - 12, y: c.y }), 'paysan', { x: c.x - 12, y: c.y - 4 }), 24, []);
    expect(r.e.simulation!.stocks.find((s) => s.objetId === r.e.exterieurs.find((x) => x.type === 'bucher')!.id)!.contenu).toEqual({});
    expect(phrases(r.e)).toContain('Le bûcher est enfermé : pose un portail dans la clôture.');
  });
  it('un champ et un chantier enfermés', () => {
    const { e: e0, p } = base();
    const c = p(18, 24);
    let e = batiTout(cour(e0, c, 6));
    e = ok(S.creerChamp(e, Array.from({ length: 36 }, (_, i) => ({ x: Math.floor(c.x) - 3 + (i % 6), y: Math.floor(c.y) - 3 + Math.floor(i / 6) })), 'legumes')).etat;
    e = avecSim(e, { parcelles: e.simulation!.parcelles.map((x) => ({ ...x, phase: 'bechee' as const })) });
    e = engager(donner(e, 'graines_plants', 20, { x: c.x - 12, y: c.y }), 'paysan', { x: c.x - 12, y: c.y - 4 });
    const r = jouer(e, 24, []);
    expect(r.e.simulation!.parcelles[0]!.graines).toBe(0);
    expect(phrases(r.e)).toContain('Ce champ est enfermé : pose un portail dans la clôture.');
    let k = ok(M.poserExterieur(batiTout(cour(e0, c, 5)), { type: 'puits', point: c })).etat;
    k = engager(donner(donner(k, 'pierre', 60, { x: c.x - 12, y: c.y }), 'bois', 60, { x: c.x - 12, y: c.y + 3 }), 'paysan', { x: c.x - 12, y: c.y - 4 });
    const q = jouer(k, 24, ['pierre']);
    expect(q.livraisons).toBe(0);
    expect(phrases(q.e)).toContain('Ce chantier est enfermé : pose un portail dans la clôture.');
  });
  it('un feu enfermé, l’hiver : on n’y porte pas de bois, et l’alerte reste grave', () => {
    const { e: e0, p } = base();
    const c = p(18, 24);
    let e = batirPiece(e0, { x: c.x - 3, y: c.y - 3 }, { x: c.x + 3, y: c.y + 3 });
    e = ok(M.poserMeuble(e, { type: 'foyer', point: { x: c.x, y: c.y - 1 }, angle: 0 })).etat;
    const feu = e.meubles.at(-1)!.id;
    e = batiTout({ ...e, meubles: e.meubles.filter((x) => x.type !== 'foyer' || x.id === feu) });
    e = avecSim({ ...e, horloge: { ...e.horloge, jour: 40, heure: 8 } }, { pas: 40 * 1440 + 480 });
    const r = jouer(engager(donner(e, 'bois', 80, { x: c.x - 12, y: c.y }), 'paysan', { x: c.x - 12, y: c.y - 4 }), 12, ['bois']);
    expect(r.livraisons).toBe(0);
    expect(S.alertes(r.e).find((a) => a.phrase === 'Ce feu est enfermé : perce une porte.')).toMatchObject({ niveau: 'grave', court: { etat: 'Aucun chemin' } });
  });
  it('un entrepôt réglé : l’alerte dit qu’il est enfermé', () => {
    const { e, c } = dehors('bucher', true);
    const id = e.exterieurs.find((x) => x.type === 'bucher')!.id;
    const r = jouer(engager(donner(ok(S.reglerEntrepot(e, `objet/${id}`, 'bois', 30)).etat, 'bois', 80, { x: c.x - 12, y: c.y }), 'transporteur', { x: c.x - 12, y: c.y - 4 }), 30, []);
    expect(S.alertes(r.e).find((a) => a.id === 'entrepots')).toMatchObject({ cause: 'chemin', phrase: expect.stringContaining('Le bûcher est enfermé') });
  });
});

describe('chaque atelier, chaque réserve', () => {
  /** Dans une pièce sans porte ; ses matières et quelqu'un du métier, dehors. */
  const piece = (type: string, matieres: Partial<Record<IdRessource, number>>, metier: Parameters<typeof engager>[1]): EtatJeu => {
    const { e: e0, p } = base();
    const a = p(14, 18);
    let e = batiTout(ok(M.poserMeuble(batirPiece(e0, a, { x: a.x + 6, y: a.y + 5 }), { type, point: { x: a.x + 3, y: a.y + 1.6 }, angle: 0 })).etat);
    if (type === 'enclume') e = batiTout(ok(M.poserMeuble(e, { type: 'foyer', point: { x: a.x + 1.2, y: a.y + 1 }, angle: 0 })).etat);
    for (const [r, q] of Object.entries(matieres)) e = donner(e, r as IdRessource, q, { x: a.x + 14, y: a.y - 2 });
    return engager(e, metier, { x: a.x + 3, y: a.y + 9 });
  };
  it.each([
    ['enclume', 'clous', { fer: 20, charbon: 40 }, 'forgeron', 'L’enclume est enfermé : perce une porte.'],
    ['cuve_biere', 'biere', { ble: 120, bois: 60 }, 'brasseur', 'La cuve à bière est enfermée : perce une porte.'],
  ] as const)('%s', (type, recette, matieres, metier, phrase) => {
    const e = piece(type, matieres, metier);
    const r = jouer(ok(S.lancerFournee(e, { objetId: e.meubles.find((x) => x.type === type)!.id, recette })).etat, 30, Object.keys(matieres).slice(0, 1) as IdRessource[]);
    expect(r.livraisons).toBe(0);
    expect(phrases(r.e)).toContain(phrase);
  });
  it.each([
    ['huche_pain', 'pain', 'La huche à pain est enfermée : perce une porte.'],
    ['coffre', 'tissu', 'Le coffre est enfermé : perce une porte.'],
  ] as const)('%s', (type, r, phrase) => {
    const x = jouer(piece(type, { [r]: 30 }, 'paysan'), 30, []);
    expect(x.e.simulation!.stocks.find((s) => s.objetId === x.e.meubles.find((q) => q.type === type)!.id)!.contenu).toEqual({});
    expect(phrases(x.e)).toContain(phrase);
  });
  it.each([
    ['meule_foin', 'fourrage', 'La meule de foin est enfermée : pose un portail dans la clôture.'],
    ['grenier_pilotis', 'ble', 'Le grenier sur pilotis est enfermé : pose un portail dans la clôture.'],
  ] as const)('%s', (type, r, phrase) => {
    const { e: e0, p } = base();
    const c = p(18, 24);
    const e = engager(donner(batiTout(cour(ok(M.poserExterieur(e0, { type, point: c })).etat, c, 5)), r, 60, { x: c.x - 12, y: c.y }), 'paysan', { x: c.x - 12, y: c.y - 4 });
    const x = jouer(e, 30, []);
    expect(x.e.simulation!.stocks.find((s) => s.objetId === x.e.exterieurs.find((q) => q.type === type)!.id)!.contenu).toEqual({});
    expect(phrases(x.e)).toContain(phrase);
  });
  it('un champ à bêcher, enfermé : personne n’y va, l’alerte le dit ; le portail posé, on y travaille', () => {
    const { e: e0, p } = base();
    const c = p(18, 24);
    let e = ok(S.creerChamp(batiTout(cour(e0, c, 6)), Array.from({ length: 36 }, (_, i) => ({ x: Math.floor(c.x) - 3 + (i % 6), y: Math.floor(c.y) - 3 + Math.floor(i / 6) })), 'legumes')).etat;
    e = engager(e, 'paysan', { x: c.x - 12, y: c.y - 4 });
    let essais = 0;
    const r = jouer(e, 24, [], (x) => { essais += x.simulation!.personnes.filter((q) => q.activite.cle?.startsWith('p:')).length; });
    expect(essais).toBe(0);
    expect(phrases(r.e)).toContain('Ce champ est enfermé : pose un portail dans la clôture.');
    const libre = { ...r.e, traces: [] };
    const y = jouer(libre, 24, []);
    expect(y.e.simulation!.parcelles[0]!.fait > 0 || y.e.simulation!.parcelles[0]!.phase !== 'friche').toBe(true);
  });
});

describe('jamais une supposition', () => {
  it('ce que l’on dit hors d’atteinte, la recherche de chemin ne le trouve pas ; et elle trouve le reste', () => {
    for (const e of [filature(false).e, filature(true).e, poterie((x, c) => cour(x, c, 5)).e, poterie((x, c) => cour(x, c, 14), 18).e, poterie(eauAutour).e]) {
      const m = ouvrir(e);
      const g = grilleDe(e);
      let vus = 0;
      for (const p of m.sim.personnes) for (const id of [...m.sim.stocks.map((s) => s.id), ...m.sim.fours!.fournees.map((f) => f.id)]) {
        const but = destination(m, id)!;
        const t = chercherChemin(g, p, but, () => true, 0, { gues: true });
        expect(horsDAtteinte(m, but, p) !== null, `${p.id} vers ${id}`).toBe(t.points === null);
        vus++;
      }
      expect(vus).toBeGreaterThan(4);
    }
  });
});

/** La vraie marche : part-il vers ce but ? On suit `rejoindre` jusqu'à son premier pas, la bête attachée s'il le faut. */
function vraieMarche(m: Monde, p: S.Personne, but: Parameters<typeof rejoindre>[2]): string | null {
  for (let i = 0; i < 40; i++) {
    m.budget = 1e9;
    const r = rejoindre(m, p, but);
    if (r.ou === 'impossible') return r.motif ?? 'murs';
    if (r.ou === 'la' || r.p.chemin.length) return null;
    p = r.p;
  }
  throw new Error('il hésite sans fin');
}
/** Une place au sec, de l'autre côté d'un gué : on n'y va pas quand le gué est fermé. */
function autreRive(e: EtatJeu, de: P, metres = 0): P {
  const g = grilleDe(e);
  const k = (q: P): number => Math.floor(q.y) * g.cote + Math.floor(q.x);
  let la: P | null = null;
  for (let y = 4; y < g.cote - 4; y += 2) for (let x = 4; x < g.cote - 4; x += 2) {
    const q = { x: x + 0.5, y: y + 0.5 };
    if (Math.hypot(q.x - de.x, q.y - de.y) < metres || (la && Math.hypot(q.x - de.x, q.y - de.y) >= Math.hypot(la.x - de.x, la.y - de.y))) continue;
    if (coutCase(g, x, y) && !peutEtreRelie(g, k(de), k(q), false) && peutEtreRelie(g, k(de), k(q), true) && chercherChemin(g, q, { ...de, portee: 2 }, () => true, 0, { gues: true, loin: true }).points) la = q;
  }
  expect(la).not.toBeNull();
  return la!;
}
const hiver = (e: EtatJeu): EtatJeu => avecSim({ ...e, horloge: { ...e.horloge, jour: 40, heure: 8 } }, { pas: 40 * 1440 + 480 });

describe('les mêmes derniers recours que la marche', () => {
  it('l’hiver, à bout de froid, il passe le gué dans l’eau glacée jusqu’à son feu', () => {
    const d = domaine({ graine: 114 });
    let e = batiTout(hiver(d.e));
    const feu = e.simulation!.stocks.find((s) => s.genre === 'foyer')!;
    const q = autreRive(e, feu, 126);
    e = donner(donner(e, 'pain', 60, { x: q.x, y: q.y }), 'bois', 60, { x: feu.x + 2, y: feu.y + 14 });
    const lui = (froid: number): EtatJeu => avecSim(e, { stocks: e.simulation!.stocks.map((s) => (s.id === feu.id ? { ...s, contenu: {} } : s)), personnes: e.simulation!.personnes.map((p) => (p.id === 'joueur' ? { ...p, ...q, chemin: [], sante: 0.8, besoins: { ...p.besoins, froid } } : p)) });
    const but = (m: Monde) => destination(m, feu.id)!;
    const [tiede, gele] = [ouvrir(lui(0.2)), ouvrir(lui(0.97))];
    expect(horsDAtteinte(tiede, but(tiede), tiede.sim.personnes[0]!)).toBe('gue');
    expect(horsDAtteinte(gele, but(gele), gele.sim.personnes[0]!)).toBeNull();
    let x = lui(0.97);
    let garni = Infinity;
    let mini = 1;
    for (let i = 0; i < 48 * 60; i++) {
      x = S.avancer(x, 1 / 60);
      mini = Math.min(mini, x.simulation!.personnes[0]!.sante);
      if (garni === Infinity && (x.simulation!.stocks.find((s) => s.id === feu.id)?.contenu.bois ?? 0) > 0) garni = i / 60;
    }
    // Sans cette règle, il attendait 43 heures, et sa santé tombait à 0,20.
    expect(garni).toBeLessThan(20);
    expect(mini).toBeGreaterThan(0.45);
  });
  it('un pont sur la rivière, et l’on y va à pied sec', () => {
    const d = domaine({ graine: 114 });
    const e = hiver(d.e);
    const q = autreRive(e, { x: d.o.x + 9, y: d.o.y + 12 });
    const dit = (x: EtatJeu): unknown => { const m = ouvrir(x); return horsDAtteinte(m, { ...q, portee: 1.5 }, m.sim.personnes[0]!); };
    expect(dit(e)).toBe('gue');
    const ponts = guesDe(M.carteDe(e)!).map((g) => batirPonts(e, [{ a: g.a, b: g.b }], 2, 'bois').etat);
    expect(ponts.some((x) => dit(x) === null)).toBe(true);
    for (const x of ponts) { const m = ouvrir(x); expect(dit(x) !== null).toBe(vraieMarche(m, { ...m.sim.personnes[0]!, activite: { ...m.sim.personnes[0]!.activite, ordre: 'essai' } }, { ...q, portee: 1.5 }) !== null); }
  });
  it('décors au hasard : la même réponse que la vraie marche, à bout, avec une bête, ou enfermé', () => {
    let graine = 7;
    const de = (n: number): number => { graine = (graine * 48271) % 2147483647; return graine % n; };
    const vus = { ferme: 0, ouvert: 0, gue: 0, aBout: 0, bete: 0 };
    for (const pays of [1, 5, 34, 114]) {
      const d = domaine({ graine: pays });
      const rive = pays === 114 ? autreRive(d.e, { x: d.o.x + 9, y: d.o.y + 12 }) : null;
      for (let n = 0; n < 7; n++) {
        let e = hiver(d.e);
        for (let i = 0; i < 4; i++) { const r = M.creerTraceObjet(e, { type: ['muret_pierre', 'palissade', 'cloture_bois'][de(3)]!, points: ((a, b, l, h) => [{ x: a, y: b }, { x: a + l, y: b }, { x: a + l, y: b + h }, { x: a, y: b + h }, { x: a, y: b }])(d.o.x + de(30), d.o.y + de(20), 4 + de(28), 4 + de(28)) }); if (r.ok) e = r.etat; }
        e = batiTout(e);
        if (n % 3 === 0) e = eauAutour(e, { x: d.o.x + 8 + de(20), y: d.o.y + 8 + de(12) });
        const m = ouvrir(e);
        const buts = Array.from({ length: 8 }, () => ({ x: d.o.x + de(36) + 0.5, y: d.o.y + de(30) + 0.5, portee: 1.5 }));
        for (let i = 0; i < 6; i++) {
          const ou = rive && i < 3 ? rive : { x: d.o.x + de(36) + 0.5, y: d.o.y + de(30) + 0.5 };
          const p0 = m.sim.personnes[0]!;
          const base: S.Personne = { ...p0, ...ou, chemin: [], activite: { ...p0.activite, ordre: 'essai' }, besoins: { ...p0.besoins, faim: 0, froid: i % 2 ? 0.97 : 0.1 } };
          for (const p of [base, { ...base, mene: { bete: '', avec: 'main' } as unknown as NonNullable<S.Personne['mene']> }]) for (const but of buts) {
            const [dit, fait] = [horsDAtteinte(m, but, p), vraieMarche(m, p, but)];
            const quoi = `pays ${pays}, décor ${n}, ${p.x},${p.y} ${p.mene ? 'avec une bête ' : ''}froid ${p.besoins.froid} vers ${but.x},${but.y} : ${dit} / ${fait}`;
            if (dit) expect(fait, quoi).not.toBeNull();
            if (fait && !dit && caseDeDepart(grilleDe(e), p) === null) continue;
            // Lui-même enfermé, ou trop loin : on n'en dit rien d'avance.
            if (fait && !['enferme', 'loin'].includes(fait)) expect(dit, quoi).not.toBeNull();
            vus[dit ? 'ferme' : 'ouvert']++;
            if (dit === 'gue') vus.gue++;
            if (!dit && rive && i < 3 && p.besoins.froid > 0.9) vus.aBout++;
            if (p.mene) vus.bete++;
          }
        }
      }
    }
    for (const [k, n] of Object.entries(vus)) expect(n, k).toBeGreaterThan(20);
  });
});

describe('l’alerte nomme ce qui ferme vraiment, et son remède en est un', () => {
  const rouet = (e: EtatJeu): string | null => { const m = ouvrir(e); const r = m.etat.meubles.find((x) => x.type === 'rouet')!; return atelierFerme(m, { ...r, ...M.poseMonde(m.etat, r), rayon: 0.6 }); };
  const clot = (e: EtatJeu, a: P, type = 'palissade'): EtatJeu => batiTout(ok(M.creerTraceObjet(e, { type, points: [[-3, -3], [9, -3], [9, 9], [-3, 9], [-3, -3]].map(([x, y]) => ({ x: a.x + x!, y: a.y + y! })) })).etat);
  it('une maison qui a sa porte, dans une palissade sans portail', () => {
    const { e, a } = filature(true);
    expect(rouet(e)).toBeNull();
    expect(rouet(clot(e, a))).toBe('Le rouet est enfermé : pose un portail dans la clôture.');
  });
  it('une maison qui a sa porte, dans un fossé', () => {
    const { e: e0, a } = filature(true);
    const e = avecSim(e0, { personnes: e0.simulation!.personnes.map((p) => ({ ...p, x: a.x - 9, y: a.y + 2, chemin: [] })) });
    const canaux = [];
    for (let y = -5; y <= 11; y++) for (let x = -5; x <= 12; x++) if (y < -3 || y > 9 || x < -3 || x > 10) canaux.push({ x: Math.floor(a.x) + x, y: Math.floor(a.y) + y, depuis: 0 });
    expect(rouet(avecSim(e, { terrassement: { ...e.simulation!.terrassement!, canaux } }))).toBe('Le rouet est de l’autre côté de l’eau ou de la montagne : bâtis un pont.');
  });
  it('un bûcher devant la porte', () => {
    const { e, a } = filature(true);
    const x = batiTout({ ...e, exterieurs: [...e.exterieurs, { ...e.exterieurs[0]!, id: 'objet-9001', type: 'bucher', x: a.x + 3, y: a.y + 5.9, angle: 0 }] });
    expect(rouet(x)).toBe('Le rouet est enfermé : dégage la porte, elle est bouchée.');
  });
  it('deux enceintes l’une dans l’autre : pas de faux remède', () => {
    const { e, a } = filature(false);
    expect(rouet(clot(e, a))).toBe('Personne ne peut atteindre le rouet : ouvre un passage.');
  });
});

describe('le chevalet', () => {
  it('le joueur ne peut pas y aller, l’ouvrier si : il s’en sert', () => {
    const { e: e0, p } = base();
    const c = p(18, 24);
    let e = batiTout(cour(ok(M.poserExterieur(e0, { type: 'chevalet_sciage', point: c })).etat, c, 7, 'palissade'));
    e = engager(donner(donner(e, 'bois', 60, { x: c.x + 3, y: c.y + 3 }), 'pain', 60, { x: c.x - 3, y: c.y + 3 }), 'menuisier', { x: c.x + 2, y: c.y - 3 });
    const m = ouvrir(e);
    const [moi, lui] = [m.sim.personnes[0]!, m.sim.personnes.at(-1)!];
    expect(horsDAtteinte(m, { x: c.x, y: c.y, portee: 2 }, moi)).not.toBeNull();
    expect(horsDAtteinte(m, { x: c.x, y: c.y, portee: 2 }, lui)).toBeNull();
    expect(chevaletDe(m, e.exterieurs.find((x) => x.type === 'chevalet_sciage')!.id)).toBeDefined();
    expect(chevaletDe(m, e.exterieurs.find((x) => x.type === 'chevalet_sciage')!.id, moi.id)).toBeUndefined();
  });
});
