import { describe, expect, it } from 'vitest';
import type { IdRessource } from '../../src/donnees/ressources';
import type { EtatJeu } from '../../src/jeu/contrat';
import { SOLS } from '../../src/carte/contrat';
import { type P, avecSim, batiTout, donner } from '../../src/jeu/banc/ferme';
import { domaine, engagerA, epandre, garnir, sansSouci, vider } from '../../src/jeu/banc/entrepots';
import * as M from '../../src/modele';
import * as S from '../../src/simulation';
import { brancher, ok, refus } from './joueur';
import { verifierComptes } from './verifier';

brancher();
S.lecturesSeveres(true);
const D = domaine();
const HALLE = `maison/${D.halle}`;
const GRENIER = `objet/${D.grenier}`;
const p = (x: number, y: number): P => ({ x: D.o.x + x, y: D.o.y + y });
/** Le domaine, vide, à huit heures d'un jour doux ; personne n'a besoin de rien. */
const depart = (gens: Parameters<typeof engagerA>[1][] = ['transporteur'], ane = false): EtatJeu => gens.reduce((e, v, i) => engagerA(e, v, p(18 + i, 16), i), sansSouci(vider({ ...D.e, horloge: { ...D.e.horloge, heure: 8, vitesse: 1 } }), ane));
const regler = (e: EtatJeu, r: IdRessource, n: number, cle = HALLE): EtatJeu => ok(S.reglerEntrepot(e, cle, r, n)).etat;
const la = (e: EtatJeu, r: IdRessource, cle = HALLE): number => { const f = S.lireEntrepot(e, cle)!; return [...f.lignes, ...f.autres].find((l) => l.ressource === r)?.quantite ?? 0; };
const parTerre = (e: EtatJeu, r: IdRessource): number => e.simulation!.stocks.reduce((n, s) => n + (s.genre === 'sol' ? s.contenu[r] ?? 0 : 0), 0);
const dansLesBras = (e: EtatJeu, r: IdRessource): number => e.simulation!.personnes.reduce((n, q) => n + (q.porte[r] ?? 0), 0);
const lui = (e: EtatJeu, i = 0): S.Personne => e.simulation!.personnes.find((q) => q.id === `ouvrier-${i}`)!;
/** Avance de `minutes`, et regarde chaque minute. */
function suivre(e: EtatJeu, minutes: number, voir: (e: EtatJeu) => void | boolean): EtatJeu {
  for (let k = 0; k < minutes; k++) { e = S.avancer(e, 1 / 60); if (voir(e) === true) break; }
  return e;
}
const comptes = (e: EtatJeu): void => verifierComptes(e);

/** Un second endroit pour le bois : un bûcher seul dehors. */
function avecBucher(e: EtatJeu, x = 30, y = 8): { e: EtatJeu; cle: string } {
  const r = batiTout(ok(M.poserExterieur(e, { type: 'bucher', point: p(x, y) })).etat);
  return { e: r, cle: `objet/${r.exterieurs.at(-1)!.id}` };
}

/** Avec une brouette posée là. */
const avecBrouette = (e: EtatJeu, x = 20, y = 18): EtatJeu => avecSim(e, { attelage: { ...e.simulation!.attelage!, brouettes: [{ id: 'brouette-900', ...p(x, y), angle: 0 }] } });
const ANE = (e: EtatJeu): string => e.simulation!.attelage!.betes[0]!.id;
/** Une charrette libre : la caravane est vidée et partie. */
const avecCharrette = (e: EtatJeu, x = 26, y = 26): EtatJeu => avecSim(e, { attelage: { ...e.simulation!.attelage!, charrettes: [...e.simulation!.attelage!.charrettes, { id: 'charrette-900', ...p(x, y), angle: 0 }] } });
const mene = (x: EtatJeu, i = 0): string | undefined => lui(x, i).mene?.avec;
/** Joue, et rend tout ce qu'il a mené, et sa plus grosse charge. */
function porter(e: EtatJeu, minutes: number, i = 0): { e: EtatJeu; avec: Set<string>; max: number; phrases: Set<string> } {
  const [avec, phrases] = [new Set<string>(), new Set<string>()];
  let max = 0;
  const f = suivre(e, minutes, (x) => { const q = lui(x, i); if (q.mene) avec.add(q.mene.avec); if (q.activite.genre === 'porter') phrases.add(S.gens(x).find((g) => g.id === q.id)!.phrase); max = Math.max(max, q.porte.bois ?? 0); });
  return { e: f, avec, max, phrases };
}
const tas = (e: EtatJeu, n = 48): EtatJeu => epandre(e, 'bois', n, p(40, 24));

describe('la brouette', () => {
  it('se fabrique, à plusieurs mains, avec cinq planches et deux bûches', () => {
    let e = depart(['paysan']);
    expect(refus(S.fabriquerEquipement(e, 'brouette'))).toBe('Pour une brouette, il faut cinq planches et deux bûches.');
    e = garnir(garnir(e, D.buchers[0]!, 'planches', 6), D.buchers[0]!, 'bois', 3);
    e = ok(S.fabriquerEquipement(e, 'brouette')).etat;
    expect(refus(S.fabriquerEquipement(e, 'brouette'))).toBe('On y travaille déjà.');
    expect(S.attelage(e)!.brouetteEnCours).toBe(0);
    e = S.avancer(e, 12);
    expect(S.attelage(e)!.brouettes).toHaveLength(1);
    expect([la(e, 'planches'), la(e, 'bois')]).toEqual([1, 1]);
    comptes(e);
  });
  it('trois fois plus qu’à pied, et l’entrepôt se remplit bien plus vite', { timeout: 60_000 }, () => {
    const base = regler(tas(depart()), 'bois', 40);
    const pied = porter(base, 60 * 9);
    const roue = porter(avecBrouette(base), 60 * 9);
    expect([pied.avec.size, pied.max]).toEqual([0, 4]);
    expect([[...roue.avec], roue.max]).toEqual([['brouette'], 12]);
    expect(la(roue.e, 'bois')).toBeGreaterThan(la(pied.e, 'bois') * 2);
    expect([...roue.phrases]).toContain('Rapporte 12 bûches à la brouette');
    comptes(roue.e);
  });
  it('posée devant le rangement quand il a fini, et toujours là', () => {
    let e = avecBrouette(regler(tas(depart(), 12), 'bois', 12));
    e = S.avancer(e, 16);
    expect(la(e, 'bois')).toBe(12);
    expect(mene(e)).toBeUndefined();
    const [b] = S.attelage(e)!.brouettes;
    expect(Math.hypot(b!.x - (D.o.x + 9), b!.y - (D.o.y + 7))).toBeLessThan(10);
    const r = M.deserialiser(M.serialiser(e));
    expect(r.ok && r.etat.simulation).toEqual(e.simulation);
  });
  it('ni pour les autres métiers, ni pour une seule charge, ni dans la neige', () => {
    const base = avecBrouette(regler(tas(depart(['paysan'])), 'bois', 40));
    expect(porter(base, 300).avec.has('brouette')).toBe(false);
    expect(porter(avecBrouette(regler(tas(depart(), 4), 'bois', 4)), 300).avec.size).toBe(0);
  });
  it('deux transporteurs, une brouette : un seul la pousse', () => {
    const e = avecBrouette(regler(tas(depart(['transporteur', 'transporteur']), 72), 'bois', 72));
    let deux = false;
    suivre(e, 400, (x) => { deux ||= mene(x, 0) === 'brouette' && mene(x, 1) === 'brouette'; });
    expect(deux).toBe(false);
  });
  it('dans un bois, elle n’entre pas : il y va à pied, et cela arrive', { timeout: 60_000 }, () => {
    const c = M.carteDe(depart())!;
    const bois = (x: number, y: number): boolean => SOLS[c.sols[y * c.cote + x]!] === 'foret';
    // Le bois le plus proche où l'on est entouré d'arbres de tous côtés.
    const l: P[] = [];
    for (let y = D.o.y - 60; y < D.o.y + 100; y++) for (let x = D.o.x - 60; x < D.o.x + 110; x++) if ([-4, 0, 4].every((dx) => [-4, 0, 4].every((dy) => bois(x + dx, y + dy)))) l.push({ x: x + 0.5, y: y + 0.5 });
    const milieu = p(9, 8);
    const ou = l.sort((a, b) => Math.hypot(a.x - milieu.x, a.y - milieu.y) - Math.hypot(b.x - milieu.x, b.y - milieu.y))[0]!;
    expect(ou).toBeDefined();
    const e = avecBrouette(regler(donner(depart(), 'bois', 12, ou), 'bois', 12));
    const r = porter(e, 60 * 20);
    expect(r.avec.size).toBe(0);
    expect(la(r.e, 'bois')).toBeGreaterThanOrEqual(4);
  });
});

describe('confier', () => {
  it('sans rien lui confier, il va à pied : ni l’âne, ni la charrette', () => {
    const e = avecCharrette(regler(tas(depart(['transporteur'], true)), 'bois', 40));
    expect(porter(e, 60 * 8).avec.size).toBe(0);
  });
  it('les autres ouvriers sortent toujours l’âne au bât, comme avant ; jamais la charrette', () => {
    const e = avecCharrette(regler(tas(depart(['paysan'], true)), 'bois', 40));
    expect([...porter(e, 60 * 8).avec]).toEqual(['bat']);
  });
  it('l’âne confié sort au bât, avec lui seul', { timeout: 60_000 }, () => {
    let e = regler(tas(depart(['transporteur', 'paysan'], true)), 'bois', 40);
    e = ok(S.confier(e, 'ouvrier-0', { bete: ANE(e) })).etat;
    expect(S.confieDe(lui(e))).toEqual({ bete: ANE(e) });
    const r = porter(e, 60 * 6);
    expect([...r.avec]).toEqual(['bat']);
    expect(porter(e, 60 * 6, 1).avec.size).toBe(0);
    // Même quand les bêtes doivent rester au piquet : c'est le joueur qui l'a dit.
    expect([...porter(ok(S.reglerAttelage(e, false)).etat, 60 * 6).avec]).toEqual(['bat']);
  });
  it('la charrette confiée : il l’attelle, porte dix charges, et rentre tout', { timeout: 60_000 }, () => {
    let e = avecCharrette(regler(tas(depart(), 60), 'bois', 60));
    e = ok(S.confier(e, 'ouvrier-0', { charrette: 'charrette-900' })).etat;
    expect(lui(e).confie).toEqual({ bete: ANE(e), charrette: 'charrette-900' });
    const r = porter(e, 60 * 12);
    expect(r.avec.has('charrette')).toBe(true);
    expect(r.max).toBeGreaterThan(20);
    expect([...r.phrases].some((x) => /^Rapporte \d+ bûches avec la charrette$/.test(x))).toBe(true);
    expect(la(r.e, 'bois')).toBe(60);
    comptes(r.e);
  });
  it('reprise, il ne s’en sert plus ; et l’on ne confie pas deux fois la même chose', () => {
    let e = avecCharrette(regler(tas(depart(['transporteur', 'transporteur'], true)), 'bois', 40));
    e = ok(S.confier(e, 'ouvrier-0', { charrette: 'charrette-900' })).etat;
    expect(refus(S.confier(e, 'ouvrier-1', { bete: ANE(e) }))).toMatch(/déjà confié à Colin/);
    expect(refus(S.ordonner(e, S.ID_JOUEUR, { genre: 'conduire', point: p(30, 30) }))).toMatch(/confié/);
    const sans = ok(S.reprendre(e, 'ouvrier-0', 'charrette')).etat;
    expect(lui(sans).confie).toEqual({ bete: ANE(e) });
    e = ok(S.reprendre(sans, 'ouvrier-0', 'bete')).etat;
    expect(lui(e).confie).toBeUndefined();
    expect(porter(e, 200).avec.size).toBe(0);
    expect(refus(S.reprendre(e, 'ouvrier-0', 'bete'))).toBe('Rien ne lui est confié.');
  });
  it('seulement à un transporteur ou un charretier ; un autre métier la rend sans y penser', () => {
    const e = depart(['paysan', 'transporteur']);
    expect(refus(S.confier(e, 'ouvrier-0', { bete: ANE(e) }))).toMatch(/transporteur/);
    const c = ok(S.confier(e, 'ouvrier-1', { bete: ANE(e) })).etat;
    const change = avecSim(c, { personnes: c.simulation!.personnes.map((q) => (q.id === 'ouvrier-1' ? { ...q, vocation: 'paysan' as const } : q)) });
    expect(S.detenteur(change.simulation!, ANE(e))).toBeUndefined();
  });
  it('chargée et laissée pour la nuit, il la rentre au matin ; et tout se relit', { timeout: 60_000 }, () => {
    let e = avecCharrette(regler(tas(depart(), 40), 'bois', 40));
    e = ok(S.confier(e, 'ouvrier-0', { charrette: 'charrette-900' })).etat;
    e = suivre(e, 600, (x) => mene(x) === 'charrette' && lui(x).activite.etape === 'livrer' && lui(x).chemin.length > 0);
    expect(mene(e)).toBe('charrette');
    // Il lâche tout : le chargement reste dessus.
    e = avecSim(e, { personnes: e.simulation!.personnes.map((q) => (q.id === 'ouvrier-0' ? { ...q, activite: { genre: 'oisif' as const, etape: 'faire' as const, halte: true as const, reste: 1 }, chemin: [] } : q)) });
    e = S.avancer(e, 0.1);
    expect(e.simulation!.stocks.some((s) => s.charrette === 'charrette-900')).toBe(true);
    const r = M.deserialiser(M.serialiser(e));
    if (!r.ok) throw new Error(r.raison);
    expect(r.etat.simulation).toEqual(e.simulation);
    e = S.avancer(e, 8);
    expect([e.simulation!.stocks.some((s) => s.charrette === 'charrette-900'), la(e, 'bois')]).toEqual([false, 40]);
    comptes(e);
  });
});

describe('à l’aller', () => {
  /** Il part de loin vers deux bûches ; un tas est sur sa route. */
  const scene = (r: IdRessource, q: number, bois = 2): EtatJeu => {
    let e = regler(garnir(depart(), D.buchers[0]!, 'bois', 20), 'bois', 30);
    e = donner(donner(e, 'bois', bois, p(50, 20)), r, q, p(34, 14));
    return avecSim(e, { personnes: e.simulation!.personnes.map((x) => (x.id === 'ouvrier-0' ? { ...x, ...p(18, 13) } : x)) });
  };
  const premier = (e: EtatJeu): { r: string; phrase: string; e: EtatJeu } => { let [r, phrase] = ['', '']; const f = suivre(e, 200, (x) => { phrase = S.gens(x).find((g) => g.id === 'ouvrier-0')!.phrase; r = Object.keys(lui(x).porte)[0] ?? ''; return r !== ''; }); return { r, phrase, e: f }; };
  it('il prend au passage ce qui va au même endroit, et garde la place de ce qu’il est venu chercher', () => {
    const e = scene('pierre', 1);
    const v = premier(e);
    expect(v.r).toBe('pierre');
    const fin = suivre(v.e, 400, (x) => lui(x).activite.etape === 'livrer');
    expect(lui(fin).porte).toEqual({ pierre: 1, bois: 2 });
    comptes(S.avancer(fin, 5));
  });
  it('pas ce qui va ailleurs, ni s’il n’a plus de place', () => {
    // Le blé va au grenier, pas sous la halle.
    expect(premier(regler(garnir(scene('ble', 1), D.grenier, 'ble', 9), 'ble', 10, GRENIER)).r).toBe('bois');
    expect(premier(scene('pierre', 1, 8)).r).toBe('bois');
  });
});

describe('le trop-plein dans l’alerte', () => {
  const dite = (e: EtatJeu): S.Alerte[] => S.alertes(e).filter((a) => a.id === 'entrepots');
  it('après un jour, une seule fois, avec la raison ; et plus rien dès qu’il y a de la place', () => {
    let e = ok(S.limiterEntrepot(garnir(depart(), D.buchers[0]!, 'bois', 36), HALLE, 'bois', 12)).etat;
    expect(dite(S.avancer(e, 20))).toEqual([]);
    e = S.avancer(e, 26);
    expect(dite(e)).toMatchObject([{ cause: 'trop', phrase: 'Halle : il y a trop de bois. Plus de place nulle part : pose un rangement de plus.' }]);
    const r = M.deserialiser(M.serialiser(e));
    expect(r.ok && r.etat.simulation).toEqual(e.simulation);
    expect(dite(avecBucher(e).e)).toEqual([]);
    const aussi = S.avancer(regler(e, 'planches', 10), 26);
    expect(dite(aussi)).toHaveLength(1);
    expect(dite(aussi)[0]!.phrase).toMatch(/^Halle : 2 quantités ne vont pas\. Pour le bois : plus de place nulle part/);
  });
});
