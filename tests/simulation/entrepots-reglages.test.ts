import { describe, expect, it } from 'vitest';
import type { IdRessource } from '../../src/donnees/ressources';
import type { EtatJeu } from '../../src/jeu/contrat';
import { type P, batiTout, donner } from '../../src/jeu/banc/ferme';
import { domaine, engagerA, epandre, garnir, sansSouci, vider } from '../../src/jeu/banc/entrepots';
import * as M from '../../src/modele';
import * as S from '../../src/simulation';
import { ENTREPOTS } from '../../src/simulation';
import { cranDe, aChange } from '../../src/jeu/interface/ecartees';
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
const phrase = (e: EtatJeu, r: IdRessource, cle = HALLE): string | undefined => S.lireEntrepot(e, cle)!.lignes.find((l) => l.ressource === r)?.phrase;
/** Avance de `minutes`, et regarde chaque minute. */
function suivre(e: EtatJeu, minutes: number, voir: (e: EtatJeu) => void | boolean): EtatJeu {
  for (let k = 0; k < minutes; k++) { e = S.avancer(e, 1 / 60); if (voir(e) === true) break; }
  return e;
}
const comptes = (e: EtatJeu): void => verifierComptes(e);

const limiter = (e: EtatJeu, r: IdRessource, n: number | null, cle = HALLE): EtatJeu => ok(S.limiterEntrepot(e, cle, r, n)).etat;
const presser = (e: EtatJeu, n: 1 | 2 | 3, cle = HALLE): EtatJeu => ok(S.prioriteEntrepot(e, cle, n)).etat;
const regle = (e: EtatJeu, r: IdRessource, cle = HALLE) => S.lireEntrepot(e, cle)!.lignes.find((l) => l.ressource === r);
/** Un second endroit pour le bois : un bûcher seul dehors. */
function avecBucher(e: EtatJeu, x = 30, y = 8): { e: EtatJeu; cle: string } {
  const r = batiTout(ok(M.poserExterieur(e, { type: 'bucher', point: p(x, y) })).etat);
  return { e: r, cle: `objet/${r.exterieurs.at(-1)!.id}` };
}

describe('« au plus »', () => {
  it('se règle, pousse la quantité à garder, et s’oublie', () => {
    let e = limiter(regler(depart(), 'bois', 40), 'bois', 60);
    expect(regle(e, 'bois')).toMatchObject({ garder: 40, max: 60, plafond: 80 });
    e = limiter(e, 'bois', 20);
    expect(regle(e, 'bois')).toMatchObject({ garder: 20, max: 20 });
    e = regler(e, 'bois', 30);
    expect(regle(e, 'bois')).toMatchObject({ garder: 30, max: 30 });
    // Toute la place, ou plus : c'est sans limite.
    expect(regle(limiter(e, 'bois', 80), 'bois')!.max).toBeUndefined();
    e = limiter(e, 'bois', 0);
    expect(regle(e, 'bois')).toMatchObject({ garder: 0, max: 0 });
    expect(limiter(e, 'bois', null).simulation!.entrepots).toBeUndefined();
    expect(refus(S.limiterEntrepot(e, HALLE, 'ble', -1))).toBe('Choisis une quantité.');
  });
  it('le rangement s’arrête là, un ordre direct passe outre', () => {
    let e = limiter(epandre(depart(), 'bois', 40, p(24, 20)), 'bois', 20);
    e = S.avancer(e, 30);
    expect([la(e, 'bois'), parTerre(e, 'bois'), dansLesBras(e, 'bois')]).toEqual([20, 20, 0]);
    const de = e.simulation!.stocks.find((s) => s.genre === 'sol')!.id;
    e = { ...e, simulation: { ...e.simulation!, personnes: e.simulation!.personnes.slice(0, 1) } };
    e = S.avancer(ok(S.ordonner(e, S.ID_JOUEUR, { genre: 'porter', ressource: 'bois', de, vers: `k:${D.buchers[0]!}` })).etat, 3);
    expect(la(e, 'bois')).toBe(24);
    comptes(e);
  });
  it('le baisser vide le trop-plein ailleurs, puis tout s’arrête', { timeout: 60_000 }, () => {
    const b = avecBucher(garnir(depart(['transporteur', 'transporteur']), D.buchers[0]!, 'bois', 36));
    let e = limiter(b.e, 'bois', 12);
    expect(phrase(e, 'bois')).toBe('Il y en a 24 de trop : tes gens les porteront ailleurs.');
    const phrases = new Set<string>();
    e = suivre(e, 60 * 20, (x) => { expect(parTerre(x, 'bois')).toBe(0); phrases.add(S.gens(x).find((g) => g.id === 'ouvrier-0')!.phrase); });
    expect([la(e, 'bois'), la(e, 'bois', b.cle)]).toEqual([12, 24]);
    expect([...phrases]).toEqual(expect.arrayContaining(['Va chercher du bois en trop', 'Emporte ailleurs 4 bûches']));
    const calme = S.avancer(e, 48);
    expect([la(calme, 'bois'), la(calme, 'bois', b.cle)]).toEqual([12, 24]);
    comptes(calme);
  });
  it('sans place ailleurs, rien ne bouge et rien ne va par terre', () => {
    let e = limiter(garnir(depart(), D.buchers[0]!, 'bois', 36), 'bois', 12);
    e = suivre(e, 600, (x) => { expect(parTerre(x, 'bois') + dansLesBras(x, 'bois')).toBe(0); });
    expect(la(e, 'bois')).toBe(36);
    expect(phrase(e, 'bois')).toBe('Il y en a 24 de trop, mais il n’y a de place nulle part ailleurs.');
  });
  it('un ouvrier sans rien à faire s’en charge aussi, et ce qui manque ailleurs est servi d’abord', () => {
    const b = avecBucher(avecBucher(garnir(depart(['paysan']), D.buchers[0]!, 'bois', 20)).e, 44, 30);
    let e = limiter(regler(b.e, 'bois', 8, b.cle), 'bois', 12);
    e = S.avancer(e, 16);
    expect([la(e, 'bois'), la(e, 'bois', b.cle)]).toEqual([12, 8]);
  });
  it('deux lieux limités ne se renvoient jamais rien', { timeout: 60_000 }, () => {
    const b = avecBucher(garnir(depart(['transporteur', 'transporteur']), D.buchers[0]!, 'bois', 40));
    let e = limiter(limiter(regler(b.e, 'bois', 10, b.cle), 'bois', 15, b.cle), 'bois', 20);
    e = S.avancer(e, 24 * 4);
    expect([la(e, 'bois'), la(e, 'bois', b.cle), parTerre(e, 'bois')]).toEqual([25, 15, 0]);
  });
});

describe('les priorités', () => {
  const deux = (haute: string | null, basse: string | null): [number, number] => {
    const b = avecBucher(depart());
    let e = regler(regler(epandre(b.e, 'bois', 12, p(20, 20)), 'bois', 40), 'bois', 40, b.cle);
    const cle = (x: string): string => (x === 'halle' ? HALLE : b.cle);
    if (haute) e = presser(e, 3, cle(haute));
    if (basse) e = presser(e, 1, cle(basse));
    e = S.avancer(e, 14);
    return [la(e, 'bois'), la(e, 'bois', b.cle)];
  };
  it('quand tout manque, le lieu « en premier » est servi d’abord ; « en dernier », il attend', () => {
    expect(deux('halle', null)).toEqual([12, 0]);
    expect(deux('dehors', null)).toEqual([0, 12]);
    expect(deux(null, 'halle')).toEqual([0, 12]);
    expect(deux(null, 'dehors')).toEqual([12, 0]);
  });
  it('un lieu prioritaire ne vide jamais un autre sous sa quantité', () => {
    const b = avecBucher(garnir(depart(), D.buchers[0]!, 'bois', 20));
    let e = presser(regler(regler(b.e, 'bois', 16), 'bois', 40, b.cle), 3, b.cle);
    e = S.avancer(e, 20);
    expect([la(e, 'bois'), la(e, 'bois', b.cle)]).toEqual([16, 4]);
  });
  it('il faut d’abord une quantité, et « normal » ne s’écrit pas', () => {
    expect(refus(S.prioriteEntrepot(depart(), HALLE, 3))).toBe('Règle d’abord une quantité à garder.');
    const e = regler(depart(), 'bois', 10);
    expect(presser(presser(e, 3), 2).simulation!.entrepots).toEqual(e.simulation!.entrepots);
    expect(S.lireEntrepot(presser(e, 3), HALLE)!.priorite).toBe(3);
  });
});

describe('en chemin', () => {
  /** Du bois à 40 mètres, la halle à moitié pleine, et un petit tas de pierres quelque part. */
  const scene = (x: number, y: number, gens: Parameters<typeof depart>[0] = ['transporteur'], garni = 20): EtatJeu => donner(donner(regler(garnir(depart(gens), D.buchers[0]!, 'bois', garni), 'bois', 30), 'bois', 2, p(50, 9)), 'pierre', 1, p(x, y));
  const voyage = (e: EtatJeu): { sortes: string[]; e: EtatJeu } => { let sortes: string[] = []; const f = suivre(e, 400, (x) => { const q = lui(x); if (q.activite.etape === 'livrer' && q.porte.bois) { sortes = Object.keys(q.porte).sort(); return true; } return false; }); return { sortes, e: f }; };
  it('un tas tout près du chemin se ramasse sans voyage exprès', () => {
    const v = voyage(scene(30, 14));
    expect(v.sortes).toEqual(['bois', 'pierre']);
    comptes(S.avancer(v.e, 6));
  });
  it('un ouvrier sans rien à faire, en remplissant, le ramasse aussi', () => {
    const e = scene(30, 14, ['paysan']);
    // Rien d'autre à faire : le rangement ordinaire est éteint.
    expect(voyage({ ...e, simulation: { ...e.simulation!, importances: { ...e.simulation!.importances, ranger: 0 } } }).sortes).toEqual(['bois', 'pierre']);
  });
  it('pas un détour de quarante mètres', () => {
    expect(voyage(scene(34, 33)).sortes).toEqual(['bois']);
  });
  it('un entrepôt vide, ou à servir en premier : droit au but', () => {
    expect(voyage(scene(30, 14, ['transporteur'], 0)).sortes).toEqual(['bois']);
    expect(voyage(presser(scene(30, 14), 3)).sortes).toEqual(['bois']);
  });
  it('trois arrêts au plus, et il arrive', () => {
    let e = donner(regler(garnir(depart(), D.buchers[0]!, 'bois', 20), 'bois', 30), 'bois', 1, p(54, 9));
    for (const x of [44, 34.5, 25, 15.5]) e = donner(e, 'pierre', 0.5, p(x, 12.5));
    let arrets = 0;
    e = suivre(e, 600, (x) => { arrets = Math.max(arrets, lui(x).activite.arrets ?? 0); return la(x, 'bois') > 20.5; });
    expect([arrets, lui(e).porte.pierre ?? la(e, 'pierre'), parTerre(e, 'pierre')]).toEqual([3, 1.5, 0.5]);
  });
  it('derrière une rivière, un mur : il y renonce', () => {
    // Un long mur entre le chemin et le tas : à vol d'oiseau c'est tout près, à pied non.
    let e = scene(36, 13);
    for (const [a, b] of [[p(22, 11.5), p(48, 11.5)], [p(22, 11.5), p(22, 30)], [p(48, 11.5), p(48, 30)]] as const) e = ok(M.poserMur(e, a, b)).etat;
    expect(voyage(batiTout(e)).sortes).toEqual(['bois']);
  });
  it('en rangeant aussi : la seconde sorte va dans son propre rangement', () => {
    let e = donner(donner(depart(), 'bois', 2, p(30, 20)), 'pierre', 1, p(33, 21));
    let ensemble = false;
    e = suivre(e, 300, (x) => { const q = lui(x).porte; ensemble ||= !!q.bois && !!q.pierre; });
    expect([ensemble, la(e, 'bois'), la(e, 'pierre'), parTerre(e, 'pierre')]).toEqual([true, 2, 1, 0]);
  });
});

describe('l’alerte', () => {
  const dite = (e: EtatJeu): S.Alerte | undefined => S.alertes(e).find((a) => a.id === 'entrepots');
  it('après un jour seulement, une seule pour tous les lieux', () => {
    let e = regler(depart([]), 'bois', 40);
    e = S.avancer(e, 23);
    expect(dite(e)).toBeUndefined();
    e = S.avancer(e, 3);
    expect(dite(e)).toMatchObject({ niveau: 'info', cause: 'personne', entrepots: [HALLE], phrase: 'Halle : il manque du bois. Personne pour porter : engage un transporteur.' });
    e = S.avancer(regler(regler(e, 'planches', 10), 'ble', 10, GRENIER), 26);
    expect(S.alertes(e).filter((a) => a.id === 'entrepots')).toHaveLength(1);
    expect(dite(e)).toMatchObject({ entrepots: [HALLE, GRENIER], phrase: 'Il manque 3 choses à garder dans 2 lieux. Personne pour porter : engage un transporteur.' });
  });
  it('plus rien à prendre, trop loin : la raison est claire', () => {
    const rien = S.avancer(regler(depart(), 'bois', 40), 26);
    expect(dite(rien)!.phrase).toMatch(/^Halle : il manque du bois\. Il n’y en a plus nulle part/);
    const loin = S.avancer(regler(depart(), 'bois', 40), 26);
    expect(dite(donner(loin, 'bois', 20, { x: D.o.x + 9 + ENTREPOTS.loin + 10, y: D.o.y + 9 }))!.phrase).toMatch(/trop loin : 2\d\d m\.$/);
  });
  it('jamais quand quelqu’un en apporte, ni quand il n’y a qu’à attendre', () => {
    let e = S.avancer(regler(depart(), 'bois', 40), 26);
    expect(dite(e)).toBeDefined();
    e = donner(e, 'bois', 9, p(30, 20));
    let porte = false;
    e = suivre(e, 200, (x) => { const q = lui(x); if (q.activite.cle?.startsWith('m:')) { porte = true; expect(dite(x)).toBeUndefined(); } });
    expect(porte).toBe(true);
  });
  it('tenue, elle disparaît ; écartée, elle ne revient pas pour un détail', () => {
    const e = S.avancer(regler(depart([]), 'bois', 40), 26);
    expect(dite(garnir(e, D.buchers[0]!, 'bois', 40))).toBeUndefined();
    const a = dite(e)!;
    const plus = dite(S.avancer(regler(e, 'planches', 10), 26))!;
    expect(plus.phrase).not.toBe(a.phrase);
    expect(aChange(cranDe(a), cranDe(plus))).toBe(false);
    expect(aChange(cranDe(a), cranDe({ ...a, cause: 'rien' }))).toBe(true);
  });
});

describe('ce qui se garde', () => {
  it('se relit à l’identique, arrêt en chemin et trop-plein compris', () => {
    const b = avecBucher(garnir(depart(['transporteur', 'paysan']), D.buchers[0]!, 'bois', 36));
    let e = presser(limiter(regler(epandre(b.e, 'pierre', 20, p(24, 20), 3), 'pierre', 12), 'bois', 12), 3);
    for (let k = 0; k < 8; k++) {
      e = S.avancer(e, 3);
      const r = M.deserialiser(M.serialiser(e));
      if (!r.ok) throw new Error(r.raison);
      expect(r.reparations).toEqual([]);
      expect(r.etat.simulation).toEqual(e.simulation);
      expect(S.avancer(r.etat, 1).simulation).toEqual(S.avancer(e, 1).simulation);
    }
  });
  it('la même partie, quel que soit le découpage du temps', () => {
    const b = avecBucher(garnir(depart(['transporteur', 'paysan'], true), D.buchers[0]!, 'bois', 36));
    const e = limiter(regler(epandre(b.e, 'pierre', 20, p(24, 20), 3), 'pierre', 12), 'bois', 12);
    let petit = e;
    for (let k = 0; k < 104; k++) petit = S.avancer(petit, 0.25);
    expect(petit.simulation).toEqual(S.avancer(e, 26).simulation);
  });
});
