import type { EtatJeu, MeublePose } from '../jeu/contrat';
import { type PlanMaison, contoursMonde, poseMonde } from '../modele';
import { aire, centreDeGravite } from '../modele/geometrie';
import { MEUBLES } from '../donnees/meubles';
import { recetteExterieur, recetteMeuble } from '../economie';
import { graineTexte, hacher } from '../rendu/alea';
import type { Alerte } from './alertes';
import { batiMaisonDe, faitDe } from './bati';
import { finitionDe, planDe } from './chantiers';
import type { Contenu, MeubleRange, Stock } from './contrat';
import type { Ruine } from './demeures-etat';
import { MOBILIER } from './donnees/commerce';
import { RUINE, VIVRES_ABANDONNES } from './donnees/vieillir';
import { niveauxBatis } from './etages-maisons';
import { maisonOu } from './gens';
import { grilleDe, caseLibre } from './grille';
import type { Debris } from './incidents-etat';
import { type Monde, changer, entrees, estVide, noter, publier, remplacer, retirer } from './monde';
import { conteneursDe, estNourriture, poserASol } from './stocks';
import { type ResultatTache, commander } from './taches';
import type { Travail } from './travaux';
import { CLE_MAISON, ecrireIncidents, incidentsDe } from './vieillir';

/**
 * LES RUINES : une maison que personne n'a tenue finit par tomber, après quatre avertissements. Ses étages s'effondrent avec elle, son sous-sol tient.
 * Personne n'est blessé. Un quart des affaires du bas est perdu, la moitié de celles d'en haut, et rien de ce qui était au sous-sol ; le reste attend
 * sous les débris, aussi longtemps qu'on veut (sauf les vivres). On ramasse, on déblaie, ou on la laisse à la nature.
 */
export const ruinesDe = (sim: Pick<Monde['sim'], 'demeures'>): readonly Ruine[] => sim.demeures?.ruines ?? [];
export const debrisDe = (sim: Pick<Monde['sim'], 'demeures'>, id: string): Debris | undefined => sim.demeures?.incidents?.debris.find((d) => d.id === id);
const plus = (c: Contenu, r: string, q: number): Contenu => changer(c, r as never, q);
/** Ce qui est perdu de cette quantité : un nombre rond d'une chose que l'on compte, au plus près en faveur du joueur. */
const perdre = (q: number, part: number): number => (Number.isInteger(q) ? Math.floor(q * part + 1e-9) : q * part);
/** Un tiers de ce que la maison avait demandé, étages compris. Ce qu'on lui avait offert ne rend rien. */
function materiauxDe(m: Monde, h: PlanMaison): Contenu {
  let tout: Contenu = {};
  for (const n of [h, ...niveauxBatis(h).filter((x) => !/\^-/.test(x.id))]) {
    const b = batiMaisonDe(m.etat, n.id);
    for (const p of planDe(n).values()) {
      const debout = b ? Math.min(p.quantite, b.postes[p.cle] ?? 0) - Math.min(p.quantite, b.offerts?.[p.cle] ?? 0) : p.quantite;
      if (debout > 0) for (const [r, q] of entrees(p.materiaux)) tout = plus(tout, r, q * debout);
    }
  }
  return tout;
}
const tiers = (c: Contenu): Contenu => Object.fromEntries(entrees(c).flatMap(([r, q]) => { const n = Math.floor(q * RUINE.rend + 1e-6); return n > 0 ? [[r, n]] : []; }));

/** Une maison tombe. Rend faux si elle n'est plus là. */
export function tomber(m: Monde, h: PlanMaison): boolean {
  if (!m.etat.maisons.some((x) => x.id === h.id)) return false;
  const jour = Math.floor(m.jour);
  const centre = centreDeGravite(contoursMonde(h));
  const partDe = (n: number | undefined): number => ((n ?? 0) < 0 ? 0 : (n ?? 0) > 0 ? RUINE.perdu.haut : RUINE.perdu.bas);
  // ── Ses réserves : ce qui est dans ses meubles, et ce qui traîne par terre chez elle.
  let [reste, perdu]: [Contenu, Contenu] = [{}, {}];
  const conteneurs = conteneursDe(m.etat);
  const chezElle = (s: Stock): number | null => {
    const k = conteneurs.get(s.id);
    if (k) return k.maisonId === h.id ? (k.auNiveau ?? 0) : null;
    return s.genre === 'sol' && !s.baluchon && !s.charrette && s.etage === undefined && maisonOu(m, s)?.id === h.id ? (s.auNiveau ?? 0) : null;
  };
  for (const s of [...m.sim.stocks]) {
    const n = chezElle(s);
    if (n === null || estVide(s.contenu)) continue;
    for (const [r, q] of entrees(s.contenu)) {
      const p = perdre(q, partDe(n));
      if (p > 0) { perdu = plus(perdu, r, p); noter(m, 'perdu', r, p); }
      if (q - p > 1e-9) reste = plus(reste, r, q - p);
    }
    if (s.genre === 'sol') retirer(m.sim.stocks, s.id);
    else remplacer(m.sim.stocks, { ...s, contenu: {} });
  }
  // ── Ses meubles : ceux qui sont bâtis. Un foyer est bâti sur place : il part avec les murs.
  let materiaux = materiauxDe(m, h);
  const siens = m.etat.meubles.filter((f) => f.maisonId === h.id);
  const amis = siens.filter((f) => MOBILIER.vivants.includes(f.type));
  const faits = siens.filter((f) => !amis.includes(f) && faitDe(m.etat, f.id));
  const fixes = faits.filter((f) => MOBILIER.fixes.includes(MEUBLES[f.type]!.categorie));
  for (const f of fixes) if (!faitDe(m.etat, f.id)!.offert) try { for (const [r, q] of entrees(recetteMeuble(f.type).materiaux)) materiaux = plus(materiaux, r, q); } catch { /* sans recette, il ne rend rien */ }
  const rangs = (m.sim.ranges ?? []).filter((r) => r.maisonId === h.id);
  const meubles: MeubleRange[] = [];
  let brises = fixes.length + (h.etages ?? []).reduce((n, e) => n + (e.n > 0 ? (e.dehors?.length ?? 0) : 0), 0);
  const trier = (l: readonly { id: string; range: () => MeubleRange }[], part: number): void => {
    const casses = Math.floor(l.length * part + 1e-9);
    [...l].sort((a, b) => hacher(graineTexte(a.id), jour, 5503) - hacher(graineTexte(b.id), jour, 5503)).forEach((x, i) => (i < casses ? brises++ : meubles.push(x.range())));
  };
  const range = (f: MeublePose) => ({ id: f.id, range: () => enRange(m, f) });
  const mobiles = faits.filter((f) => !fixes.includes(f));
  trier([...mobiles.filter((f) => !f.auNiveau).map(range), ...rangs.map((r) => ({ id: r.id, range: () => ({ ...r, maisonId: '' }) }))], RUINE.perdu.bas);
  trier(mobiles.filter((f) => (f.auNiveau ?? 0) > 0).map(range), RUINE.perdu.haut);
  trier(mobiles.filter((f) => (f.auNiveau ?? 0) < 0).map(range), 0);
  for (const e of h.etages ?? []) if (e.n > 0) for (const x of e.dehors ?? []) try { for (const [r, q] of entrees(recetteExterieur(x.type).materiaux)) materiaux = plus(materiaux, r, q); } catch { /* sans recette */ }
  // ── Elle quitte le plan et le registre : rien n'est « démoli », rien n'est rendu deux fois.
  const partis = new Set(siens.filter((f) => !amis.includes(f)).map((f) => f.id));
  const g = grilleDe(m.etat);
  m.etat = {
    ...m.etat, maisons: m.etat.maisons.filter((x) => x.id !== h.id),
    meubles: m.etat.meubles.flatMap((f) => { if (partis.has(f.id)) return []; if (f.maisonId !== h.id) return [f]; const p = poseMonde(m.etat, f); const la = caseLibre(g, p, 12) ?? centre; const { auNiveau: _n, ...lui } = f; return [{ ...lui, maisonId: null, x: la.x, y: la.y, angle: p.angle }]; }),
  };
  const nom = (id: string): boolean => id === h.id || id.startsWith(`${h.id}^`) || id.startsWith(`${h.id}~`);
  if (m.sim.batis) m.sim.batis = m.sim.batis.filter((b) => !nom(b.id));
  if (m.sim.faits) m.sim.faits = m.sim.faits.filter((f) => !partis.has(f.id));
  if (rangs.length) m.sim.ranges = m.sim.ranges!.filter((r) => r.maisonId !== h.id);
  const enBas = (h.etages ?? []).filter((e) => e.n < 0);
  const { etages: _e, liaisons: _l, lucarnes: _u, ...nue } = h;
  const plan: PlanMaison = { ...nue, ...(enBas.length && { etages: enBas }) };
  const e = incidentsDe(m);
  const { [h.id]: _v, ...visites } = e.visites;
  m.sim.demeures = {
    ...m.sim.demeures!, soins: m.sim.demeures!.soins.filter((s) => s.id !== h.id), ruines: [...m.sim.demeures!.ruines, { id: h.id, plan, jour, ...(!estVide(reste) && { reste }) }],
  };
  ecrireIncidents(m, { visites, liste: e.liste.filter((x) => x.maisonId !== h.id), debris: [...e.debris, { id: h.id, meubles, materiaux: tiers(materiaux), perdu, brises, ...(h.etages?.some((x) => x.n > 0) && { hauts: true as const }) }] });
  m.sim.taches = m.sim.taches.filter((t) => t.objetId !== `toit:${h.id}`);
  publier(m);
  return true;
}
/** La maison d'une famille partie : ses murs, sans rien du joueur dedans. */
export function tomberLaissee(m: Monde, h: PlanMaison, meubles: number): void {
  let materiaux: Contenu = {};
  for (const n of [h, ...niveauxBatis(h)]) for (const p of planDe(n).values()) for (const [r, q] of entrees(p.materiaux)) materiaux = plus(materiaux, r, q * p.quantite);
  const { etages: _e, liaisons: _l, lucarnes: _u, proprietaire: _p, habitude: _h, ...plan } = h;
  m.sim.demeures = { ...m.sim.demeures!, soins: m.sim.demeures!.soins.filter((s) => s.id !== h.id), ruines: [...m.sim.demeures!.ruines, { id: h.id, plan, jour: Math.floor(m.jour) }] };
  ecrireIncidents(m, { debris: [...incidentsDe(m).debris, { id: h.id, meubles: [], materiaux: tiers(materiaux), perdu: {}, brises: meubles }] });
}
function enRange(m: Monde, f: MeublePose): MeubleRange {
  const fait = faitDe(m.etat, f.id)!;
  return {
    id: f.id, type: f.type, modele: f.modele, graine: f.graine, ...(f.teinte !== undefined && { teinte: f.teinte }), ...(f.l !== undefined && { l: f.l }), ...(f.h !== undefined && { h: f.h }), finition: finitionDe(m.etat, f), qualite: fait.qualite,
    ...(f.richesse !== undefined && { richesse: f.richesse }), ...(fait.offert && { offert: true as const }), maisonId: '', depuis: m.sim.pas,
  };
}

/** À minuit : les vivres se gâtent sous les débris, sans avertissement (décision du créateur). */
export function gaterSousLesRuines(m: Monde): void {
  const d = m.sim.demeures!;
  if (!d.ruines.some((r) => r.reste && entrees(r.reste).some(([x]) => estNourriture(x)))) return;
  const ruines = d.ruines.map((r): Ruine => {
    if (!r.reste) return r;
    let reste = r.reste;
    for (const [x, q] of entrees(r.reste)) if (estNourriture(x)) {
      const p = q <= VIVRES_ABANDONNES.miettes ? q : q * VIVRES_ABANDONNES.ruine;
      reste = changer(reste, x, -p);
      noter(m, 'perdu', x, p);
    }
    const { reste: _r, ...sans } = r;
    return estVide(reste) ? sans : { ...r, reste };
  });
  m.sim.demeures = { ...d, ruines };
}

// ───────────── Ramasser, déblayer, laisser ─────────────

const resteA = (r: Ruine, d: Debris | undefined): boolean => !!r.reste || !!d?.meubles.length;
const surface = (r: Ruine): number => r.plan.pieces.reduce((n, p) => n + Math.abs(aire(p.contour)), 0);
const heuresDe = (r: Ruine, quoi: 'ramasser' | 'deblayer'): number => (quoi === 'ramasser' ? RUINE.ramasser : Math.max(RUINE.deblayer.min, surface(r) * RUINE.deblayer.parMetre));
export function travailRuine(m: Monde, id: string): Travail | null {
  const [r, d] = [ruinesDe(m.sim).find((x) => x.id === id), debrisDe(m.sim, id)];
  if (!r || !d?.demande) return null;
  const c = centreDeGravite(contoursMonde(r.plan));
  const ou = caseLibre(grilleDe(m.etat), c, 8) ?? c;
  return { cle: `${CLE_MAISON}ruine/${id}`, genre: 'entretenir_maison', priorite: 2, x: ou.x, y: ou.y, portee: 1.6, regard: c, heures: heuresDe(r, d.demande), fait: d.fait ?? 0, ensemble: RUINE.ensemble };
}
const ecrireDebris = (m: Monde, id: string, faire: (d: Debris) => Debris | null): void => ecrireIncidents(m, { debris: incidentsDe(m).debris.flatMap((d) => (d.id === id ? faire(d) ?? [] : [d])) });
/** Ses affaires sortent des débris : les réserves à terre, les meubles sous le toit le plus proche, à ressortir quand on veut. */
function reprendre(m: Monde, r: Ruine, d: Debris, ou: { x: number; y: number }): void {
  for (const [x, q] of entrees(r.reste ?? {})) poserASol(m, x, q, ou.x, ou.y);
  if (d.meubles.length) {
    const la = [...m.etat.maisons].sort((a, b) => Math.hypot(a.x - ou.x, a.y - ou.y) - Math.hypot(b.x - ou.x, b.y - ou.y))[0]?.id ?? '';
    m.sim.ranges = [...(m.sim.ranges ?? []), ...d.meubles.map((x) => ({ ...x, maisonId: la, depuis: m.sim.pas }))];
  }
  m.sim.demeures = { ...m.sim.demeures!, ruines: m.sim.demeures!.ruines.map((x) => { if (x.id !== r.id) return x; const { reste: _r, ...sans } = x; return sans; }) };
}
export function ouvrerRuine(m: Monde, t: Travail, id: string, heures: number): boolean {
  const [r, d] = [ruinesDe(m.sim).find((x) => x.id === id), debrisDe(m.sim, id)];
  if (!r || !d?.demande) return true;
  const fait = t.fait + heures;
  if (fait < t.heures - 1e-9) { ecrireDebris(m, id, (x) => ({ ...x, fait })); return false; }
  reprendre(m, r, d, t);
  if (d.demande === 'ramasser') { ecrireDebris(m, id, ({ demande: _d, fait: _f, ...x }) => ({ ...x, meubles: [] })); return true; }
  for (const [x, q] of entrees(d.materiaux)) { noter(m, 'rendu', x, q); poserASol(m, x, q, t.x, t.y); }
  m.sim.demeures = { ...m.sim.demeures!, ruines: m.sim.demeures!.ruines.filter((x) => x.id !== id) };
  ecrireDebris(m, id, () => null);
  return true;
}
/** Ce que l'on fait d'une ruine. `null` : on arrête, rien de ce qui est fait n'est perdu. */
export const demanderRuine = (etat: EtatJeu, id: string, quoi: 'ramasser' | 'deblayer' | 'laisser' | null): ResultatTache =>
  commander(etat, (m) => {
    const [r, d] = [ruinesDe(m.sim).find((x) => x.id === id), debrisDe(m.sim, id)];
    if (!r || !d) return { raison: 'Il n’y a plus de ruine ici.' };
    if (quoi === 'ramasser' && !resteA(r, d)) return { raison: 'Il n’y a plus rien à ramasser.' };
    const { demande, fait, laissee: _l, ...x } = d;
    // Changer d'avis entre ramasser et déblayer recommence l'ouvrage ; s'arrêter le garde.
    ecrireDebris(m, id, () => ({ ...x, ...(quoi === 'laisser' ? { laissee: true as const } : quoi === null ? (fait ? { fait } : {}) : { demande: quoi, ...(fait && (!demande || demande === quoi) && { fait }) }) }));
    return undefined;
  });

/** Ce que l'écran et le dessin savent d'une ruine. */
export interface VueRuine {
  id: string;
  plan: PlanMaison;
  /** Jours depuis sa chute, et ce que la friche en montre : 0 rien, 1 deux ans, 2 cinq ans, 3 dix ans. */
  jours: number;
  friche: 0 | 1 | 2 | 3;
  /** Ce qu'on peut encore ramasser, et ce que le déblaiement rendra. */
  reste: Contenu;
  meubles: readonly string[];
  materiaux: Contenu;
  perdu: Contenu;
  brises: number;
  hauts: boolean;
  sousSol: boolean;
  laissee: boolean;
  demande?: 'ramasser' | 'deblayer';
  avancement: number;
  heures: { ramasser: number; deblayer: number };
  ou: { x: number; y: number };
}
export const vueRuine = (m: Pick<Monde, 'sim' | 'jour'>, r: Ruine): VueRuine => {
  const d = debrisDe(m.sim, r.id);
  const jours = Math.max(0, m.jour - r.jour);
  const friche = RUINE.friche.filter((j) => jours >= j).length as 0 | 1 | 2 | 3;
  return {
    id: r.id, plan: r.plan, jours, friche, reste: r.reste ?? {}, meubles: d?.meubles.map((x) => x.type) ?? [], materiaux: d?.materiaux ?? {}, perdu: d?.perdu ?? {}, brises: d?.brises ?? 0, hauts: !!d?.hauts, sousSol: !!r.plan.etages?.length, laissee: !!d?.laissee,
    ...(d?.demande && { demande: d.demande }), avancement: d?.demande ? Math.min(1, (d.fait ?? 0) / heuresDe(r, d.demande)) : 0, heures: { ramasser: heuresDe(r, 'ramasser'), deblayer: heuresDe(r, 'deblayer') }, ou: centreDeGravite(contoursMonde(r.plan)),
  };
};
/** Points d'estime par jour : une ruine au milieu du village fait mauvais effet. */
export const estimeDesRuines = (sim: Pick<Monde['sim'], 'demeures'>): number => Math.min(RUINE.comptees, ruinesDe(sim).length) * RUINE.estime || 0;
/** Une ruine barre la place : on ne bâtit pas par-dessus. */
function ruineDessous(m: Pick<Monde, 'sim'>, contours: readonly (readonly { x: number; y: number }[])[]): Ruine | undefined {
  const b = (l: readonly { x: number; y: number }[]) => ({ x0: Math.min(...l.map((p) => p.x)), y0: Math.min(...l.map((p) => p.y)), x1: Math.max(...l.map((p) => p.x)), y1: Math.max(...l.map((p) => p.y)) });
  return ruinesDe(m.sim).find((r) => contoursMonde(r.plan).some((c) => contours.some((x) => { const [p, q] = [b(c), b(x)]; return p.x0 < q.x1 - 0.3 && q.x0 < p.x1 - 0.3 && p.y0 < q.y1 - 0.3 && q.y0 < p.y1 - 0.3; })));
}
export function ruineSous(m: Monde, maisonId: string): string | null {
  const h = m.etat.maisons.find((x) => x.id === maisonId);
  return h && ruineDessous(m, contoursMonde(h)) ? 'Il y a une ruine à cet endroit : déblaie-la d’abord.' : null;
}
/** Tant qu'on ne l'a ni déblayée ni laissée, le jeu en parle. */
export const alertesRuines = (m: Monde): Alerte[] => ruinesDe(m.sim).flatMap((r): Alerte[] => {
  const d = debrisDe(m.sim, r.id);
  if (!d || d.laissee || d.demande) return [];
  const plein = resteA(r, d);
  const c = centreDeGravite(contoursMonde(r.plan));
  return [{ id: `ruine:${r.id}`, niveau: plein ? 'attention' : 'info', phrase: `Une maison est tombée en ruine. ${plein ? 'Touche-la : tes affaires sont sous les débris.' : 'Touche-la pour la déblayer ou la laisser.'}`, cause: plein ? 'ruine' : 'vide', ou: { x: c.x, y: c.y } }];
});
