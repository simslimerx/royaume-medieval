import { describe, expect, it, vi } from 'vitest';
import type { EtatJeu } from '../../src/jeu/contrat';
import * as M from '../../src/modele';
import * as S from '../../src/simulation';
import { chercherChemin } from '../../src/simulation/chemin';
import { TERRASSEMENT } from '../../src/simulation/donnees/terrassement';
import { coutCase, coutEn, grilleDe } from '../../src/simulation/grille';
import { SOL_EAU } from '../../src/carte/lecture';
import { eauxCreusees as sansFilet } from '../../src/simulation/terrassement';
import { indexTerre, roulable, texteTerre } from '../../src/simulation/terre';
import { avec, brancher, depart, nouvelle, ok, rect, refus } from './joueur';
import { verifierComptes, verifierPas } from './verifier';

brancher();
vi.setConfig({ testTimeout: 60_000 });
S.lecturesSeveres(true);
type Pt = { x: number; y: number };
const cle = (c: Pt): string => `${c.x},${c.y}`;
const relue = (e: EtatJeu): EtatJeu => ok(M.deserialiser(M.serialiser(e)) as { ok: true; etat: EtatJeu }).etat;
const terre = (e: EtatJeu) => e.simulation!.terrassement!;
type Listes = Partial<Record<'canaux' | 'fosses' | 'remblais', readonly (Pt & { depuis?: number })[]>>;
/** Une date est ajoutée aux cases qui n'en ont pas. */
const changer = (e: EtatJeu, o: Omit<Partial<S.Terrassement>, keyof Listes> & Listes): EtatJeu => {
  const { canaux, fosses, remblais, ...reste } = o;
  const datees = (l: NonNullable<Listes['canaux']>): S.CaseCanal[] => l.map((c) => (c.depuis === undefined ? { x: c.x, y: c.y, depuis: 0 } : (c as S.CaseCanal)));
  return { ...e, simulation: { ...e.simulation!, terrassement: { ...terre(e), ...reste, ...(canaux && { canaux: datees(canaux) }), ...(fosses && { fosses: datees(fosses) }), ...(remblais && { remblais: datees(remblais) }) } } };
};
const jusqua = (e: EtatJeu, fini: (e: EtatJeu) => boolean, max = 200): EtatJeu => { for (let i = 0; i < max && !fini(e); i++) e = S.avancer(e, 3); expect(fini(e)).toBe(true); return e; };
/** De quoi vivre, des outils, et des bras pour creuser. */
const riche = (e: EtatJeu): EtatJeu => {
  const s = e.simulation!;
  const plus = { pain: 200, bois: 100, planches: 60, outils: 5 } as Record<string, number>;
  const somme = (a: object): Record<string, number> => Object.entries(plus).reduce((r, [k, q]) => ({ ...r, [k]: (r[k] ?? 0) + q }), { ...a } as Record<string, number>);
  return { ...e, simulation: { ...s, stocks: [{ ...s.stocks[0]!, contenu: somme(s.stocks[0]!.contenu) }, ...s.stocks.slice(1)], bilan: { ...s.bilan, depart: somme(s.bilan.depart) } } };
};
/** Un pays dont le terrain est débarrassé de ses arbres, rochers et buissons, avec une rivière à soi. */
function pays(graine = 1, sorte?: string): { e: EtatJeu; d: Pt; rive: Pt; a: Pt } {
  let e = riche(nouvelle(graine));
  const c = M.carteDe(e)!;
  const o = { x: c.depart.x + 20, y: c.depart.y + 20 };
  let mieux: { rive: Pt; a: Pt; d: number } | null = null;
  // Une rive droite d'où l'on peut s'enfoncer de dix mètres dans les terres.
  for (let y = 14; y < c.cote - 14; y++) for (let x = 14; x < c.cote - 14; x++) {
    const loin = Math.hypot(x - o.x, y - o.y);
    if (!M.constructible(c, x, y) || loin >= (mieux?.d ?? 1e9)) continue;
    for (const a of [{ x: 1, y: 0 }, { x: -1, y: 0 }, { x: 0, y: 1 }, { x: 0, y: -1 }]) {
      const en = (k: number, n: number): Pt => ({ x: x - a.x * k + a.y * n, y: y - a.y * k + a.x * n });
      const eau = en(-1, 0);
      if (!M.estEau(c, eau.x, eau.y) || (sorte && M.eauEn(c, eau.x, eau.y) !== sorte)) continue;
      if ([1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11].every((k) => [-3, -2, -1, 0, 1, 2, 3].every((n) => { const p = en(k, n); return M.constructible(c, p.x, p.y) && !M.estEau(c, p.x, p.y) && !c.lieux.some((l) => Math.hypot(l.x - p.x, l.y - p.y) < l.rayon + 4); }))) mieux = { rive: { x, y }, a, d: loin };
    }
  }
  const { rive, a } = mieux!;
  e = ok(M.agrandirTerrain(e, M.casesDuPinceau(e, [o, { x: rive.x - a.x * 5, y: rive.y - a.y * 5 }, { x: rive.x + 0.5, y: rive.y + 0.5 }], 8))).etat;
  const b = { x0: Math.min(o.x, rive.x) - 30, y0: Math.min(o.y, rive.y) - 30, x1: Math.max(o.x, rive.x) + 30, y1: Math.max(o.y, rive.y) + 30 };
  const partis = M.blocsVisibles(e, b).flatMap(({ bx, by }) => M.sauvagesDuBloc(e, bx, by)).filter((s) => M.estAMoi(e, s.x, s.y));
  const s = e.simulation!;
  e = { ...e, carte: { ...e.carte!, sauvages: [...e.carte!.sauvages, ...partis.map((x) => ({ id: x.id, parTravail: true as const }))] }, simulation: { ...s, personnes: [{ ...s.personnes[0]!, x: rive.x + 0.5 - a.x * 6, y: rive.y + 0.5 - a.y * 6 }] } };
  return { e: ok(S.activerTerrassement(e)).etat, d: c.depart, rive, a };
}
/** Une bande qui part de la rive : `k` mètres dans les terres, `n` de côté. */
const bande = ({ rive, a }: { rive: Pt; a: Pt }, long: number, large: number, de = 0): Pt[] => Array.from({ length: long * large }, (_, i) => { const [k, n] = [de + Math.floor(i / large), (i % large) - Math.floor(large / 2)]; return { x: rive.x - a.x * k + a.y * n, y: rive.y - a.y * k + a.x * n }; });
const faits = (e: EtatJeu, cases: readonly Pt[], pas = 0): EtatJeu => changer(e, { canaux: cases.map((c) => ({ x: c.x, y: c.y, depuis: pas })) });
/** L'eau creusée tient tout entière dans ce qui l'a été, et ses listes ne se mêlent jamais. */
function verifierTerre(e: EtatJeu, creusees: ReadonlySet<string>): void {
  const t = terre(e);
  const toutes = [...t.canaux, ...t.fosses].map(cle);
  expect(new Set(toutes).size).toBe(toutes.length);
  for (const k of toutes) expect(creusees.has(k), `${k} jamais creusée`).toBe(true);
  const carte = M.carteDe(e)!;
  for (const c of t.canaux) expect(carte.sols[c.y * carte.cote + c.x]).not.toBe(SOL_EAU);
  for (const c of t.remblais) expect(carte.sols[c.y * carte.cote + c.x]).toBe(SOL_EAU);
}

describe('le réglage', () => {
  it('éteint : rien ne se creuse, rien ne change, et l’eau de la carte se lit quand même', () => {
    const { e, d } = avec();
    refus(S.terrasser(e, 'creuser', [{ x: d.x + 5, y: d.y + 5 }]));
    expect(S.devisTerrassement(e, [d], 'creuser')).toMatchObject({ valide: false });
    expect(S.eauxCreusees(e)).toEqual({ canaux: [], fosses: [], remblais: [], enCours: [], front: [] });
    expect(S.eauxCreusees(e)).toBe(S.eauxCreusees(S.avancer(e, 1)));
    const c = M.carteDe(e)!;
    const k = c.sols.indexOf(SOL_EAU);
    if (k >= 0) expect(S.estEau(e, { x: k % c.cote, y: Math.floor(k / c.cote) })).toBe(true);
    expect(e.simulation!.terrassement).toBeUndefined();
    const f = ok(S.activerTerrassement(e)).etat;
    expect(ok(S.activerTerrassement(f)).etat).toBe(f);
  });
  it('allumé sans rien creuser, la partie se joue exactement comme avant', () => {
    const e = depart(3);
    const [a, b] = [S.avancer(e, 30), S.avancer(ok(S.activerTerrassement(e)).etat, 30)];
    const { terrassement: _t, ...s } = b.simulation!;
    expect(s).toEqual(a.simulation);
  });
});

describe('creuser', () => {
  it('il creuse à la pelle, case par case ; le fossé reste sec, puis l’eau vient quand on ouvre le bout', () => {
    const p = pays();
    const cases = bande(p, 6, 1);
    const v = S.devisTerrassement(p.e, cases, 'creuser');
    expect(v).toMatchObject({ valide: true, refusees: [], enEau: 6, heures: 6 * TERRASSEMENT.heures.creuser });
    // On garde le bouchon pour la fin : la case de la rive est la dernière.
    expect(v.bonnes.at(-1)).toEqual(p.rive);
    const r = ok(S.terrasser(p.e, 'creuser', cases));
    let e = ok(S.ordonner(r.etat, S.ID_JOUEUR, { genre: 'terrasser', projetId: r.projetId! })).etat;
    let secs = 0;
    let avant = 0;
    const creusees = new Set(cases.map(cle));
    for (let i = 0; i < 60 * 72 && (terre(e).projets.length || terre(e).fosses.length); i++) {
      const q = S.avancer(e, 1 / 60);
      verifierPas(e, q);
      e = q;
      const n = terre(e).fosses.length + terre(e).canaux.length;
      expect(n - avant).toBeLessThanOrEqual(1);
      avant = n;
      secs = Math.max(secs, terre(e).fosses.length);
      verifierTerre(e, creusees);
    }
    expect(secs).toBeGreaterThanOrEqual(5);
    expect(terre(e).canaux).toHaveLength(6);
    expect(terre(e).deblais).toBe(6);
    for (const c of cases) expect(S.estEau(e, c)).toBe(true);
    verifierComptes(e);
  });
  it('relié à rien, il reste sec ; on y passe à pied, pas une charrette', () => {
    const p = pays();
    let e = ok(S.terrasser(p.e, 'creuser', bande(p, 4, 2, 5), 3)).etat;
    expect(S.devisTerrassement(p.e, bande(p, 4, 2, 5), 'creuser').avis).toMatch(/à sec/);
    e = jusqua(e, (x) => !terre(x).projets.length);
    e = S.avancer(e, 20);
    expect(terre(e)).toMatchObject({ canaux: [] });
    expect(terre(e).fosses).toHaveLength(8);
    for (const c of terre(e).fosses) expect(c.depuis > 0 && c.depuis <= e.simulation!.pas).toBe(true);
    expect(terre(relue(e)).fosses).toEqual(terre(e).fosses);
    for (const c of terre(e).fosses) { expect(coutCase(grilleDe(e), c.x, c.y)).toBeGreaterThan(1); expect(roulable(e, c)).toBe(false); }
    // Relié plus tard, il se remplit.
    e = jusqua(ok(S.terrasser(e, 'creuser', bande(p, 5, 1), 3)).etat, (x) => !terre(x).projets.length && !terre(x).fosses.length);
    expect(terre(e).canaux).toHaveLength(13);
  });
  it('l’eau avance de proche en proche, à une vitesse visible, et s’arrête quand il gèle', () => {
    const p = pays();
    const cases = bande(p, 8, 3);
    const plein = changer(p.e, { fosses: cases });
    expect(S.eauxCreusees(plein).front.length).toBeGreaterThan(0);
    let e = plein;
    let n = 0;
    for (let i = 0; i < 60 && terre(e).fosses.length; i++, n++) {
      const avant = new Set(terre(e).canaux.map(cle));
      const front = new Set(S.eauxCreusees(e).front.map(cle));
      e = S.avancer(e, 1 / 60);
      const neuves = terre(e).canaux.filter((c) => !avant.has(cle(c)));
      expect(neuves.length).toBeLessThanOrEqual(TERRASSEMENT.eauParMinute);
      for (const c of neuves) expect(front.has(cle(c))).toBe(true);
    }
    expect(n).toBeGreaterThanOrEqual(6);
    expect(n).toBeLessThanOrEqual(12);
    const hiver = { ...plein, horloge: { ...plein.horloge, jour: 43 }, simulation: { ...plein.simulation!, pas: 43 * 1440 } };
    expect(M.climatDe(hiver).gel).toBeGreaterThan(0.95);
    expect(terre(S.avancer(hiver, 1)).fosses).toHaveLength(24);
  });
  it('dix petits pas valent un grand', () => {
    const p = pays();
    const e = ok(S.terrasser(p.e, 'creuser', bande(p, 5, 2))).etat;
    let petit = e;
    for (let i = 0; i < 40; i++) petit = S.avancer(petit, 0.25);
    expect(terre(petit)).toEqual(terre(S.avancer(e, 10)));
  });
  it('refus et pertes : autrui, arbre, objet, maison, eau, roche ; un champ et un chemin sont annoncés', () => {
    const { e: e0, d } = avec();
    const e = ok(S.activerTerrassement(e0)).etat;
    const c = M.carteDe(e)!;
    const raison = (etat: EtatJeu, x: Pt, g: S.GenreTerre = 'creuser'): string => refus(S.terrasser(etat, g, [x]));
    const k = c.sols.findIndex((s, i) => s !== SOL_EAU && M.constructible(c, i % c.cote, Math.floor(i / c.cote)) && !M.estAMoi(e, i % c.cote, Math.floor(i / c.cote)));
    expect(raison(e, { x: k % c.cote, y: Math.floor(k / c.cote) })).toMatch(/pas à toi/);
    const m = c.sols.indexOf(5);
    expect(raison(e, { x: m % c.cote, y: Math.floor(m / c.cote) })).toMatch(/roche/);
    const arbre = M.blocsVisibles(e, { x0: d.x, y0: d.y, x1: d.x + 40, y1: d.y + 40 }).flatMap(({ bx, by }) => M.sauvagesDuBloc(e, bx, by)).find((s) => s.sorte === 'arbre' && M.estAMoi(e, s.x, s.y));
    if (arbre) expect(raison(e, { x: Math.floor(arbre.x), y: Math.floor(arbre.y) })).toMatch(/arbre/);
    expect(raison(e, { x: d.x + 15, y: d.y + 15 }, 'remblayer')).toMatch(/rien à combler/);
    const p = pays();
    const la = bande(p, 6, 4, 3);
    const champ = ok(S.creerChamp(p.e, la, 'ble')).etat;
    expect(S.devisTerrassement(champ, la.slice(0, 4), 'creuser')).toMatchObject({ champ: 4, avis: 'Ce tracé coupe 4 m² de ton champ.' });
    const f = changer(champ, { fosses: la.slice(0, 4) });
    expect(S.avancer(f, 1).simulation!.parcelles[0]!.cases).toHaveLength(20);
    // Comblé, le champ retrouve ses cases.
    expect(S.avancer(changer(S.avancer(f, 1), { fosses: [] }), 1).simulation!.parcelles[0]!.cases).toHaveLength(24);
    const pose = M.poserExterieur(p.e, { type: 'puits', point: { x: la[9]!.x + 0.5, y: la[9]!.y + 0.5 } });
    if (pose.ok) expect(raison(pose.etat, la[9]!)).toMatch(/objet/);
  });
  it('seulement sur sa terre : ce qui manque est à acheter, jusqu’à l’eau', () => {
    const p = pays();
    const cases = bande(p, 9, 1);
    // Sa terre s'arrête à quatre mètres de la rive.
    const autrui = new Set(cases.slice(0, 4).map(cle));
    const possede = { ...p.e.carte!.possede, lignes: p.e.carte!.possede.lignes.map((l, y) => {
      const res: number[] = [];
      for (let i = 0; i < l.length; i += 2) for (let x = l[i]!; x < l[i + 1]!; x++) if (!autrui.has(`${x},${y}`)) { if (res.at(-1) === x) res[res.length - 1] = x + 1; else res.push(x, x + 1); }
      return res;
    }) };
    const e = { ...p.e, carte: { ...p.e.carte!, possede } };
    const v = S.devisTerrassement(e, cases, 'creuser');
    expect(v.raison).toBe('Ce terrain n’est pas à toi : achète-le pour creuser jusqu’à l’eau.');
    expect(new Set(v.aAcheter.map(cle))).toEqual(autrui);
    expect(v).toMatchObject({ valide: true, enEau: 0 });
    expect(v.bonnes).toHaveLength(5);
    expect(ok(S.terrasser(e, 'creuser', cases)).avis).toMatch(/achète-le/);
    expect(refus(S.terrasser(e, 'creuser', [p.rive]))).toMatch(/achète-le/);
    // Une fois la terre achetée, le même tracé va jusqu'à l'eau.
    const achat = ok(S.acheterTerrain({ ...e, simulation: { ...e.simulation!, pieces: 1000 } }, v.aAcheter)).etat;
    expect(S.devisTerrassement(achat, cases, 'creuser')).toMatchObject({ valide: true, enEau: 9, aAcheter: [], refusees: [] });
    // Combler : depuis sa rive, jamais depuis celle d'un autre.
    const bord = { x: p.rive.x + p.a.x, y: p.rive.y + p.a.y };
    expect(refus(S.terrasser(e, 'remblayer', [bord]))).toBe('Cette rive n’est pas à toi : achète-la d’abord.');
    expect(S.devisTerrassement(e, [bord], 'remblayer').aAcheter.map(cle)).toContain(cle(p.rive));
  });
  it('annuler un tracé ne coûte rien ; la gomme en retire un bout ; ce qui est creusé le reste', () => {
    const p = pays();
    const cases = bande(p, 6, 1);
    const r = ok(S.terrasser(p.e, 'creuser', cases));
    expect(refus(S.terrasser(r.etat, 'creuser', cases))).toMatch(/déjà prévu/);
    expect(terre(ok(S.annulerTerrassement(r.etat, r.projetId!)).etat)).toEqual(terre(p.e));
    const g = ok(S.effacerTerrassement(r.etat, cases.slice(0, 2))).etat;
    expect(terre(g).projets[0]).toMatchObject({ total: 4 });
    const e = jusqua(ok(S.prioriser(r.etat, r.projetId!, 3)).etat, (x) => terre(x).fosses.length >= 2);
    const n = terre(e).fosses.length;
    const a = ok(S.annulerTerrassement(e, r.projetId!)).etat;
    expect(terre(a)).toMatchObject({ projets: [] });
    expect(terre(a).fosses).toHaveLength(n);
  });
});

describe('remblayer', () => {
  it('combler un canal rend la terre, prend les déblais, et reste possible sans eux', () => {
    const p = pays();
    const cases = bande(p, 4, 2);
    let e = changer(faits(p.e, cases), { deblais: 3 });
    const v = S.devisTerrassement(e, cases, 'remblayer');
    expect(v.deblais).toEqual({ donne: 0, prend: 8, reserve: 3, manque: 5 });
    e = jusqua(ok(S.terrasser(e, 'remblayer', cases, 3)).etat, (x) => !terre(x).projets.length);
    expect(terre(e)).toMatchObject({ canaux: [], fosses: [], remblais: [], deblais: 0 });
    for (const c of cases) expect(S.estEau(e, c)).toBe(false);
  });
  it('une rivière ne se bouche jamais, quoi qu’on demande', () => {
    for (const graine of [1, 2, 4, 5, 6]) {
      const e0 = ok(S.activerTerrassement(nouvelle(graine))).etat;
      const c = M.carteDe(e0)!;
      if (!c.eaux.includes(1)) continue;
      // Tout le pays est à portée : seule la règle de l'eau protège la rivière.
      const e = { ...e0, carte: { ...e0.carte!, possede: { ...e0.carte!.possede, lignes: e0.carte!.possede.lignes.map(() => [0, c.cote]) } } };
      const eau = (k: number, sans: ReadonlySet<number>): boolean => c.sols[k] === SOL_EAU && !sans.has(k);
      const morceaux = (sans: ReadonlySet<number>): Int32Array => {
        const r = new Int32Array(c.cote * c.cote);
        let n = 0;
        for (let i = 0; i < r.length; i++) {
          if (r[i] || !eau(i, sans)) continue;
          r[i] = ++n;
          const pile = [i];
          while (pile.length) {
            const k = pile.pop()!;
            const x = k % c.cote;
            for (const v of [x ? k - 1 : -1, x < c.cote - 1 ? k + 1 : -1, k - c.cote, k + c.cote]) if (v >= 0 && v < r.length && !r[v] && eau(v, sans)) { r[v] = n; pile.push(v); }
          }
        }
        return r;
      };
      const avant = morceaux(new Set());
      const rivieres = [...c.eaux.keys()].filter((k) => c.eaux[k] === 1);
      let comble: EtatJeu = e;
      for (let i = 0; i < 12; i++) {
        const k = rivieres[(i * 7919 * graine) % rivieres.length]!;
        const v = S.devisTerrassement(comble, rect(Math.max(0, (k % c.cote) - 9), Math.max(0, Math.floor(k / c.cote) - 9), 18, 18).filter((q) => q.x < c.cote && q.y < c.cote), 'remblayer');
        comble = changer(comble, { remblais: [...terre(comble).remblais, ...v.bonnes] });
      }
      const sans = new Set(terre(comble).remblais.map((q) => q.y * c.cote + q.x));
      const apres = morceaux(sans);
      // Ce qui était relié par l'eau l'est encore.
      const vus = new Map<number, number>();
      for (const k of rivieres) {
        if (sans.has(k)) continue;
        if (!vus.has(avant[k]!)) vus.set(avant[k]!, apres[k]!);
        expect(apres[k]).toBe(vus.get(avant[k]!));
      }
      expect(sans.size, `pays ${graine}`).toBeLessThan(rivieres.length / 2);
    }
  });
  it('la mer, jamais ; un bord de lac ou de rivière, un peu ; et ce qu’on a comblé se marche, puis se rouvre', () => {
    let vu = 0;
    for (const graine of [1, 2, 3, 5, 7, 8, 11]) {
      const e0 = ok(S.activerTerrassement(nouvelle(graine))).etat;
      const c = M.carteDe(e0)!;
      const e = { ...e0, carte: { ...e0.carte!, possede: { ...e0.carte!.possede, lignes: e0.carte!.possede.lignes.map(() => [0, c.cote]) } } };
      const mer = c.eaux.indexOf(3);
      if (mer >= 0) { vu |= 1; expect(refus(S.terrasser(e, 'remblayer', [{ x: mer % c.cote, y: Math.floor(mer / c.cote) }]))).toBe('On ne comble pas la mer.'); }
      const lac = [...c.eaux.keys()].find((k) => c.eaux[k] === 2 && S.devisTerrassement(e, [{ x: k % c.cote, y: Math.floor(k / c.cote) }], 'remblayer').valide);
      if (lac === undefined) continue;
      vu |= 2;
      const q = { x: lac % c.cote, y: Math.floor(lac / c.cote) };
      const f = changer(e, { remblais: [q] });
      expect(S.estEau(f, q)).toBe(false);
      expect(coutCase(grilleDe(f), q.x, q.y)).toBeGreaterThan(0);
      expect(S.actionsSur(f, { point: { x: q.x + 0.5, y: q.y + 0.5 } })[0]).toMatchObject({ nom: 'Rouvrir l’eau', possible: true });
    }
    expect(vu).toBe(3);
  });
});

describe('ce que l’eau change', () => {
  it('un canal d’un mètre s’enjambe, plus large il arrête ; un pont le franchit, même aux vrais prix', () => {
    const p = pays();
    // Une boucle d'eau autour d'un îlot : la seule façon d'en sortir est de franchir l'eau.
    const anneau = (large: number): Pt[] => { const o = { x: p.rive.x - p.a.x * 7, y: p.rive.y - p.a.y * 7 }; return rect(o.x - 1 - large, o.y - 1 - large, 3 + 2 * large, 3 + 2 * large).filter((c) => Math.max(Math.abs(c.x - o.x), Math.abs(c.y - o.y)) > 1); };
    const centre = { x: p.rive.x - p.a.x * 7 + 0.5, y: p.rive.y - p.a.y * 7 + 0.5 };
    const dehors = { x: centre.x - p.a.x * 5, y: centre.y - p.a.y * 5 };
    const passe = (e: EtatJeu): boolean => chercherChemin(grilleDe(e), centre, { ...dehors, portee: 0.8 }, () => true, 0, {}, 20000).points !== null;
    expect(passe(faits(p.e, anneau(1)))).toBe(true);
    const douves = faits(p.e, anneau(2));
    expect(passe(douves)).toBe(false);
    const [a, b] = [centre, { x: dehors.x, y: dehors.y }];
    const pont = ok(S.ponterCanal(douves, a, b, { sol: 'terre_battue', largeur: 1 })).etat;
    expect(pont.ponts).toHaveLength(1);
    expect(passe(pont)).toBe(true);
    expect(relue(pont).ponts).toEqual(pont.ponts);
    expect(refus(S.terrasser(pont, 'remblayer', anneau(2).filter((c) => Math.hypot(c.x + 0.5 - (a.x + b.x) / 2, c.y + 0.5 - (a.y + b.y) / 2) < 0.8)) as S.ResultatTache)).toMatch(/pont/);
    refus(S.ponterCanal(p.e, a, b, { sol: 'terre_battue' }) as S.ResultatTache);
    // Quand les ouvrages coûtent, il se bâtit comme sur une rivière.
    const cher = ok(S.ponterCanal(ok(S.activerOuvrages(douves)).etat, b, a, { sol: 'terre_battue', largeur: 1 })).etat;
    const s = cher.simulation!;
    const prete = { ...cher, simulation: { ...s, personnes: [{ ...s.personnes[0]!, x: dehors.x, y: dehors.y }], stocks: [{ ...s.stocks[0]!, x: dehors.x - p.a.x, y: dehors.y - p.a.y }, ...s.stocks.slice(1)] } };
    const demande = S.avancer(prete, 0.1);
    expect(passe(demande)).toBe(false);
    expect(S.chantiers(demande).some((x) => x.genre === 'pont')).toBe(true);
    const fini = jusqua(prete, (x) => S.chantiers(x).length === 0);
    expect(passe(fini)).toBe(true);
    verifierComptes(fini);
  });
  it('une rivière et un canal pris par la glace se traversent, puis plus au dégel', () => {
    const p = pays();
    const e = faits(p.e, bande(p, 6, 3));
    const c = bande(p, 6, 3)[7]!;
    const au = (jour: number): EtatJeu => ({ ...e, horloge: { ...e.horloge, jour }, simulation: { ...e.simulation!, pas: jour * 1440 } });
    expect(coutCase(grilleDe(au(43)), c.x, c.y)).toBeGreaterThan(0);
    expect(coutCase(grilleDe(au(20)), c.x, c.y)).toBe(0);
  });
  it('l’eau la plus proche et le poisson', () => {
    const p = pays();
    const loin = { x: p.rive.x - p.a.x * 10 + 0.5, y: p.rive.y - p.a.y * 10 + 0.5 };
    const avant = S.eauLaPlusProche(p.e, loin)!;
    expect(avant.genre).not.toBe('canal');
    const e = faits(p.e, bande(p, 8, 1), p.e.simulation!.pas);
    expect(S.eauLaPlusProche(e, loin)).toMatchObject({ genre: 'canal', distance: 3 });
    expect(S.eauLaPlusProche(p.e, loin, 0.5)).toBeNull();
    // À la force brute, sur quelques points.
    const c = M.carteDe(p.e)!;
    for (let i = 0; i < 12; i++) {
      const q = { x: (i * 37.3 + 11) % c.cote, y: (i * 71.7 + 5) % c.cote };
      let d = 80;
      for (let k = 0; k < c.sols.length; k++) if (c.sols[k] === SOL_EAU) d = Math.min(d, Math.hypot((k % c.cote) + 0.5 - q.x, Math.floor(k / c.cote) + 0.5 - q.y));
      const vu = S.eauLaPlusProche(p.e, q);
      if (d < 80) expect(vu!.distance).toBeCloseTo(d, 6);
      else expect(vu).toBeNull();
    }
    const canal = bande(p, 8, 1)[7]!;
    expect(S.peuplement(e, canal)).toBe(0);
    const plus = { ...e, simulation: { ...e.simulation!, pas: e.simulation!.pas + 10 * 1440 } };
    expect(S.peuplement(plus, canal)).toBe(1);
    const etang = faits(plus, bande(p, 4, 5, 4), e.simulation!.pas);
    // Un bassin fermé n'a pas de poisson.
    expect(S.peuplement(etang, bande(p, 4, 5, 4)[0]!)).toBe(0);
  });
  it('on touche un canal : remblayer, continuer ; un chemin coupé est dit', () => {
    const p = pays();
    const cases = bande(p, 6, 2);
    const e = faits(p.e, cases);
    const point = { x: cases[4]!.x + 0.5, y: cases[4]!.y + 0.5 };
    const [remblayer, creuser] = S.actionsSur(e, { point });
    expect(remblayer).toMatchObject({ id: 'remblayer', nom: 'Remblayer', possible: true });
    expect(creuser).toMatchObject({ nom: 'Continuer à creuser', pinceau: 'creuser' });
    const r = ok(S.ordonner(e, S.ID_JOUEUR, remblayer!.demande)).etat;
    expect(terre(r).projets).toHaveLength(1);
    expect(r.simulation!.personnes[0]!.ordres[0]!.cle).toBe(`e:${terre(r).projets[0]!.id}`);
    expect(S.terrassements(r)[0]).toMatchObject({ nom: 'Remblai', fait: 0 });
    const chemin = ok(M.peindreSol(p.e, cases.flatMap((c) => rect(c.x * 2, c.y * 2, 2, 2)), 'gravier')).etat;
    expect(S.devisTerrassement(chemin, cases, 'creuser').avis).toMatch(/pont/);
    expect(S.alertes(faits(chemin, cases)).some((a) => a.id === 'chemin_coupe')).toBe(true);
  });
  it('un homme et un tas surpris par l’eau se retrouvent au sec', () => {
    const p = pays();
    const cases = bande(p, 6, 5);
    const c = cases[12]!;
    const s = p.e.simulation!;
    let e = changer({ ...p.e, simulation: { ...s, personnes: [{ ...s.personnes[0]!, x: c.x + 0.5, y: c.y + 0.5 }], stocks: [...s.stocks, { id: 'sol-99', genre: 'sol', x: c.x + 0.5, y: c.y + 0.5, contenu: { pierre: 1 } }], bilan: { ...s.bilan, depart: { ...s.bilan.depart, pierre: (s.bilan.depart.pierre ?? 0) + 1 } } } }, { fosses: cases });
    e = S.avancer(e, 1);
    expect(terre(e).fosses).toHaveLength(0);
    expect(coutEn(grilleDe(e), e.simulation!.personnes[0]!)).toBeGreaterThan(0);
    for (const x of e.simulation!.stocks) if (x.genre === 'sol') expect(S.estEau(e, x)).toBe(false);
    verifierComptes(e);
  });
});

describe('garder et montrer', () => {
  it('relire une partie redonne exactement la même terre, projets compris', () => {
    const p = pays();
    let e = ok(S.terrasser(p.e, 'creuser', bande(p, 8, 2), 3)).etat;
    e = S.avancer(changer(e, { canaux: bande(p, 2, 1, 9).map((c) => ({ ...c, depuis: 3 })) }), 6);
    expect(terre(e).projets[0]!.fait).toBeGreaterThan(0);
    expect(terre(relue(e))).toEqual(terre(e));
    expect(terre(S.avancer(relue(e), 5))).toEqual(terre(S.avancer(e, 5)));
    const abimee = JSON.parse(JSON.stringify(e)) as EtatJeu;
    Object.assign(abimee.simulation!.terrassement!, { fosses: [{ x: 'a', y: 2 }, { x: 4, y: 5 }, { x: 4, y: 5 }, null], projets: [{ id: 3 }], deblais: -4 });
    const lu = terre(relue(abimee));
    expect(lu).toMatchObject({ fosses: [{ x: 4, y: 5 }], projets: [], deblais: 0 });
  });
  it('la vue garde sa référence tant que rien ne change ; la part avance par quarts', () => {
    const p = pays();
    const r = ok(S.terrasser(p.e, 'creuser', bande(p, 4, 1), 3)).etat;
    let e = r;
    let changements = 0;
    let vue = S.eauxCreusees(e);
    expect(vue.enCours).toHaveLength(4);
    expect(S.eauxCreusees(r)).toBe(vue);
    const parts = new Set<number>();
    for (let i = 0; i < 60 * 30 && terre(e).projets.length; i++) {
      e = S.avancer(e, 1 / 60);
      const v = sansFilet(e);
      if (v !== vue) changements++;
      vue = v;
      for (const c of v.enCours) parts.add(c.part);
    }
    expect(terre(e).projets).toHaveLength(0);
    expect([...parts].sort()).toEqual([0, 0.25, 0.5, 0.75]);
    expect(changements).toBeLessThanOrEqual(24);
  });
});

describe('des parties au hasard', () => {
  it('l’eau ne sort jamais, on ne traverse jamais un canal, rien ne se perd', { timeout: 180_000 }, () => {
    for (const graine of [1, 2, 6]) {
      const p = pays(graine);
      let n = graine * 7919;
      const h = (m: number): number => { n = (n * 1103515245 + 12345) % 2147483648; return Math.floor((n / 2147483648) * m); };
      let e = p.e;
      const creusees = new Set<string>();
      for (let tour = 0; tour < 14; tour++) {
        const cases = bande(p, 1 + h(6), 1 + h(4), h(7));
        const r = S.terrasser(e, h(3) ? 'creuser' : 'remblayer', cases, 3);
        if (r.ok) e = r.etat;
        for (const q of terre(e).projets) if (q.genre === 'creuser') for (const c of q.cases) creusees.add(cle(c));
        if (h(4) === 0 && terre(e).projets[0]) e = ok(S.annulerTerrassement(e, terre(e).projets[0]!.id)).etat;
        const but = bande(p, 1, 1, 1 + h(9))[0]!;
        const v = S.allerA(e, { x: but.x + 0.5, y: but.y + 0.5 });
        if (h(2) && v.ok) e = v.etat;
        for (let i = 0; i < 180; i++) {
          const q = S.avancer(e, 1 / 60);
          verifierPas(e, q);
          const g = grilleDe(q);
          for (const x of q.simulation!.personnes) expect(coutEn(g, x), `pays ${graine}, tour ${tour}`).toBeGreaterThan(0);
          e = q;
        }
        verifierTerre(e, creusees);
        verifierComptes(e);
        // L'index suivi case par case vaut celui qu'on refait de zéro.
        const lu = (q: EtatJeu): unknown => { const carte = M.carteDe(q)!; return [indexTerre(q, carte).front.map(cle), Array.from({ length: 64 }, (_, i) => texteTerre(q, carte, i % 8, i >> 3))]; };
        expect(lu(e)).toEqual(lu(changer(e, { canaux: [...terre(e).canaux], fosses: [...terre(e).fosses], remblais: [...terre(e).remblais] })));
        if (tour % 5 === 4) { expect(terre(relue(e))).toEqual(terre(e)); e = relue(e); }
      }
      expect(terre(e).canaux.length + terre(e).fosses.length).toBeGreaterThan(0);
    }
  });
});
