import { beforeAll, describe, expect, it } from 'vitest';
import { equiper, legroupe, avecChasse, chasseDe, paysDeChasse, poserLeJoueur } from '../../src/jeu/banc/chasse';
import { donnerLAge, uneFamille } from '../../src/jeu/banc/domaine';
import { avecSim } from '../../src/jeu/banc/ferme';
import type { EtatJeu } from '../../src/jeu/contrat';
import { rubriquesRoyaume } from '../../src/jeu/interface/royaume/rubriques';
import { gibierDe } from '../../src/carte/gibier';
import * as M from '../../src/modele';
import * as S from '../../src/simulation';
import { ardeurDuBlesse, groupeDe } from '../../src/simulation/chasse';
import { MALADIES } from '../../src/simulation/donnees/lignee';
import { brancher, ok, refus } from './joueur';

/** La chasse et les familles dans le même pays : ce que chacune dit de l'autre. */
beforeAll(brancher);
const relire = (e: EtatJeu): EtatJeu => { const r = M.deserialiser(M.serialiser(e)); if (!r.ok) throw new Error(r.raison); expect(r.reparations).toEqual([]); return r.etat; };
const brut = (x: unknown): unknown => JSON.parse(JSON.stringify(x));
/** Le sanglier tout près, deux ouvriers à côté du joueur. */
function battue(): { e: EtatJeu; id: string } {
  const p = paysDeChasse({ jour: 30, gens: 2, noble: true });
  const e = equiper(p.e, 'epieu', 'cor');
  return { e, id: legroupe(e, 'sanglier')!.id };
}
const partir = (e: EtatJeu, groupe: string, gens: number, qui: string = S.ID_JOUEUR) => S.ordonner(e, qui, { genre: 'chasser', groupe, moyen: 'epieu', gens });
const avecFamille = (e: EtatJeu, f: Partial<S.EtatFamilles>): EtatJeu => avecSim(e, { familles: { familles: [], venues: 0, ...e.simulation!.familles, ...f } as S.EtatFamilles });

describe('la sauvegarde', () => {
  it('des familles sans chasse, une chasse sans familles, et les deux ensemble se relisent telles quelles', () => {
    const familles = uneFamille();
    expect(familles.simulation!.chasse).toBeUndefined();
    const a = relire(familles).simulation!;
    expect(a.chasse).toBeUndefined();
    expect([brut(a.familles), brut(a.lignee)]).toEqual([brut(familles.simulation!.familles), brut(familles.simulation!.lignee)]);
    const { e, id } = battue();
    const chasse = ok(partir(e, id, 3)).etat;
    const b = relire(chasse).simulation!;
    expect([b.familles, b.lignee]).toEqual([chasse.simulation!.familles, undefined]);
    expect(brut(b.chasse)).toEqual(brut(chasse.simulation!.chasse));
    const deux = avecSim(familles, { chasse: chasse.simulation!.chasse! });
    const c = relire(deux).simulation!;
    expect([brut(c.chasse), brut(c.familles), brut(c.lignee)]).toEqual([brut(chasse.simulation!.chasse), brut(familles.simulation!.familles), brut(familles.simulation!.lignee)]);
  }, 120_000);
});

describe('qui part chasser', () => {
  it('ni un enfant, ni quelqu’un qui se repose, même pour rabattre ; un adulte, oui', () => {
    const { e, id } = battue();
    expect(ok(partir(e, id, 3)).etat.simulation!.chasse!.sorties[0]!.avec).toHaveLength(2);
    const jeune = donnerLAge(e, 'ouvrier-1', 14);
    expect(refus(partir(jeune, id, 3))).toMatch(/2 compagnons/);
    expect(ok(partir(jeune, id, 2)).etat.simulation!.chasse!.sorties[0]!.avec).toEqual(['ouvrier-2']);
    expect(refus(partir(jeune, id, 1, 'ouvrier-1'))).toMatch(/trop dangereux/);
    expect(refus(partir(donnerLAge(e, 'ouvrier-1', 9), id, 1, 'ouvrier-1'))).toMatch(/trop jeune/);
    expect(refus(partir(donnerLAge(e, 'ouvrier-1', 72), id, 1, 'ouvrier-1'))).toMatch(/travaux doux/);
    expect(ok(partir(donnerLAge(e, 'ouvrier-1', 30), id, 3)).etat.simulation!.chasse!.sorties[0]!.avec).toHaveLength(2);
  });
  it('un ouvrier prêté à une famille reste chez elle', () => {
    const { e, id } = battue();
    const prete = avecFamille(e, { village: { ...e.simulation!.familles?.village, bras: { famille: 'famille-1', personne: 'ouvrier-1', prix: 10, depuis: e.simulation!.pas, etape: 'la' } } as S.EtatVillage });
    expect(ok(partir(prete, id, 2)).etat.simulation!.chasse!.sorties[0]!.avec).toEqual(['ouvrier-2']);
    expect(refus(partir(prete, id, 3))).toMatch(/2 compagnons/);
    expect(refus(partir(prete, id, 1, 'ouvrier-1'))).toMatch(/travaille chez une famille/);
  });
});

describe('blessé et malade', () => {
  it('le plus lourd des deux compte seul : la moitié de l’ouvrage, comme les deux phrases le disent', () => {
    const { e } = battue();
    const blesse = avecChasse(e, { blesses: [{ id: 'ouvrier-1', soins: 0, par: 'sanglier', pas: e.simulation!.pas }] });
    const mal = avecSim(blesse, { personnes: blesse.simulation!.personnes.map((p) => (p.id === 'ouvrier-1' ? { ...p, vie: { ...p.vie, mal: { sorte: 'rhume' as const, depuis: e.simulation!.pas, reste: 3 }, ouvrage: MALADIES.ouvrage } } : p)) });
    expect(ardeurDuBlesse({ sim: blesse.simulation! } as never, 'ouvrier-1')).toBe(0.5);
    expect(ardeurDuBlesse({ sim: mal.simulation! } as never, 'ouvrier-1') * MALADIES.ouvrage).toBeCloseTo(0.5, 9);
    expect(ardeurDuBlesse({ sim: mal.simulation! } as never, 'ouvrier-2')).toBe(1);
  });
});

describe('leurs maisons', () => {
  const laissee = (maison: M.PlanMaison, terre: Partial<S.TerreFamille>, depuis: number): S.MaisonLaissee => ({ id: 'laissee-1', de: 'Brive', numero: 1, depuis, maison, meubles: [], exterieurs: [], traces: [], terre: { facon: 'loue', depuis, ...terre } });
  it('un loup recule devant la maison d’une famille : l’écran et les règles voient la même bête', () => {
    const { e } = paysDeChasse({ jour: 30, noble: true });
    const loup = legroupe(e, 'loup', 900)!;
    const h = { ...e.maisons[0]!, id: 'laissee-1-maison', x: loup.x + 60, y: loup.y };
    const f = avecFamille(e, { laissees: [laissee(h, {}, e.simulation!.pas)] });
    const { animal } = groupeDe(e, loup.id)!;
    const vu = gibierDe(M.carteDe(f)!, animal, S.avecFamilles(f).maisons);
    expect(vu).toBe('renard');
    expect(groupeDe(f, loup.id)!.gibier).toBe(vu);
  });
  it('on ne se poste pas sur la terre d’une famille', () => {
    const { e, id } = battue();
    const avant = ok(partir(e, id, 1)).etat.simulation!.chasse!.sorties[0]!;
    const parcelle = { x: Math.floor(avant.x) - 3, y: Math.floor(avant.y) - 3, l: 7, h: 7 };
    const loin = { ...e.maisons[0]!, id: 'laissee-1-maison', x: 2, y: 2 };
    const apres = ok(partir(avecFamille(e, { laissees: [laissee(loin, { parcelle }, e.simulation!.pas)] }), id, 1)).etat.simulation!.chasse!.sorties[0]!;
    expect(apres.x >= parcelle.x && apres.x < parcelle.x + 7 && apres.y >= parcelle.y && apres.y < parcelle.y + 7).toBe(false);
  });
  it('un trophée ne se range pas dans une maison où vit une famille, et personne au village ne le fabrique', { timeout: 300_000 }, () => {
    const p = paysDeChasse({ jour: 30, noble: true });
    const pret = equiper(p.e, 'arc_long');
    const id = legroupe(pret, 'cerf')!.id;
    const part = (e: EtatJeu): EtatJeu => ok(S.ordonner(e, S.ID_JOUEUR, { genre: 'chasser', groupe: id, moyen: 'arc_long' })).etat;
    const la = poserLeJoueur(pret, chasseDe(part(pret)).sorties[0]!);
    const finir = (e: EtatJeu): EtatJeu => { let x = part(e); for (let h = 0; h < 24 && chasseDe(x).sorties.length; h++) x = S.avancer(x, 1); return x; };
    let essais = 0;
    while (essais < 60 && !chasseDe(finir(avecChasse(la, { essais }))).prises.cerf) essais++;
    const gagne = avecChasse(la, { essais });
    const trophees = (e: EtatJeu): number => (finir(e).simulation!.ranges ?? []).filter((r) => r.type === 'bois_cerf').length;
    expect(trophees(gagne)).toBe(1);
    const h = gagne.maisons[0]!;
    expect(gagne.maisons).toHaveLength(1);
    expect(trophees(avecFamille(gagne, { laissees: [laissee(h, { facon: 'maison', maisonId: h.id }, gagne.simulation!.pas)] }))).toBe(0);
    expect(refus(S.commanderMeuble(uneFamille(), 'bois_cerf'))).toMatch(/Personne au village/);
  });
});

it('Royaume : la Chasse, les Familles, Ma famille et la Chronique ont chacune leur écran', () => {
  const ecrans = rubriquesRoyaume(true, true, true, true, true).flatMap((r) => r.ecrans.map((x) => [r.nom, x.ecran]));
  for (const x of [['Domaine', 'Chasse'], ['Gens', 'Familles'], ['Gens', 'Ma famille'], ['Mon rang', 'Chronique'], ['Argent', 'Prêts']]) expect(ecrans).toContainEqual(x);
});
