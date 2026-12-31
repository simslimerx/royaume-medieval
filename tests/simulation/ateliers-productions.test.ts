import { beforeAll, describe, expect, it } from 'vitest';
import { climatPour, generateur } from '../../src/carte';
import type { EtatJeu } from '../../src/jeu/contrat';
import { unAtelier } from '../../src/jeu/banc/ateliers';
import { avecSim, donner } from '../../src/jeu/banc/ferme';
import type { IdRessource } from '../../src/donnees/ressources';
import * as M from '../../src/modele';
import * as S from '../../src/simulation';

/** LA FILE DES ATELIERS ET LES PRODUCTIONS DU CHAPITRE 6 : chaque lot marchait seul ; ici, ce qu'ils se doivent l'un à l'autre. */
beforeAll(() => M.brancherCarte(generateur, climatPour));
const ok = (r: S.ResultatTache): EtatJeu => { if (!r.ok) throw new Error(r.raison); return r.etat; };
/** Plus rien de ces matières, nulle part. */
const sans = (e: EtatJeu, ...l: IdRessource[]): EtatJeu => avecSim(e, { stocks: e.simulation!.stocks.map((s) => ({ ...s, contenu: Object.fromEntries(Object.entries(s.contenu).filter(([r]) => !l.includes(r as IdRessource))) })) });
const four = (e: EtatJeu, id: string) => S.lireFours(e)!.fours.find((f) => f.objetId === id)!;

describe('le four de verrier', () => {
  it('le verrier laisse le charbon à ce que le joueur a commandé : ses bouteilles ne le brûlent pas', () => {
    const { e: garni, id, p } = unAtelier('four_verrier');
    // De quoi chauffer des bouteilles (8), pas le verre commandé (12).
    const e = donner(donner(sans(garni, 'charbon_bois', 'charbon', 'sable'), 'charbon_bois', 9, { x: p.x + 3, y: p.y + 3 }), 'sable', 40, { x: p.x + 4, y: p.y + 3 });
    const libre = S.avancer(e, 6);
    expect(four(libre, id).fournee?.recette, 'sans rien de commandé, il fait des bouteilles').toBe('bouteilles');
    let c = ok(S.commanderOuvrage(e, { objetId: id, recette: 'verre' }));
    expect(four(c, id).file).toMatchObject([{ recette: 'verre', attend: 'matiere', manque: 'charbon_bois' }]);
    c = S.avancer(c, 6);
    expect(four(c, id).fournee).toBeUndefined();
    c = S.avancer(donner(c, 'charbon_bois', 6, { x: p.x + 3, y: p.y + 4 }), 2);
    expect(four(c, id).fournee?.recette).toBe('verre');
  });
});

describe('le pressoir', () => {
  it('commandé, le vin commence dès le premier panier, et personne ne remet ce raisin à terre', () => {
    const { e: garni, id, p } = unAtelier('pressoir', { artisan: false });
    const e = sans(garni, 'raisin');
    let c = ok(S.commanderOuvrage(e, { objetId: id, recette: 'vin' }));
    expect(four(c, id)).toMatchObject({ file: [{ recette: 'vin', attend: 'matiere', manque: 'raisin' }] });
    c = donner(c, 'raisin', 4, { x: p.x + 3, y: p.y + 3 });
    c = S.avancer(c, 2);
    expect(four(c, id).fournee).toMatchObject({ recette: 'vin', etape: 'charger' });
    const f = four(c, id).fournee!.id;
    // Un autre vin demandé à quelqu'un d'autre attend derrière : le premier garde le pressoir et son raisin.
    c = ok(S.commanderOuvrage(c, { objetId: id, recette: 'vin', pour: S.ID_JOUEUR }));
    c = S.avancer(donner(c, 'raisin', 2, { x: p.x + 3, y: p.y + 3 }), 30);
    expect(four(c, id).fournee?.id).toBe(f);
  });
});

it('les graines des champs ne se mettent jamais de côté pour une serre', () => {
  const { e: garni, id, p } = unAtelier('petite_serre');
  let e = donner(sans(garni, 'graines_plants'), 'graines_plants', 2, { x: p.x + 4, y: p.y + 4 });
  e = ok(S.commanderOuvrage(e, { objetId: id, recette: 'serre_legumes' }));
  e = S.avancer(e, 24 * 5);
  expect(four(e, id).file).toMatchObject([{ recette: 'serre_legumes', attend: 'matiere' }]);
  expect(e.simulation!.fours!.file!.some((o) => o.acquis)).toBe(false);
});

it('ce qui attend un niveau plus haut se refuse, avec sa raison', () => {
  const { e: haut, id } = unAtelier('table_couture');
  const e = avecSim(haut, { richesse: { ...haut.simulation!.richesse!, niveau: 1, rang: 1 } });
  const r = S.commanderOuvrage(e, { objetId: id, recette: 'habits_cour' });
  expect(r).toMatchObject({ ok: false, raison: expect.stringMatching(/^Cet ouvrage attend le niveau \d+\.$/) });
});

it('ce que chaque lot ajoute à la partie s’enregistre ensemble et se relit tel quel', () => {
  const { e: base, id } = unAtelier('table_couture');
  let e = ok(S.commanderOuvrage(base, { objetId: id, recette: 'vetements', combien: 2 }));
  e = ok(S.commanderOuvrage(e, { objetId: id, recette: 'manteaux' }));
  const moi = e.simulation!.personnes[0]!;
  const lit = e.meubles[0]!.id;
  e = avecSim(e, {
    personnes: e.simulation!.personnes.map((x) => (x === moi ? { ...x, litReserve: lit } : x)),
    vin: { depuis: 1, millesimes: [{ an: 0, quantite: 3, age: 0.5 }], verres: {} }, marchandDoit: { reste: 90, part: 20 },
    roles: { ...e.simulation!.roles!, habits: { [moi.id]: 'vetements' } },
  });
  const r = M.deserialiser(M.serialiser(e));
  if (!r.ok) throw new Error(r.raison);
  const [a, b] = [e.simulation!, r.etat.simulation!];
  expect(b.fours).toEqual(a.fours);
  expect(b.fours!.file!.length).toBeGreaterThan(0);
  expect(b.personnes[0]!.litReserve).toBe(lit);
  expect(b.vin).toEqual(a.vin);
  expect(b.marchandDoit).toEqual(a.marchandDoit);
  expect(b.roles?.habits).toEqual(a.roles?.habits);
  // Rien de perdu ailleurs non plus.
  expect(JSON.parse(M.serialiser(r.etat)).simulation).toEqual(JSON.parse(M.serialiser(e)).simulation);
});
