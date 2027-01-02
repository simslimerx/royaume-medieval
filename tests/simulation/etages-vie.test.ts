import { describe, expect, it } from 'vitest';
import type { EtatJeu } from '../../src/jeu/contrat';
import { type Logis, aNiveau, ajouter, fini, logis, monter } from '../../src/jeu/banc/etages';
import { avecSim, auJour, donner } from '../../src/jeu/banc/ferme';
import * as M from '../../src/modele';
import * as C from '../../src/modele/chantier-etages';
import * as S from '../../src/simulation';
import type { Personne } from '../../src/simulation/contrat';
import { ID_JOUEUR } from '../../src/simulation/donnees/depart';
import { nouvellePersonne } from '../../src/simulation/gens';
import { solDuNiveau } from '../../src/simulation/niveaux-grille';
import { volees } from '../../src/simulation/niveaux-marche';
import { comparer, ecarts } from './comptes';
import { brancher, ok } from './joueur';

brancher();
const lui = (e: EtatJeu, id = ID_JOUEUR): Personne => e.simulation!.personnes.find((p) => p.id === id)!;
const minute = (e: EtatJeu): EtatJeu => S.avancer(e, 1 / 60);
/** Avance jusqu'à ce que ce soit vrai ; échoue au bout de `max` minutes. */
function jusqua(e: EtatJeu, vrai: (e: EtatJeu) => boolean, max = 600, chaque: (e: EtatJeu) => void = () => {}): EtatJeu {
  for (let i = 0; i < max; i++) { if (vrai(e)) return e; e = minute(e); chaque(e); }
  throw new Error(`jamais arrivé : ${JSON.stringify(e.simulation!.personnes.map((p) => [p.id, p.x, p.y, p.auNiveau, p.escalier, p.activite, p.refus]))}`);
}
/** Étage et grenier bâtis, une échelle de bas en haut, un lit et une armoire à grain là-haut. */
const haut = (forme: Partial<C.PoseLiaison> = {}): Logis => {
  let L = ajouter(ajouter(logis(), 1), M.GRENIER);
  L = monter(L, { point: { x: L.o.x + 6, y: L.o.y + 2.5 }, ...forme });
  L = { ...L, e: aNiveau(L.e, 1, (v) => M.poserMeuble(v, { type: 'lit_planches', point: { x: L.o.x + 1.2, y: L.o.y + 1.8 }, angle: 0 })) };
  return fini(L);
};
const aller = (e: EtatJeu, p: { x: number; y: number }, n: number): EtatJeu => ok(S.allerA(e, p, solDuNiveau(n))).etat;
/** Les murs de chaque niveau : personne ne les traverse. */
function sansTraverser(avant: EtatJeu, e: EtatJeu, L: Logis): void {
  for (const p of e.simulation!.personnes) {
    const q = avant.simulation!.personnes.find((x) => x.id === p.id);
    if (!p.auNiveau) continue;
    const h = M.planDuNiveau(e.maisons.find((x) => x.id === L.id)!, p.auNiveau)!;
    const la = { x: p.x - h.x, y: p.y - h.y };
    if (!h.pieces.some((x) => x.contour.every((a, i) => { const b = x.contour[(i + 1) % x.contour.length]!; return (b.x - a.x) * (la.y - a.y) - (b.y - a.y) * (la.x - a.x) > -0.01; }))) throw new Error(`${p.nom} dans le vide, au niveau ${p.auNiveau} : ${la.x}, ${la.y} (avant : ${q?.x}, ${q?.y})`);
  }
}

describe('monter et descendre', () => {
  it('il touche l’étage : il y va par l’échelle, puis au grenier, puis ressort', () => {
    const L = haut();
    let avant = L.e;
    const suivre = (e: EtatJeu): void => { sansTraverser(avant, e, L); avant = e; };
    let e = aller(L.e, { x: L.o.x + 3, y: L.o.y + 4.5 }, 1);
    let vu = false;
    e = jusqua(e, (x) => lui(x).auNiveau === 1 && !lui(x).chemin.length && lui(x).activite.genre !== 'se_deplacer', 400, (x) => { suivre(x); vu ||= S.gens(x).find((g) => g.id === ID_JOUEUR)!.monte !== undefined; });
    expect(vu).toBe(true);
    expect(Math.hypot(lui(e).x - L.o.x - 3, lui(e).y - L.o.y - 4.5)).toBeLessThan(1.2);
    e = jusqua(aller(e, { x: L.o.x + 2, y: L.o.y + 2 }, M.GRENIER), (x) => lui(x).auNiveau === 3 && !lui(x).chemin.length, 400, suivre);
    const dehors = { x: L.o.x + 4, y: L.o.y + 9 };
    e = jusqua(aller(e, dehors, 0), (x) => !lui(x).auNiveau && Math.hypot(lui(x).x - dehors.x, lui(x).y - dehors.y) < 1, 600, suivre);
    expect('auNiveau' in lui(e)).toBe(false);
  });
  it('sans échelle, il ne monte pas, et il le dit', () => {
    const L = fini(ajouter(logis(), 1));
    const e = jusqua(aller(L.e, { x: L.o.x + 3, y: L.o.y + 3 }, 1), (x) => lui(x).refus !== undefined, 60);
    expect(lui(e).auNiveau).toBeUndefined();
  });
  it('la nuit, il monte se coucher dans son lit, et redescend manger au matin', { timeout: 60_000 }, () => {
    const L0 = haut();
    const { triche: _t, ...sim } = L0.e.simulation!;
    let e = donner({ ...L0.e, simulation: sim }, 'pain', 30, { x: L0.o.x + 2, y: L0.o.y + 5 });
    e = auJour(e, 100, 20);
    e = avecSim(e, { personnes: e.simulation!.personnes.map((p) => (p.id === ID_JOUEUR ? { ...p, autonome: true, besoins: { ...p.besoins, sommeil: 0.9, faim: 0.3 } } : p)) });
    const lit = e.meubles.find((m) => m.auNiveau === 1)!.id;
    e = jusqua(e, (x) => lui(x).activite.genre === 'dormir' && lui(x).activite.etape === 'faire');
    expect(lui(e)).toMatchObject({ auNiveau: 1, lit });
    expect(S.gens(e).find((g) => g.id === ID_JOUEUR)).toMatchObject({ auNiveau: 1, meubleId: lit, lieu: 'dedans' });
    e = jusqua(e, (x) => lui(x).activite.genre === 'manger' && lui(x).activite.etape === 'faire', 24 * 60);
    expect(lui(e).auNiveau).toBeUndefined();
  });
  it('il porte du grain au grenier, et rien ne se perd', { timeout: 60_000 }, () => {
    const L = haut();
    let e = aNiveau(L.e, M.GRENIER, (v) => M.poserMeuble(v, { type: 'coffre_grain', point: { x: L.o.x + 2, y: L.o.y + 3 }, angle: 0 }));
    e = fini({ ...L, e }).e;
    e = donner(e, 'ble', 12, { x: L.o.x + 4, y: L.o.y + 9 });
    const tas = e.simulation!.stocks.at(-1)!.id;
    const coffre = `k:${e.meubles.at(-1)!.id}`;
    let compte = ecarts(e);
    e = ok(S.ordonner(e, ID_JOUEUR, { genre: 'porter', ressource: 'ble', de: tas, vers: coffre })).etat;
    e = jusqua(e, (x) => (x.simulation!.stocks.find((s) => s.id === coffre)?.contenu.ble ?? 0) > 0, 900, (x) => { compte = comparer(compte, x, 'minute'); });
    expect(lui(e).auNiveau).toBe(3);
  });
  it('enregistré au milieu de l’échelle, il finit de monter ; une échelle démolie le laisse en bas', () => {
    const L = haut();
    const e = jusqua(aller(L.e, { x: L.o.x + 3, y: L.o.y + 4 }, 1), (x) => lui(x).escalier !== undefined);
    const r = M.deserialiser(M.serialiser(e));
    if (!r.ok) throw new Error(r.raison);
    expect(lui(r.etat).escalier).toEqual(lui(e).escalier);
    expect(lui(jusqua(r.etat, (x) => lui(x).auNiveau === 1, 30)).escalier).toBeUndefined();
    const sans = ok(C.retirerLiaison(e, L.id, e.maisons.find((h) => h.id === L.id)!.liaisons![0]!.id)).etat as EtatJeu;
    const apres = minute(minute(sans));
    expect(lui(apres).escalier).toBeUndefined();
    expect(lui(apres).auNiveau).toBeUndefined();
  });
  it.each([['vers', 7], ['vers', 'haut'], ['reste', -1], ['reste', null], ['liaison', 4]])('un escalier illisible (%s : %s) s’oublie sans erreur', (cle, v) => {
    const L = haut();
    const b = JSON.parse(M.serialiser(L.e)) as { simulation: { personnes: Record<string, unknown>[] } };
    b.simulation.personnes[0]!['escalier'] = { liaison: 'liaison-1', vers: 1, reste: 0.02, [cle]: v };
    const r = M.deserialiser(JSON.stringify(b));
    expect(r.ok && r.etat.simulation!.personnes[0]!.escalier).toBeUndefined();
  });
  it('en haut quand l’échelle disparaît, personne ne reste enfermé', () => {
    const L = haut();
    const e = jusqua(aller(L.e, { x: L.o.x + 3, y: L.o.y + 4 }, 1), (x) => lui(x).auNiveau === 1);
    const sans = minute(ok(C.retirerLiaison(e, L.id, e.maisons.find((h) => h.id === L.id)!.liaisons![0]!.id)).etat as EtatJeu);
    expect(lui(sans).auNiveau).toBeUndefined();
  });
  it('en haut quand on ouvre les murs de l’étage, il redescend : l’étage n’est plus que commencé', () => {
    const L = haut();
    const e = jusqua(aller(L.e, { x: L.o.x + 3, y: L.o.y + 4 }, 1), (x) => lui(x).auNiveau === 1);
    const ouvert = aNiveau(ok(C.retirerNiveau({ ...e, meubles: e.meubles.filter((m) => !m.auNiveau) }, L.id, M.GRENIER)).etat as EtatJeu, 1, (v) => M.supprimerMur(v, L.id, v.maisons.find((h) => h.id === L.id)!.murs![0]!.id));
    expect(M.estCommence(ouvert.maisons.find((h) => h.id === L.id)!, 1)).toBe(true);
    const apres = minute(minute(ouvert));
    expect([lui(apres).auNiveau, lui(apres).escalier]).toEqual([undefined, undefined]);
    expect(S.avancer(apres, 2).simulation!.personnes.length).toBe(e.simulation!.personnes.length);
  });
  it('par l’escalier du dehors, jusqu’au balcon', () => {
    let L = ajouter(logis({ galerie: true }), 1);
    const cases = Array.from({ length: 96 }, (_, i) => ({ x: L.o.x * 2 + (i % 16), y: (L.o.y + 6) * 2 + Math.floor(i / 16) }));
    L = { ...L, e: aNiveau(L.e, 1, (v) => M.peindreSol(v, cases, 'bois')) };
    L = fini(monter(L, { forme: 'droit', richesse: 3, point: { x: L.o.x + 4, y: L.o.y + 10.6 } }));
    const e = jusqua(aller(L.e, { x: L.o.x + 2, y: L.o.y + 7.5 }, 1), (x) => lui(x).auNiveau === 1 && !lui(x).chemin.length && lui(x).activite.genre !== 'se_deplacer');
    expect(Math.hypot(lui(e).x - L.o.x - 2, lui(e).y - L.o.y - 7.5)).toBeLessThan(1.2);
  });
});

describe('deux dans le même escalier', () => {
  /** L'un en bas qui monte, l'autre en haut qui descend, arrivés à la même minute ; celui d'en haut porte une charge. */
  function face(forme: Partial<C.PoseLiaison>, porte = {}): { e: EtatJeu; L: Logis } {
    const L = haut(forme);
    const v = volees(L.e).find((x) => x.bas === 0)!;
    const autre: Personne = { ...nouvellePersonne({ id: 'aubin', nom: 'Aubin', statut: 'solde', vocation: 'paysan', metiers: { paysan: 1 }, x: v.tete.x, y: v.tete.y }), auNiveau: 1, porte, autonome: false };
    const e = avecSim(L.e, { personnes: [...L.e.simulation!.personnes.filter((p) => p.id === ID_JOUEUR).map((p) => ({ ...p, x: v.pied.x, y: v.pied.y, chemin: [], autonome: false })), autre] });
    const aller_ = (vers?: string, x = L.o.x + 2, y = L.o.y + 4.5): Personne['activite'] => ({ genre: 'se_deplacer', etape: 'aller', lieu: { x, y, portee: 0.75 }, reste: 3, ...(vers && { vers }) });
    return { L, e: avecSim(e, { personnes: e.simulation!.personnes.map((p) => ({ ...p, activite: p.id === 'aubin' ? aller_() : aller_('niveau/1') })) }) };
  }
  const dessus = (e: EtatJeu): string[] => e.simulation!.personnes.filter((p) => p.escalier && p.escalier.reste < 2.5 / 60).map((p) => p.id);
  it('sur un simple, jamais deux qui se croisent ; qui porte une charge passe d’abord ; chacun arrive', () => {
    const { e: depart } = face({}, { ble: 4 });
    let premier: string | undefined;
    const e = jusqua(depart, (x) => lui(x).auNiveau === 1 && !lui(x, 'aubin').auNiveau, 60, (x) => { const l = dessus(x); if (l.length > 1) throw new Error('ils se croisent'); premier ??= l[0]; });
    expect(premier).toBe('aubin');
    expect(lui(e).escalier).toBeUndefined();
    let autre: string | undefined;
    jusqua(face({}).e, (x) => lui(x).auNiveau === 1 && !lui(x, 'aubin').auNiveau, 60, (x) => { autre ??= dessus(x)[0]; });
    expect(autre).toBe(ID_JOUEUR);
  });
  it('sur un double, ils se croisent sans attendre', () => {
    let ensemble = false;
    jusqua(face({ forme: 'droit', richesse: 5, double: true }).e, (x) => lui(x).auNiveau === 1 && !lui(x, 'aubin').auNiveau, 60, (x) => { ensemble ||= dessus(x).length === 2; });
    expect(ensemble).toBe(true);
  });
});
