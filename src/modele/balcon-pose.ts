import type { EtatJeu, Resultat } from '../jeu/contrat';
import type { Vec } from '../rendu/contrat';
import { suivreBalcons } from './balcon-suivi';
import { RAISONS_ETAGE, accorderLiaisons, arrive, avecGrenier, empriseLiaison, enDallages, moule, niveauxDeLiaison, piecesFermees, vueOutils } from './chantier-etages';
import { blocs, nettoyer, rangees, touche } from './contour';
import { maisonDe, numeros, remplacerMaison } from './etat';
import { GRENIER, appuiDe, avecEtage, enEtage, estCommence, etageDe, planDuNiveau, porteUnPlancher, rendreNiveau, surLeBas, surPoteaux, transporter } from './etages-maison';
import { casesDans, couvre, galeries } from './galeries';
import { contient, distance, projeter, versLocal, versMonde } from './geometrie';
import { hallesDe } from './halles';
import { conclure, prendre } from './murs';
import { type Niveau, type PlanMaison, type PlanMurs, contoursExterieurs, estEnMurs, segmentsMur } from './plan';
import { daplomb } from './pont';
import { type ResultatDetaille, echec } from './resultat';
import { type Carreaux, MONDE, caseDe, centreCase, ecrireCarreaux, lieuEn, lireCarreaux, transposer } from './sols-dedans';
import { refusDuSousSol } from './sous-sol-terrain';
import { zoneEnPieces, zoneRefusee } from './zone-soussol';

/**
 * Rendre à la partie ce que les outils ont fait à un étage (`rendreOutils`). Un sol peint hors des murs et contre la maison y devient un balcon :
 * il garde la forme peinte, à la case, sans ce qui est trop petit (`contour.ts`), et ses poteaux se plantent tout seuls au niveau du dessous, le long
 * de son bord, AVANT que `rendreNiveau` ne vérifie que rien n'est dans le vide. La gomme les refait de même. Un seul geste : Annuler reprend le sol et les poteaux.
 */
export const RAISONS_BALCON = {
  sous: 'Au deuxième étage, il faut d’abord un balcon ou des poteaux juste dessous.',
  petit: 'Un balcon fait au moins un mètre de large.',
  toit: 'Au-dessus d’une pièce, il faut des murs : trace-les d’abord.',
} as const;
/** Plus loin de la maison (m), un trait de sol ne peut plus en être le balcon. */
const LOIN = 8;

/** Ses murs du dehors au niveau qui porte, sans les galeries : ce contre quoi un balcon s'appuie. */
function mursDuDehors(bas: PlanMaison): (readonly [Vec, Vec])[] {
  const clos = moule(bas as PlanMurs, false);
  return clos ? contoursExterieurs(segmentsMur(clos)).flatMap((c) => c.map((a, i) => [a, c[(i + 1) % c.length]!] as const)) : [];
}
const dedansDe = (bas: PlanMaison) => { const l = piecesFermees(bas); const vus = new Map<number, boolean>(); return (k: number): boolean => { let r = vus.get(k); if (r === undefined) { const c = caseDe(k); const q = centreCase(c.x, c.y); vus.set(k, (r = l.some((p) => contient(p.contour, q, 0.02)))); } return r; }; };

const bordsVus = new WeakMap<PlanMaison, Map<number, readonly (readonly [Vec, Vec])[]>>();
/** Les mêmes, sous ce niveau d'une maison ; gardés en mémoire, on les lit à chaque case du trait. */
function bordsSous(h: PlanMaison, n: number): readonly (readonly [Vec, Vec])[] {
  let m = bordsVus.get(h);
  if (!m) bordsVus.set(h, (m = new Map()));
  let r = m.get(n);
  if (!r) m.set(n, (r = mursDuDehors(planDuNiveau(h, appuiDe(h, n))!)));
  return r;
}
/** Un trait de sol peut-il donner un balcon ici ? Dehors, pas trop loin d'une maison qui a ce niveau. Le reste d'un trait s'en va. */
export function pourraitPorter(etat: EtatJeu, n: number, p: Vec): boolean {
  if (n <= 0 || n === GRENIER) return false;
  let pres: PlanMaison | null = null;
  let d = LOIN;
  for (const h of etat.maisons) {
    if (!etageDe(h, n)) continue;
    const q = versLocal(h, p);
    if (surLeBas(h, n, q)) return false;
    for (const [a, b] of bordsSous(h, n)) { const e = projeter(q, a, b).d; if (e < d) [pres, d] = [h, e]; }
  }
  // Autour d'un étage que l'on commence, rien : ses murs d'abord.
  return !!pres && !estCommence(pres, n);
}

interface Projet { maison: PlanMaison; a: Niveau | 0; /** Toute la forme voulue, et son sol. */ sols: Carreaux; /** Les galeries qui s'y fondent. */ fondues: ReadonlySet<string> }

/** Plante d'un coup les poteaux d'une forme, dans l'état où le niveau qui porte est le bas. `etage` : l'étage, avec son plancher neuf. */
function planter(vue: EtatJeu, { maison, sols, fondues }: Projet, etage: PlanMaison['etages'] | undefined): ResultatDetaille {
  const ancien = maisonDe(vue, maison.id);
  if (!ancien) return echec(RAISONS_ETAGE.poteaux);
  const n = numeros(vue);
  const avant = prendre(vue, n, ancien);
  if ('ok' in avant) return avant;
  const halles = hallesDe(avant);
  // Les rangées des galeries que l'on refait ; celle qu'elles partagent avec une autre galerie reste.
  const siennes = avant.salles.filter((s) => fondues.has(s.id));
  const autres = new Set(avant.salles.filter((s) => halles.has(s.id) && !fondues.has(s.id)).flatMap((s) => s.murs));
  const otes = new Set(siennes.flatMap((s) => s.murs).filter((id) => !autres.has(id) && avant.murs.find((m) => m.id === id)?.genre === 'poteaux'));
  const coin = new Map(avant.coins.map((c) => [c.id, c]));
  const anciens = [...otes].map((id) => { const m = avant.murs.find((x) => x.id === id)!; return [coin.get(m.a)!, coin.get(m.b)!] as const; });
  const coins = [...avant.coins];
  const murs = avant.murs.filter((m) => !otes.has(m.id));
  for (const b of blocs(new Set(sols.keys()))) for (const l of rangees(b, dedansDe(ancien), mursDuDehors(ancien), anciens)) {
    const ids = l.map((p, i) => { if (i && i === l.length - 1 && distance(p, l[0]!) < 1e-6) return ''; const id = n.id('coin'); coins.push({ id, x: p.x, y: p.y }); return id; });
    for (let i = 1; i < l.length; i++) murs.push({ id: n.id('mur'), a: ids[i - 1]!, b: ids[i] || ids[0]!, materiau: 'bois', genre: 'poteaux' });
  }
  const servis = new Set(murs.flatMap((m) => [m.a, m.b]));
  const voulu: PlanMurs = { ...avant, ...(etage && { etages: etage }), coins: coins.filter((c) => servis.has(c.id)), murs };
  const r = conclure({ etat: vue, n, anciens: [ancien], avant, voulu });
  // Un arbre, un rocher, une autre maison au milieu : ce serait une cour, et rien n'y porterait de plancher. Sans l'étage, le modèle dit lequel.
  const { etages: _e, liaisons: _l, lucarnes: _u, ...nu } = voulu;
  const lu = r.ok ? r : conclure({ etat: vue, n, anciens: [ancien], avant, voulu: nu });
  const quoi = lu.ok && / au milieu : c’est une cour/.test(lu.avis ?? '') ? lu.avis!.split(' au milieu')[0] : null;
  if (quoi && lu.ok) return echec(`${quoi} ici : un balcon n’y tient pas.`, lu.zone);
  if (!r.ok) return r;
  // Une galerie que l'on ôte n'est pas une pièce rouverte : rien n'attend à sa place.
  const neuve = maisonDe(r.etat, maison.id);
  if (!neuve?.souvenirs?.some((s) => fondues.has(s.id))) return r;
  const { souvenirs, ...nue } = neuve;
  const reste = souvenirs!.filter((s) => !fondues.has(s.id));
  return { ...r, etat: { ...r.etat, maisons: remplacerMaison(r.etat, { ...nue, ...(reste.length && { souvenirs: reste }) }) } };
}

const peintsDe = (vue: EtatJeu): Carreaux => new Map((vue.dallages ?? []).flatMap((d) => [...lireCarreaux([{ sol: d.sol, x: 0, y: 0, cases: d.cases }])]));
const plusDe = (l: Iterable<string>): string | undefined => { const m = new Map<string, number>(); for (const s of l) m.set(s, (m.get(s) ?? 0) + 1); return [...m].sort((a, b) => b[1] - a[1])[0]?.[0]; };

/** Le même trait, ou le même coup de gomme, avec les poteaux qu'il faut ; ou pourquoi ils ne se plantent pas ; null : il n'en demande pas. */
function avecPoteaux(etat: EtatJeu, n: Niveau, vue: EtatJeu): { etat: EtatJeu; vue: EtatJeu; poser: (e: EtatJeu) => EtatJeu } | { raison: string; zone?: Vec[] } | null {
  if (n <= 0 || n === GRENIER) return null;
  const peints = peintsDe(vue);
  const hauts = etat.maisons.filter((h) => etageDe(h, n));
  const deja: Carreaux = new Map(hauts.flatMap((h) => { const p = planDuNiveau(h, n)!; return [...transposer(new Map([...lireCarreaux(etageDe(h, n)!.dalles)].filter(([k]) => { const c = caseDe(k); return !lieuEn(p, centreCase(c.x, c.y)); })), h, MONDE)]; }));
  const point = (k: number): Vec => { const c = caseDe(k); return centreCase(c.x, c.y); };
  const neuves = [...peints].filter(([k, sol]) => deja.get(k) !== sol);
  const gommees = [...deja.keys()].filter((k) => !peints.has(k));
  if (!neuves.length && !gommees.length) return null;
  const chez = (h: PlanMaison, k: number): boolean => { const q = versLocal(h, point(k)); return porteUnPlancher(h, n, q) || !!lieuEn(planDuNiveau(h, n)!, q); };
  const vides = neuves.filter(([k]) => !hauts.some((h) => chez(h, k)));
  // Tant qu'un étage est commencé, rien ne se peint hors de ses murs : ni pour lui, ni, au passage, pour la maison d'à côté.
  const ouverts = hauts.filter((h) => estCommence(h, n));
  const dansUnOuvert = ouverts.some((h) => neuves.some(([k]) => porteUnPlancher(h, n, versLocal(h, point(k)))));
  const libres = dansUnOuvert ? [] : vides.filter(([k]) => !hauts.some((h) => surLeBas(h, n, versLocal(h, point(k)))) && (!ouverts.length || pourraitPorter(etat, n, point(k))));
  if (!vides.length && !gommees.length) return null;
  const zone = vides.length ? [point(vides[0]![0])] : undefined;
  let projet: (Projet & { bouge: number; contre: number; loin: number }) | null = null;
  let [commence, petit] = [false, false];
  for (const h of hauts) {
    if (estCommence(h, n)) { commence = true; continue; }
    const a = appuiDe(h, n) as Niveau | 0;
    const [bas, haut] = [planDuNiveau(h, a)!, planDuNiveau(h, n)!];
    const maison = dedansDe(bas);
    const la: Carreaux = new Map([...lireCarreaux(etageDe(h, n)!.dalles)].filter(([k]) => !lieuEn(haut, point(k))));
    const ici = transposer(peints, MONDE, h);
    const ajoutees = [...transposer(new Map(libres), MONDE, h)].filter(([k]) => !maison(k) && bordsSous(h, n).some(([p, q]) => projeter(point(k), p, q).d < LOIN));
    const parties = new Set([...transposer(new Map(gommees.map((k) => [k, deja.get(k)!])), MONDE, h).keys()].filter((k) => la.has(k)));
    if (!ajoutees.length && !parties.size) continue;
    const G = galeries(bas);
    const cases = new Map([...G].map(([id, f]) => [id, casesDans(f, haut)]));
    // Un coup de gomme ne refait que les galeries que le balcon couvrait tout entières : des poteaux plantés d'abord restent.
    const pleines = new Set([...G].filter(([id, f]) => couvre(f, haut, la) && cases.get(id)!.some((k) => parties.has(k))).map(([id]) => id));
    if (!ajoutees.length && !pleines.size) continue;
    const fixes = new Set([...cases].filter(([id]) => !pleines.has(id)).flatMap(([, l]) => l));
    const restes = new Set([...pleines].flatMap((id) => cases.get(id)!.filter((k) => !parties.has(k))));
    const forme = nettoyer(new Set([...ajoutees.map(([k]) => k), ...restes]), fixes, maison);
    // Chaque bloc touche la maison, et s'il y en a plusieurs d'un même trait, seul le plus grand reste.
    const neuf = (k: number): boolean => !fixes.has(k) && !restes.has(k);
    const tous = blocs(forme).filter((b) => touche(b, maison));
    const avecNeuf = tous.filter((b) => [...b].some(neuf));
    petit ||= ajoutees.length > 0 && !avecNeuf.length;
    const gardes = tous.filter((b) => b === avecNeuf[0] || ![...b].some(neuf) || [...b].some((k) => fixes.has(k) || restes.has(k)));
    const S = new Set(gardes.flatMap((b) => [...b]));
    const bouge = [...S].filter(neuf).length + parties.size;
    // Entre deux maisons, il est à celle contre laquelle on l'a peint, ou à son balcon que l'on prolonge ; sinon à la plus proche.
    const contre = ajoutees.filter(([k]) => touche(new Set([k]), (v) => maison(v) || la.has(v))).length;
    const loin = Math.min(Infinity, ...ajoutees.map(([k]) => Math.min(...bordsSous(h, n).map(([p, q]) => projeter(point(k), p, q).d))));
    if (!bouge || (projet && (contre - projet.contre || projet.loin - loin || bouge - projet.bouge) <= 0)) continue;
    if (!parties.size && !avecNeuf.length) continue;
    const sien = plusDe(ajoutees.map(([, s]) => s)) ?? plusDe(la.values()) ?? 'bois';
    const peinte = new Map(ajoutees);
    const sols: Carreaux = new Map();
    for (const k of S) sols.set(k, ici.get(k) ?? peinte.get(k) ?? la.get(k) ?? (fixes.has(k) ? '' : sien));
    // Ne se refont que les galeries que le neuf touche, ou que la gomme a entamées.
    const touchees = new Set([...G.keys()].filter((id) => pleines.has(id) || gardes.some((b) => [...b].some(neuf) && cases.get(id)!.some((k) => b.has(k)))));
    const voisins = gardes.filter((b) => [...b].some((k) => neuf(k) || restes.has(k)));
    projet = { maison: h, a, sols: new Map([...sols].filter(([k]) => voisins.some((b) => b.has(k)))), fondues: touchees, bouge, contre, loin };
  }
  // Ce qui dépasse d'un trait qui tient s'en va sans rien dire.
  if (!projet) return !vides.length || vides.length < neuves.length ? null : { raison: commence ? RAISONS_ETAGE.ferme : !libres.length ? RAISONS_BALCON.toit : petit && libres.length < 4 ? RAISONS_BALCON.petit : RAISONS_ETAGE.poteaux, ...(zone && { zone }) };
  const { maison: h, a, sols, fondues } = projet;
  const haut = planDuNiveau(h, n)!;
  // Il ne pend pas au-dessus du vide : au deuxième, ses poteaux tiennent sur un plancher du premier.
  if (a > 0 && ![...sols.keys()].every((k) => surLeBas(h, a, point(k)) || surPoteaux(h, a, point(k)))) return vides.length < neuves.length ? null : { raison: RAISONS_BALCON.sous, ...(zone && { zone }) };
  const fini: Carreaux = new Map(lireCarreaux(etageDe(h, n)!.dalles));
  const refaites = new Set([...galeries(planDuNiveau(h, a)!)].filter(([id]) => fondues.has(id)).flatMap(([, f]) => casesDans(f, haut)));
  for (const k of refaites) if (!sols.has(k)) fini.delete(k);
  for (const [k, sol] of sols) if (sol) fini.set(k, sol);
  // Les poteaux d'abord, sous un étage sans son balcon ; puis le plancher, là où ils portent.
  const avecDalles = (m: PlanMaison, c: Carreaux): PlanMaison => { const d = ecrireCarreaux(c); const { dalles: _d, ...nu } = etageDe(m, n)!; return avecEtage(m, n, { ...nu, ...(d.length && { dalles: d }) }); };
  const nue = avecDalles(h, new Map([...fini].filter(([k]) => !!lieuEn(haut, point(k)))));
  const plus = plusDe(sols.values());
  const garnir = (m: PlanMaison): PlanMaison => {
    const plan = planDuNiveau(m, n)!;
    const c: Carreaux = new Map([...lireCarreaux(etageDe(m, n)!.dalles)].filter(([k]) => !!lieuEn(plan, point(k))));
    for (const [k, sol] of fini) if (!lieuEn(plan, point(k)) && surPoteaux(m, n, point(k))) c.set(k, sol);
    // Au bord d'un biais, une case dont le milieu vient d'entrer.
    for (const f of galeries(planDuNiveau(m, a)!).values()) { const l = casesDans(f, plan); if (l.some((k) => sols.get(k))) for (const k of l) if (!c.has(k) && sols.get(k) !== '') c.set(k, plus || 'bois'); }
    return avecDalles(m, c);
  };
  const r = planter(a ? vueOutils(etat, a) : etat, projet, a ? undefined : nue.etages);
  if (!r.ok) return r;
  let apres = r.etat;
  if (a) { const s = rendreNiveau(etat, a, r.etat, undefined, (_x, y) => (y.id === h.id ? avecEtage(y, n, etageDe(nue, n)!) : y)); if (!s.ok) return s; apres = s.etat; }
  const plantee = maisonDe(apres, h.id);
  if (!plantee || !etageDe(plantee, n)) return { raison: RAISONS_ETAGE.poteaux, ...(zone && { zone }) };
  // Ce que voient les outils : la forme nettoyée, à la place du trait.
  const monde = new Map([...peints].filter(([k]) => hauts.some((x) => x.id !== h.id && chez(x, k)) || (!vides.some(([v]) => v === k) && !!lieuEn(haut, versLocal(h, point(k))))));
  const neuve = garnir(plantee);
  apres = { ...apres, maisons: remplacerMaison(apres, neuve) };
  for (const [k, sol] of transposer(new Map([...lireCarreaux(etageDe(neuve, n)!.dalles)].filter(([k]) => !lieuEn(haut, point(k)))), h, MONDE)) monde.set(k, sol);
  const garde = enDallages(etat, monde);
  const { dallages: _v, ...sansSol } = vue;
  const poser = (x: EtatJeu): EtatJeu => ({ ...x, maisons: remplacerMaison(x, garnir(maisonDe(x, h.id)!)) });
  return { etat: apres, vue: { ...sansSol, ...(garde.length && { dallages: garde }), compteur: Math.max(vue.compteur ?? 0, apres.compteur ?? 0) }, poser };
}

/** Les murs déjà tracés dans un grenier commencé y deviennent ses cloisons ; ce qui dépasse du toit, ou barrerait l'escalier, s'en va. */
function avecCloisons(h: PlanMaison, libres: readonly PlanMaison[], ids: ReturnType<typeof numeros>): PlanMaison {
  const p = planDuNiveau(h, GRENIER) as PlanMurs;
  const dedans = (c: Vec): boolean => p.pieces.some((q) => contient(q.contour, c, 0.05));
  const l = libres.filter(estEnMurs).map((m) => transporter(m, h));
  const bout = new Map(l.flatMap((m) => m.coins.map((c) => [c.id, c])));
  const murs = l.flatMap((m) => m.murs).filter((m) => { const [a, b] = [bout.get(m.a)!, bout.get(m.b)!]; return [0, 0.25, 0.5, 0.75, 1].every((t) => dedans({ x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t })); });
  if (!murs.length) return h;
  const pris = new Set(murs.flatMap((m) => [m.a, m.b]));
  const gardes = new Set(murs.map((m) => m.id));
  const plan = daplomb({ ...p, coins: [...p.coins, ...[...bout.values()].filter((c) => pris.has(c.id))], murs: [...p.murs, ...murs], ouvertures: [...p.ouvertures, ...l.flatMap((m) => m.ouvertures).filter((o) => gardes.has(o.murId!))] }, (genre) => ids.id(genre === 'salle' ? 'piece' : genre));
  const suite = avecEtage(h, GRENIER, enEtage(GRENIER, plan));
  return (h.liaisons ?? []).every((x) => !niveauxDeLiaison(h, x).includes(GRENIER) || arrive(suite, x, GRENIER)) ? suite : h;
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
    if (sol !== undefined) neufs.set(h.id, avecCloisons(avecGrenier(h, sol, ids), vue.enceintes?.filter((x) => x.id === h.id) ?? [], ids));
  }
  if (!neufs.size) return { etat, vue };
  const { dallages: _d, enceintes, ...sans } = vue;
  const ailleurs = enceintes?.filter((x) => !neufs.has(x.id));
  const reste = { ...sans, ...(ailleurs?.length && { enceintes: ailleurs }) };
  return { etat: { ...etat, maisons: etat.maisons.map((h) => neufs.get(h.id) ?? h), compteur: ids.compteur }, vue: { ...reste, maisons: [...vue.maisons, ...[...neufs.values()].map((h) => planDuNiveau(h, GRENIER)!)], compteur: ids.compteur } };
}
/** Une zone qui ne touche pas encore l'escalier par où l'on descend reste commencée : on la peint dans l'ordre que l'on veut. */
function zoneAFinir(avant: EtatJeu, apres: EtatJeu, n: Niveau): EtatJeu {
  let change = false;
  const maisons = apres.maisons.map((h) => {
    const vieux = maisonDe(avant, h.id);
    const e = etageDe(h, n);
    if (!vieux || h === vieux || !e?.pieces.length || e.commence || !etageDe(vieux, n)?.commence) return h;
    const mene = (vieux.liaisons ?? []).filter((x) => niveauxDeLiaison(vieux, x).includes(n));
    if (!mene.length || mene.some((x) => arrive(h, x, n))) return h;
    change = true;
    return avecEtage(h, n, { ...e, commence: 'soussol' });
  });
  return change ? { ...apres, maisons } : apres;
}
/** Rend à la partie ce que les outils ont fait à ce niveau ; les escaliers suivent. */
export function rendreOutils(recu: EtatJeu, n: Niveau, vu: EtatJeu): ResultatDetaille {
  const p = n === GRENIER ? plancherDuGrenier(recu, vu) : avecPoteaux(recu, n, vu) ?? { etat: recu, vue: vu };
  if ('raison' in p) return echec(p.raison, p.zone);
  const { etat } = p;
  const zone = zoneEnPieces(etat, n, p.vue);
  if ('raison' in zone) return zoneRefusee(zone);
  const { vue } = zone;
  const rendu = rendreNiveau(etat, n, vue, undefined, (x, y) => suivreBalcons(etat, x, y));
  const poser = 'poser' in p ? (p.poser as ((e: EtatJeu) => EtatJeu) | undefined) : undefined;
  const fini: Resultat = rendu.ok && poser ? { ...rendu, etat: poser(rendu.etat) } : rendu;
  if (!fini.ok) return fini;
  const r = n < 0 ? { ...fini, etat: zoneAFinir(etat, fini.etat, n) } : fini;
  const refus = refusDuSousSol(etat, r.etat, n);
  if (refus) return echec(refus.raison, refus.zone);
  // Un mur ne ferme pas l'étage en laissant l'escalier dehors : on ne pourrait plus y monter.
  for (const h of r.etat.maisons) {
    const avant = maisonDe(etat, h.id);
    if (!avant || avant === h) continue;
    for (const x of avant.liaisons ?? []) if (!x.dehors && niveauxDeLiaison(avant, x).includes(n) && arrive(avant, x, n) && !estCommence(h, n) && etageDe(h, n) && !arrive(h, x, n)) return echec(RAISONS_ETAGE.arrivee, empriseLiaison(x).map((p) => versMonde(h, p)));
  }
  const suite = r.etat.maisons.map((h, i) => (h === etat.maisons[i] ? h : accorderLiaisons(h)));
  return { ok: true, etat: suite.every((h, i) => h === r.etat.maisons[i]) ? r.etat : { ...r.etat, maisons: suite } };
}
