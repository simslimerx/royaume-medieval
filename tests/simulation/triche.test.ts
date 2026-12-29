import { describe, expect, it } from 'vitest';
import type { EtatJeu } from '../../src/jeu/contrat';
import { ficheDe } from '../../src/jeu/interface/fiches';
import { ressourcesADonner } from '../../src/jeu/interface/tiroirs/triche';
import * as M from '../../src/modele';
import * as S from '../../src/simulation';
import * as F from '../../src/jeu/banc/ferme';
import { maisonAuLit } from './feu-dedans';
import { nouvelle, ok, phrases, refus } from './joueur';

S.lecturesSeveres(true);
const allumer = (e: EtatJeu, r: Parameters<typeof S.reglerTriche>[1] = {}): EtatJeu => ok(S.reglerTriche(e, { allumee: true, ...r })).etat;
const lui = (e: EtatJeu) => e.simulation!.personnes.find((p) => p.id === S.ID_JOUEUR)!;
const relue = (e: EtatJeu): EtatJeu => ok(M.deserialiser(M.serialiser(e)) as { ok: true; etat: EtatJeu }).etat;
const { e: chez, coin } = maisonAuLit();
/** Heures de jeu pour finir la fabrication d'un coffre commandé dans la maison. */
function finir(e: EtatJeu): { heures: number; e: EtatJeu } {
  e = ok(M.poserMeuble(e, { type: 'tabouret', point: { x: coin.x + 1.2, y: coin.y + 1.2 }, angle: 0 })).etat;
  const id = e.meubles.at(-1)!.id;
  e = S.avancer(e, 1 / 60);
  e = ok(S.ordonner(e, S.ID_JOUEUR, { genre: 'chantier', chantierId: id })).etat;
  for (let k = 1; k < 3000; k++) { e = S.avancer(e, 1 / 60); if (S.estFait(e, id)) return { heures: k / 60, e }; }
  throw new Error('jamais fini');
}

describe('la triche', { timeout: 200_000 }, () => {
  it('éteinte, la partie est exactement la même, au souvenir près', () => {
    const jamais = S.avancer(chez, 72);
    expect(jamais.simulation).not.toHaveProperty('triche');
    const eteinte = ok(S.reglerTriche(allumer(chez, { vite: 20, sansBesoins: undefined }), { allumee: undefined })).etat;
    const { triche, ...reste } = S.avancer(eteinte, 72).simulation!;
    expect(triche).toEqual({ vite: 20, fois: 1 });
    expect(reste).toEqual(jamais.simulation);
    for (const r of [S.donnerRessource(chez, 'bois', 5), S.toutRemplir(chez), S.donnerRessource(eteinte, 'bois', 5), S.donnerCeQuiManque(chez, 'x')]) expect(refus(r)).toMatch(/éteinte/);
  });
  it('se garde et se relit ; ce qui est illisible s’oublie ; le découpage du temps n’y change rien', () => {
    const e = allumer(chez, { vite: 10, ouvriers: true, sansBesoins: true, gensSansBesoins: true });
    expect(relue(e).simulation).toEqual(e.simulation);
    const texte = M.serialiser(e).replace('"vite":10', '"vite":7');
    expect(ok(M.deserialiser(texte) as { ok: true; etat: EtatJeu }).etat.simulation!.triche).toEqual({ allumee: true, ouvriers: true, sansBesoins: true, gensSansBesoins: true, fois: 4 });
    let petit = e;
    for (let k = 0; k < 96; k++) petit = S.avancer(petit, 0.5);
    expect(petit.simulation).toEqual(S.avancer(e, 48).simulation);
  });
  it('donne : dans une réserve qui en veut, sinon à ses pieds ; les pièces dans la bourse', () => {
    const e = allumer(chez);
    const total = (x: EtatJeu, r: 'planches' | 'pain'): number => S.quantiteDe(x, r);
    const f = ok(S.donnerRessource(e, 'planches', 50)).etat;
    expect(total(f, 'planches')).toBe(total(e, 'planches') + 50);
    const tas = f.simulation!.stocks.find((s) => !e.simulation!.stocks.some((x) => x.id === s.id))!;
    expect(Math.hypot(tas.x - lui(f).x, tas.y - lui(f).y)).toBeLessThan(5);
    expect(total(ok(S.donnerRessource(e, 'pain', 400)).etat, 'pain')).toBe(total(e, 'pain') + 400);
    const huche = ok(M.poserMeuble(e, { type: 'huche_pain', point: { x: coin.x + 1, y: coin.y + 1 }, angle: 0 })).etat;
    const faite = ok(S.reglerTriche({ ...huche, simulation: { ...huche.simulation!, faits: [...huche.simulation!.faits!, { id: huche.meubles.at(-1)!.id, genre: 'meuble', type: 'huche_pain', x: coin.x + 1, y: coin.y + 1, qualite: 1 }] } } as EtatJeu, {})).etat;
    const g = ok(S.donnerRessource(faite, 'pain', 400)).etat;
    expect(S.stockDeLObjet(g, huche.meubles.at(-1)!.id)!.contenu.pain).toBeGreaterThan(5);
    expect(ok(S.donnerRessource(e, 'pieces', 100)).etat.simulation!.pieces).toBe(e.simulation!.pieces + 100);
    for (const q of [0, -3, 1.5, 1e9, NaN]) expect(refus(S.donnerRessource(e, 'bois', q))).toMatch(/quantité/);
  });
  it('laisse sa marque : une fois par don et par effet allumé, jamais pour le menu, et pour toujours', () => {
    const dit = (e: EtatJeu): string | null => S.direTriche(e.simulation);
    const regler = (e: EtatJeu, r: Parameters<typeof S.reglerTriche>[1]): EtatJeu => ok(S.reglerTriche(e, r)).etat;
    expect(dit(chez)).toBeNull();
    let e = allumer(chez);
    expect(dit(e)).toBeNull();
    e = ok(S.donnerRessource(e, 'bois', 500)).etat;
    expect(dit(e)).toBe('Triche utilisée 1 fois');
    refus(S.donnerRessource(e, 'bois', 0));
    e = regler(regler(e, { sansBesoins: true }), { sansBesoins: undefined });
    expect(dit(e)).toBe('Triche utilisée 2 fois');
    e = regler(regler(e, { vite: 5 }), { vite: 20 });
    expect(dit(e)).toBe('Triche utilisée 3 fois');
    e = regler(regler(e, { vite: undefined }), { allumee: undefined });
    expect(dit(relue(S.avancer(e, 24)))).toBe('Triche utilisée 3 fois');
  });
  it('une partie d’avant ce compte : dite sans nombre si un effet y est réglé, sinon rien ; et la marque reste', () => {
    const avec = (triche: S.EtatTriche): EtatJeu => ({ ...chez, simulation: { ...chez.simulation!, triche } });
    expect([{}, { allumee: true as const }].map((t) => S.direTriche(avec(t).simulation))).toEqual([null, null]);
    const vieille = relue(avec({ allumee: true, sansBesoins: true }));
    expect(S.direTriche(vieille.simulation)).toBe('Triche utilisée');
    const coupee = ok(S.reglerTriche(vieille, { sansBesoins: undefined, allumee: undefined })).etat;
    expect(S.direTriche(relue(coupee).simulation)).toBe('Triche utilisée');
    expect(S.direTriche(ok(S.donnerRessource(vieille, 'bois', 1)).etat.simulation)).toBe('Triche utilisée');
  });
  it('donne ce qui manque à un chantier, depuis sa fiche', () => {
    let e = allumer(nouvelle(1));
    const d = M.carteDe(e)!.depart;
    e = S.avancer(ok(M.poserExterieur(e, { type: 'puits', point: { x: d.x + 12, y: d.y + 12 } })).etat, 1 / 60);
    const id = e.exterieurs.at(-1)!.id;
    expect(S.devisChantier(e, id)!.materiaux.some((l) => l.manque > 0)).toBe(true);
    expect(JSON.stringify(ficheDe(e, { exterieurId: id }))).toContain('Donner ce qui manque');
    const f = ok(S.donnerCeQuiManque(e, id)).etat;
    expect(S.devisChantier(f, id)!.materiaux.every((l) => l.manque < 1e-6)).toBe(true);
    expect(JSON.stringify(ficheDe(f, { exterieurId: id }))).not.toContain('Donner ce qui manque');
    expect(refus(S.donnerCeQuiManque(f, id))).toMatch(/manque rien/);
  });
  it('il travaille plus vite, et marche trois fois plus vite au plus', () => {
    const [normal, cinq, vingt] = [finir(chez), finir(allumer(chez, { vite: 5 })), finir(allumer(chez, { vite: 20 }))].map((x) => x.heures) as [number, number, number];
    expect(cinq).toBeLessThan(normal / 2.5);
    expect(vingt).toBeLessThan(cinq);
    const marche = (e: EtatJeu): number => { const d = M.carteDe(e)!.depart; let f = ok(S.allerA(e, { x: d.x + 4, y: d.y + 36 })).etat; const p = lui(f); f = S.avancer(f, 2 / 60); return Math.hypot(lui(f).x - p.x, lui(f).y - p.y); };
    const rapport = marche(allumer(chez, { vite: 20 })) / marche(chez);
    expect(rapport).toBeGreaterThan(1.8);
    expect(rapport).toBeLessThan(3.2);
  });
  it('sans besoins : dix jours sans manger, boire ni dormir, sans une alerte de faim, et sans entamer les vivres', () => {
    let e = allumer(nouvelle(1), { sansBesoins: true });
    const pain = S.quantiteDe(e, 'pain');
    const vus = new Set<string>();
    for (let k = 0; k < 240; k++) { e = S.avancer(e, 1); vus.add(lui(e).activite.genre); }
    for (const g of ['manger', 'boire', 'dormir', 'se_chauffer', 'souffler']) expect(vus.has(g), g).toBe(false);
    expect(S.quantiteDe(e, 'pain')).toBe(pain);
    expect(lui(e).besoins).toMatchObject({ faim: 0, sommeil: 0, froid: 0, repos: 0 });
    expect(lui(e).sante).toBe(1);
    expect(phrases(e).filter((p) => /nourriture|faim|soif|dormir|froid/.test(p))).toEqual([]);
    // Rallumés, ses besoins reviennent.
    expect(lui(S.avancer(ok(S.reglerTriche(e, { sansBesoins: undefined })).etat, 5)).besoins.faim).toBeGreaterThan(0.05);
  });
  it('ses gens et ses bêtes : à part, et « Tout remplir » une fois', () => {
    const f = F.ferme({ l: 24, h: 24, etable: 12 });
    let e = F.regler(f.e, { troupes: [F.troupe('vache', 3)] });
    e = { ...e, simulation: { ...e.simulation!, personnes: e.simulation!.personnes.map((p) => ({ ...p, besoins: { ...p.besoins, faim: 0.7, sommeil: 0.6 }, sante: 0.5 })) } };
    const vaches = (x: EtatJeu) => x.simulation!.elevage!.enclos[0]!.troupes[0]!;
    const seul = allumer(e, { sansBesoins: true });
    expect(lui(seul).besoins.faim).toBe(0);
    const autre = seul.simulation!.personnes.find((p) => p.statut === 'solde');
    if (autre) expect(autre.besoins.faim).toBe(0.7);
    const plein = ok(S.toutRemplir(allumer(e))).etat;
    for (const p of plein.simulation!.personnes) if (p.statut !== 'libre') expect([p.besoins.faim, p.besoins.sommeil, p.sante]).toEqual([0, 0, 1]);
    expect(vaches(plein)).toMatchObject({ faim: 0, etat: 1 });
    const g = S.avancer(allumer(e, { gensSansBesoins: true }), 24 * 5);
    expect(vaches(g).etat).toBeCloseTo(1, 2);
    expect(vaches(g).faim).toBeLessThan(0.1);
  });
  it('la liste : le plus demandé d’abord, chaque ressource une seule fois, et l’on cherche sans accents', () => {
    const l = ressourcesADonner();
    expect(l[0]).toEqual({ titre: 'D’abord', choix: ['bois', 'pierre', 'pain', 'pieces', 'planches', 'paille', 'clous'] });
    const tous = l.flatMap((f) => f.choix);
    expect(new Set(tous).size).toBe(tous.length);
    expect(tous).not.toContain('mithril');
    expect(ressourcesADonner('emeraude').flatMap((f) => f.choix)).toContain('emeraude');
    expect(ressourcesADonner('zzz')).toEqual([]);
  });
});
