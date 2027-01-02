import { METIERS } from '../../src/donnees/metiers';
import { describe, expect, it, vi } from 'vitest';
import { RECETTES_EXTERIEUR } from '../../src/donnees/recettes';
import { MOBILIER } from '../../src/donnees/mobilier';
import type { IdRessource } from '../../src/donnees/ressources';
import { type IdMetier } from '../../src/donnees/metiers';
import { coutMeuble, coutRecette, coutRessource } from '../../src/economie';
import type { EtatJeu } from '../../src/jeu/contrat';
import * as M from '../../src/modele';
import * as S from '../../src/simulation';
import { CHALEUR, ATELIERS, IDS_RECETTES_FOUR, PIERRES, RECETTES_FOUR, type RecetteFour } from '../../src/simulation/donnees/fours';
import { FACONS } from '../../src/simulation/donnees/outils';
import { combustiblePour } from '../../src/simulation/fours';
import { fermer, ouvrir } from '../../src/simulation/monde';
import { travailDe } from '../../src/simulation/travaux';
import { tracerPiece } from '../modele/outils';
import { avec, brancher, jours, nouvelle, ok, phrases, refus } from './joueur';
import { verifierComptes } from './verifier';

brancher();
S.lecturesSeveres(true);
vi.setConfig({ testTimeout: 60_000 });

type Contenu = Partial<Record<IdRessource, number>>;
const avecSim = (e: EtatJeu, s: Partial<S.Simulation>): EtatJeu => ({ ...e, simulation: { ...e.simulation!, ...s } });
/** De quoi travailler, dans un tas à terre ; le bilan suit. */
const donner = (e: EtatJeu, c: Contenu, x: number, y: number): EtatJeu => {
  const s = e.simulation!;
  const recolte: Contenu = { ...s.bilan.recolte };
  for (const [r, q] of Object.entries(c) as [IdRessource, number][]) recolte[r] = (recolte[r] ?? 0) + q;
  return avecSim(e, { stocks: [...s.stocks, { id: `don-${s.stocks.length}`, genre: 'sol', x, y, contenu: c }], bilan: { ...s.bilan, recolte } });
};
const metier = (e: EtatJeu, m: Partial<Record<IdMetier, number>>): EtatJeu => avecSim(e, { personnes: e.simulation!.personnes.map((p) => ({ ...p, metiers: { ...p.metiers, ...m } })) });
const allume = (e: EtatJeu): EtatJeu => ok(S.activerFours(e)).etat;
/** Un pays neuf, fours allumés, cet objet déjà bâti près de chez soi, et de quoi s'en servir. */
function pays(type: string, c: Contenu = {}, graine = 1): { e: EtatJeu; id: string; o: { x: number; y: number } } {
  const { e: e0, d } = avec(graine);
  const o = { x: d.x + 14, y: d.y + 14 };
  const pose = ok(M.poserExterieur(e0, { type, point: o })).etat;
  const x = pose.exterieurs.at(-1)!;
  const s = pose.simulation!;
  const e = allume(avecSim(pose, { faits: [...s.faits!, { id: x.id, genre: 'exterieur', type, x: x.x, y: x.y, qualite: 1 }] }));
  return { e: Object.keys(c).length ? donner(e, c, o.x + 4, o.y) : e, id: x.id, o };
}
const f = (e: EtatJeu) => S.lireFours(e)!.fours[0]!;
const a = (e: EtatJeu, r: IdRessource): number => S.quantiteDe(e, r);
/** Heure par heure, jusqu'à ce que ce soit vrai. */
function jusqua(e: EtatJeu, fin: (e: EtatJeu) => boolean, max = 24 * 8): EtatJeu {
  for (let i = 0; i < max; i++) { if (fin(e)) return e; e = S.avancer(e, 1); verifierComptes(e); }
  throw new Error(`jamais fini : ${JSON.stringify(f(e))}`);
}
const lancer = (e: EtatJeu, objetId: string, recette: string, encore = 0): EtatJeu => ok(S.lancerFournee(e, { objetId, recette, encore })).etat;
const matieres = (r: RecetteFour): Contenu => ({ ...r.materiaux, ...(r.chaleur && { charbon_bois: r.chaleur }) });

describe('éteints', () => {
  it('rien ne se lit, rien ne s’écrit, et l’on forge comme avant', () => {
    const e = ok(S.activerOutils(nouvelle(1))).etat;
    expect(S.lireFours(e)).toBeNull();
    expect(refus(S.lancerFournee(e, { objetId: 'x', recette: 'fer' }))).toMatch(/encore rien/);
    for (const r of [S.annulerFournee(e, 'x'), S.menerFournee(e, 'x'), S.reglerFournee(e, 'x', {}), S.reglerTri(e, 'diamant', 1)]) refus(r);
    const apres = jours(e, 2);
    expect(apres.simulation!.fours).toBeUndefined();
    expect(M.serialiser(apres)).not.toContain('fournees');
    for (const o of S.outils(e)!.offres) expect(o.cout).toEqual(coutRecette(FACONS[o.qualite]));
  });
  it('allumer deux fois ne change rien ; un pays sans four vit pareil', () => {
    const e = allume(nouvelle(1));
    expect(ok(S.activerFours(e)).etat).toBe(e);
    const { fours: _fours, ...avecFours } = jours(e, 2).simulation!;
    expect(avecFours).toEqual(jours(nouvelle(1), 2).simulation);
  });
});

describe('les tables', () => {
  it('les rendements voulus par le créateur', () => {
    const par = (id: 'fer' | 'or'): number => Object.values(RECETTES_FOUR[id].materiaux)[0]! / RECETTES_FOUR[id].produit.quantite;
    expect([par('fer'), par('or'), PIERRES.diamant.nombre]).toEqual([3, 12, 23]);
  });
  it('chaque recette rend au moins ce qu’elle consomme, sans créer de fortune', () => {
    const chaud = coutRessource('charbon_bois') / CHALEUR.charbon_bois;
    expect(coutRessource('charbon') / CHALEUR.charbon).toBe(chaud);
    for (const id of IDS_RECETTES_FOUR) {
      const r: RecetteFour = RECETTES_FOUR[id];
      const entre = Object.entries(r.materiaux).reduce((s, [x, q]) => s + q! * coutRessource(x as IdRessource), r.chaleur * chaud + (r.pieces ?? 0));
      const sort = r.meuble ? coutMeuble(r.meuble).total : r.produit.quantite * coutRessource(r.produit.ressource);
      // Fondre ses pièces n'en fait jamais naître : on y perd le charbon.
      if (r.pieces) { expect(sort, id).toBe(r.pieces); expect(sort, id).toBeLessThan(entre); continue; }
      expect(sort / entre, id).toBeGreaterThanOrEqual(1);
      expect(r.materiaux, id).not.toHaveProperty('charbon');
      // Le potier passe deux jours à tourner seize pots avec un peu de terre : presque tout le prix est son travail, comme dans la recette qui le fixe.
      // La tapisserie, six jours de tapissier : elle se revend à la moitié, comme tout meuble.
      // Chapitre 6, le verre et les serres : du sable, des graines, et surtout des journées. Le travail se compte donc aussi, et rien n'y rapporte plus que la meule à tuiles (1,45).
      if (/^(verre|bouteilles|serre_|grande_)/.test(id)) {
        const journees = (r.ouvrage + r.visites * r.visite + r.sortir) / 10;
        expect(sort / (entre + journees * METIERS[r.metiers[0]!].salaire), id).toBeLessThan(1.46);
        continue;
      }
      // Un habit simple, une journée de tailleur pour deux coupons : tout juste le double, comme dans la recette qui le fixe.
      // Le livre, quatre jours de copiste sur deux peaux et un cuir : le marchand le prend moins cher que la solde et la matière.
      expect(sort / entre, id).toBeLessThan(id === 'livre' ? 5 : r.atelier === 'etabli_orfevre' ? 3 : id === 'tapisserie' ? 3.5 : id === 'poterie' ? 2.5 : id === 'vetements' ? 2.01 : 2);
      if (id === 'livre') expect(sort * 0.75).toBeLessThan(entre + (r.ouvrage / 10) * METIERS.copiste.salaire);
    }
    for (const [p, x] of Object.entries(PIERRES)) expect(x.nombre * coutRessource(x.brute)).toBeLessThanOrEqual(coutRessource(p as IdRessource));
  });
  it('les cinq objets ont leur fiche et leur recette ; tout minerai a sa place dehors', () => {
    for (const id of ['meule_charbon', 'meule_briques', 'bas_fourneau', 'four_fondeur', 'puits_fortune'] as const) expect([MOBILIER[id].mode, RECETTES_EXTERIEUR[id]!.par]).toEqual(['pose', 'objet']);
    for (const r of ['minerai_fer', 'minerai_or', 'diamant_brut'] as const) expect(S.capaciteDe('tas_pierres')!.ressources).toContain(r);
    expect(S.capaciteDe('bucher')!.ressources).toContain('charbon_bois');
  });
});

describe('une fournée', () => {
  it('seul, du bois au charbon : il porte, allume, surveille et sort', () => {
    const { e: e0, id } = pays('meule_charbon', { bois: 20 });
    let e = lancer(e0, id, 'charbon_bois');
    const avant = a(e, 'bois');
    expect(f(e)).toMatchObject({ etat: 'charger', fournee: { annulable: true, sort: { quantite: 20 } } });
    const vues = new Set<string>();
    e = jusqua(e, (x) => { vues.add(f(x).etat); return f(x).etat === 'cuire'; });
    expect(e.simulation!.bilan.utilise.bois).toBeGreaterThanOrEqual(12);
    const debut = e.simulation!.pas;
    e = jusqua(e, (x) => { vues.add(f(x).etat); return f(x).etat === 'vide'; });
    expect([...vues]).toEqual(['charger', 'cuire', 'prete', 'vide']);
    expect(e.simulation!.pas - debut).toBeGreaterThanOrEqual(48 * 60 - 60);
    expect(a(e, 'charbon_bois')).toBe(20);
    expect(e.simulation!.bilan.fabrique.charbon_bois).toBe(20);
    expect(a(e, 'bois')).toBeLessThanOrEqual(avant - 12);
    // Il n'a pas appris un métier en regardant brûler du bois.
    expect(e.simulation!.personnes[0]!.metiers.charbonnier).toBeUndefined();
    expect(e.simulation!.fours!.fournees).toEqual([]);
  });
  // Ceux de l'élevage ont leurs essais à eux : `ateliers-elevage.test.ts`.
  it.each(IDS_RECETTES_FOUR.filter((id) => !ATELIERS[RECETTES_FOUR[id].atelier].mots))('« %s », par un homme du métier : les entrées et les sorties exactes', (recette) => {
    const r: RecetteFour = RECETTES_FOUR[recette];
    const c = matieres(r);
    const { e: e0, id } = pays(r.atelier, c);
    const la = metier(e0, { [r.metiers[0]!]: 1 });
    // Le lingot d'or n'existe qu'avec la mise à jour des maisons ; l'un des deux se paie en pièces.
    const depart = r.maisons ? avecSim(ok(S.activerDemeures(la)).etat, { pieces: 1500 }) : la;
    const avant = Object.fromEntries(Object.keys(c).map((x) => [x, a(depart, x as IdRessource)]));
    const e = jusqua(lancer(depart, id, recette), (x) => f(x).etat === 'vide');
    const { utilise, brule, fabrique } = e.simulation!.bilan;
    expect(fabrique[r.produit.ressource]).toBe(r.produit.quantite);
    for (const [x, q] of Object.entries(r.materiaux) as [IdRessource, number][]) if (x !== 'bois') expect([utilise[x], a(e, x)], x).toEqual([q, avant[x]! - q]);
    expect(brule.charbon_bois ?? 0).toBe(r.chaleur);
    if (r.maisons) expect(e.simulation!.pieces).toBe(1500 - (r.pieces ?? 0));
  });
  it('un joueur seul casse une brique sur cinq, et va plus lentement', () => {
    const r = RECETTES_FOUR.briques;
    const fin = (m: Partial<Record<IdMetier, number>>): [number, number] => {
      const { e, id } = pays('meule_briques', { ...r.materiaux });
      const x = jusqua(lancer(metier(e, m), id, 'briques'), (y) => f(y).etat === 'cuire');
      return [jusqua(x, (y) => f(y).etat === 'vide').simulation!.bilan.fabrique.briques!, x.simulation!.pas];
    };
    const [seul, artisan] = [fin({}), fin({ tuilier: 1 })];
    expect([seul[0], artisan[0]]).toEqual([9, 12]);
    expect(seul[1]).toBeGreaterThan(artisan[1]);
  });
  it('le charbon de la mine chauffe deux fois plus', () => {
    const { e, id } = pays('bas_fourneau', { minerai_fer: 12, charbon: 5 });
    const x = jusqua(lancer(e, id, 'bas_fer'), (y) => f(y).etat === 'vide');
    expect(x.simulation!.bilan.brule.charbon).toBe(2);
    expect(a(x, 'fer')).toBe(3);
    expect(a(x, 'charbon')).toBe(3);
  });
  it('personne n’y passe : une alerte, un sursis, et trois dixièmes de perdus', () => {
    const { e: e0, id } = pays('meule_charbon', { bois: 20 });
    let e = jusqua(lancer(e0, id, 'charbon_bois'), (x) => f(x).etat === 'cuire');
    e = avecSim(e, { importances: { fondre: 0 } });
    let vue = false;
    const debut = e.simulation!.fours!.fournees[0]!.allume!;
    e = jusqua(e, (x) => { vue ||= phrases(x).some((p) => p.startsWith('Personne ne surveille ta meule à charbon')); return f(x).etat === 'prete'; });
    expect(vue).toBe(true);
    expect(e.simulation!.pas - debut).toBeGreaterThanOrEqual(60 * 60);
    expect(f(e).fournee!.sort.quantite).toBe(Math.floor(26 * 0.8 * 0.7));
    expect(phrases(e)).toContain('Ta meule à charbon est prête : il reste à en sortir 14 paniers de charbon de bois.');
  });
  it('plusieurs à la suite, et l’on change d’avis', () => {
    const { e: e0, id } = pays('meule_charbon', { bois: 40 });
    let e = jusqua(lancer(e0, id, 'charbon_bois', 1), (x) => a(x, 'charbon_bois') === 20);
    expect(f(e).fournee).toMatchObject({ encore: 0, etape: 'charger' });
    e = jusqua(e, (x) => Object.keys(x.simulation!.fours!.fournees[0]!.apporte).length > 0);
    const { id: fid } = f(e).fournee!;
    expect(refus(S.lancerFournee(e, { objetId: id, recette: 'charbon_bois' }))).toMatch(/déjà une fournée/);
    expect(ok(S.reglerFournee(e, fid, { encore: 3, priorite: 3 })).etat.simulation!.fours!.fournees[0]).toMatchObject({ encore: 3, priorite: 3 });
    const libre = ok(S.annulerFournee(e, fid)).etat;
    expect(f(libre).etat).toBe('vide');
    verifierComptes(libre);
    const feu = jusqua(e, (x) => f(x).etat === 'cuire');
    expect(refus(S.annulerFournee(feu, fid))).toMatch(/au feu/);
  });
  it('« m’en occuper maintenant » passe avant le reste', () => {
    const { e, id } = pays('meule_charbon', { bois: 20 });
    const x = lancer(e, id, 'charbon_bois');
    const y = S.avancer(ok(S.menerFournee(x, x.simulation!.fours!.fournees[0]!.id)).etat, 0.1);
    expect(y.simulation!.personnes[0]!.activite.cle).toBe(`d:four/${x.simulation!.fours!.fournees[0]!.id}`);
    expect(f(y).fournee!.personneId).toBe(S.ID_JOUEUR);
  });
  it('le four enlevé : on peut revenir en arrière six heures, puis tout ce qu’il contenait est rendu', () => {
    const { e: e0, id } = pays('bas_fourneau', { minerai_fer: 12, charbon_bois: 3 });
    const plein = jusqua(lancer(e0, id, 'bas_fer'), (x) => (x.simulation!.fours!.fournees[0]!.apporte.minerai_fer ?? 0) > 0);
    const sans: EtatJeu = { ...plein, exterieurs: plein.exterieurs.filter((x) => x.id !== id) };
    const peu = S.avancer(sans, 1);
    expect(peu.simulation!.fours!.fournees).toHaveLength(1);
    verifierComptes(peu);
    for (const e of [S.avancer(peu, 12), Array.from({ length: 12 }).reduce((x: EtatJeu) => S.avancer(x, 1), peu)]) {
      expect(e.simulation!.fours!.fournees).toEqual([]);
      expect(a(e, 'minerai_fer')).toBe(12);
      verifierComptes(e);
    }
  });
});

describe('ce qui bloque, en clair', () => {
  it('sans combustible', () => {
    const { e, id } = pays('bas_fourneau', { minerai_fer: 12 });
    const x = jours(lancer(e, id, 'bas_fer'), 1);
    const raison = 'Plus de charbon pour ton bas fourneau : il faut encore 3 paniers de charbon de bois, ou 2 paniers de charbon de la mine. Une meule à charbon en fait avec du bois.';
    expect(f(x).fournee).toMatchObject({ etape: 'charger', raison });
    expect(phrases(x).filter((p) => p === raison)).toHaveLength(1);
    // Dit dès le départ, avant même d'avoir porté le minerai.
    expect(phrases(lancer(e, id, 'bas_fer')).filter((p) => p === raison)).toHaveLength(1);
    verifierComptes(x);
  });
  it('sans matière, sans fondeur, trop près d’un toit, pas encore bâti', () => {
    const { e, id } = pays('bas_fourneau');
    expect(f(lancer(e, id, 'bas_fer')).fournee!.raison).toBe('Il manque 12 morceaux de minerai de fer pour cette fournée : un mineur en trouve sous la montagne.');
    expect(refus(S.lancerFournee(e, { objetId: id, recette: 'fer' }))).toMatch(/ne sait pas/);
    const grand = pays('four_fondeur');
    expect(refus(S.lancerFournee(grand.e, { objetId: grand.id, recette: 'fer' }))).toBe('Il faut un fondeur pour allumer ce four : engage-en un, ou prends une leçon.');
    const { e: m, id: mid, o } = pays('meule_charbon');
    const chez = ok(tracerPiece(m, { x: o.x + 3, y: o.y - 2 }, { x: o.x + 7, y: o.y + 2 }, { mur: 'bois', toit: 'chaume', sol: 'bois' })).etat;
    expect(refus(S.lancerFournee(chez, { objetId: mid, recette: 'charbon_bois' }))).toMatch(/trop près d’un toit/);
    const neuf = avecSim(m, { faits: m.simulation!.faits!.filter((x) => x.id !== mid) });
    expect(refus(S.lancerFournee(neuf, { objetId: mid, recette: 'charbon_bois' }))).toBe('Ta meule à charbon n’est pas encore bâtie.');
    expect(f(neuf).bati).toBe(false);
  });
});

describe('bâtir', () => {
  const chantier = (type: string, c: Contenu, m: Partial<Record<IdMetier, number>> = {}): { e: EtatJeu; id: string } => {
    const { e, d } = avec(1);
    const x = ok(M.poserExterieur(allume(metier(e, m)), { type, point: { x: d.x + 14, y: d.y + 14 } })).etat;
    return { e: donner(x, c, d.x + 18, d.y + 14), id: x.exterieurs.at(-1)!.id };
  };
  it('un puits de fortune, seul, en un jour et demi de travail quand tout est à pied d’œuvre', () => {
    const { e: e0, id } = chantier('puits_fortune', { pierre: 20, bois: 6 });
    let e = e0;
    let n = 0;
    while (!S.estFait(e, id) && n < 8) { e = jours(e, 0.5); n += 0.5; }
    expect(n).toBeGreaterThanOrEqual(1.5);
    expect(n).toBeLessThanOrEqual(3);
    verifierComptes(e);
  });
  it('un four de fondeur ne se bâtit pas sans briques, même par un maçon', () => {
    const { e, id } = chantier('four_fondeur', { argile: 10, pierre: 8, cuir: 1 }, { macon: 1 });
    const x = jours(e, 4);
    expect(S.estFait(x, id)).toBe(false);
    expect(S.devisChantier(x, id)!.materiaux.find((l) => l.ressource === 'briques')).toMatchObject({ voulu: 24, reste: 24, enReserve: 0 });
    const avecBriques = chantier('four_fondeur', { briques: 24, argile: 10, pierre: 8, cuir: 1 }, { macon: 1 });
    expect(S.estFait(jours(avecBriques.e, 9), avecBriques.id)).toBe(true);
  });
});

describe('dégrossir', () => {
  it('vingt-trois diamants bruts pour un diamant, à terre, par un orfèvre', () => {
    const { e, d } = avec(1);
    const x = ok(S.reglerTri(donner(allume(e), { diamant_brut: 30 }, d.x + 16, d.y + 16), 'diamant', 2)).etat;
    expect(S.lireFours(x)!.pierres).toMatchObject([{ pierre: 'diamant', brutes: 30, garder: 2, raison: 'Il faut un orfèvre ou un tailleur de pierre pour dégrossir les diamants bruts.' }]);
    expect(a(jours(x, 1), 'diamant_brut')).toBe(30);
    const y = jours(metier(x, { orfevre: 1 }), 2);
    expect([a(y, 'diamant'), a(y, 'diamant_brut')]).toEqual([1, 7]);
    verifierComptes(y);
    expect(ok(S.reglerTri(y, 'diamant', 0)).etat.simulation!.fours).toEqual({ fournees: [] });
  });
});

describe('la forge', () => {
  const forge = (c: Contenu): EtatJeu => {
    const { e, d } = avec(1);
    let x = metier(allume(ok(S.activerOutils(e)).etat), { forgeron: 1 });
    const p = { x: d.x + 12, y: d.y + 12 };
    const poses = [['foyer', 0], ['enclume', 1.2], ['soufflet_forge', 2.4]] as const;
    x = { ...x, meubles: [...x.meubles, ...poses.map(([type, dx], i) => ({ id: `forge-${i}`, type, maisonId: null, x: p.x + dx, y: p.y, angle: 0, modele: 0, graine: i }) as never)] };
    x = avecSim(x, { faits: [...x.simulation!.faits!, ...poses.map(([type, dx], i) => ({ id: `forge-${i}`, genre: 'meuble' as const, type, x: p.x + dx, y: p.y, qualite: 1 }))] });
    return donner(x, c, d.x + 16, d.y + 16);
  };
  const offre = (e: EtatJeu, outil: string, qualite: string) => S.outils(e)!.offres.find((o) => o.outil === outil && o.qualite === qualite)!;
  it('marche au charbon de bois, avec des barres ; les prix ne bougent pas', () => {
    const e = forge({ bois: 10, fer: 1, acier: 2, charbon_bois: 4 });
    for (const [o, q] of [['hache', 'fer'], ['hache', 'acier'], ['pelle', 'bronze']] as const) expect(offre(e, o, q).cout).toMatchObject({ total: coutRecette(FACONS[q]).total, jours: FACONS[q].jours });
    expect(offre(e, 'hache', 'fer').cout.materiaux).toEqual({ bois: 1, fer: 1, charbon_bois: 2 });
    expect(offre(e, 'pelle', 'bronze').raison).toBe('Il manque 3 barres de bronze pour une pelle de bronze.');
    let x = ok(S.commanderOutil(e, { outil: 'hache', qualite: 'fer' })).etat;
    x = jours(ok(S.commanderOutil(x, { outil: 'hache', qualite: 'acier' })).etat, 3);
    expect(x.simulation!.outils!.liste.filter((o) => o.outil === 'hache').map((o) => o.qualite)).toEqual(expect.arrayContaining(['fer', 'acier']));
    expect([a(x, 'charbon_bois'), a(x, 'acier'), a(x, 'fer')]).toEqual([0, 0, 0]);
    verifierComptes(x);
  });
  it('prend celui de la mine à défaut ; sans l’un ni l’autre, elle le dit', () => {
    expect(offre(forge({ bois: 5, fer: 1, charbon: 1 }), 'hache', 'fer')).toMatchObject({ possible: true, cout: { materiaux: { charbon: 1 } } });
    expect(offre(forge({ bois: 5, fer: 1 }), 'hache', 'fer').raison).toBe('Il manque 2 paniers de charbon de bois pour une hache de fer.');
    const m = ouvrir(forge({ charbon_bois: 1, charbon: 3 }));
    expect([combustiblePour(m, 4), combustiblePour(m, 7), combustiblePour(m, 8)]).toEqual([{ charbon_bois: 1, charbon: 2 }, { charbon_bois: 1, charbon: 3 }, null]);
  });
});

describe('la sauvegarde', () => {
  const relire = (texte: string): EtatJeu => ok(M.deserialiser(texte) as { ok: true; etat: EtatJeu }).etat;
  it('une fournée en cours se rouvre à chaque étape, et finit pareil', () => {
    const { e: e0, id } = pays('meule_charbon', { bois: 20 });
    let e = lancer(e0, id, 'charbon_bois', 2);
    for (const etape of ['charger', 'cuire', 'prete'] as const) {
      e = jusqua(e, (x) => f(x).etat === etape);
      const lu = relire(M.serialiser(e));
      expect(lu.simulation!.fours).toEqual(e.simulation!.fours);
      expect(S.avancer(lu, 5).simulation!.fours).toEqual(S.avancer(e, 5).simulation!.fours);
    }
  });
  it('une recette que le jeu ne connaît plus est écartée, et rend ce qu’elle tenait', () => {
    const { e: e0, id } = pays('bas_fourneau', { minerai_fer: 12 });
    const e = jusqua(lancer(e0, id, 'bas_fer'), (x) => x.simulation!.fours!.fournees[0]!.apporte.minerai_fer === 12);
    const s = e.simulation!;
    const lu = relire(M.serialiser(avecSim(e, { fours: { fournees: [{ ...s.fours!.fournees[0]!, recette: 'licorne' }] } })));
    expect(f(lu)).toMatchObject({ etat: 'vide' });
    const x = S.avancer(lu, 0.1);
    expect([x.simulation!.fours!.fournees.length, a(x, 'minerai_fer')]).toEqual([0, 12]);
    verifierComptes(x);
  });
  it('le découpage du temps n’y change rien', () => {
    const { e, id } = pays('meule_charbon', { bois: 20 });
    const x = lancer(e, id, 'charbon_bois');
    let y = x;
    for (let i = 0; i < 30; i++) y = S.avancer(y, 1);
    expect(S.avancer(x, 30).simulation!.fours).toEqual(y.simulation!.fours);
    expect(travailDe(ouvrir(x), 'd:four/tri')).toBeNull();
    expect(fermer(ouvrir(y))).toBe(y);
  });
});
