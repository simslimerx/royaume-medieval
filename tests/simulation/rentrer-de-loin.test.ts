import { afterAll, describe, expect, it } from 'vitest';
import { climatPour, generateur as vrai } from '../../src/carte';
import { EAUX, type Generateur, SOLS } from '../../src/carte/contrat';
import type { EtatJeu } from '../../src/jeu/contrat';
import { remedier } from '../../src/jeu/interface/vivres';
import * as M from '../../src/modele';
import { masqueRectangle } from '../../src/modele/masque';
import type { Vec } from '../../src/rendu/contrat';
import * as S from '../../src/simulation';
import type { Personne } from '../../src/simulation/contrat';
import { nouvellePersonne } from '../../src/simulation/gens';
import { MARCHE } from '../../src/simulation/donnees/travaux';
import { coutSurPlace, grilleDe } from '../../src/simulation/grille';
import { RAISONS_PROMENADE } from '../../src/simulation/promenade';
import { climat, generateur as faux } from '../modele/fausse-carte';
import { nouvelle, ok, phrases } from './joueur';

/** Arrivé loin, on sait rentrer ; et le cheval sert vraiment sur les longs trajets. Un pays plat de 1000 m, tout découvert. */
const J = S.ID_JOUEUR;
const lui = (e: EtatJeu, id = J): Personne => e.simulation!.personnes.find((p) => p.id === id)!;
const ecart = (a: Vec, b: Vec): number => Math.hypot(a.x - b.x, a.y - b.y);
const changer = (e: EtatJeu, plus: Partial<Personne>, id = J): EtatJeu => ({ ...e, simulation: { ...e.simulation!, personnes: e.simulation!.personnes.map((p) => (p.id === id ? { ...p, ...plus } : p)) } });
const sacDe = (e: EtatJeu) => e.simulation!.stocks.find((s) => s.baluchon)!;
afterAll(() => M.brancherCarte(vrai, climatPour));
type Sol = 'plaine' | 'foret' | 'eau';
/** `sol` : ce qu'il y a à tant de mètres du départ, vers l'intérieur du pays. */
function pays(sol: (dx: number, dy: number) => Sol = () => 'plaine'): EtatJeu {
  const d = faux.genererCarte(5, 'grande').depart;
  const g: Generateur = {
    ...faux,
    genererCarte(graine, taille) {
      const c = faux.genererCarte(graine, taille);
      for (let y = 0; y < c.cote; y++) for (let x = 0; x < c.cote; x++) {
        const s = sol((x - d.x) * (d.x < 500 ? 1 : -1), y - d.y);
        c.sols[y * c.cote + x] = SOLS.indexOf(s);
        c.eaux[y * c.cote + x] = s === 'eau' ? EAUX.indexOf('lac') : 0;
      }
      return { ...c, lieux: [] };
    },
    sauvagesDuBloc: () => [],
  };
  M.brancherCarte(g, climat);
  const e = nouvelle(5, 'grande');
  const n = e.carte!.decouvert.largeur;
  return { ...e, carte: { ...e.carte!, decouvert: masqueRectangle(n, n, 0, 0, n, n) }, simulation: { ...e.simulation!, stocks: e.simulation!.stocks.map((s) => (s.baluchon ? { ...s, contenu: { ...s.contenu, pain: 60 } } : s)) } };
}
const loin = (de: Vec, metres: number): Vec => ({ x: Math.floor(de.x) + 0.5 + (de.x < 500 ? metres : -metres), y: Math.floor(de.y) + 0.5 });
const OISIF = { activite: { genre: 'oisif', etape: 'faire' }, chemin: [] } as const;

describe('arrivé loin, il sait rentrer', () => {
  it('sans rien sur lui, il rentre manger de lui-même, et ne s’affaiblit presque pas', { timeout: 120_000 }, () => {
    let e = pays();
    const sac = sacDe(e);
    e = changer(e, { ...loin(sac, 450), ...OISIF, besoins: { ...lui(e).besoins, faim: 0.3 } });
    let [min, attend] = [1, 0];
    for (let h = 0; h < 24 * 6; h++) {
      e = S.avancer(e, 1);
      const p = lui(e);
      min = Math.min(min, p.sante);
      if (p.besoins.faim > 0.9 && p.activite.genre === 'oisif') attend++;
    }
    expect(ecart(lui(e), sac)).toBeLessThan(200);
    expect(min).toBeGreaterThan(0.8);
    expect(attend).toBe(0);
    expect(lui(e).besoins.faim).toBeLessThan(0.6);
  });
  it('la nuit le prend en chemin : il dort là, puis reprend le chemin de chez lui', { timeout: 60_000 }, () => {
    let e = pays();
    const sac = sacDe(e);
    e = changer(e, { ...loin(sac, 480), ...OISIF, besoins: { ...lui(e).besoins, faim: 0.45, sommeil: 0.98 } });
    e = S.avancer(e, 0.5);
    expect(lui(e).activite).toEqual({ genre: 'dormir', etape: 'faire' });
    for (let h = 0; h < 30 && lui(e).activite.genre === 'dormir'; h++) e = S.avancer(e, 1);
    e = S.avancer(e, 1);
    expect(lui(e).activite).toMatchObject({ genre: 'manger', etape: 'aller', de: sac.id });
  });
  it('ses gens aussi', { timeout: 120_000 }, () => {
    let e = pays();
    const sac = sacDe(e);
    const q = nouvellePersonne({ id: 'aubin', nom: 'Aubin', statut: 'solde', vocation: 'bucheron', metiers: { bucheron: 1 }, ...loin(sac, 450) });
    e = { ...e, simulation: { ...e.simulation!, personnes: [...e.simulation!.personnes, { ...q, besoins: { ...q.besoins, faim: 0.5 } }] } };
    for (let h = 0; h < 24 * 4; h++) e = S.avancer(e, 1);
    expect(ecart(lui(e, 'aubin'), sac)).toBeLessThan(200);
    expect(lui(e, 'aubin').sante).toBeGreaterThan(0.8);
  });
  it('avec des vivres, il repart quand il n’a plus que de quoi rentrer, et l’écran dit ce qu’il fait', () => {
    let e = pays();
    const sac = sacDe(e);
    const la = { ...loin(sac, 450), ...OISIF, vivres: true as const };
    e = changer(e, { ...la, porte: { pain: 10 } });
    e = S.avancer(e, 0.2);
    expect(lui(e).activite.genre).not.toBe('manger');
    e = S.avancer(changer(e, { ...la, porte: { pain: 3 } }), 0.2);
    expect(lui(e).activite).toMatchObject({ genre: 'manger', etape: 'aller', de: sac.id });
    expect(S.gens(e).find((g) => g.id === J)!.phrase).toBe('Rentre manger, de loin');
    // Il mange en marchant de quoi tenir.
    e = changer(e, { besoins: { ...lui(e).besoins, faim: 0.5 } });
    e = S.avancer(e, 0.1);
    expect(lui(e).besoins.faim).toBeLessThan(0.3);
  });
  it('affamé en plein voyage : on dit la vraie cause, avec un bouton pour rentrer', () => {
    let e = pays();
    const sac = sacDe(e);
    e = changer(e, { ...loin(sac, 300), ...OISIF, besoins: { ...lui(e).besoins, faim: 0.98 } });
    e = S.avancer(ok(S.allerA(e, loin(sac, 450))).etat, 0.1);
    expect(S.voyageDuJoueur(e)).not.toBeNull();
    const a = S.alertes(e).find((x) => x.id === `loin:${J}`)!;
    expect(a).toMatchObject({ niveau: 'grave', phrase: 'Tu as faim, trop loin de tes vivres : rentre manger.', remede: { nom: 'Rentrer' } });
    expect(phrases(e).some((p) => /La cause : la faim/.test(p))).toBe(false);
    const r = ok(remedier(e, a.remede!)).etat;
    const f = S.avancer(r, 0.1);
    expect(lui(f).activite).toMatchObject({ genre: 'manger', de: sac.id });
    expect(S.alertes(f).some((x) => x.id === `loin:${J}`)).toBe(false);
  });
});

describe('un long trajet se fait à cheval', () => {
  const BOIS = [120, 160] as const;
  const avecCheval = (sol?: (dx: number, dy: number) => Sol): EtatJeu => {
    let e = ok(S.activerAttelage(pays(sol))).etat;
    const p = lui(e);
    const a = e.simulation!.attelage!;
    const cheval = { ...a.betes[0]!, id: 'bete-900', espece: 'cheval' as const, nom: 'Bayard', x: p.x + 2, y: p.y, piquet: { x: p.x + 2, y: p.y } };
    e = { ...e, simulation: { ...e.simulation!, attelage: { ...a, betes: [cheval] } } };
    return changer(e, { porte: { pain: 14 }, besoins: { ...p.besoins, faim: 0 } });
  };
  it('un bois en travers : il le passe à pied, son cheval à la longe, et remonte ; la partie relue continue pareil', { timeout: 60_000 }, () => {
    // Une bande de forêt d'un bord à l'autre du pays.
    let e = avecCheval((dx) => (Math.abs(dx) >= BOIS[0] && Math.abs(dx) < BOIS[1] ? 'foret' : 'plaine'));
    const depart = lui(e);
    const but = loin(depart, 400);
    e = ok(S.allerA(e, but)).etat;
    let [selle, longe, pied] = [0, 0, 0];
    let relue = false;
    const vues = new Set<string>();
    for (let i = 0; i < 60 * 72 && S.voyageDuJoueur(e); i++) {
      const avant = lui(e);
      e = S.avancer(e, 1 / 60);
      const p = lui(e);
      const m = ecart(p, avant);
      if (p.mene?.avec === 'selle') selle += m; else if (p.mene?.longe) longe += m; else pied += m;
      if (p.mene) vues.add(S.gens(e).find((g) => g.id === J)!.phrase);
      if (p.mene) expect(ecart(e.simulation!.attelage!.betes[0]!, p)).toBeLessThan(5);
      if (p.mene?.longe && !p.mene.geste && !relue) {
        relue = true;
        const r = ok(M.deserialiser(M.serialiser(e)) as { ok: true; etat: EtatJeu }).etat;
        expect(r.simulation).toEqual(e.simulation);
      }
    }
    expect(relue).toBe(true);
    expect(selle).toBeGreaterThan(300);
    expect(longe).toBeGreaterThan(25);
    expect(longe).toBeLessThan(80);
    expect(pied).toBeLessThan(20);
    expect([...vues]).toEqual(expect.arrayContaining(['Va à cheval', 'Mène son cheval à pied']));
    expect(ecart(lui(e), but)).toBeLessThan(2);
  });
  it('sur l’herbe, bien plus vite qu’à pied', { timeout: 60_000 }, () => {
    const heures = (e: EtatJeu): number => {
      e = ok(S.allerA(e, loin(lui(e), 400))).etat;
      let h = 0;
      for (; h < 24 * 6 * 4 && S.voyageDuJoueur(e); h++) e = S.avancer(e, 0.25);
      return h / 4;
    };
    const e = avecCheval();
    expect(heures(e)).toBeLessThan(heures(ok(S.reglerAttelage(e, false)).etat) * 0.6);
  });
});

describe('toucher au large', () => {
  it('au milieu d’un grand lac, il va jusqu’à la rive la plus proche, et le dit', () => {
    // Un lac de 320 m de rayon, dont la rive est à 60 m de lui.
    const e = pays((dx, dy) => (Math.hypot(Math.abs(dx) - 400, dy) < 320 ? 'eau' : 'plaine'));
    const d = M.carteDe(e)!.depart;
    const milieu = loin(d, 400);
    const r = ok(S.allerA(e, milieu));
    let f = r.etat;
    for (let i = 0; i < 60 * 24 && !lui(f).activite.halte; i++) f = S.avancer(f, 1 / 60);
    expect(ecart(lui(f), milieu)).toBeLessThan(325);
    expect(ecart(lui(f), milieu)).toBeGreaterThan(318);
    expect(RAISONS_PROMENADE.deja).toBe('On ne peut pas aller plus près : il reste où il est.');
  });
  it('arrêté pour manger au milieu d’un gué, il repart quand même vers la rive la plus proche du but', { timeout: 60_000 }, () => {
    M.brancherCarte(vrai, climatPour);
    let e = ok(S.commencer(M.nouvellePartieCarte({ taille: 'immense', graine: 1 }))).etat;
    const n = e.carte!.decouvert.largeur;
    // Dans l'eau d'un vrai gué de ce pays ; le but est au large, plus au sud.
    e = changer({ ...e, carte: { ...e.carte!, decouvert: masqueRectangle(n, n, 0, 0, n, n) } }, { x: 935.45, y: 1261.45, ...OISIF });
    expect(coutSurPlace(grilleDe(e), lui(e))).toBe(MARCHE.gue);
    let f = ok(S.allerA(e, { x: 1032.5, y: 1680.5 })).etat;
    f = S.avancer(f, 3);
    expect(ecart(lui(f), lui(e))).toBeGreaterThan(20);
    expect(S.voyageDuJoueur(f)).not.toBeNull();
  });
});
