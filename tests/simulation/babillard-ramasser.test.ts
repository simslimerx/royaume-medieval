import { describe, expect, it } from 'vitest';
import type { EtatJeu } from '../../src/jeu/contrat';
import { avecSim, batiTout, donner } from '../../src/jeu/banc/ferme';
import { domaine, engagerA, epandre, sansSouci, vider } from '../../src/jeu/banc/entrepots';
import * as M from '../../src/modele';
import * as S from '../../src/simulation';
import { brancher, ok } from './joueur';
import { verifierComptes } from './verifier';

/** « Ramasser » cloué au babillard (demande du créateur, 2 janvier : « vas y corrige ») : comme dans la liste d'un employé, pour le premier qui est libre. */
brancher();
const D = domaine();
const LUI = 'ouvrier-0';
type V = { x: number; y: number };
const p = (x: number, y: number): V => ({ x: D.o.x + x, y: D.o.y + y });
function depart(n = 1): EtatJeu {
  let e = donner(sansSouci(vider({ ...D.e, horloge: { ...D.e.horloge, jour: 60, heure: 7, vitesse: 1 } })), 'outils', 8, p(10, 13));
  for (let i = 0; i < n; i++) e = engagerA(e, 'paysan', p(18 + i, 16), i);
  e = avecSim(e, { collecte: { non: ['ouvrier-0', 'ouvrier-1'] }, personnes: e.simulation!.personnes.map((q) => (q.contrat ? { ...q, contrat: { ...q.contrat, abrite: 1e9 } } : q)) });
  e = avecSim(e, { stocks: e.simulation!.stocks.map((s) => { const { bois: _b, ...c } = s.contenu; return { ...s, contenu: c }; }) });
  return ok(S.reglerEntrepot(batiTout(ok(M.poserExterieur(e, { type: 'babillard', point: p(20, 18) })).etat), `maison/${D.halle}`, 'bois', 12)).etat;
}
const arbres = (e: EtatJeu): (V & { id: string })[] => {
  const c = p(24, 22);
  const loin = (s: V): number => Math.hypot(s.x - c.x, s.y - c.y);
  const l = M.blocsVisibles(e, { x0: c.x - 70, y0: c.y - 70, x1: c.x + 70, y1: c.y + 70 }).flatMap(({ bx, by }) => M.sauvagesDuBloc(e, bx, by)).filter((s) => s.sorte === 'arbre' && M.constructible(M.carteDe(e)!, Math.floor(s.x), Math.floor(s.y)) && M.estDecouvert(e, s.x, s.y)).sort((a, b) => loin(a) - loin(b));
  return l.filter((a) => Math.hypot(a.x - l[0]!.x, a.y - l[0]!.y) > 15);
};
const zone = (a: V, l: number): S.ZoneDeTravail => S.zonePeinte(Array.from({ length: l * l }, (_, i) => ({ x: Math.floor(a.x) - (l >> 1) + (i % l), y: Math.floor(a.y) - (l >> 1) + Math.floor(i / l) })))!;
/** Déjà cloué. */
function clouer(e: EtatJeu, z: S.ZoneDeTravail, permanent = false): EtatJeu {
  const id = e.exterieurs.find((x) => x.type === 'babillard')!.id;
  const r = ok(S.preparerAvis(e, id, { travail: { travaux: ['glaner'], zone: z }, permanent })).etat;
  return avecSim(r, { avis: r.simulation!.avis!.map((a) => ({ ...a, etat: 'affiche' as const })) });
}
function suivre(e: EtatJeu, heures: number): { e: EtatJeu; la: V[] } {
  const la = new Map<string, V>();
  for (let i = 0; i < heures * 4; i++) {
    e = S.avancer(e, 1 / 4);
    for (const q of e.simulation!.personnes) { const t = e.simulation!.taches.find((x) => q.activite.cle === `t:${x.id}`); if (t?.genre === 'glaner') la.set(t.id, { x: t.x, y: t.y }); }
  }
  return { e, la: [...la.values()] };
}
const bois = (e: EtatJeu): number => S.inventaire(e).bois ?? 0;
const notees = (e: EtatJeu): number => e.simulation!.taches.filter((t) => t.genre === 'glaner').length;

describe('« Ramasser » au babillard', () => {
  it('il lit la feuille, ramasse dans la zone et seulement là, puis la feuille s’en va', () => {
    const e = depart();
    const z = zone(arbres(e)[0]!, 21);
    const r = suivre(clouer(e, z), 24 * 8);
    expect(r.la.length).toBeGreaterThan(0);
    for (const q of r.la) expect(S.dansLaZone(z, q)).toBe(true);
    expect(bois(r.e)).toBeGreaterThanOrEqual(12);
    expect(bois(r.e)).toBeLessThanOrEqual(16);
    expect(r.e.simulation!.avis ?? []).toEqual([]);
    expect(notees(r.e)).toBe(0);
    verifierComptes(r.e);
  });
  it('« chaque jour » : la feuille reste, et il y retourne quand il en manque', () => {
    const e = depart();
    const r = suivre(clouer(e, zone(arbres(e)[0]!, 21), true), 24 * 8);
    expect(r.e.simulation!.avis).toHaveLength(1);
    const vide = avecSim(r.e, { stocks: r.e.simulation!.stocks.map((s) => { const { bois: _b, ...c } = s.contenu; return { ...s, contenu: c }; }) });
    expect(suivre(vide, 24 * 4).la.length).toBeGreaterThan(0);
  });
  it('assez de bois : personne ne la prend', () => {
    const e = depart();
    const r = suivre(clouer(epandre(e, 'bois', 60, p(16, 14), 24), zone(arbres(e)[0]!, 21)), 48);
    expect(r.la).toEqual([]);
  });
  it('tout est ramassé, il en manque encore : la feuille attend', () => {
    const e = depart();
    const a = arbres(e)[0]!;
    const z = zone(a, 3);
    const r = suivre(clouer(e, z), 24 * 3);
    expect(r.la.length).toBeGreaterThan(0);
    for (const q of r.la) expect(S.dansLaZone(z, q)).toBe(true);
    expect(r.e.simulation!.avis).toHaveLength(1);
  });
  it('deux employés, une feuille pour deux : pas trop de bois', () => {
    const e = depart(2);
    const c = clouer(e, zone(arbres(e)[0]!, 21));
    const r = suivre(avecSim(c, { avis: c.simulation!.avis!.map((a) => ({ ...a, bras: 2 })) }), 24 * 8);
    expect(bois(r.e)).toBeGreaterThanOrEqual(12);
    expect(bois(r.e)).toBeLessThanOrEqual(16);
    expect(notees(r.e)).toBe(0);
  });
  /** Un arbre planté derrière des murs sans porte, et `libres` autres dehors. */
  function mure(libres: number): { e: EtatJeu; z: S.ZoneDeTravail } {
    let e = depart();
    const c = p(30, 30);
    for (const [x, y] of [[0, 0], ...Array.from({ length: libres }, (_, i) => [9 + i * 4, 0])]) e = ok(M.poserExterieur(e, { type: 'chene', point: { x: c.x + x!, y: c.y + y! } })).etat;
    const k = [[-3, -3], [4, -3], [4, 4], [-3, 4], [-3, -3]].map(([x, y]) => ({ x: Math.floor(c.x) + x!, y: Math.floor(c.y) + y! }));
    for (let i = 1; i < k.length; i++) e = ok(M.poserMur(e, k[i - 1]!, k[i]!)).etat;
    e = batiTout(e);
    const cases = Array.from({ length: (8 + libres * 5) * 5 }, (_, i) => ({ x: Math.floor(c.x) - 2 + (i % (8 + libres * 5)), y: Math.floor(c.y) - 2 + Math.floor(i / (8 + libres * 5)) }));
    return { e, z: S.zonePeinte(cases)! };
  }
  it('un arbre derrière des murs : il ne relit pas la feuille sans fin', () => {
    for (const libres of [0, 2]) {
      const { e, z } = mure(libres);
      let c = clouer(e, z);
      let lectures = 0;
      let avant = '';
      for (let i = 0; i < 24 * 3 * 30; i++) { c = S.avancer(c, 1 / 30); const cle = c.simulation!.personnes.find((q) => q.id === LUI)!.activite.cle ?? ''; if (cle !== avant && cle.startsWith('l:')) lectures++; avant = cle; }
      expect(lectures).toBeGreaterThan(0);
      // Le jeu réessaie un endroit fermé une fois par heure, comme pour un arbre à couper.
      expect(lectures).toBeLessThanOrEqual(72);
      // La feuille attend, et rien ne reste au nom de personne une fois rendue.
      expect(c.simulation!.avis).toHaveLength(1);
      if (!c.simulation!.avis![0]!.pris.length) expect(notees(c)).toBe(0);
    }
  });
  it('l’arbre se dégage quand il y a assez de bois : il n’y retourne pas', () => {
    const { e, z } = mure(0);
    let c = clouer(e, z);
    for (let i = 0; i < 24 * 30 && !(c.simulation!.avis![0]!.entame && !c.simulation!.avis![0]!.pris.length); i++) c = S.avancer(c, 1 / 30);
    expect([c.simulation!.avis![0]!.pris, notees(c)]).toEqual([[], 0]);
    // La feuille retirée à ce moment-là, ou l'employé renvoyé : plus personne n'y va.
    const sans = suivre(avecSim(c, { avis: undefined }), 24);
    expect([sans.la, notees(sans.e)]).toEqual([[], 0]);
    const plein = avecSim(epandre(c, 'bois', 60, p(16, 14), 24), { inaccessibles: {} });
    const r = suivre(ok(S.reglerEntrepot(plein, `maison/${D.halle}`, 'bois', 0)).etat, 12);
    expect(r.la).toEqual([]);
    expect(notees(r.e)).toBe(0);
  });
  it('le joueur lui ordonne justement cet endroit, puis la feuille s’en va : l’ordre reste', () => {
    const e = depart();
    let c = clouer(e, zone(arbres(e)[0]!, 21));
    for (let i = 0; i < 24 * 8 && !notees(c); i++) c = S.avancer(c, 1 / 4);
    const t = c.simulation!.taches.find((x) => x.genre === 'glaner')!;
    const q = c.simulation!.personnes.find((x) => x.id === LUI)!;
    const pres = avecSim(c, { personnes: c.simulation!.personnes.map((x) => (x.id === S.ID_JOUEUR ? { ...x, x: q.x, y: q.y } : x)) });
    const d = ok(S.ordonner(pres, LUI, { genre: 'tache', tacheId: t.id })).etat;
    expect(ok(S.donnerConsignes(d, LUI, [{ travaux: ['ranger'] }])).etat.simulation!.taches.map((x) => x.id)).toContain(t.id);
  });
  it('un endroit fermé ailleurs ne change rien à ce que l’on dit d’une zone', () => {
    const e = depart();
    const c = ok(S.donnerConsignes(e, LUI, [{ travaux: ['glaner'], zone: S.zonePeinte([{ x: Math.floor(p(18, 16).x), y: Math.floor(p(18, 16).y) }])! }])).etat;
    const dit = (x: EtatJeu): S.Pastille => S.sesTravaux(x, LUI)[0]!;
    expect(dit(avecSim(c, { inaccessibles: { 'ramasse/ailleurs': 1e9 } }))).toEqual(dit(c));
    const a = arbres(e)[0]!;
    const la = ok(S.donnerConsignes(e, LUI, [{ travaux: ['glaner'], zone: zone(a, 1) }])).etat;
    expect(dit(avecSim(la, { inaccessibles: { [`ramasse/${a.id}`]: 1e9 } }))).toEqual({ couleur: 'rouge', phrase: 'Aucun chemin jusque-là' });
  });
  it('un autre ordre direct en plein travail : personne n’hérite de ce qu’il s’était noté', () => {
    const e = depart(2);
    let c = clouer(e, zone(arbres(e)[0]!, 21));
    for (let i = 0; i < 24 * 8 && !notees(c); i++) c = S.avancer(c, 1 / 4);
    const q = c.simulation!.personnes.find((x) => x.id === c.simulation!.avis![0]!.pris[0])!;
    const pres = avecSim(c, { personnes: c.simulation!.personnes.map((x) => (x.id === S.ID_JOUEUR ? { ...x, x: q.x, y: q.y } : x)) });
    const d = ok(S.ordonner(pres, q.id, { genre: 'aller', vers: { x: q.x + 3, y: q.y } })).etat;
    expect(d.simulation!.taches.filter((t) => t.genre === 'glaner' && t.pour === undefined)).toEqual([]);
  });
  it('la feuille retirée, ou l’employé parti en plein travail : rien ne reste noté, et la sauvegarde se relit', () => {
    const e = depart(2);
    let c = clouer(e, zone(arbres(e)[0]!, 21));
    for (let i = 0; i < 24 * 8 && !notees(c); i++) c = S.avancer(c, 1 / 4);
    expect(notees(c)).toBeGreaterThan(0);
    const lu = M.deserialiser(M.serialiser(c));
    expect(lu.ok && lu.etat.simulation!.avis).toEqual(c.simulation!.avis);
    const q = c.simulation!.personnes.find((x) => x.id === c.simulation!.avis![0]!.pris[0])!;
    const pres = avecSim(c, { personnes: c.simulation!.personnes.map((x) => (x.id === S.ID_JOUEUR ? { ...x, x: q.x, y: q.y } : x)) });
    expect(notees(ok(S.renvoyer(pres, q.id)).etat)).toBe(0);
    // L'autre employé tient le panneau : c'est lui qui la retire.
    const pris = c.simulation!.avis![0]!.pris[0]!;
    const autre = pris === LUI ? 'ouvrier-1' : LUI;
    let r = avecSim(c, { intendants: { [c.simulation!.avis![0]!.babillardId]: autre }, avis: c.simulation!.avis!.map((a) => ({ ...a, etat: 'a_retirer' as const })) });
    for (let i = 0; i < 24 * 8 && r.simulation!.avis?.length; i++) r = S.avancer(r, 1 / 4);
    expect(r.simulation!.avis ?? []).toEqual([]);
    expect(notees(r)).toBe(0);
  });
});
