import { describe, expect, it } from 'vitest';
import type { EtatJeu } from '../../src/jeu/contrat';
import { avecSim, donner } from '../../src/jeu/banc/ferme';
import { domaine, engagerA, epandre, sansSouci, vider } from '../../src/jeu/banc/entrepots';
import * as M from '../../src/modele';
import * as S from '../../src/simulation';
import { avec, brancher, ok, pret } from './joueur';
import { verifierComptes } from './verifier';

/** « Ramasser » dans une zone peinte (décision du créateur, 2 janvier) : il ramasse dans sa zone, et seulement là ; il s'arrête quand il y en a assez. */
brancher();
const D = domaine();
const HALLE = `maison/${D.halle}`;
const LUI = 'ouvrier-0';
const p = (x: number, y: number): { x: number; y: number } => ({ x: D.o.x + x, y: D.o.y + y });
const sans = (e: EtatJeu, ...rs: string[]): EtatJeu => avecSim(e, { stocks: e.simulation!.stocks.map((s) => ({ ...s, contenu: Object.fromEntries(Object.entries(s.contenu).filter(([r]) => !rs.includes(r))) })) });
function depart(): EtatJeu {
  let e = sansSouci(vider({ ...D.e, horloge: { ...D.e.horloge, jour: 60, heure: 7, vitesse: 1 } }));
  e = engagerA(donner(e, 'outils', 8, p(10, 13)), 'paysan', p(18, 16), 0);
  e = avecSim(e, { collecte: undefined, personnes: e.simulation!.personnes.map((q) => (q.contrat ? { ...q, contrat: { ...q.contrat, abrite: 1e9 } } : q)) });
  return sans(e, 'bois');
}
const garder = (e: EtatJeu, r: 'bois' | 'pierre' | 'paille', n: number): EtatJeu => ok(S.reglerEntrepot(e, HALLE, r, n)).etat;
/** Les arbres ou les rochers découverts autour, du plus près au plus loin. */
function autour(e: EtatJeu, sorte: 'arbre' | 'rocher'): { id: string; x: number; y: number }[] {
  const c = p(24, 22);
  const loin = (s: { x: number; y: number }): number => Math.hypot(s.x - c.x, s.y - c.y);
  return M.blocsVisibles(e, { x0: c.x - 70, y0: c.y - 70, x1: c.x + 70, y1: c.y + 70 }).flatMap(({ bx, by }) => M.sauvagesDuBloc(e, bx, by))
    .filter((s) => s.sorte === sorte && M.constructible(M.carteDe(e)!, Math.floor(s.x), Math.floor(s.y)) && M.estDecouvert(e, s.x, s.y)).sort((a, b) => loin(a) - loin(b));
}
const zone = (a: { x: number; y: number }, l = 9): S.ZoneDeTravail => S.zonePeinte(Array.from({ length: l * l }, (_, i) => ({ x: Math.floor(a.x) - (l >> 1) + (i % l), y: Math.floor(a.y) - (l >> 1) + Math.floor(i / l) })))!;
const confier = (e: EtatJeu, z?: S.ZoneDeTravail): EtatJeu => ok(S.donnerConsignes(e, LUI, [{ travaux: ['glaner'], ...(z && { zone: z }) }])).etat;
/** Où il est allé ramasser, et quoi. */
function suivre(e: EtatJeu, heures: number): { e: EtatJeu; la: { x: number; y: number; r: string }[] } {
  const la = new Map<string, { x: number; y: number; r: string }>();
  for (let i = 0; i < heures * 4; i++) {
    e = S.avancer(e, 1 / 4);
    const q = e.simulation!.personnes.find((x) => x.id === LUI)!;
    const t = e.simulation!.taches.find((x) => q.activite.cle === `t:${x.id}`);
    if (t?.genre === 'glaner') la.set(t.id, { x: t.x, y: t.y, r: Object.keys(t.produit)[0]! });
  }
  return { e, la: [...la.values()] };
}
/** Un arbre assez loin pour que le plus proche de la maison n'y soit pas. */
const loinDeChezSoi = (e: EtatJeu): { id: string; x: number; y: number } => { const l = autour(e, 'arbre'); return l.find((a) => Math.hypot(a.x - l[0]!.x, a.y - l[0]!.y) > 15)!; };
/** Le joueur à portée de voix. */
const rallierJoueur = (e: EtatJeu): EtatJeu => { const q = e.simulation!.personnes.find((x) => x.id === LUI)!; return avecSim(e, { personnes: e.simulation!.personnes.map((x) => (x.id === S.ID_JOUEUR ? { ...x, x: q.x, y: q.y } : x)) }); };
const pastille = (e: EtatJeu): S.Pastille => S.sesTravaux(e, LUI)[0]!;

describe('ramasser dans sa zone', () => {
  it('il y va de lui-même, et nulle part ailleurs', () => {
    const e = depart();
    const z = zone(loinDeChezSoi(e));
    const r = suivre(confier(garder(e, 'bois', 12), z), 48);
    expect(r.la.length).toBeGreaterThan(0);
    for (const q of r.la) expect(S.dansLaZone(z, q)).toBe(true);
  });
  it('même sans aucune quantité à garder, et « collecter tout seul » décoché', () => {
    const e = ok(S.reglerCollecte(depart(), LUI, false)).etat;
    const z = zone(loinDeChezSoi(e));
    const r = suivre(confier(e, z), 48);
    expect(r.la.length).toBeGreaterThan(0);
    for (const q of r.la) expect(S.dansLaZone(z, q)).toBe(true);
  });
  it('assez de bois : il n’y va pas, et sa liste le dit', () => {
    const e = confier(epandre(depart(), 'bois', 40, p(16, 14), 24), zone(loinDeChezSoi(depart())));
    expect(pastille(e)).toEqual({ couleur: 'gris', phrase: 'Il y en a assez' });
    expect(suivre(e, 24).la).toEqual([]);
  });
  it('plus rien dans sa zone : il attend que ça revienne, sans en sortir', () => {
    const e = garder(depart(), 'bois', 12);
    const a = loinDeChezSoi(e);
    const z = zone(a);
    const vide = avecSim(confier(e, z), { ramasses: autour(e, 'arbre').filter((s) => S.dansLaZone(z, s)).map((s, i) => ({ id: `pris-${i}`, ressource: 'bois' as const, x: s.x, y: s.y, sauvageId: s.id, pris: 99, depuis: e.simulation!.pas })) });
    expect(pastille(vide)).toEqual({ couleur: 'jaune', phrase: 'Tout est ramassé dans sa zone : ça revient en quelques jours' });
    expect(suivre(vide, 24).la).toEqual([]);
  });
  it('ce qu’il était parti chercher dehors est oublié dès qu’il a sa zone', () => {
    let e = garder(depart(), 'bois', 12);
    for (let i = 0; i < 48 && !e.simulation!.taches.some((t) => t.genre === 'glaner' && t.pour === LUI); i++) e = S.avancer(e, 1 / 4);
    expect(e.simulation!.taches.some((t) => t.genre === 'glaner' && t.pour === LUI)).toBe(true);
    const z = zone(loinDeChezSoi(e));
    const r = suivre(confier(e, z), 48);
    for (const q of r.la) expect(S.dansLaZone(z, q)).toBe(true);
    expect(r.la.length).toBeGreaterThan(0);
  });
  it('sans zone, rien ne change : il part au plus près de la maison', () => {
    const e = garder(depart(), 'bois', 12);
    expect(suivre(confier(e), 30).la).toEqual(suivre(e, 30).la);
  });
  it('un endroit que le joueur lui montre dans la zone passe toujours', () => {
    const e = depart();
    const a = loinDeChezSoi(e);
    const d = ok(S.designer(confier(epandre(e, 'bois', 40, p(16, 14), 24), zone(a)), { genre: 'glaner', ressource: 'bois', point: { x: a.x, y: a.y }, sauvageId: a.id, quantite: 4 })).etat;
    expect(suivre(d, 24).la).toHaveLength(1);
  });
  it('des rochers, et aucune quantité de pierre à garder : le jeu dit quoi régler', () => {
    const e = depart();
    const r = autour(e, 'rocher').find((x) => !autour(e, 'arbre').some((a) => S.dansLaZone(zone(x, 3), a)));
    if (!r) throw new Error('Pas de rocher seul : changer le banc.');
    const seul = confier(sans(e, 'pierre'), zone(r, 3));
    expect(pastille(seul)).toEqual({ couleur: 'rouge', phrase: 'Dis d’abord combien garder de pierre dans un dépôt' });
    const q = suivre(garder(seul, 'pierre', 6), 48);
    expect(q.la.map((x) => x.r)).toContain('pierre');
    for (const x of q.la) expect(S.dansLaZone(zone(r, 3), x)).toBe(true);
  });
  it('la sauvegarde garde tout', () => {
    const r = suivre(confier(garder(depart(), 'bois', 12), zone(loinDeChezSoi(depart()))), 6);
    const lu = M.deserialiser(M.serialiser(r.e));
    expect(lu.ok && lu.etat.simulation!.taches).toEqual(r.e.simulation!.taches);
  });
});

/** Trouvés par le vérificateur indépendant (2 janvier). */
describe('ce qui n’allait pas', () => {
  const lui = (e: EtatJeu): S.Personne => e.simulation!.personnes.find((q) => q.id === LUI)!;
  const siennes = (e: EtatJeu): NonNullable<EtatJeu['simulation']>['taches'] => e.simulation!.taches.filter((t) => t.genre === 'glaner' && t.pour === LUI);
  /** Il a noté un endroit de sa zone, et n'a pas pu s'y rendre. */
  function enferme(e0: EtatJeu): { e: EtatJeu; z: S.ZoneDeTravail } {
    const z = zone(loinDeChezSoi(e0), 11);
    let e = confier(e0, z);
    for (let i = 0; i < 48 && !siennes(e).length; i++) e = S.avancer(e, 1 / 4);
    const t = siennes(e)[0]!;
    e = avecSim(e, { inaccessibles: { [`t:${t.id}`]: e.simulation!.pas + 1e6 }, motifs: { [`t:${t.id}`]: 'murs' }, personnes: e.simulation!.personnes.map((q) => (q.id === LUI ? { ...q, activite: { genre: 'oisif', etape: 'faire' }, chemin: [] } : q)) } as never);
    return { e, z };
  }
  it('un enfant de neuf ans ne part pas ramasser tout seul, et sa liste le dit', () => {
    const AN = 1440 * 48;
    const e0 = garder(depart(), 'bois', 12);
    let e = confier(avecSim(e0, { lignee: { enfants: [], nes: 0, livre: [] } as never, personnes: e0.simulation!.personnes.map((q) => (q.id === LUI ? { ...q, vie: { ne: e0.simulation!.pas - 9 * AN } as never } : q)) }), zone(loinDeChezSoi(e0), 11));
    let minutes = 0;
    for (let i = 0; i < 24 * 12; i++) { e = S.avancer(e, 1 / 12); if (siennes(e).some((t) => lui(e).activite.cle === `t:${t.id}`)) minutes += 5; }
    expect(minutes).toBe(0);
    expect(pastille(e)).toEqual({ couleur: 'gris', phrase: 'Encore trop jeune pour y aller tout seul' });
  });
  it('un arbre hors d’atteinte, et d’autres libres : ni rouge, ni alerte', () => {
    const { e } = enferme(garder(depart(), 'bois', 12));
    expect(pastille(e).couleur).toBe('bleu');
    const plein = epandre(e, 'bois', 60, p(16, 14), 24);
    expect(S.alertes(plein).some((a) => /^Colin attend/.test(a.phrase))).toBe(false);
  });
  it('il n’y a que celui-là, et il en manque : la liste dit pourquoi', () => {
    const { e, z } = enferme(garder(depart(), 'bois', 12));
    const t = siennes(e)[0]!;
    const petite = S.zonePeinte([{ x: Math.floor(t.x), y: Math.floor(t.y) }])!;
    expect(S.dansLaZone(z, t)).toBe(true);
    const seul = avecSim(e, { personnes: e.simulation!.personnes.map((q) => (q.id === LUI ? { ...q, consignes: [{ travaux: ['glaner'], zone: petite }] } : q)) });
    expect(pastille(seul).couleur).toBe('rouge');
    expect(pastille(seul).phrase).toMatch(/Aucun chemin/);
  });
  it('le passage s’ouvre quand il y en a assez : il n’y retourne pas', () => {
    const { e } = enferme(garder(depart(), 'bois', 12));
    const plein = avecSim(epandre(e, 'bois', 60, p(16, 14), 24), { inaccessibles: {} });
    const halle = ok(S.reglerEntrepot(plein, HALLE, 'bois', 0)).etat;
    expect(suivre(halle, 24).la).toEqual([]);
    expect(siennes(S.avancer(halle, 24))).toEqual([]);
  });
  it('un arbre ne donne que ses quatre bûches, par petits ou par grands pas', () => {
    const e0 = garder(depart(), 'bois', 40);
    const z = zone(loinDeChezSoi(e0), 11);
    for (const pas of [1 / 30, 1 / 12, 1]) {
      let e = confier(e0, z);
      const fois = new Map<string, Set<string>>();
      for (let i = 0; i < 48 / pas; i++) { e = S.avancer(e, pas); for (const t of siennes(e)) { const k = t.sauvageId ?? `${t.x},${t.y}`; fois.set(k, (fois.get(k) ?? new Set()).add(t.id)); } }
      expect(fois.size).toBeGreaterThan(0);
      for (const r of e.simulation!.ramasses ?? []) if (r.ressource === 'bois') expect(r.pris).toBeLessThanOrEqual(4 + 1e-6);
      verifierComptes(e);
    }
  });
  it('« Ramasser » arrêté par le joueur : la liste le dit', () => {
    const e = ok(S.reglerImportance(confier(garder(depart(), 'bois', 12), zone(loinDeChezSoi(depart()))), 'glaner', 0)).etat;
    expect(pastille(e)).toEqual({ couleur: 'gris', phrase: '« Ramasser » est arrêté : remonte son importance' });
  });
  it('sa liste change, ou il s’en va : personne n’hérite de ce qu’il s’était noté', () => {
    const { e } = enferme(garder(depart(), 'bois', 12));
    expect(siennes(e)).toHaveLength(1);
    expect(ok(S.donnerConsignes(rallierJoueur(e), LUI, [])).etat.simulation!.taches.filter((t) => t.genre === 'glaner')).toEqual([]);
    expect(ok(S.renvoyer(rallierJoueur(e), LUI)).etat.simulation!.taches.filter((t) => t.genre === 'glaner')).toEqual([]);
  });
  it('il rentre ce qu’il a ramassé avant d’en chercher d’autre, et n’en rapporte pas trop', () => {
    const r = suivre(confier(garder(depart(), 'bois', 12), zone(loinDeChezSoi(depart()), 21)), 24 * 8);
    const total = S.inventaire(r.e).bois ?? 0;
    expect(total).toBeGreaterThanOrEqual(8);
    expect(total).toBeLessThanOrEqual(16);
  });
  it('« Ranger » arrêté : ce qui est par terre compte, il ne ramasse pas sans fin', () => {
    const e = ok(S.reglerImportance(confier(garder(depart(), 'bois', 12), zone(loinDeChezSoi(depart()), 21)), 'ranger', 0)).etat;
    expect(S.inventaire(suivre(e, 24 * 6).e).bois ?? 0).toBeLessThanOrEqual(16);
  });
  it('plusieurs endroits fermés se rouvrent ensemble : il n’en prend que ce qu’il faut', () => {
    const e0 = garder(depart(), 'bois', 12);
    const z = zone(loinDeChezSoi(e0), 21);
    const arbres = autour(e0, 'arbre').filter((a) => S.dansLaZone(z, a));
    expect(arbres.length).toBeGreaterThan(4);
    const e = avecSim(confier(e0, z), { taches: arbres.map((a, i) => ({ id: `note-${i}`, genre: 'glaner', sauvageId: a.id, x: a.x, y: a.y, rayon: 0.5, heures: 10, fait: 0, produit: { bois: 4 }, priorite: 1, pour: LUI })) as never });
    expect(S.inventaire(suivre(e, 24 * 8).e).bois ?? 0).toBeLessThanOrEqual(16);
  });
  it('le joueur demande un endroit qu’il s’était noté : l’ordre survit au changement de liste', () => {
    const { e } = enferme(garder(depart(), 'bois', 12));
    const t = siennes(e)[0]!;
    const la = rallierJoueur(avecSim(e, { inaccessibles: {} }));
    const d = ok(S.ordonner(la, LUI, { genre: 'glaner', ressource: 'bois', point: { x: t.x, y: t.y }, sauvageId: t.sauvageId! })).etat;
    const apres = ok(S.donnerConsignes(d, LUI, [{ travaux: ['glaner'], zone: zone(autour(e, 'arbre')[0]!, 3) }])).etat;
    expect(apres.simulation!.taches.map((x) => x.id)).toContain(t.id);
  });
  it('une zone donnée pendant qu’il ramasse ailleurs vaut tout de suite', () => {
    let e = garder(depart(), 'bois', 12);
    for (let i = 0; i < 96 && !siennes(e).some((t) => t.fait > 0.5); i++) e = S.avancer(e, 1 / 4);
    expect(siennes(e).some((t) => t.fait > 0.5)).toBe(true);
    const z = zone(loinDeChezSoi(e));
    const r = suivre(ok(S.donnerConsignes(rallierJoueur(e), LUI, [{ travaux: ['glaner'], zone: z }])).etat, 24);
    for (const q of r.la) expect(S.dansLaZone(z, q)).toBe(true);
    verifierComptes(r.e);
  });
  it('un tas qu’on ne peut pas rejoindre ne compte pas ; celui qu’on peut ranger, si, et la liste le dit', () => {
    const e = confier(garder(epandre(depart(), 'bois', 24, p(16, 14), 24), 'bois', 12), zone(loinDeChezSoi(depart()), 11));
    expect(pastille(e)).toEqual({ couleur: 'gris', phrase: 'Il y en a déjà par terre, à ranger' });
    const tas = e.simulation!.stocks.filter((s) => s.genre === 'sol' && s.contenu.bois);
    const ferme = avecSim(e, { inaccessibles: Object.fromEntries(tas.map((s) => [`g:${s.id}`, e.simulation!.pas + 1e6])) });
    expect(pastille(ferme).couleur).toBe('bleu');
    expect(suivre(ferme, 24).la.length).toBeGreaterThan(0);
  });
  it('deux bouts peints loin l’un de l’autre : chercher ne coûte rien', () => {
    const e = depart();
    const c = M.carteDe(e)!.cote;
    const z = S.zonePeinte([{ x: 2, y: 2 }, { x: c - 3, y: c - 3 }])!;
    const l = confier(e, z);
    S.sesTravaux(l, LUI);
    const t0 = performance.now();
    for (let i = 0; i < 200; i++) S.sesTravaux({ ...l }, LUI);
    expect((performance.now() - t0) / 200).toBeLessThan(15);
  });
});

describe('les phrases', () => {
  const phraseSi = (e: EtatJeu, activite: object): string => S.gens(avecSim(e, { personnes: e.simulation!.personnes.map((q) => (q.id === LUI ? { ...q, activite: activite as never } : q)) })).find((g) => g.id === LUI)!.phrase;
  it('sans liste, il attend une liste, quoi qu’il fasse de ses mains', () => {
    for (const genre of ['vaquer', 'oisif', 'travailler']) expect(phraseSi(depart(), { genre, etape: 'faire' })).toBe('Attend une liste de travaux');
    for (const genre of ['vaquer', 'oisif', 'travailler']) expect(phraseSi(confier(depart()), { genre, etape: 'faire' })).toBe('Attend du travail');
  });
  it('des miettes sans place ne l’arrêtent pas ; un vrai pain, si', () => {
    // Un pays neuf, sans bûcher.
    const nu = pret(avec().e);
    const range = (n: number): S.Pastille => S.sesTravaux(ok(S.donnerConsignes(epandre(avecSim(nu, { stocks: [] }), 'bois', n, M.carteDe(nu)!.depart, 24), S.ID_JOUEUR, [{ travaux: ['ranger'] }])).etat, S.ID_JOUEUR)[0]!;
    expect(range(3)).toEqual({ couleur: 'rouge', phrase: expect.stringContaining('Pas de réserve pour le bois : pose un bûcher') });
    expect(range(0.09).couleur).toBe('gris');
  });
  it('ce qui est au sec dans le baluchon ne demande pas de place, même quand un autre tas est pris', () => {
    const e0 = ok(S.donnerConsignes(depart(), LUI, [{ travaux: ['abattre', 'ranger'] }])).etat;
    const sac = { id: 'sac', genre: 'sol' as const, baluchon: true as const, ...p(12, 12), contenu: { pain: 17, graines_plants: 3 } };
    const tas = { id: 'tas', genre: 'sol' as const, ...p(14, 14), contenu: { pierre: 2 } };
    const avecTas = (l: object[]): EtatJeu => avecSim(e0, { stocks: [...e0.simulation!.stocks.filter((s) => s.genre !== 'sol'), ...l] as never });
    const seul = S.sesTravaux(avecTas([sac]), LUI)[0]!;
    expect(seul.phrase).not.toMatch(/pain/);
    // L'autre tas est déjà pris par le personnage du joueur.
    const autres = { ...tas, contenu: { pierre: 2 } };
    const prise = avecTas([sac, autres]);
    const e = avecSim(prise, { personnes: prise.simulation!.personnes.map((q) => (q.id === S.ID_JOUEUR ? { ...q, activite: { genre: 'porter', etape: 'aller', cle: 'g:tas', ressource: 'pierre', de: 'tas' } as never } : q)) });
    expect(S.sesTravaux(e, LUI)[0]!.phrase).toBe(seul.phrase);
    expect(S.sesTravaux(ok(S.donnerConsignes(avecTas([sac]), LUI, [{ travaux: ['ranger'] }])).etat, LUI)[0]!.couleur).toBe('gris');
  });
  it('la nuit ou à table, sa liste dit ce qui l’arrête, sous le premier travail qui l’attend ; endormi, sous tous', () => {
    const e = ok(S.donnerConsignes(depart(), LUI, [{ travaux: ['glaner'], zone: zone(loinDeChezSoi(depart())) }, { travaux: ['glaner'], zone: zone(autour(depart(), 'arbre')[0]!) }])).etat;
    const pendant = (genre: string): string[] => S.sesTravaux(avecSim(e, { personnes: e.simulation!.personnes.map((q) => (q.id === LUI ? { ...q, activite: { genre, etape: 'faire' } as never } : q)) }), LUI).map((x) => x.phrase);
    expect(pendant('dormir')).toEqual(['Reprend à son réveil', 'Reprend à son réveil']);
    expect(pendant('manger')).toEqual(['Reprend après son repas', 'Attend son tour']);
    expect(pendant('travailler')).toEqual(['Finit d’abord son ouvrage', 'Attend son tour']);
    expect(pendant('oisif')).toEqual(['Attend son tour', 'Attend son tour']);
  });
});
