import type { EtatJeu, Resultat } from '../jeu/contrat';
import type { Vec } from '../rendu/contrat';
import { casesDans, suivreBalcons } from './balcon-suivi';
import { contoursMonde, maisonDe, numeros, remplacerMaison } from './etat';
import { RAISONS_ETAGE, accorderLiaisons, arrive, avecGrenier, balconsDe, empriseLiaison, enDallages, moule, niveauxDeLiaison, vueOutils } from './chantier-etages';
import { GRENIER, appuiDe, avecEtage, estCommence, etageDe, planDuNiveau, porteUnPlancher, rendreNiveau, surLeBas, surPoteaux } from './etages-maison';
import { contient, distance, intersection, aire, rectangle, versLocal, versMonde } from './geometrie';
import { estHalle } from './halles';
import { type Mur, type Niveau, type PlanMaison, type PlanMurs, contoursExterieurs, segmentsMur } from './plan';
import { type ResultatMur, poserMur, supprimerMur } from './murs';
import { deplacerCoin, deplacerPan } from './retouches';
import { type ResultatDetaille, echec } from './resultat';
import { type Carreaux, MONDE, caseDe, centreCase, cleCase, ecrireCarreaux, lieuEn, lireCarreaux, transposer } from './sols-dedans';

/**
 * Rendre à la partie ce que les outils ont fait à un étage (`rendreOutils`). Un sol peint hors des murs et contre la maison y devient un balcon :
 * le trait est redressé, un mètre de profondeur au moins, et ses poteaux se plantent tout seuls au niveau du dessous, AVANT que `rendreNiveau` ne
 * vérifie que rien n'est dans le vide. Un seul geste : Annuler reprend le sol et les poteaux.
 */
export const RAISONS_BALCON = {
  sous: 'Au deuxième étage, il faut d’abord un balcon ou des poteaux juste dessous.',
  toit: 'Au-dessus d’une pièce, il faut des murs : trace-les d’abord.',
} as const;
/** Ce qui dépasse de moins (m) ne fait pas grandir un balcon, et un balcon n'est jamais plus étroit. */
const PAS = 1;
/** Plus loin du mur (m), un trait ne part pas de la maison. */
const PRES = 1;

/** Un côté de la maison, au niveau qui porte : `u` le long du mur, `v` vers le dehors. */
interface Facade { a: Vec; u: Vec; v: Vec; l: number }
interface Cadre { s0: number; s1: number; d0: number; d1: number }
const en = (f: Facade, s: number, d: number): Vec => ({ x: f.a.x + f.u.x * s + f.v.x * d, y: f.a.y + f.u.y * s + f.v.y * d });
const sur = (f: Facade, p: Vec): { s: number; d: number } => { const [x, y] = [p.x - f.a.x, p.y - f.a.y]; return { s: x * f.u.x + y * f.u.y, d: x * f.v.x + y * f.v.y }; };
function facades(bas: PlanMaison): Facade[] {
  const clos = moule(bas as PlanMurs, false);
  if (!clos) return [];
  // Un mur où s'appuient des poteaux est coupé : on le reprend d'un seul trait.
  const droit = (c: readonly Vec[]): Vec[] => c.filter((p, i) => { const [a, b] = [c[(i + c.length - 1) % c.length]!, c[(i + 1) % c.length]!]; return Math.abs((p.x - a.x) * (b.y - p.y) - (p.y - a.y) * (b.x - p.x)) > 0.01 * Math.max(1, distance(a, b)); });
  return contoursExterieurs(segmentsMur(clos)).map(droit).flatMap((c) => c.flatMap((a, i): Facade[] => {
    const b = c[(i + 1) % c.length]!;
    const l = distance(a, b);
    if (l < PAS) return [];
    const u = { x: (b.x - a.x) / l, y: (b.y - a.y) / l };
    const m = { x: (a.x + b.x) / 2 - u.y * 0.15, y: (a.y + b.y) / 2 + u.x * 0.15 };
    const k = clos.pieces.some((p) => contient(p.contour, m)) ? -1 : 1;
    return [{ a, u, l, v: { x: -u.y * k, y: u.x * k } }];
  }));
}
interface Projet { maison: PlanMaison; f: Facade; c: Cadre; sol: string; /** Les cases du trait, devant ce côté. */ q: readonly { s: number; d: number }[] }
/** Le côté devant lequel est ce trait, et sa forme droite ; null : il ne touche pas cette maison. */
function redresser(h: PlanMaison, bas: PlanMaison, cases: readonly Vec[], sol: string): (Projet & { touche: number }) | null {
  let mieux: (Projet & { touche: number }) | null = null;
  for (const f of facades(bas)) {
    const la = cases.map((q) => sur(f, q)).filter((q) => q.d > 0 && q.s > -0.3 && q.s < f.l + 0.3 && q.d < 12);
    // Contre le mur, ou contre le balcon qui y est déjà.
    const bout = Math.max(0, ...bas.pieces.filter((p) => estHalle(bas, p.id)).map((p) => p.contour.map((q) => sur(f, q))).filter((l) => Math.min(...l.map((q) => q.d)) < 0.2 && la.some((q) => q.s > Math.min(...l.map((x) => x.s)) && q.s < Math.max(...l.map((x) => x.s)))).map((l) => Math.max(...l.map((q) => q.d))));
    if (!la.length || Math.min(...la.map((q) => q.d)) - 0.25 > bout + PRES || (mieux && la.length <= mieux.touche)) continue;
    let [s0, s1] = [Math.max(0, Math.min(...la.map((q) => q.s)) - 0.25), Math.min(f.l, Math.max(...la.map((q) => q.s)) + 0.25)];
    let d1 = Math.max(...la.map((q) => q.d)) + 0.25;
    while (d1 < PAS - 0.01) d1 += 0.5;
    while (s1 - s0 < PAS - 0.01) { if (s1 + 0.5 <= f.l) s1 += 0.5; else s0 = Math.max(0, s0 - 0.5); }
    // Pas de poteau à deux doigts d'un angle : le balcon va jusqu'au bout du mur.
    if (s0 < 0.75) s0 = 0;
    if (f.l - s1 < 0.75) s1 = f.l;
    mieux = { maison: h, f, c: { s0, s1, d0: 0, d1 }, sol, q: la, touche: la.length };
  }
  return mieux;
}
const coinsDe = (f: Facade, c: Cadre): Vec[] => [en(f, c.s0, c.d0), en(f, c.s0, c.d1), en(f, c.s1, c.d1), en(f, c.s1, c.d0)];

/** Plante les poteaux de ce cadre dans l'état où le niveau qui porte est le bas, ou tire ceux d'un balcon déjà là. `rien` : le trait n'en demande pas. */
function planter(vue: EtatJeu, { maison, f, c, q }: Projet): { etat: EtatJeu; c: Cadre } | { raison: string; zone?: Vec[] } | 'rien' {
  const bas = (e: EtatJeu): PlanMaison => maisonDe(e, maison.id)!;
  const m = bas(vue);
  // Les galeries déjà contre ce mur, à cet endroit.
  const la = m.pieces.filter((p) => estHalle(m, p.id)).map((p) => { const l = p.contour.map((q) => sur(f, q)); return { s0: Math.min(...l.map((q) => q.s)), s1: Math.max(...l.map((q) => q.s)), d0: Math.min(...l.map((q) => q.d)), d1: Math.max(...l.map((q) => q.d)) }; })
    .filter((g) => g.d0 < 0.2 && g.d1 > 0.5 && g.s1 > c.s0 - 0.3 && g.s0 < c.s1 + 0.3);
  const monde = (s: number, d: number): Vec => versMonde(m, en(f, s, d));
  const tracer = (e: EtatJeu, l: readonly Vec[]): EtatJeu | { raison: string; zone?: Vec[] } => {
    for (let i = 1; i < l.length; i++) { 
      const r = poserMur(e, l[i - 1]!, l[i]!, { genre: 'poteaux' });
      if (!r.ok) return r;
      // Un arbre, un rocher, une autre maison au milieu : ce serait une cour, et rien n'y porterait de plancher.
      const quoi = / au milieu : c’est une cour/.test(r.avis ?? '') ? r.avis!.split(' au milieu')[0] : null;
      if (quoi) return { raison: `${quoi} ici : un balcon n’y tient pas.`, zone: r.zone ?? [l[i]!] };
      e = r.etat;
    }
    return e;
  };
  const rendu = (e: EtatJeu | { raison: string; zone?: Vec[] }, k: Cadre): { etat: EtatJeu; c: Cadre } | { raison: string; zone?: Vec[] } => ('raison' in e ? e : { etat: e, c: k });
  if (!la.length) return rendu(tracer(vue, [[c.s0, 0], [c.s0, c.d1], [c.s1, c.d1], [c.s1, 0]].map(([s, d]) => monde(s!, d!))), c);
  const g = { s0: Math.min(...la.map((x) => x.s0)), s1: Math.max(...la.map((x) => x.s1)), d0: 0, d1: Math.max(...la.map((x) => x.d1)) };
  const [gauche, droite, loin] = [g.s0 - c.s0 >= PAS - 0.01, c.s1 - g.s1 >= PAS - 0.01, c.d1 - g.d1 >= PAS - 0.01];
  if (!gauche && !droite && !loin) return 'rien';
  // Un trait étroit qui sort du balcon fait une avancée ; un trait large le tire tout entier.
  const bout = q.filter((x) => x.d > g.d1).map((x) => x.s);
  let [b0, b1] = [Math.max(g.s0, Math.min(...bout) - 0.25), Math.min(g.s1, Math.max(...bout) + 0.25)];
  while (bout.length && b1 - b0 < PAS - 0.01) { if (b1 + 0.5 <= g.s1) b1 += 0.5; else b0 -= 0.5; }
  if (bout.length && loin && !gauche && !droite && b1 - b0 < (g.s1 - g.s0) * 0.6) {
    const k: Cadre = { s0: b0 - g.s0 < 0.75 ? g.s0 : b0, s1: g.s1 - b1 < 0.75 ? g.s1 : b1, d0: g.d1, d1: c.d1 };
    return rendu(tracer(vue, [[k.s0, k.d0], [k.s0, k.d1], [k.s1, k.d1], [k.s1, k.d0]].map(([s, d]) => monde(s!, d!))), k);
  }
  const k: Cadre = { s0: gauche ? c.s0 : g.s0, s1: droite ? c.s1 : g.s1, d0: 0, d1: loin ? c.d1 : g.d1 };
  let e = vue;
  for (const [bouge, s, d, vers] of [[gauche, g.s0, g.d1 / 2, 's0'], [droite, g.s1, g.d1 / 2, 's1'], [loin, (k.s0 + k.s1) / 2, g.d1, 'd1']] as const) {
    if (!bouge) continue;
    const r = tirerRangee(e, maison.id, versMonde(m, en(f, s, d)), versMonde(m, en(f, vers === 'd1' ? s : k[vers], vers === 'd1' ? k.d1 : d)));
    if (r.ok) { e = r.etat; continue; }
    // Elle ne glisse pas jusque-là (le bout du mur, un angle) : d'autres poteaux plus loin, et ceux-là s'en vont.
    const fond = bouge && vers === 'd1' ? k.d1 : g.d1;
    const x = tracer(e, (vers === 'd1' ? [[k.s0, g.d1], [k.s0, fond], [k.s1, fond], [k.s1, g.d1]] : [[k[vers], 0], [k[vers], fond], [g[vers], fond]]).map(([a, b]) => monde(a!, b!)));
    if ('raison' in x) return x;
    const vieux = rangeeA(maisonDe(x, maison.id)!, versLocal(m, versMonde(m, en(f, s, d))), vers === 'd1' ? f.u : f.v);
    const o = vieux ? supprimerMur(x, maison.id, vieux) : null;
    e = o?.ok ? o.etat : x;
  }
  return { etat: e, c: k };
}
/** Le mur de poteaux qui passe ici (repère de la maison) et court dans ce sens : pas celui qui le croise à son bout. */
function rangeeA(m: PlanMaison, p: Vec, sens: Vec): string | undefined {
  const s = segmentsMur(m).filter((x) => x.genre === 'poteaux').flatMap((x) => {
    const l = distance(x.a, x.b);
    const [ux, uy] = [(x.b.x - x.a.x) / l, (x.b.y - x.a.y) / l];
    if (Math.abs(ux * sens.y - uy * sens.x) > 0.05) return [];
    const t = Math.max(0, Math.min(l, (p.x - x.a.x) * ux + (p.y - x.a.y) * uy));
    return [{ id: x.murId, d: Math.hypot(x.a.x + ux * t - p.x, x.a.y + uy * t - p.y) }];
  }).sort((a, b) => a.d - b.d)[0];
  return s && s.d < 0.3 ? s.id : undefined;
}
/** Tire la rangée de poteaux qui passe par `ou` jusqu'à `vers`, tout droit. Refuse plutôt que de s'arrêter en chemin. */
function tirerRangee(etat: EtatJeu, maisonId: string, ou: Vec, vers: Vec): ResultatDetaille {
  const m = maisonDe(etat, maisonId)!;
  const [p, q] = [versLocal(m, ou), versLocal(m, vers)];
  const long = distance(p, q);
  const id = rangeeA(m, p, { x: -(q.y - p.y) / long, y: (q.x - p.x) / long });
  const mur = m.murs?.find((x) => x.id === id);
  if (!mur) return echec(RAISONS_ETAGE.poteaux, [ou]);
  const [a, b] = [mur.a, mur.b].map((c) => m.coins!.find((x) => x.id === c)!) as unknown as [Vec, Vec];
  const l = distance(a, b);
  // `deplacerPan` compte du côté gauche du mur.
  const d = ((q.x - p.x) * (b.y - a.y) - (q.y - p.y) * (b.x - a.x)) / l;
  return deplacerPan(etat, maisonId, mur.id, d, { bloquer: false });
}

/** Un trait de sol peut-il donner un balcon ici ? Dehors, pas trop loin d'une maison qui a ce niveau. Le reste d'un trait s'en va. */
export const pourraitPorter = (etat: EtatJeu, n: number, p: Vec): boolean => n > 0 && n !== GRENIER && etat.maisons.some((h) => {
  if (!etageDe(h, n) || estCommence(h, n)) return false;
  const q = versLocal(h, p);
  return !surLeBas(h, n, q) && facades(planDuNiveau(h, appuiDe(h, n))!).some((f) => { const { s, d } = sur(f, q); return d > 0 && d < 8 && s > -0.3 && s < f.l + 0.3; });
});

/** Ce coin de poteaux porte-t-il un balcon ? On le tire alors avec ses deux rangées : le balcon reste droit. */
export const coinDeBalcon = (etat: EtatJeu, maisonId: string, coinId: string): boolean => {
  const m = maisonDe(etat, maisonId);
  const c = m?.coins?.find((x) => x.id === coinId);
  return !!m && !!c && rangeesDuCoin(m, coinId).length === 2 && !!m.etages?.some((e) => e.n > 0 && balconsDe(m, e.n).some((b) => b.pieces.some((p) => p.contour.some((q) => distance(q, c) < 0.05))));
};
const rangeesDuCoin = (m: PlanMaison, coinId: string): Mur[] => { const l = m.murs?.filter((x) => x.a === coinId || x.b === coinId) ?? []; return l.every((x) => x.genre === 'poteaux') ? l : []; };
/** Tire un coin de balcon jusqu'à ce point du monde : ses deux rangées bougent, chacune tout droit. `pas` : le balcon garde des mesures rondes (m). */
export function tirerCoinDroit(etat: EtatJeu, maisonId: string, coinId: string, vers: Vec, pas = 0): ResultatMur {
  const m = maisonDe(etat, maisonId);
  const c = m?.coins?.find((x) => x.id === coinId);
  const [r1, r2] = m ? rangeesDuCoin(m, coinId) : [];
  if (!m || !c || !r1 || !r2) return echec(RAISONS_ETAGE.poteaux);
  const bout = (r: Mur): Vec => { const q = m.coins!.find((x) => x.id === (r.a === coinId ? r.b : r.a))!; const l = distance(c, q); return { x: (q.x - c.x) / l, y: (q.y - c.y) / l }; };
  const [u1, u2] = [bout(r1), bout(r2)];
  const det = u1.x * u2.y - u1.y * u2.x;
  if (Math.abs(det) < 0.2) return deplacerCoin(etat, maisonId, coinId, vers);
  const but = versLocal(m, vers);
  const [dx, dy] = [but.x - c.x, but.y - c.y];
  const rond = (v: number): number => (pas ? Math.round(v / pas) * pas : v);
  const [k1, k2] = [rond((dx * u2.y - dy * u2.x) / det), rond((u1.x * dy - u1.y * dx) / det)];
  let r: ResultatMur = { ok: true, etat, maisonId } as ResultatMur;
  // La première rangée glisse le long de la seconde, puis l'inverse.
  for (const [mur, u, k] of [[r1, u2, k2], [r2, u1, k1]] as const) {
    if (!r.ok || Math.abs(k) < 1e-6) continue;
    const ici = maisonDe(r.etat, maisonId)!;
    const x = ici.murs!.find((y) => y.id === mur.id);
    const [a, b] = x ? [x.a, x.b].map((id) => ici.coins!.find((y) => y.id === id)!) : [];
    if (!a || !b) return echec(RAISONS_ETAGE.poteaux);
    const s = deplacerPan(r.etat, maisonId, mur.id, (k * (u.x * (b.y - a.y) - u.y * (b.x - a.x))) / distance(a, b));
    r = s;
  }
  return r;
}

/** Le même trait, avec ses poteaux ; ou pourquoi ils ne se plantent pas ; null : il n'en demande pas. */
function avecPoteaux(etat: EtatJeu, n: Niveau, vue: EtatJeu): { etat: EtatJeu; vue: EtatJeu; poser?: (e: EtatJeu) => EtatJeu } | { raison: string; zone?: Vec[] } | null {
  if (n <= 0 || n === GRENIER || !vue.dallages?.length) return null;
  const peints: Carreaux = new Map(vue.dallages.flatMap((d) => [...lireCarreaux([{ sol: d.sol, x: 0, y: 0, cases: d.cases }])]));
  const deja: Carreaux = new Map(etat.maisons.flatMap((h) => [...transposer(lireCarreaux(etageDe(h, n)?.dalles), h, MONDE)]));
  const neuves = [...peints].filter(([k, sol]) => deja.get(k) !== sol).map(([k, sol]) => { const c = caseDe(k); return { k, sol, p: centreCase(c.x, c.y) }; });
  if (!neuves.length) return null;
  const hauts = etat.maisons.filter((h) => etageDe(h, n));
  const tenues = new Set(neuves.filter(({ p }) => hauts.some((h) => { const q = versLocal(h, p); return porteUnPlancher(h, n, q) || !!lieuEn(planDuNiveau(h, n)!, q); })));
  const vides = neuves.filter((x) => !tenues.has(x));
  if (!vides.length) return null;
  const libres = vides.filter(({ p }) => !hauts.some((h) => surLeBas(h, n, versLocal(h, p))));
  const dehors = [...libres, ...tenues];
  const sol = [...libres.reduce((t, x) => t.set(x.sol, (t.get(x.sol) ?? 0) + 1), new Map<string, number>())].sort((a, b) => b[1] - a[1])[0]?.[0] ?? 'bois';
  let projet: (Projet & { touche: number }) | null = null;
  let commence = false;
  for (const h of hauts) {
    if (estCommence(h, n)) { commence = true; continue; }
    const r = redresser(h, planDuNiveau(h, appuiDe(h, n))!, dehors.filter((x) => libres.includes(x) || surPoteaux(h, n, versLocal(h, x.p))).map(({ p }) => versLocal(h, p)), sol);
    if (r && r.touche > (projet?.touche ?? 0)) projet = r;
  }
  const zone = [vides[0]!.p];
  // Ce qui dépasse d'un trait qui tient s'en va sans rien dire.
  if (!projet) return tenues.size ? null : { raison: !libres.length ? RAISONS_BALCON.toit : commence ? RAISONS_ETAGE.ferme : RAISONS_ETAGE.poteaux, zone };
  const h = projet.maison;
  const a = appuiDe(h, n) as Niveau;
  if (a > 0) {
    // Il ne pend pas au-dessus du vide : ses poteaux tiennent sur un plancher du premier.
    const bas = planDuNiveau(h, appuiDe(h, a))!;
    const cadre = coinsDe(projet.f, projet.c);
    const porte = bas.pieces.reduce((t, p) => t + Math.abs(aire(intersection(cadre, p.contour))), 0);
    const plancher = casesDans([cadre], planDuNiveau(h, a)!).every((k) => { const c = caseDe(k); const q = centreCase(c.x, c.y); return surLeBas(h, a, q) || surPoteaux(h, a, q); });
    if (porte < Math.abs(aire(cadre)) - 0.1 || !plancher) return tenues.size ? null : { raison: RAISONS_BALCON.sous, zone };
  }
  const r = planter(a ? vueOutils(etat, a) : etat, projet);
  if (r === 'rien') return null;
  if ('raison' in r) return r;
  let suite: EtatJeu = r.etat;
  if (a) { const s = rendreNiveau(etat, a, r.etat); if (!s.ok) return s; suite = s.etat; }
  const neuve = maisonDe(suite, h.id);
  if (!neuve || !etageDe(neuve, n)) return { raison: RAISONS_ETAGE.poteaux, zone };
  // Ce qui a été peint là se retrouve dans la forme droite ; le reste du trait s'en va.
  const oter = new Set(vides.map((x) => x.k));
  const garde = enDallages(etat, new Map([...peints].filter(([k]) => !oter.has(k))));
  const { dallages: _d, ...nue } = vue;
  const cadre = coinsDe(projet.f, r.c);
  return {
    etat: suite, vue: { ...nue, ...(garde.length && { dallages: garde }), compteur: Math.max(vue.compteur ?? 0, suite.compteur ?? 0) },
    poser: (e) => {
      const m = maisonDe(e, h.id)!;
      const ici = etageDe(m, n)!;
      const dalles: Carreaux = new Map(lireCarreaux(ici.dalles));
      for (const k of casesDans([cadre], planDuNiveau(m, n)!)) { const c = caseDe(k); if (!dalles.has(k) && surPoteaux(m, n, centreCase(c.x, c.y))) dalles.set(k, sol); }
      return { ...e, maisons: remplacerMaison(e, avecEtage(m, n, { ...ici, dalles: ecrireCarreaux(dalles) })) };
    },
  };
}

/** Le premier trait de sol d'un grenier commencé le planchéie tout entier : on n'y laisse pas de trou, et le toit le ferme de partout. */
function plancherDuGrenier(etat: EtatJeu, vue: EtatJeu): { etat: EtatJeu; vue: EtatJeu } {
  const l = etat.maisons.filter((h) => etageDe(h, GRENIER)?.commence);
  if (!l.length || !vue.dallages?.length) return { etat, vue };
  const peints = new Map(vue.dallages.flatMap((d) => [...lireCarreaux([{ sol: d.sol, x: 0, y: 0, cases: d.cases }])]));
  const ids = numeros(vue);
  const neufs = new Map<string, PlanMaison>();
  for (const h of l) {
    const sols = new Map<string, number>();
    for (const [k, sol] of transposer(peints, MONDE, h)) { const c = caseDe(k); if (porteUnPlancher(h, GRENIER, centreCase(c.x, c.y))) sols.set(sol, (sols.get(sol) ?? 0) + 1); }
    const sol = [...sols].sort((a, b) => b[1] - a[1])[0]?.[0];
    if (sol !== undefined) neufs.set(h.id, avecGrenier(h, sol, ids));
  }
  if (!neufs.size) return { etat, vue };
  const { dallages: _d, ...reste } = vue;
  return { etat: { ...etat, maisons: etat.maisons.map((h) => neufs.get(h.id) ?? h), compteur: ids.compteur }, vue: { ...reste, maisons: [...vue.maisons, ...[...neufs.values()].map((h) => planDuNiveau(h, GRENIER)!)], compteur: ids.compteur } };
}
/** Rend à la partie ce que les outils ont fait à ce niveau ; les escaliers suivent. */
export function rendreOutils(recu: EtatJeu, n: Niveau, vu: EtatJeu): ResultatDetaille {
  const p = n === GRENIER ? plancherDuGrenier(recu, vu) : avecPoteaux(recu, n, vu) ?? { etat: recu, vue: vu };
  if ('raison' in p) return echec(p.raison, p.zone);
  const { etat, vue } = p;
  const rendu = rendreNiveau(etat, n, vue, undefined, (x, y) => suivreBalcons(etat, x, y));
  const poser = 'poser' in p ? (p.poser as ((e: EtatJeu) => EtatJeu) | undefined) : undefined;
  const r: Resultat = rendu.ok && poser ? { ...rendu, etat: poser(rendu.etat) } : rendu;
  if (!r.ok) return r;
  // Un mur ne ferme pas l'étage en laissant l'escalier dehors : on ne pourrait plus y monter.
  for (const h of r.etat.maisons) {
    const avant = maisonDe(etat, h.id);
    if (!avant || avant === h) continue;
    for (const x of avant.liaisons ?? []) if (!x.dehors && niveauxDeLiaison(avant, x).includes(n) && arrive(avant, x, n) && !estCommence(h, n) && etageDe(h, n) && !arrive(h, x, n)) return echec(RAISONS_ETAGE.arrivee, empriseLiaison(x).map((p) => versMonde(h, p)));
  }
  const suite = r.etat.maisons.map((h, i) => (h === etat.maisons[i] ? h : accorderLiaisons(h)));
  return { ok: true, etat: suite.every((h, i) => h === r.etat.maisons[i]) ? r.etat : { ...r.etat, maisons: suite } };
}
