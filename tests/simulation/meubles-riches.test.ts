import { beforeAll, describe, expect, it } from 'vitest';
import { climatPour, generateur } from '../../src/carte';
import { MEUBLES, MEUBLES_MAISONS } from '../../src/donnees/meubles';
import { FAMILLES_RICHES, IDS_DU_LOT, NIVEAUX_RICHES, type Richesse, estUneLanterne, familleDe, idRiche, sorteRiche } from '../../src/donnees/richesses-meubles';
import { coutMeuble } from '../../src/economie';
import { chauffe, maisonNeuve } from '../../src/jeu/banc/meubles-neufs';
import { avecSim } from '../../src/jeu/banc/ferme';
import type { EtatJeu } from '../../src/jeu/contrat';
import { devisObjet } from '../../src/jeu/interface/devis';
import { RUBRIQUES, versionsDe } from '../../src/jeu/interface/meubler/rubriques';
import * as M from '../../src/modele';
import * as S from '../../src/simulation';
import { boisDuFeuIci } from '../../src/simulation/cuisine';
import { NIVEAUX_OBJETS } from '../../src/simulation/donnees/niveaux-objets';
import { litsPleins } from '../../src/simulation/lits';
import { partDuBois, sommeilRiche } from '../../src/simulation/meubles-riches';
import { meublesDuMarchand, oterMeuble, prixOccasion, valeur } from '../../src/simulation/mobilier';
import { lire } from '../../src/simulation/lecture';
import { estOffert } from '../../src/simulation/richesse';
import { estimeDesMeubles } from '../../src/simulation/roles';
import { capaciteDe } from '../../src/simulation/stocks';
import { commander } from '../../src/simulation/taches';

beforeAll(() => M.brancherCarte(generateur, climatPour));
const ok = <T extends { ok: boolean }>(r: T): Extract<T, { ok: true }> => { if (!r.ok) throw new Error((r as unknown as { raison: string }).raison); return r as Extract<T, { ok: true }>; };
/** `n` personnes de la maison, sans lit, à l'image du joueur. */
const maisonnee = (e: EtatJeu, n: number) => { const { lit: _l, litReserve: _r, ...j } = e.simulation!.personnes.find((p) => p.statut === 'joueur')!; return Array.from({ length: n }, (_, i) => (i ? { ...j, id: `journalier-${800 + i}`, nom: `Ami${i}`, statut: 'solde' as const, autonome: true } : j)); };
const RANGS = [0, 1, 2, 3] as const;
const TOUS = FAMILLES_RICHES.flatMap((f) => RANGS.map((r) => [idRiche(f, r), f, r] as const));
const eteint = (e: EtatJeu): EtatJeu => { const { demeures: _d, ...sim } = e.simulation!; return { ...e, simulation: sim as NonNullable<EtatJeu['simulation']> }; };

describe('vingt-huit prix, vingt-huit niveaux', () => {
  it.each(TOUS)('%s', (id, f, r) => {
    const [simple, c] = [coutMeuble(f), coutMeuble(id)];
    expect(c.total).toBeCloseTo(simple.total * 2 ** r, 6);
    expect(c.jours).toBeCloseTo(simple.jours * 2 ** r, 9);
    expect(NIVEAUX_OBJETS.meuble[id]).toMatchObject({ niveau: NIVEAUX_RICHES[f][r], nom: MEUBLES[id]!.nom, maisons: true });
    expect([sorteRiche(id), familleDe(id)]).toEqual([{ famille: f, richesse: r }, f]);
    // Ce que la fiche annonce est ce que le chantier demande.
    const { e } = maisonNeuve(); const d = devisObjet(e, 'meuble', id)!; const pose = ok(M.poserMeuble(e, { type: id, point: f === 'poulie' ? maisonNeuve().cle(28, 14) : maisonNeuve().cle(40, 18) })).etat;
    const chantier = S.avancer(pose, 0.02); const c2 = S.devisChantier(chantier, pose.meubles.at(-1)!.id)!;
    expect(Object.fromEntries(c2.materiaux.map((l) => [l.ressource, l.voulu]))).toEqual(Object.fromEntries(d.lignes.map((l) => [l.ressource, l.voulu])));
  });
  it('les niveaux du créateur, mot à mot, tous différents à richesse égale', () => {
    expect(NIVEAUX_RICHES).toEqual({ panier_chat: [3, 6, 10, 14], lits_superposes: [4, 7, 11, 15], malle_basse: [5, 8, 12, 16], banc_coffre: [6, 9, 13, 17], poulie: [7, 10, 14, 18], paravent: [8, 11, 15, 19], poele: [9, 12, 16, 20] });
    for (const r of RANGS) expect(new Set(Object.values(NIVEAUX_RICHES).map((n) => n[r])).size).toBe(7);
  });
  it('cinq, dix et quinze pour cent : le repos, la place, la chaleur', () => {
    expect(RANGS.map((r) => sommeilRiche(idRiche('lits_superposes', r)))).toEqual([1, 1.05, 1.1, 1.15]);
    expect(RANGS.map((r) => capaciteDe(idRiche('malle_basse', r))!.quantite)).toEqual([40, 42, 44, 46]);
    expect(RANGS.map((r) => capaciteDe(idRiche('banc_coffre', r))!.quantite)).toEqual([20, 21, 22, 23]);
    expect(RANGS.map((r) => MEUBLES[idRiche('poele', r)]!.effets?.find((x) => x.genre === 'chaleur')?.valeur ?? 0)).toEqual([0, 0.05, 0.1, 0.15]);
  });
  it('les lanternes : deux, quatre et huit fois la simple ; deux, quatre et sept nuits', () => {
    const l = ['lanterne', 'lanterne_bon', 'lanterne_beau', 'lanterne_superbe'];
    expect(l.map((t) => Math.round((coutMeuble(t).total / coutMeuble('lanterne').total) * 1e6) / 1e6)).toEqual([1, 2, 4, 8]);
    expect(l.map((t) => S.richesseDuMeuble({ type: t }))).toEqual([0, 1, 2, 3]);
    expect(l.map((t) => S.dureeDe({ type: t }) / S.dureeDe({ type: 'lanterne' }))).toEqual([1, 2, 4, 7]);
    expect(l.map((t) => S.porteeDeLumiere({ type: t }))).toEqual([2.8, 3.4, 4.1, 5]);
    expect(l.every(estUneLanterne)).toBe(true);
    // Celle d'avant ne change pas, ni celle dont la richesse était écrite sur le meuble.
    expect([sorteRiche('lanterne'), S.richesseDuMeuble({ type: 'lanterne', richesse: 2 })]).toEqual([undefined, 2]);
  });
});

describe('éteint, aucun n’est proposé', () => {
  it('ni dans Construire, ni à la commande, ni chez le marchand', () => {
    const e = avecSim(maisonNeuve().e, { richesse: { ...maisonNeuve().e.simulation!.richesse!, niveau: 30, rang: 6 } });
    for (const id of IDS_DU_LOT) {
      expect(MEUBLES_MAISONS.has(id), id).toBe(true);
      expect(estOffert(eteint(e), `meuble/${id}`), id).toEqual({ visible: false, permis: false });
      expect(estOffert(e, `meuble/${id}`).permis, id).toBe(true);
    }
    const m = lire(eteint(e))!;
    for (let j = 0; j < 40; j++) expect(meublesDuMarchand({ ...m, jour: j } as typeof m).filter((x) => IDS_DU_LOT.includes(x.type))).toEqual([]);
  });
  it('dans le tiroir : une seule carte par meuble, quatre richesses dedans, de la plus simple à la plus riche', () => {
    const sortes = RUBRIQUES.flatMap((r) => r.sortes);
    for (const f of FAMILLES_RICHES) expect(versionsDe(sortes.find((s) => s.types.includes(f))!, new Set()).map((v) => v.id)).toEqual(RANGS.map((r) => idRiche(f, r)));
  });
});

describe('rangé, ressorti, vendu, saisi : la bonne richesse et la bonne valeur', () => {
  const VENDABLES = TOUS.filter(([, f]) => f !== 'poele');
  it.each(VENDABLES)('%s', (id, _f, r) => {
    const l = maisonNeuve(r); const meuble = l.e.meubles.find((m) => m.type === id)!;
    const range = ok(S.rangerMeuble(l.e, meuble.id)).etat;
    expect(range.meubles.some((m) => m.id === meuble.id)).toBe(false);
    const la = range.simulation!.ranges!.find((x) => x.id === meuble.id)!;
    expect([la.type, valeur(la)]).toEqual([id, coutMeuble(id).total]);
    expect(prixOccasion(la)).toBe(S.prixDuMeuble(l.e, meuble.id));
    expect(prixOccasion({ ...la, qualite: 1 })).toBe(Math.floor(coutMeuble(id).total * 0.5 + 1e-6));
    const ou = M.poseMonde(l.e, meuble);
    const sorti = ok(S.ressortirMeuble(range, meuble.id, ou, ou.angle)).etat;
    expect(sorti.meubles.filter((m) => m.id === meuble.id).map((m) => m.type)).toEqual([id]);
    const relu = M.deserialiser(M.serialiser(range)); if (!relu.ok) throw new Error(relu.raison);
    expect(relu.etat.simulation!.ranges!.find((x) => x.id === meuble.id)!.type).toBe(id);
    const saisi = ok(commander(range, (m) => { oterMeuble(m, meuble.id); return undefined; })).etat;
    expect([...saisi.meubles, ...saisi.simulation!.ranges!].some((m) => m.id === meuble.id)).toBe(false);
  });
  it('le poêle est bâti sur place, comme tout feu : il ne se range ni ne se vend', () => {
    const l = maisonNeuve();
    expect(S.rangerMeuble(l.e, l.pose.poele)).toMatchObject({ ok: false });
    expect(S.prixDuMeuble(l.e, l.pose.poele)).toBeNull();
  });
});

describe('ce qu’ils font', () => {
  it('deux personnes dans les lits superposés, chacune chez soi', () => {
    const l = maisonNeuve(); const id = l.pose.lits;
    const sans = { ...l.e, meubles: l.e.meubles.filter((m) => m.id !== id) };
    const lits = (e: EtatJeu): number => e.meubles.filter((m) => m.maisonId === l.maison && MEUBLES[m.type]!.categorie === 'lit').length;
    // Une maison sans lit compte une place par terre ; avec les lits superposés, deux.
    expect([lits(l.e), S.couchages(l.e) - S.couchages(sans)]).toEqual([1, 1]);
    const [a, b, c] = maisonnee(l.e, 3);
    const e3 = avecSim(l.e, { personnes: [a!, b!, c!] });
    const un = ok(S.donnerLeLit(e3, id, a!.id)).etat; const deux = ok(S.donnerLeLit(un, id, b!.id)).etat;
    expect(S.quiDortLa(deux, id).map((p) => p.id).sort()).toEqual([a!.id, b!.id].sort());
    expect(litsPleins(un, un.simulation!.personnes)).not.toContain(id);
    expect(litsPleins(deux, deux.simulation!.personnes)).toContain(id);
    // Un troisième prend la place de l'un des deux, pas des deux.
    const trois = ok(S.donnerLeLit(deux, id, c!.id)).etat;
    expect(S.quiDortLa(trois, id)).toHaveLength(2);
    expect(S.quiDortLa(trois, id).some((p) => p.id === c!.id)).toBe(true);
    expect(S.quiDortLa(ok(S.donnerLeLit(deux, id, null)).etat, id)).toEqual([]);
    // Un vrai lit, lui, reste à une seule personne.
    const simple = { ...e3, meubles: e3.meubles.map((m) => (m.id === id ? { ...m, type: 'lit_planches' } : m)) };
    expect(S.quiDortLa(ok(S.donnerLeLit(ok(S.donnerLeLit(simple, id, a!.id)).etat, id, b!.id)).etat, id).map((p) => p.id)).toEqual([b!.id]);
  });
  it('le soir, ils s’y couchent tous les deux', { timeout: 120_000 }, () => {
    const l = maisonNeuve(); const [a, b] = maisonnee(l.e, 2).map((p) => ({ ...p, ...l.chambre, besoins: { ...p.besoins, sommeil: 0.95, faim: 0, froid: 0, soif: 0 } }));
    let e: EtatJeu = avecSim(l.e, { personnes: [a!, b!] });
    e = { ...e, horloge: { ...e.horloge, heure: 23 } };
    const la = (): number => e.simulation!.personnes.filter((p) => p.activite.genre === 'dormir' && p.activite.etape === 'faire' && p.activite.meubleId === l.pose.lits).length;
    for (let i = 0; i < 60 && la() < 2; i++) e = S.avancer(e, 2);
    expect(la()).toBe(2);
  });
  it('le poêle brûle moitié moins de bois qu’un autre feu, et chauffe un peu mieux quand il est plus riche', () => {
    const l = maisonNeuve(); const e = chauffe(l, 8, 12); const m = lire(e)!;
    const feu = m.sim.stocks.find((s) => s.objetId === l.pose.poele)!;
    expect(feu.genre).toBe('foyer');
    expect(partDuBois('atre_pierre')).toBe(1);
    const atre = lire({ ...e, meubles: e.meubles.map((x) => (x.id === l.pose.poele ? { ...x, type: 'atre_pierre' } : x)) })!;
    expect(boisDuFeuIci(m, feu)).toBeCloseTo(boisDuFeuIci(atre, feu) / 2, 9);
  });
  it('le chat garde le grain de sa maison, un peu plus loin quand son panier est plus beau', () => {
    const loin = (r: Richesse): number => { const l = maisonNeuve(r); const p = M.poseMonde(l.e, l.e.meubles.find((m) => m.id === l.pose.panier)!); let d = 0; while (S.gardeParLeChat(l.e, { x: p.x + d, y: p.y }, l.maison)) d += 0.01; return d; };
    expect(RANGS.map((r) => Math.round(loin(r) * 10) / 10)).toEqual([8, 8.4, 8.8, 9.2]);
    const l = maisonNeuve();
    expect(S.gardeParLeChat(l.e, l.salle, 'maison-autre')).toBe(false);
    expect(S.gardeParLeChat(l.e, l.salle, null)).toBe(false);
  });
  it('la poulie : dehors seulement, au mur de la maison qu’elle sert, et les charges montent plus vite', () => {
    expect(RANGS.map((r) => Math.round(S.monteeDeCharge(maisonNeuve(r).e, maisonNeuve(r).maison) * 100) / 100)).toEqual([2, 2.1, 2.2, 2.3]);
    const l = maisonNeuve();
    expect(S.monteeDeCharge(l.e, 'maison-autre')).toBe(1);
    expect(M.poserMeuble(l.e, { type: 'poulie', point: l.cle(33, 16) })).toMatchObject({ ok: false, raison: 'La poulie s’accroche dehors, au mur d’une maison.' });
    expect(M.poserMeuble(l.e, { type: 'poulie', point: l.cle(33, 5) })).toMatchObject({ ok: false });
  });
  it('un meuble et sa copie plus riche ne comptent qu’une fois dans la beauté du domaine', () => {
    const l = maisonNeuve(3); const avant = S.avancer(l.e, 0.02);
    const e = ok(M.poserMeuble(avant, { type: 'malle_basse_beau', point: l.cle(31.5, 20) })).etat;
    const f = e.meubles.at(-1)!; const fini = avecSim(e, { faits: [...e.simulation!.faits!, { id: f.id, genre: 'meuble', type: f.type, x: 0, y: 0, qualite: 1 }] });
    expect(S.lireRichesse(fini)).not.toBeNull();
    expect(estimeDesMeubles(lire(fini)!)).toBe(estimeDesMeubles(lire(avant)!));
  });
});
