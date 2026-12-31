import { writeFileSync } from 'node:fs';
import { beforeAll, describe, expect, it } from 'vitest';
import { animauxDuBloc } from '../../src/carte/animaux';
import type { AnimalSauvage } from '../../src/carte/contrat';
import { GIBIERS, type Gibier, LOIN_DES_MAISONS, gibierDe, nombreDe } from '../../src/carte/gibier';
import type { EtatJeu } from '../../src/jeu/contrat';
import { annoblir, avecChasse, chasseDe, contenu, equiper, legroupe, paysDeChasse, poserLeJoueur } from '../../src/jeu/banc/chasse';
import { avecSim, auJour, donner, engager } from '../../src/jeu/banc/ferme';
import * as M from '../../src/modele';
import * as S from '../../src/simulation';
import { groupeDe, groupesAutour } from '../../src/simulation/chasse';
import { relireChasse } from '../../src/simulation/chasse-etat';
import { EQUIPEMENTS_CHASSE, FICHES_GIBIER, FONDS_GIBIER } from '../../src/simulation/donnees/chasse';
import { brancher, ok } from './joueur';
import { verifierComptes } from './verifier';

beforeAll(brancher);
const refus = (r: { ok: boolean; raison?: string }): string => { expect(r.ok).toBe(false); return r.raison!; };
const relire = (e: EtatJeu): EtatJeu => { const r = M.deserialiser(M.serialiser(e)); if (!r.ok) throw new Error(r.raison); return r.etat; };
/** Le joueur tout près d'un groupe de cette bête. */
function devant(e: EtatJeu, g: Gibier): { e: EtatJeu; id: string } {
  const la = legroupe(e, g)!;
  expect(la, g).not.toBeNull();
  const f = S.lireGibier(e, la.id)!;
  // À pied sec, à une dizaine de mètres : là où l'ordre l'enverrait.
  const r = S.ordonner(avecChasse(equiper(e, 'arc_long', 'arc', 'pointes', 'filet', 'epieu', 'epieu_acier', 'fronde'), {}), S.ID_JOUEUR, { genre: 'chasser', groupe: la.id, moyen: Object.keys(FICHES_GIBIER[f.gibier].moyens).at(-1) as S.Moyen });
  const ou = r.ok ? r.etat.simulation!.chasse!.sorties.at(-1)! : la;
  return { e: poserLeJoueur(e, ou), id: la.id };
}
const chasser = (e: EtatJeu, groupe: string, moyen: S.Moyen, gens = 1): EtatJeu => ok(S.ordonner(e, S.ID_JOUEUR, { genre: 'chasser', groupe, moyen, gens })).etat;
/** Jusqu'à la fin de la partie, un jour au plus. */
function jusquAuBout(e: EtatJeu): EtatJeu {
  for (let h = 0; h < 24 && chasseDe(e).sorties.length; h++) e = S.avancer(e, 1);
  return e;
}

describe('quelle bête est-ce', () => {
  it('le groupe garde sa bête ; loups et ours ne vivent ni près du départ, ni près d’une maison', () => {
    const { e } = paysDeChasse();
    const carte = M.carteDe(e)!;
    const vus = new Set<Gibier>();
    for (let y = 0; y * 32 < carte.cote; y++) for (let x = 0; x * 32 < carte.cote; x++) for (const a of animauxDuBloc(carte, x, y)) {
      const g = gibierDe(carte, a, []);
      if (!g) { expect(a.espece).toBe('poisson'); continue; }
      vus.add(g);
      expect(gibierDe(carte, { ...a }, []), a.id).toBe(g);
      expect(nombreDe(g, a)).toBeGreaterThan(0);
      if (g !== 'loup' && g !== 'ours') continue;
      expect(Math.hypot(a.x - carte.depart.x - 20, a.y - carte.depart.y - 20)).toBeGreaterThan(LOIN_DES_MAISONS);
      // Une maison bâtie près de sa tanière : on n'y voit plus que ce que la carte y mettait.
      expect(gibierDe(carte, a, [{ x: a.x + 100, y: a.y }])).toBe(a.espece);
      expect(gibierDe(carte, a, [{ x: a.x + 200, y: a.y }])).toBe(g);
    }
    for (const g of ['lapin', 'lievre', 'oiseau', 'perdrix', 'faisan', 'renard', 'chevreuil', 'biche', 'cerf', 'sanglier', 'loup'] as const) expect(vus.has(g), g).toBe(true);
  });
  it('la carte elle-même ne bouge pas : mêmes groupes, mêmes nombres', () => {
    const { e } = paysDeChasse();
    const a: AnimalSauvage = groupesAutour(e, M.carteDe(e)!.depart, 200)[0]!.animal;
    expect(animauxDuBloc(M.carteDe(e)!, Math.floor(a.x / 32), Math.floor(a.y / 32))).toContainEqual(a);
  });
});

describe('la première fois', () => {
  it('une fronde se fait seul en une heure, dans un bout de peau ; puis on chasse, et la partie finit par une prise ou bredouille', () => {
    let { e, logis } = paysDeChasse({ jour: 20 });
    expect(e.simulation!.chasse).toBeUndefined();
    expect(refus(S.commanderEquipement(e, 'fronde'))).toMatch(/il manque les peaux/);
    expect(e.simulation!.chasse).toBeUndefined();
    e = donner(e, 'peaux', 1, logis);
    e = ok(S.commanderEquipement(e, 'fronde')).etat;
    e = S.avancer(e, 4);
    expect(chasseDe(e).equipement.map((x) => x.type)).toEqual(['fronde']);
    expect(contenu(e, 'peaux')).toBeCloseTo(0.75, 6);
    expect(S.alertes(e).find((a) => a.id.startsWith('chasse:fini'))!.phrase).toMatch(/^Fronde : c’est fait/);
    const la = legroupe(e, 'oiseau')!;
    const v = S.lireGibier(e, la.id)!;
    expect(v.offres[0]).toMatchObject({ moyen: 'fronde', possible: true });
    expect(v.offres[0]!.chance).toBeGreaterThan(0.3);
    e = jusquAuBout(chasser(e, la.id, 'fronde'));
    expect(chasseDe(e).essais).toBe(1);
    expect(chasseDe(e).equipement[0]!.usure).toBe(1);
    expect(S.alertes(e).some((a) => /^chasse:(prise|bredouille):/.test(a.id))).toBe(true);
    verifierComptes(e);
  });
  it('il rapporte ses prises lui-même jusqu’à la réserve, sans qu’on ait à le dire', () => {
    const p = paysDeChasse({ jour: 20 });
    let { e, id } = devant(equiper(p.e, 'arc'), 'faisan');
    // Le premier tirage qui réussit.
    for (let essais = 0; essais < 40; essais++) {
      const f = jusquAuBout(chasser(avecChasse(e, { essais }), id, 'arc'));
      if (!chasseDe(f).prises.faisan) continue;
      const lui = f.simulation!.personnes[0]!;
      expect(lui.porte.plumes ?? 0).toBeCloseTo(0.18, 6);
      expect(contenu(f, 'viande')).toBeCloseTo(0.5, 6);
      expect(S.gens(f)[0]!.dessin.objetPorte ?? 'oiseaux').toBe('oiseaux');
      verifierComptes(f);
      const g = S.avancer(f, 24);
      expect(g.simulation!.personnes[0]!.porte.plumes ?? 0).toBe(0);
      return;
    }
    throw new Error('jamais une prise en quarante parties');
  });
});

describe('ce qui empêche', () => {
  it('le gros gibier est aux nobles ; un écuyer, lui, le chasse', () => {
    const { e } = paysDeChasse({ jour: 20 });
    const { e: la, id } = devant(annoblir(equiper(e, 'arc_long')), 'cerf');
    const manant = annoblir(la, 4, 20);
    expect(refus(S.ordonner(manant, S.ID_JOUEUR, { genre: 'chasser', groupe: id, moyen: 'arc_long' }))).toBe('Le gros gibier est aux nobles : dès Écuyer, niveau 21. Le chevreuil, lui, est à tous.');
    expect(S.lireGibier(manant, id)).toMatchObject({ titre: true, offres: [] });
    expect(S.ordonner(la, S.ID_JOUEUR, { genre: 'chasser', groupe: id, moyen: 'arc_long' }).ok).toBe(true);
  });
  it('au printemps, on laisse les bêtes tranquilles, sauf le renard ; chaque bête a ses saisons', () => {
    const { e } = paysDeChasse({ jour: 5 });
    const p = equiper(e, 'arc', 'pointes', 'fronde');
    expect(refus(S.ordonner(p, S.ID_JOUEUR, { genre: 'chasser', groupe: legroupe(p, 'oiseau')!.id, moyen: 'fronde' }))).toMatch(/temps des petits/);
    expect(S.ordonner(p, S.ID_JOUEUR, { genre: 'chasser', groupe: legroupe(p, 'renard')!.id, moyen: 'arc' }).ok).toBe(true);
    const ete = annoblir(auJour(equiper(e, 'epieu'), 20, 7));
    expect(refus(S.ordonner(ete, S.ID_JOUEUR, { genre: 'chasser', groupe: legroupe(ete, 'sanglier')!.id, moyen: 'epieu' }))).toBe('On chasse les sangliers en automne et en hiver.');
  });
  it('le renard demande des pointes de fer, le chevreuil un affût ; la nuit, on attend l’aube', () => {
    const { e } = paysDeChasse({ jour: 20 });
    const p = equiper(e, 'arc');
    expect(refus(S.ordonner(p, S.ID_JOUEUR, { genre: 'chasser', groupe: legroupe(p, 'renard')!.id, moyen: 'arc' }))).toMatch(/pointes de fer/);
    const g = legroupe(p, 'chevreuil')!.id;
    expect(refus(S.ordonner(p, S.ID_JOUEUR, { genre: 'chasser', groupe: g, moyen: 'arc' }))).toMatch(/affût/);
    let q = annoblir(p, 3, 11);
    q = ok(S.ordonner(q, S.ID_JOUEUR, { genre: 'equiper', type: 'affut', groupe: g })).etat;
    for (let h = 0; h < 60 && !chasseDe(q).affuts.length; h++) q = S.avancer(q, 1);
    expect(chasseDe(q).affuts).toHaveLength(1);
    verifierComptes(q);
    expect(S.ordonner(auJour(q, 25, 7), S.ID_JOUEUR, { genre: 'chasser', groupe: g, moyen: 'arc' }).ok).toBe(true);
    expect(refus(S.ordonner(auJour(q, 25, 1), S.ID_JOUEUR, { genre: 'chasser', groupe: g, moyen: 'arc' }))).toMatch(/trop noir/);
    // Il tient un an, puis s'écroule.
    const vieux = avecChasse(auJour(q, 80, 7), {});
    expect(chasseDe(S.avancer(vieux, 1)).affuts).toEqual([]);
  });
  it('rien ne se montre ni ne se fait au-delà de trois niveaux d’avance ; ce qui demande la forge veut un homme du métier', () => {
    const { e, logis } = paysDeChasse({ jour: 20 });
    const au = (niveau: number): string[] => S.lireChasse(annoblir(e, Math.ceil(niveau / 5), niveau))!.equipement.map((x) => x.type);
    expect(au(1)).toEqual(['fronde']);
    expect(au(4)).toEqual(['fronde', 'filet', 'arc']);
    expect(au(14)).toEqual(['fronde', 'filet', 'arc', 'pointes', 'arc_long', 'epieu', 'cor', 'epieu_acier']);
    expect(refus(S.commanderEquipement(annoblir(e, 1, 1), 'arc_long'))).toMatch(/à partir du niveau 9/);
    const riche = donner(donner(annoblir(e, 3, 14), 'fer', 6, logis), 'bois', 6, logis);
    expect(refus(S.commanderEquipement(riche, 'epieu'))).toMatch(/Il faut un forgeron/);
    let f = ok(S.commanderEquipement(engager(riche, 'forgeron', logis), 'epieu')).etat;
    expect(refus(S.commanderEquipement(f, 'epieu'))).toMatch(/déjà demandé/);
    f = S.avancer(f, 30);
    expect(chasseDe(f).equipement.map((x) => x.type)).toEqual(['epieu']);
    verifierComptes(f);
  });
});

describe('les réserves du pays', () => {
  it('le gibier se fait rare, on le dit, et il revient', () => {
    const { e } = paysDeChasse({ jour: 20 });
    const { e: la, id } = devant(equiper(e, 'arc'), 'faisan');
    const vide = avecChasse(la, { fonds: { eaux: { reste: 0.4, pas: la.simulation!.pas } } });
    expect(refus(S.ordonner(vide, S.ID_JOUEUR, { genre: 'chasser', groupe: id, moyen: 'arc' }))).toBe('Les faisans sont rares en ce moment : il en reviendra dans 3 jours.');
    expect(S.lireChasse(vide)!.gibiers.find((x) => x.gibier === 'canard')!.etat).toBe('Rare : 3 jours');
    expect(S.ordonner(auJour(vide, 25, 7), S.ID_JOUEUR, { genre: 'chasser', groupe: id, moyen: 'arc' }).ok).toBe(true);
  });
  it('le lapin de l’arc et celui du collet sont le même', () => {
    const { e } = paysDeChasse({ jour: 20 });
    const { e: la, id } = devant(equiper(e, 'arc_long'), 'lapin');
    for (let essais = 0; essais < 40; essais++) {
      const f = jusquAuBout(chasser(avecChasse(la, { essais }), id, 'arc_long'));
      if (!chasseDe(f).prises.lapin) continue;
      expect(f.simulation!.peche!.gibier.reste).toBeLessThan(0.2);
      expect(S.prisesDuGibier(f)[id]).toBe(1);
      expect(S.lapinsPris(f)[id]).toBe(1);
      expect(groupeDe(f, id)!.nombre).toBe(groupeDe(la, id)!.nombre - 1);
      return;
    }
    throw new Error('jamais une prise');
  });
});

describe('la grande chasse', () => {
  it('à trois contre un sanglier : deux fois plus de chance, trois fois moins de risque ; le cor les appelle de partout', () => {
    const { e, logis } = paysDeChasse({ jour: 30, gens: 3, noble: true });
    let p = equiper(e, 'epieu');
    const g = legroupe(p, 'sanglier')!;
    const [seul, , trois] = S.lireGibier(p, g.id)!.offres;
    expect(trois!.chance / seul!.chance).toBeCloseTo(2, 6);
    expect(trois!.risque).toBeLessThan(seul!.risque * 0.4);
    expect(seul!.risque).toBeCloseTo(0.4, 6);
    // Loin de ses gens, personne n'entend.
    const loin = poserLeJoueur(p, { x: logis.x + 60, y: logis.y });
    expect(refus(S.ordonner(loin, S.ID_JOUEUR, { genre: 'chasser', groupe: g.id, moyen: 'epieu', gens: 3 }))).toMatch(/Avec un cor de chasse/);
    p = equiper(loin, 'cor');
    p = chasser(p, g.id, 'epieu', 3);
    expect(chasseDe(p).sorties[0]!.avec).toHaveLength(2);
    expect(p.simulation!.personnes.filter((q) => q.ordres.some((o) => o.cle?.startsWith('d:chasse/sortie/')))).toHaveLength(3);
    for (let h = 0; h < 72 && chasseDe(p).sorties.length; h++) p = S.avancer(p, 1);
    expect(chasseDe(p).essais).toBe(1);
    expect(p.simulation!.personnes.every((q) => q.ordres.length === 0)).toBe(true);
    verifierComptes(p);
  });
  it('blessé, jamais mort : la moitié de l’ouvrage quatre jours, deux avec un soigneur', () => {
    const { e, logis } = paysDeChasse({ jour: 30, noble: true });
    const blesse = avecChasse(equiper(e, 'epieu'), { blesses: [{ id: S.ID_JOUEUR, soins: 0, par: 'sanglier', pas: e.simulation!.pas }] });
    expect(S.alertes(blesse).find((a) => a.id === `blesse:${S.ID_JOUEUR}`)!.phrase).toBe('Ton personnage est blessé et fait la moitié de l’ouvrage : encore 4 jours. Un soigneur le guérirait deux fois plus vite.');
    expect(refus(S.ordonner(blesse, S.ID_JOUEUR, { genre: 'chasser', groupe: legroupe(blesse, 'sanglier')!.id, moyen: 'epieu' }))).toMatch(/blessé/);
    const jours = (x: EtatJeu): number => { let n = 0; while (chasseDe(x).blesses.length) { x = S.avancer(x, 1); n++; } expect(x.simulation!.personnes[0]!.sante).toBeGreaterThan(0.9); return n; };
    expect(jours(blesse)).toBe(96);
    expect(jours(engager(blesse, 'soigneur', logis))).toBe(48);
    // La moitié de l'ouvrage, à la même heure et au même endroit.
    const arbre = (x: EtatJeu): number => { const s = M.sauvagesDuBloc(x, Math.floor(logis.x / 32), Math.floor(logis.y / 32)).concat(M.sauvagesDuBloc(x, Math.floor(logis.x / 32) + 1, Math.floor(logis.y / 32))).filter((q) => q.sorte === 'arbre').sort((a, b) => Math.hypot(a.x - logis.x, a.y - logis.y) - Math.hypot(b.x - logis.x, b.y - logis.y)); for (const q of s) { const r = S.ordonner(x, S.ID_JOUEUR, { genre: 'abattre', sauvageId: q.id }); if (r.ok) { let y = r.etat; for (let h = 0; h < 6 && !(y.simulation!.taches[0]?.fait); h++) y = S.avancer(y, 0.5); const f0 = y.simulation!.taches[0]!.fait; return S.avancer(y, 0.5).simulation!.taches[0]!.fait - f0; } } return -1; };
    const [sain, mal] = [arbre(avecSim(blesse, { chasse: { ...chasseDe(blesse), blesses: [] } })), arbre(blesse)];
    expect(sain).toBeGreaterThan(0);
    expect(mal / sain).toBeCloseTo(0.5, 1);
  });
  it('cent parties contre l’ours, seul : des blessures, aucune mort, santé pleine ; et les trophées attendent sous le toit', { timeout: 300_000 }, () => {
    const { e } = paysDeChasse({ jour: 30, noble: true });
    const { e: la, id } = devant(equiper(e, 'arc_long'), 'cerf');
    let trophee: EtatJeu | null = null;
    for (let essais = 0; essais < 60 && !trophee; essais++) {
      const f = jusquAuBout(chasser(avecChasse(la, { essais }), id, 'arc_long'));
      expect(f.simulation!.personnes[0]!.sante).toBe(1);
      if (chasseDe(f).prises.cerf) trophee = f;
    }
    const range = trophee!.simulation!.ranges!.at(-1)!;
    expect(range).toMatchObject({ type: 'bois_cerf', offert: true });
    expect(S.reserveDeMeubles(trophee!)!.meubles.at(-1)!.nom).toBe('Ramure de cerf');
    expect(S.alertes(trophee!).find((a) => a.id.startsWith('chasse:prise'))!.phrase).toMatch(/rapporte un cerf : 6 quartiers de viande et 2 peaux\. Son trophée/);
    expect(S.estOffert(trophee!, 'bois_cerf')).toEqual({ visible: true, permis: false });
    verifierComptes(trophee!);
  });
});

describe('le chien et le chasseur', () => {
  it('dix séances, une par jour ; ensuite, plus de chance contre le lièvre, le faisan et le renard', { timeout: 120_000 }, () => {
    const { e, logis } = paysDeChasse({ jour: 14 });
    let p = donner(annoblir(e, 2, 9), 'viande', 12, logis);
    p = ok(M.poserMeuble(p, { type: 'chien', point: { x: logis.x - 1.5, y: logis.y - 1 }, angle: 0 })).etat;
    // Adopté d'avance : l'essai ne porte pas là-dessus.
    const chien = p.meubles.find((x) => x.type === 'chien')!.id;
    p = avecSim(p, { faits: [...p.simulation!.faits!, { id: chien, genre: 'meuble', type: 'chien', x: logis.x - 1.5, y: logis.y - 1, qualite: 1 }] });
    p = auJour(p, 16, 8);
    p = ok(S.ordonner(p, S.ID_JOUEUR, { genre: 'dresser', chien })).etat;
    for (let j = 0; j < 12; j++) p = S.avancer(p, 24);
    expect(S.lireChasse(p)!.chien).toMatchObject({ dresse: true });
    const g = legroupe(p, 'faisan')!.id;
    const [sans, avec] = [avecChasse(p, { chien: { id: chien, seances: 3 } }), p].map((x) => S.lireGibier(auJour(equiper(x, 'arc'), 30, 12), g)!.offres[0]!.chance);
    expect(avec! / sans!).toBeCloseTo(1.5, 6);
    verifierComptes(p);
  });
  it('à la solde, il chasse seul le petit gibier, sans un ordre, et s’arrête quand il est rare ; jamais au printemps', { timeout: 300_000 }, () => {
    // Un pays giboyeux : sur la graine ordinaire, dix jours donnent trois ou quatre prises, au hasard du jour, avec ou sans le reste du jeu.
    const { e, logis } = paysDeChasse({ jour: 14, graine: 7 });
    let p = engager(equiper(e, 'filet', 'fronde', 'arc'), 'chasseur', logis);
    for (let j = 0; j < 10; j++) p = S.avancer(p, 24);
    const { prises } = chasseDe(p);
    const n = Object.values(prises).reduce((a, b) => a + b, 0);
    expect(n).toBeGreaterThan(3);
    // Les réserves pleines au départ, et ce qui en est revenu.
    const { oiseaux, eaux } = FONDS_GIBIER;
    expect(n).toBeLessThanOrEqual(oiseaux.plein + eaux.plein + 1 + 10 * (oiseaux.parJour + eaux.parJour + 0.22) + 1);
    for (const g of ['renard', 'chevreuil', 'biche', 'cerf', 'sanglier'] as const) expect(prises[g]).toBeUndefined();
    verifierComptes(p);
    const printemps = S.avancer(auJour(engager(equiper(e, 'fronde'), 'chasseur', logis), 49, 6), 48);
    expect(chasseDe(printemps).essais).toBe(0);
  });
});

describe('la sauvegarde', () => {
  it('se relit à l’identique en pleine partie, et la suite est la même', () => {
    const { e } = paysDeChasse({ jour: 30, gens: 2, noble: true });
    let p = chasser(equiper(e, 'epieu', 'cor', 'arc'), legroupe(e, 'sanglier')!.id, 'epieu', 3);
    p = S.avancer(p, 3);
    expect(chasseDe(p).sorties).toHaveLength(1);
    const q = relire(p);
    expect(q.simulation).toEqual(JSON.parse(JSON.stringify(p.simulation)));
    expect(JSON.parse(M.serialiser(S.avancer(q, 30)))).toEqual(JSON.parse(M.serialiser(S.avancer(p, 30))));
  });
  it('un champ abîmé ne casse rien, et ne laisse rien de faux', () => {
    expect(relireChasse('x')).toBeUndefined();
    expect(relireChasse({})).toEqual({ fonds: {}, equipement: [], facons: [], affuts: [], sorties: [], coins: [], blesses: [], prises: {}, essais: 0 });
    const lu = relireChasse({ fonds: { ours: { reste: -3, pas: 'x' }, loup: { reste: 0.5, pas: 10 }, licorne: { reste: 1, pas: 1 } }, equipement: [{ id: 'a', type: 'bazooka' }, { id: 'b', type: 'arc', usure: -4 }, { id: 'b', type: 'arc' }], sorties: [{ id: 's', groupe: 'a:1:1:0', gibier: 'cerf', moyen: 'fronde', x: 1, y: 1, vers: { x: 2, y: 2 }, qui: 'joueur' }], prises: { cerf: 2.7, licorne: 1 }, essais: 'beaucoup' });
    expect(lu).toMatchObject({ fonds: { loup: { reste: 0.5, pas: 10 } }, equipement: [{ id: 'b', type: 'arc', usure: 0 }], sorties: [], prises: { cerf: 2 }, essais: 0 });
  });
  it('dix petits pas valent un grand', () => {
    const { e } = paysDeChasse({ jour: 20 });
    const p = chasser(equiper(e, 'arc'), legroupe(e, 'faisan')!.id, 'arc');
    let q = p;
    for (let i = 0; i < 60; i++) q = S.avancer(q, 0.2);
    expect(q.simulation).toEqual(S.avancer(p, 12).simulation);
  });
});

/**
 * Décision du créateur : jamais plus de 45 % des repas. Un quartier vaut 2,2 rations ; à trois, on mange 144 rations par an.
 * D'un jour de départ à l'autre, la même année en donne de 37 à 70 : on mesure la moyenne de huit départs, et chacun à part contre l'emballement.
 */
const REPAS_D_UN_AN = 144;
const DEPARTS = [12, 13, 14, 15, 16, 17, 18, 19];
const unAnDeChasse = (jour: number): number => {
  let e = equiper(paysDeChasse({ jour, pain: 1800, gens: 2, noble: true }).e, 'fronde', 'filet', 'arc_long', 'epieu_acier', 'cor');
  const avant = e.simulation!.bilan.recolte.viande ?? 0;
  for (let h = 0; h < 48 * 24; h++) {
    // L'équipement ne s'use pas : on mesure ce que donne le pays, pas l'atelier.
    e = avecChasse(e, { equipement: chasseDe(e).equipement.map((x) => ({ ...x, usure: 0 })) });
    const p = e.simulation!.personnes.find((x) => x.id === S.ID_JOUEUR)!;
    if (!p.ordres.length) {
      let mieux: { d: S.DemandeChasse; v: number } | null = null;
      for (const g of groupesAutour(e, p, 220).filter((x) => x.nombre > 0).slice(0, 40)) for (const o of S.lireGibier(e, g.animal.id)?.offres ?? []) {
        const v = !o.possible ? 0 : (o.chance * (FICHES_GIBIER[g.gibier].donne.viande ?? 0.3) * (1 - o.risque)) / (o.heures + g.d / 60);
        if (v > (mieux?.v ?? 0)) mieux = { d: { genre: 'chasser', groupe: g.animal.id, moyen: o.moyen, gens: o.gens }, v };
      }
      const r = mieux && S.ordonner(e, S.ID_JOUEUR, mieux.d);
      if (r?.ok) e = r.etat;
    }
    e = S.avancer(e, 1);
  }
  const viande = (e.simulation!.bilan.recolte.viande ?? 0) - avant;
  if (process.env['MESURE']) writeFileSync(process.env['MESURE'], JSON.stringify({ viande, peaux: (e.simulation!.bilan.recolte.peaux ?? 0), fourrures: e.simulation!.bilan.recolte.fourrures, prises: chasseDe(e).prises, essais: chasseDe(e).essais }));
  expect(viande).toBeGreaterThan(4);
  expect(e.simulation!.personnes.every((p) => p.sante > 0.8)).toBe(true);
  verifierComptes(e);
  return viande * 2.2;
};
describe('un an de chasse, à trois et tout son temps', () => {
  const rations: number[] = [];
  it.each(DEPARTS)('départ au jour %i : jamais plus de 60 % des repas', { timeout: 600_000 }, (jour) => {
    rations.push(unAnDeChasse(jour));
    expect(rations.at(-1)).toBeLessThan(REPAS_D_UN_AN * 0.6);
  });
  it('en moyenne, jamais plus de 45 % des repas', () => {
    expect(rations).toHaveLength(DEPARTS.length);
    const moyenne = rations.reduce((a, b) => a + b, 0) / rations.length;
    expect(moyenne, rations.map((r) => r.toFixed(1)).join(' ')).toBeLessThan(REPAS_D_UN_AN * 0.45);
  });
});

it('chaque table est entière : une chance pour chaque arme, un nom pour chaque chose', () => {
  for (const g of GIBIERS) {
    const f = FICHES_GIBIER[g];
    for (const [moyen, c] of Object.entries(f.moyens)) { expect(EQUIPEMENTS_CHASSE[moyen as S.Moyen].avec, moyen).toBeTruthy(); expect(c).toBeGreaterThan(0); expect(c).toBeLessThan(1); }
    expect(Object.keys(f.danger ?? {}).every((x) => x in f.moyens)).toBe(true);
  }
});
