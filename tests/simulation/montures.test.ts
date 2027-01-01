import { beforeAll, describe, expect, it, vi } from 'vitest';
import { climatPour, generateur } from '../../src/carte';
import { MEUBLES } from '../../src/donnees/meubles';
import { BIJOUX, IDS_MONTURES, MONTURES } from '../../src/donnees/recettes';
import type { IdRessource } from '../../src/donnees/ressources';
import { coutBijou, coutRessource } from '../../src/economie';
import type { EtatJeu } from '../../src/jeu/contrat';
import { unAtelier } from '../../src/jeu/banc/ateliers';
import * as M from '../../src/modele';
import * as S from '../../src/simulation';
import { MONTAGES, RECETTES_FOUR } from '../../src/simulation/donnees/fours';
import { IDS_PORTABLES } from '../../src/simulation/donnees/habits';
import { misDeCote } from '../../src/simulation/cote';
import { ENTIERES } from '../../src/simulation/stocks';
import { relireFours } from '../../src/simulation/fours-etat';
import { avecSim, donner, engager } from './ferme';
import { ok, refus } from './joueur';
import { verifierComptes } from './verifier';

/** Les bijoux à pierre en deux temps (version A, choix du créateur) : la monture et la pierre d'abord, puis le bijou. Cahier : `maquettes-composants/DECISIONS-COMPOSANTS.md`. */
vi.setConfig({ testTimeout: 120_000, hookTimeout: 120_000 });
let etabli: ReturnType<typeof unAtelier>;
beforeAll(() => { M.brancherCarte(generateur, climatPour); etabli = unAtelier('etabli_orfevre', { garni: false }); });
type Quoi = Partial<Record<IdRessource, number>>;
/** Le même pays, l'orfèvre à la solde, avec cela à terre dans la maison. Un coffre garde tout. */
const avec = (quoi: Quoi, base: EtatJeu = etabli.e): EtatJeu => Object.entries(quoi).reduce((e, [r, q], i) => donner(e, r as IdRessource, q, { x: etabli.p.x + 3.4 + (i % 3), y: etabli.p.y + 3 + i }), base);
const vue = (e: EtatJeu): S.VueFour => S.lireFours(e)!.fours.find((f) => f.objetId === etabli.id)!;
const laFile = (e: EtatJeu): (string | number | undefined)[][] => vue(e).file.map((o) => [o.recette, o.combien, o.afin]);
const commander = (e: EtatJeu, recette: string, combien = 1): EtatJeu => ok(S.commanderOuvrage(e, { objetId: etabli.id, recette, combien })).etat;
const dabord = (e: EtatJeu, recette: string, combien = 1): EtatJeu => ok(S.commanderAvecDabord(e, { objetId: etabli.id, recette, combien })).etat;
const fait = (e: EtatJeu, r: IdRessource): number => e.simulation!.bilan.fabrique[r] ?? 0;
const utilise = (e: EtatJeu, r: IdRessource): number => e.simulation!.bilan.utilise[r] ?? 0;
const enTout = (e: EtatJeu, r: IdRessource): number => [...e.simulation!.stocks.map((s) => s.contenu), ...e.simulation!.personnes.map((p) => p.porte), ...(e.simulation!.fours?.fournees ?? []).filter((f) => f.etape === 'charger').map((f) => f.apporte)].reduce((n, x) => n + (x[r] ?? 0), 0);
function jusqua(e: EtatJeu, quoi: (e: EtatJeu) => boolean, heures = 24 * 12): EtatJeu {
  for (let h = 0; h < heures && !quoi(e); h++) e = S.avancer(e, 1);
  expect(quoi(e)).toBe(true);
  verifierComptes(e);
  return e;
}
/** Une ancienne partie, telle que l'écrivait le jeu d'avant. */
const ancienne = (e: EtatJeu, fours: object): EtatJeu => avecSim(e, { fours: relireFours(JSON.parse(JSON.stringify(fours)))! });
const fournee = (recette: string, plus: object = {}): object => ({ id: 'fournee-900', objetId: etabli.id, recette, etape: 'charger', priorite: 2, apporte: {}, fait: 0, ...plus });

describe('les pièces', () => {
  it('une pièce vaut son métal et son travail ; le prix des bijoux n’a pas bougé, et pièces et assemblage n’y dépassent pas', () => {
    expect(IDS_MONTURES).toHaveLength(4);
    for (const [bijou, [monture, n]] of Object.entries(MONTAGES) as [keyof typeof MONTAGES, readonly [keyof typeof MONTURES, number]][]) {
      const metal = Object.entries(MONTURES[monture].materiaux).reduce((s, [x, q]) => s + coutRessource(x as IdRessource) * q, 0);
      expect(coutRessource(monture), monture).toBeGreaterThan(metal);
      const pierres = Object.entries(BIJOUX[bijou].materiaux).filter(([x]) => x !== 'or' && x !== 'argent').reduce((s, [x, q]) => s + coutRessource(x as IdRessource) * q, 0);
      expect(n * coutRessource(monture) + pierres, bijou).toBeLessThan(coutBijou(bijou).total);
      expect(coutRessource(bijou)).toBeCloseTo(coutBijou(bijou).total);
    }
  });
  it('ce ne sont pas des bijoux : on ne les porte pas, et le marchand n’en achète pas', () => {
    const e = avec({ monture_chaine: 2, monture_anneau: 1 });
    for (const r of IDS_MONTURES) { expect(IDS_PORTABLES as readonly string[]).not.toContain(r); expect(S.ilAchete(r)).toBe(false); }
    expect(S.lireBijoux(e)).toEqual([]);
  });
  it('changer une pépite en chaîne ne fait pas baisser l’avoir', () => {
    const total = (q: Quoi): number => S.lireRichesse(avec(q))!.avoir;
    expect(total({ monture_chaine: 1 })).toBeGreaterThanOrEqual(total({ or: 1 }));
    expect(total({ monture_cercle_argent: 1 })).toBeGreaterThanOrEqual(total({ argent: 2 }));
  });
  it('elles se rangent au coffre, entières', () => {
    const gardees = (type: string): readonly string[] => (MEUBLES[type]!.capacite as { ressources: readonly string[] }).ressources;
    for (const r of IDS_MONTURES) {
      for (const type of ['coffre', 'cabinet_tiroirs', 'armoire_joyaux', 'ecrin_gemmes']) expect(gardees(type), type).toContain(r);
      for (const type of ['miroir_argent', 'nef_or']) expect(gardees(type), type).not.toContain(r);
      expect(ENTIERES.has(r)).toBe(true);
    }
  });
});

describe('« Les deux », « Le tout »', () => {
  it('une seule pièce manque : la monture, ou la pierre', () => {
    expect(S.lireDabord(avec({ or: 2, lapis_lazuli: 2 }), { recette: 'bijou_collier_lapis_monte' })).toMatchObject({ recette: 'monture_chaine', fois: 2, manque: 2 });
    const e = avec({ monture_chaine: 2, lapis_brut: 12 });
    const d = S.lireDabord(e, { recette: 'bijou_collier_lapis_monte' })!;
    expect([d.recette, d.fois, d.aussi]).toEqual(['taille_lapis', 2, undefined]);
  });
  it('les deux manquent : trois lignes, toutes pour le même collier ; puis tout se fait et se compte', () => {
    let e = avec({ or: 2, lapis_brut: 12 });
    expect(S.lireDabord(e, { recette: 'bijou_collier_lapis_monte' })).toMatchObject({ recette: 'monture_chaine', fois: 2, aussi: [{ recette: 'taille_lapis', fois: 2, manque: 2 }] });
    e = dabord(e, 'bijou_collier_lapis_monte');
    expect(vue(e).fournee).toMatchObject({ recette: 'monture_chaine', fois: 2, afin: 'Collier de lapis-lazuli' });
    expect(laFile(e)).toEqual([['taille_lapis', 2, 'Collier de lapis-lazuli'], ['bijou_collier_lapis_monte', 1, undefined]]);
    expect(vue(e).file.at(-1)!.phrase).toBe('Après la chaîne d’or');
    e = jusqua(e, (x) => fait(x, 'bijoux_collier_lapis') === 1);
    expect([utilise(e, 'or'), utilise(e, 'lapis_brut'), fait(e, 'monture_chaine'), fait(e, 'lapis_lazuli'), utilise(e, 'monture_chaine'), utilise(e, 'lapis_lazuli')]).toEqual([2, 12, 2, 2, 2, 2]);
    expect(e.simulation!.fours!.file).toBeUndefined();
  });
  it('le métal ou les brutes manquent : rien à proposer, le bijou se commande seul et attend', () => {
    expect(S.lireDabord(avec({ or: 1, lapis_brut: 12 }), { recette: 'bijou_collier_lapis_monte' })).toBeNull();
    expect(S.lireDabord(avec({ or: 2, lapis_brut: 11 }), { recette: 'bijou_collier_lapis_monte' })).toBeNull();
    const e = commander(avec({ or: 1 }), 'bijou_collier_lapis_monte');
    expect(vue(e).file[0]).toMatchObject({ recette: 'bijou_collier_lapis_monte', attend: 'matiere' });
  });
  it('une pièce d’avance sert ; neuf pièces au plus d’un coup ; trois lignes libres', () => {
    expect(S.lireDabord(avec({ or: 9, lapis_lazuli: 9, monture_chaine: 1 }), { recette: 'bijou_collier_lapis_monte', combien: 3 })).toMatchObject({ recette: 'monture_chaine', fois: 5 });
    const riche = avec({ or: 40, emeraude: 40 });
    expect(S.lireDabord(riche, { recette: 'bijou_couronne_montee', combien: 3 })).toMatchObject({ recette: 'monture_cercle_or', fois: 9 });
    expect(S.lireDabord(riche, { recette: 'bijou_couronne_montee', combien: 4 })).toBeNull();
    let plein = avec({ or: 2, lapis_brut: 12 });
    for (const r of ['bijou_anneau_cuivre', 'anneau_argent', 'bijou_anneau_cuivre', 'anneau_argent', 'bijou_anneau_cuivre', 'anneau_argent', 'bijou_anneau_cuivre']) plein = commander(plein, r);
    expect(refus(S.commanderAvecDabord(plein, { objetId: etabli.id, recette: 'bijou_collier_lapis_monte' }))).toBe('La file est pleine : il faut trois lignes libres.');
  });
  it('les chaînes de l’un ne partent pas dans l’autre, ni dans une vente', () => {
    let e = avec({ or: 3, lapis_lazuli: 2, emeraude: 1 });
    e = dabord(e, 'bijou_collier_lapis_monte');
    e = ok(S.commanderAvecDabord(e, { objetId: etabli.id, recette: 'bijou_emeraude_montee' })).etat;
    e = jusqua(e, (x) => fait(x, 'monture_chaine') === 1);
    expect(misDeCote({ sim: e.simulation! } as never, 'monture_chaine')).toBe(1);
    e = jusqua(e, (x) => fait(x, 'bijoux_collier_lapis') === 1 && fait(x, 'bijoux_emeraude') === 1);
    expect([utilise(e, 'or'), utilise(e, 'monture_chaine')]).toEqual([3, 3]);
  });
});

describe('renoncer', () => {
  const debut = (): EtatJeu => dabord(avec({ or: 2, lapis_brut: 12 }), 'bijou_collier_lapis_monte');
  it('oublier la pierre : la chaîne se finit, rien ne se refait tout seul, et le collier attend', () => {
    let e = debut();
    e = ok(S.oublierOuvrage(e, vue(e).file[0]!.id)).etat;
    e = jusqua(e, (x) => fait(x, 'monture_chaine') === 2);
    for (let h = 0; h < 30; h++) e = S.avancer(e, 1);
    expect([fait(e, 'lapis_lazuli'), laFile(e)]).toEqual([0, [['bijou_collier_lapis_monte', 1, undefined]]]);
    expect([enTout(e, 'lapis_brut'), enTout(e, 'monture_chaine')]).toEqual([12, 2]);
  });
  it('oublier la chaîne en cours : la pierre se finit pour elle-même, l’or revient', () => {
    let e = debut();
    for (let h = 0; h < 4; h++) e = S.avancer(e, 1);
    e = ok(S.annulerFournee(e, vue(e).fournee!.id)).etat;
    verifierComptes(e);
    e = jusqua(e, (x) => fait(x, 'lapis_lazuli') === 2);
    for (let h = 0; h < 30; h++) e = S.avancer(e, 1);
    expect([fait(e, 'monture_chaine'), enTout(e, 'or'), enTout(e, 'lapis_lazuli')]).toEqual([0, 2, 2]);
    expect(laFile(e)).toEqual([['bijou_collier_lapis_monte', 1, undefined]]);
  });
  it('oublier le collier : les pièces se font quand même, et restent', () => {
    let e = debut();
    e = ok(S.oublierOuvrage(e, vue(e).file.at(-1)!.id)).etat;
    e = jusqua(e, (x) => fait(x, 'monture_chaine') === 2 && fait(x, 'lapis_lazuli') === 2);
    expect([enTout(e, 'monture_chaine'), enTout(e, 'lapis_lazuli'), misDeCote({ sim: e.simulation! } as never, 'monture_chaine')]).toEqual([2, 2, 0]);
  });
});

describe('une ancienne partie', () => {
  it('un collier commencé et un autre en file, deux fois : tout se finit d’un trait, et rien n’est perdu', () => {
    const e0 = avec({ or: 5, lapis_lazuli: 6 });
    let e = ancienne(e0, { fournees: [fournee('bijou_collier_lapis', { apporte: { or: 1 }, commande: 'ouvrage-900' })], file: [{ id: 'ouvrage-900', objetId: etabli.id, recette: 'bijou_collier_lapis', combien: 2 }] });
    expect(vue(e).fournee).toMatchObject({ nom: 'Collier de lapis-lazuli', fois: 3 });
    for (let h = 0; h < 24 * 20 && fait(e, 'bijoux_collier_lapis') < 3; h++) e = S.avancer(e, 1);
    expect([fait(e, 'bijoux_collier_lapis'), fait(e, 'monture_chaine'), utilise(e, 'or'), utilise(e, 'lapis_lazuli'), enTout(e, 'or')]).toEqual([3, 0, 6, 6, 0]);
  });
  it('« encore » se tient, mais on ne peut plus en demander davantage ; une nouvelle commande passe par les chaînes', () => {
    const e = ancienne(avec({ or: 4, lapis_lazuli: 4 }), { fournees: [fournee('bijou_collier_lapis', { encore: 1 })] });
    expect(vue(ok(S.reglerFournee(e, 'fournee-900', { encore: 5 })).etat).fournee!.encore).toBe(1);
    for (const r of [S.commanderOuvrage(e, { objetId: etabli.id, recette: 'bijou_collier_lapis' }), S.lancerFournee(etabli.e, { objetId: etabli.id, recette: 'bijou_collier_lapis' })]) expect(refus(r)).toMatch(/en deux fois/);
    expect(vue(e).offres.map((o) => o.recette)).not.toContain('bijou_collier_lapis');
    let x = commander(e, 'bijou_collier_lapis_monte');
    x = jusqua(x, (y) => fait(y, 'bijoux_collier_lapis') === 2);
    expect(fait(x, 'monture_chaine')).toBe(0);
  });
  it('y renoncer rend l’or apporté', () => {
    const e = ancienne(etabli.e, { fournees: [fournee('bijou_couronne', { apporte: { or: 3, emeraude: 1 } })] });
    const x = ok(S.annulerFournee(e, 'fournee-900')).etat;
    expect([enTout(x, 'or'), enTout(x, 'emeraude')]).toEqual([3, 1]);
  });
  it('les sept anciennes clés sont toujours là', () => {
    for (const r of ['bijou_lapis', 'bijou_emeraude', 'bijou_collier_lapis', 'bijou_bracelet_emeraude', 'bijou_diamant', 'bijou_diademe_lapis', 'bijou_couronne'] as const) expect(RECETTES_FOUR[r].ancienne).toBe(true);
  });
  it('une partie neuve se relit, montures, file et mise de côté comprises', () => {
    const e = jusqua(dabord(avec({ or: 2, lapis_brut: 12 }), 'bijou_collier_lapis_monte'), (x) => fait(x, 'monture_chaine') === 1);
    const r = M.deserialiser(M.serialiser(e));
    if (!r.ok) throw new Error(r.raison);
    expect(r.reparations).toEqual([]);
    expect(r.etat.simulation!.fours).toEqual(e.simulation!.fours);
    expect(enTout(r.etat, 'monture_chaine')).toBe(1);
  });
});

describe('« Toujours en garder »', () => {
  /** Un coffre de plus dans la maison, réglé. */
  const garde = (e: EtatJeu, r: IdRessource, n: number): EtatJeu => {
    const lieu = S.lireEntrepots(e).find((l) => S.lireEntrepot(e, l.cle)!.autres.some((x) => x.ressource === r))!;
    return ok(S.reglerEntrepot(e, lieu.cle, r, n)).etat;
  };
  const coffre = (e: EtatJeu): EtatJeu => {
    const r = M.poserMeuble(e, { type: 'coffre', point: { x: etabli.p.x - 1.6, y: etabli.p.y + 1.2 }, angle: 0 });
    if (!r.ok) throw new Error(r.raison);
    return avecSim(r.etat, { faits: undefined } as never);
  };
  it('garder un collier enchaîne seul ses chaînes et ses pierres', () => {
    let e = garde(avec({ or: 2, lapis_brut: 12 }, coffre(etabli.e)), 'bijoux_collier_lapis', 1);
    e = jusqua(e, (x) => fait(x, 'bijoux_collier_lapis') === 1, 24 * 20);
    expect([fait(e, 'monture_chaine'), fait(e, 'lapis_lazuli'), utilise(e, 'lapis_brut')]).toEqual([2, 2, 12]);
  });
  it('garder une pierre n’en taille qu’une, à l’établi ; sans établi, à terre', () => {
    let e = garde(avec({ lapis_brut: 24 }, coffre(etabli.e)), 'lapis_lazuli', 1);
    e = jusqua(e, (x) => fait(x, 'lapis_lazuli') >= 1);
    for (let h = 0; h < 60; h++) e = S.avancer(e, 1);
    expect([fait(e, 'lapis_lazuli'), enTout(e, 'lapis_brut')]).toEqual([1, 18]);
    const nu = coffre(etabli.e);
    let s = garde(engager(avec({ lapis_brut: 24 }, { ...nu, meubles: nu.meubles.filter((m) => m.id !== etabli.id) }), 'tailleur_pierre', { x: etabli.p.x + 5, y: etabli.p.y + 9 }), 'lapis_lazuli', 1);
    s = jusqua(s, (x) => fait(x, 'lapis_lazuli') >= 1);
    for (let h = 0; h < 60; h++) s = S.avancer(s, 1);
    expect([fait(s, 'lapis_lazuli'), enTout(s, 'lapis_brut')]).toEqual([1, 18]);
  });
  it('des brutes mises de côté pour l’établi ne se taillent pas à terre', () => {
    const e = avecSim(avec({ lapis_brut: 6 }), { fours: { fournees: [], tri: { voulus: { lapis_lazuli: 1 }, fait: 0 }, file: [{ id: 'ouvrage-900', objetId: etabli.id, recette: 'taille_lapis', combien: 1, acquis: { lapis_brut: 6 }, depuis: etabli.e.simulation!.pas }] } });
    expect(S.lireFours(e)!.pierres[0]!.raison).toMatch(/mis de côté/);
    expect(S.lireFours(avecSim(e, { fours: { fournees: [], tri: { voulus: { lapis_lazuli: 1 }, fait: 0 } } }))!.pierres[0]!.raison).toBeUndefined();
  });
  const tailleur = (e: EtatJeu): EtatJeu => engager(e, 'tailleur_pierre', { x: etabli.p.x + 5, y: etabli.p.y + 9 });
  const tri = (e: EtatJeu): EtatJeu => ok(S.reglerTri(e, 'lapis_lazuli', 1)).etat;
  it.each(['au coffre', 'à terre'])('un tailleur de pierre ne prend pas les brutes promises au collier (une pierre à garder %s)', (ou) => {
    const e0 = tailleur(avec({ or: 2, lapis_brut: 12 }, coffre(etabli.e)));
    let e = dabord(ou === 'au coffre' ? garde(e0, 'lapis_lazuli', 1) : tri(e0), 'bijou_collier_lapis_monte');
    e = jusqua(e, (x) => fait(x, 'bijoux_collier_lapis') === 1, 24 * 20);
    expect([utilise(e, 'lapis_brut'), fait(e, 'lapis_lazuli')]).toEqual([12, 2]);
  });
  it('ni celles que l’établi fait apporter', () => {
    const e = commander(tailleur(avec({ lapis_brut: 6 })), 'taille_lapis');
    expect(S.lireFours(tri(e))!.pierres[0]!.raison).toMatch(/commandé à l’établi/);
    expect(vue(jusqua(tri(e), (x) => fait(x, 'lapis_lazuli') === 1)).fournee).toBeUndefined();
  });
  it('sans orfèvre pour la file, les brutes ne sont promises à personne : le tailleur de pierre s’en sert', () => {
    const e0 = avec({ lapis_brut: 6 });
    const seul = tailleur(avecSim(e0, { personnes: e0.simulation!.personnes.map((p) => { const { orfevre: _o, ...metiers } = p.metiers; return { ...p, metiers, ...(p.vocation === 'orfevre' && { vocation: 'paysan' as const }) }; }) }));
    jusqua(tri(commander(seul, 'taille_lapis')), (x) => fait(x, 'lapis_lazuli') === 1);
  });
  it('les deux réglages ensemble, au coffre et à terre, ne taillent qu’une pierre', () => {
    let e = tri(garde(tailleur(avec({ lapis_brut: 30 }, coffre(etabli.e))), 'lapis_lazuli', 1));
    for (let h = 0; h < 24 * 8; h++) e = S.avancer(e, 1);
    expect([fait(e, 'lapis_lazuli'), utilise(e, 'lapis_brut')]).toEqual([1, 6]);
    verifierComptes(e);
  });
  it('la pierre arrive d’ailleurs quand il n’y a plus de brutes : le collier se fait, et n’attend plus une pièce inutile', () => {
    let e = dabord(avec({ monture_chaine: 2, lapis_brut: 12 }), 'bijou_collier_lapis_monte');
    e = avecSim(e, { stocks: e.simulation!.stocks.map((s) => { const { lapis_brut: _b, ...contenu } = s.contenu; return { ...s, contenu }; }), fours: { ...e.simulation!.fours!, fournees: [], file: [{ id: 'ouvrage-901', objetId: etabli.id, recette: 'taille_lapis', combien: 2, afin: 'ouvrage-902' }, { id: 'ouvrage-902', objetId: etabli.id, recette: 'bijou_collier_lapis_monte', combien: 1 }] } });
    e = avec({ lapis_lazuli: 2 }, e);
    for (let h = 0; h < 24 * 8 && !fait(e, 'bijoux_collier_lapis'); h++) e = S.avancer(e, 1);
    expect([fait(e, 'bijoux_collier_lapis'), e.simulation!.fours!.file]).toEqual([1, undefined]);
  });
});
