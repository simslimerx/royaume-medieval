import type { EtatJeu, MeublePose } from '../contrat';
import { accorderLiaisons, balconsDe, niveauxDeLiaison } from '../../modele/chantier-etages';
import { GRENIER, appuiDe, avecEtage, enEtage, estCommence, etageDe, surBalcon, niveauDuMeuble, niveauxDe, niveauxFaits, planDuNiveau } from '../../modele/etages-maison';
import { sansToitDeGalerie } from '../../modele/balcon-suivi';
import { boiteMaison } from '../../modele/etat';
import { type Liaison, type Niveau, type PlanMaison, estEnMurs } from '../../modele/plan';
import type { Boite } from '../../rendu/formes';
import type { ObjetScene, Vec } from '../../rendu/contrat';
import { versLocal } from '../../modele/geometrie';
import { enHauteur } from '../../rendu/maison/en-hauteur';
import { MARGE_ETAGES, type MorceauEtage, aCeMorceau, creerMorceauEtage } from '../../rendu/maison/etages';
import { creerMaisonEnChantier } from '../../rendu/chantiers';
import type { DessinChantier } from './sujets';
import { estFait, etapeMaison, niveauPret } from '../../simulation';
import { batiMaisonDe } from '../../simulation/bati';
import { modeleBalustrade } from '../../modele/balustrade';
import { balustradeDebout, liaisonDebout, lireNom, niveauxBatis, nomDuNiveauBati, origineDe, posesDesBalcons, voleeFaite } from '../../simulation/etages-maisons';
import { venantDe } from '../../simulation/monde';
import { etaisDe, sousSolVu } from './sous-sols';
import { type TrouVu, creerAutour, creerTrou } from '../../rendu/maison/sous-sol';

/**
 * Regarder le pays à un niveau : chaque maison qui a ce niveau y montre ses murs et ses meubles de là-haut, et le reste du moteur n'en sait rien. Une
 * maison plus basse montre son toit. Aucune maison à étages dans le pays : l'état reçu, tel quel, et pas une pose de plus.
 */
export interface NiveauVu { readonly n: number; /** Dans Construire : tel qu'on le veut, même pas encore bâti. */ readonly voulu?: true }

/** La maison entière de chaque plan montré à un niveau. */
const entiers = new WeakMap<PlanMaison, { plan: PlanMaison; n: number }>();
const entier = (plan: PlanMaison): { plan: PlanMaison; n: number } => entiers.get(plan) ?? { plan: bas.get(plan) ?? plan, n: 0 };
/** Le bas de chaque maison dont un balcon couvre la galerie, sans le petit toit qu'elle avait : le plancher va jusqu'au bord. */
const bas = new WeakMap<PlanMaison, PlanMaison>();
const nusVus = new WeakMap<PlanMaison, { de: PlanMaison; r: PlanMaison }>();
function leBas(etat: EtatJeu, h: PlanMaison, voulu: boolean): PlanMaison {
  if (!h.etages?.some((e) => e.dalles)) return h;
  const de = voulu ? h : cequiEstDebout(etat, h).debout;
  const vu = nusVus.get(h);
  if (vu?.de === de) return vu.r;
  const ici = sansToitDeGalerie(de, 0);
  const couvert = ici.pieces.length < de.pieces.length;
  const r = couvert ? { ...h, salles: h.salles!.map((s) => ici.salles!.find((x) => x.id === s.id) ?? s), pieces: h.pieces.filter((p) => ici.pieces.some((q) => q.id === p.id)) } : h;
  nusVus.set(h, { de, r });
  if (r !== h) bas.set(r, h);
  return r;
}
let vue: { cle: readonly unknown[]; maisons: readonly PlanMaison[]; meubles: EtatJeu['meubles']; exterieurs: EtatJeu['exterieurs']; ouverts: readonly string[] } | null = null;
const nus = new WeakMap<MeublePose, MeublePose>();
const sansNiveau = (m: MeublePose): MeublePose => { let r = nus.get(m); if (!r) { const { auNiveau: _n, ...bas } = m; nus.set(m, (r = bas)); } return r; };
const plans = new WeakMap<PlanMaison, { debout: unknown; r: PlanMaison }>();
function auNiveau(h: PlanMaison, n: number, debout: PlanMaison | undefined): PlanMaison {
  const p = planDuNiveau(h, n)!;
  const vu = plans.get(p);
  if (vu && vu.debout === debout) return vu.r;
  const r = enHauteur({ ...(debout ?? p), id: h.id });
  plans.set(p, { debout, r });
  entiers.set(r, { plan: h, n });
  return r;
}
const commences = new WeakMap<PlanMaison, PlanMaison>();
/** Un étage que l'on commence : ce qu'il y a dessous, que `rendu/maison/etages.ts` montre en pâle sous ce que l'on y trace. */
function commenceSur(h: PlanMaison, n: number): PlanMaison {
  let r = commences.get(h);
  if (!r || entiers.get(r)?.n !== n) {
    const a = appuiDe(h, n);
    const p = { ...planDuNiveau(h, a)!, id: h.id };
    commences.set(h, (r = n < 0 ? { ...p, ouvertures: [] } : a ? enHauteur(p) : p));
    entiers.set(r, { plan: h, n });
  }
  return r;
}
const creuses = new WeakMap<PlanMaison, PlanMaison>();
const sansRien = new WeakSet<PlanMaison>();
/** Un sous-sol où rien ne tient encore debout : il n'a que son trou (`piecesDesEtages`). */
function creuseSous(h: PlanMaison, n: number): PlanMaison {
  const p = planDuNiveau(h, n)!;
  let r = creuses.get(p);
  if (!r) { creuses.set(p, (r = { ...p, id: h.id, ouvertures: [] })); entiers.set(r, { plan: h, n }); sansRien.add(r); }
  return r;
}
/** Ce plan n'est-il encore qu'un trou ? Ni murs, ni portes à peindre. */
export const nestQuUnTrou = (p: PlanMaison): boolean => sansRien.has(p);
/** Dans Construire, à l'étage : chaque maison telle qu'on la veut, et non telle qu'elle tient pendant que l'on change son bas. */
let voulues: EtatJeu['maisons'] | null = null;
function calculer(etat: EtatJeu, v: NiveauVu): NonNullable<typeof vue> {
  const cle = [etat.maisons, etat.meubles, etat.exterieurs, etat.simulation?.batis, etat.simulation?.faits, v.n, v.voulu, v.voulu && v.n ? voulues : null];
  if (vue && vue.cle.every((x, i) => x === cle[i])) return vue;
  const montres = new Set<string>();
  // Sous la terre, on ne voit rien du pays : que les sous-sols, et l'on y est dans le noir.
  const dessous = (v.n ?? 0) < 0;
  const maisons = etat.maisons.flatMap((h0): PlanMaison[] => { const r = montrerUne(h0); return dessous && !montres.has(h0.id) ? [] : [r]; });
  function montrerUne(h0: PlanMaison): PlanMaison {
    const h = (v.voulu && v.n && voulues?.find((x) => x.id === h0.id)) || h0;
    if (!v.voulu && dessous && !niveauPret(etat, h, v.n) && sousSolVu(etat, h, v.n)) { montres.add(h.id); return creuseSous(h, v.n); }
    if (!v.n || !etageDe(h, v.n) || (!v.voulu && !niveauPret(etat, h, v.n))) return leBas(etat, h0, !!v.voulu);
    montres.add(h.id);
    if (estCommence(h, v.n)) return commenceSur(h, v.n);
    return auNiveau(h, v.n, v.voulu ? undefined : batiMaisonDe(etat, nomDuNiveauBati(h.id, v.n))?.debout);
  }
  const meubles = etat.meubles.flatMap((m) => {
    const n = niveauDuMeuble(m);
    return m.maisonId !== null && montres.has(m.maisonId) ? (n === v.n ? [sansNiveau(m)] : []) : n ? [] : [m];
  });
  // Là-haut : ce qui est sur les balcons, et non ce qui est dessous.
  const balcons = v.n ? posesDesBalcons(etat.maisons).filter((x) => x.auNiveau === v.n && montres.has(maisonDuBalcon(etat.maisons, v.n, x) ?? '') && (v.voulu || estFait(etat, x.id))) : [];
  const dessus = montres.size ? etat.exterieurs.filter((x) => !maisonDuBalcon(etat.maisons, v.n, x)) : etat.exterieurs;
  const exterieurs = dessous ? [] : balcons.length || dessus.length !== etat.exterieurs.length ? [...dessus, ...balcons] : etat.exterieurs;
  return (vue = { cle, exterieurs, maisons: montres.size || maisons.some((h, i) => h !== etat.maisons[i]) ? maisons : etat.maisons, meubles: meubles.length === etat.meubles.length && !montres.size ? etat.meubles : meubles, ouverts: [...montres] });
}
/** La maison dont un balcon de ce niveau est sous ce point du monde. */
const maisonDuBalcon = (maisons: readonly PlanMaison[], n: number, p: Vec): string | undefined => maisons.find((h) => h.etages && surBalcon(h, n, versLocal(h, p)))?.id;
const derniers = new WeakMap<EtatJeu, { v: unknown; r: EtatJeu }>();
/** L'état à peindre à ce niveau ; lui-même s'il n'y a rien à y changer. */
export function montrer(etat: EtatJeu, v: NiveauVu | undefined, voulu: EtatJeu = etat): EtatJeu {
  voulues = voulu.maisons;
  if (!etat.maisons.some((h) => h.etages) && !(v?.voulu && v.n && voulues.some((h) => h.etages))) return etat;
  const c = calculer(etat, v ?? { n: 0 });
  if (c.maisons === etat.maisons && c.meubles === etat.meubles && c.exterieurs === etat.exterieurs) return etat;
  const d = derniers.get(etat);
  if (d?.v === c) return d.r;
  const { enceintes, ponts, dallages, ...sansRien_ } = etat;
  const pays = (v?.n ?? 0) < 0 ? { ...sansRien_, traces: [] } : etat;
  const r = venantDe({ ...pays, maisons: c.maisons as EtatJeu['maisons'], meubles: c.meubles, exterieurs: c.exterieurs } as EtatJeu, etat);
  derniers.set(etat, { v: c, r });
  return r;
}
/** Les maisons dont on voit l'intérieur : en haut, toutes celles qui ont ce niveau, et elles seules. */
export const ouvertsAuNiveau = (etat: EtatJeu, v: NiveauVu | undefined, ouverts: readonly string[]): readonly string[] => (v?.n && (etat.maisons.some((h) => h.etages) || voulues?.some((h) => h.etages)) ? calculer(etat, v).ouverts : ouverts);
/** Quelqu'un que l'on ne voit pas d'ici : il est à un autre niveau de la maison que l'on regarde. */
export const aUnAutreNiveau = (vu: EtatJeu, g: { auNiveau?: number; maisonId?: string; x: number; y: number }, v: NiveauVu | undefined): boolean => {
  const n = g.auNiveau ?? 0;
  if (!v?.n) return n !== 0;
  if (n === v.n) return false;
  if (v.n < 0) return true;
  return n !== 0 || (g.maisonId !== undefined && vu.maisons.some((h) => h.id === g.maisonId && entiers.has(h))) || vu.maisons.some((h) => entiers.has(h) && surBalcon(entier(h).plan, v.n, versLocal(h, g)));
};

// ───────────── Ce qui est bâti, et ce qui ne l'est pas encore ─────────────

const batis = new WeakMap<PlanMaison, { batis: unknown; faits: unknown; r: { debout: PlanMaison; attendues: readonly Liaison[] } }>();
/** La maison sans les niveaux ni les escaliers qui restent à faire ; et ces escaliers. */
function cequiEstDebout(etat: EtatJeu, h: PlanMaison): { debout: PlanMaison; attendues: readonly Liaison[] } {
  const b = etat.simulation?.batis;
  const vu = batis.get(h);
  const faits = h.etages?.some((e) => e.dehors) ? etat.simulation?.faits : null;
  if (vu && vu.batis === b && vu.faits === faits) return vu.r;
  let debout = h;
  for (const n of niveauxDe(h)) {
    if (!n) continue;
    if (!niveauPret(etat, h, n)) { debout = avecEtage(debout, n as Niveau, null); continue; }
    // Un étage que l'on change : ce qui tient encore, jusqu'à la fin des travaux.
    const ancien = batiMaisonDe(etat, nomDuNiveauBati(h.id, n))?.debout;
    if (ancien && estEnMurs(ancien)) debout = avecEtage(debout, n as Niveau, { ...enEtage(n as Niveau, ancien), ...(etageDe(h, n)!.dehors && { dehors: etageDe(h, n)!.dehors! }), ...(etageDe(h, n)!.balustrade && { balustrade: etageDe(h, n)!.balustrade! }) });
    // La balustrade choisie n'y est qu'une fois posée.
    const [voulue, la] = [modeleBalustrade(h, n), balustradeDebout(etat, h, n)];
    if (voulue !== la) { const { balustrade, ...nu } = etageDe(debout, n)!; const otes = balustrade?.otes; debout = avecEtage(debout, n as Niveau, { ...nu, balustrade: { ...(la !== 'simple' && { modele: la }), ...(otes && { otes }) } }); }
  }
  const faite = (x: Liaison): boolean => niveauxDeLiaison(h, x).every((n) => !n || voleeFaite(etat, h, x, n));
  const attendues = (h.liaisons ?? []).filter((x) => !faite(x));
  if (attendues.length) { const { liaisons, ...reste } = debout; const l = (liaisons ?? []).filter(faite); debout = { ...reste, ...(l.length && { liaisons: l }) }; }
  if (h.liaisons?.some((x) => x.anciens) && debout.liaisons) debout = { ...debout, liaisons: debout.liaisons.map((x) => liaisonDebout(etat, h, h.liaisons!.find((y) => y.id === x.id) ?? x)) };
  // Un banc, des fleurs qui attendent encore d'être posés.
  for (const e of debout.etages ?? []) if (e.dehors?.some((x) => !estFait(etat, x.id))) { const { dehors, ...nu } = e; debout = avecEtage(debout, e.n, { ...nu, dehors: dehors.filter((x) => estFait(etat, x.id)) }); }
  const r = { debout: debout === h ? h : accorderLiaisons(debout), attendues };
  batis.set(h, { batis: b, faits, r });
  return r;
}
const cran = (v: number): number => Math.round(v * 16) / 16;
/** Change dès qu'un étage avance : la scène est alors à refaire. */
export function cleDesTravaux(etat: EtatJeu): string {
  const l = etat.simulation?.chantiers?.filter((c) => c.genre === 'maison' && lireNom(c.id));
  return l?.length ? l.map((c) => { const e = etapeMaison(etat, c.id); return `${c.id}${e ? Object.values(e.dessin).map(cran).join() : ''}${lireNom(c.id)!.n < 0 ? Math.ceil((c.fait / (c.total || 1)) * 400) : ''}`; }).join('|') : '';
}

// ───────────── Ce qu'il y a de plus à peindre ─────────────

export type SujetEtage = { genre: 'etage'; plan: PlanMaison; morceau: MorceauEtage | 'chantier' | 'trou' | 'autour'; n: number; dessin?: DessinChantier; /** Sous la terre. */ trou?: TrouVu; etais?: readonly Vec[] };
export interface PieceEtage { id: string; cle: string; sujet: SujetEtage; place: Boite; /** S'efface avec le toit. */ avecToit?: true; /** Seulement quand on voit dedans. */ dedans?: true; /** Pas encore bâti : on devine sa place. */ voile?: true }
const cles = new WeakMap<PlanMaison, string>();
function cleDe(p: PlanMaison): string {
  let c = cles.get(p);
  if (!c) cles.set(p, (c = JSON.stringify([p.angle, p.toit, p.graine, p.pieces.map((q) => [q.contour, q.mur, q.sol]), p.murs?.map((m) => m.genre), p.etages, p.liaisons, p.lucarnes])));
  return c;
}
const AUCUNE: readonly PieceEtage[] = [];
const avecHauts = new WeakMap<PlanMaison, { de: PlanMaison; r: PlanMaison }>();
/** Le bas tel qu'il tient pendant qu'on l'agrandit, avec les étages et les escaliers que l'on a commandés entre-temps. */
function avecSesHauts(debout: PlanMaison, voulue: PlanMaison): PlanMaison {
  let x = avecHauts.get(debout);
  if (x?.de !== voulue) avecHauts.set(debout, (x = { de: voulue, r: { ...debout, ...(voulue.etages && { etages: voulue.etages }), ...(voulue.liaisons && { liaisons: voulue.liaisons }), ...(voulue.lucarnes && { lucarnes: voulue.lucarnes }) } }));
  return x!.r;
}
/** Tout ce qu'une maison montrée a de plus à cause de ses étages. `plan` : celui de la vue (`montrer`). Vide pour une maison ordinaire. */
export function piecesDesEtages(etat: EtatJeu, plan: PlanMaison, voulu = false): readonly PieceEtage[] {
  const { plan: h0, n } = entier(plan);
  const attendu = n ? undefined : voulues?.find((x) => x.id === h0.id);
  const h = h0.etages || !attendu?.etages ? h0 : avecSesHauts(h0, attendu);
  if (!h.etages) return AUCUNE;
  const { debout, attendues } = cequiEstDebout(etat, h);
  const res: PieceEtage[] = [];
  const b = boiteMaison(h);
  const place = { x0: b.x0 - MARGE_ETAGES, y0: b.y0 - MARGE_ETAGES, x1: b.x1 + MARGE_ETAGES, y1: b.y1 + MARGE_ETAGES };
  const ajouter = (p: PlanMaison, morceau: MorceauEtage, plus: Partial<PieceEtage> = {}): void => {
    if (!aCeMorceau(p, morceau, n)) return;
    const cle = `E|${morceau}|${n}|${cleDe(p)}`;
    res.push({ id: `E:${h.id}/${morceau}${plus.voile ? '/voile' : ''}`, cle, sujet: { genre: 'etage', plan: { ...p, x: 0, y: 0 }, morceau, n }, place, ...plus });
  };
  const fleches = (): void => { if (voulu) ajouter(h, 'fleches', { dedans: true }); };
  if (n && estCommence(h, n)) { ajouter(h, 'commence', { dedans: true }); fleches(); return res; }
  // Le bas que l'on agrandit se montre tel qu'il tient : les poteaux d'un balcon, pas encore plantés, se devinent.
  if (voulu && attendu && attendu.pieces.length !== h.pieces.length) ajouter(attendu, 'poteaux', { dedans: true, voile: true });
  const ici = voulu ? h : debout;
  if (n < 0) {
    // Le trou, puis les murs et le plancher qui se montent ; et, autour de ce qui tient debout, la terre et les poteaux.
    const trou = voulu ? null : sousSolVu(etat, h, n);
    const nu = (p: PlanMaison): PlanMaison => ({ ...p, x: 0, y: 0 });
    const v = niveauxBatis(h).find((x) => origineDe(x)!.n === n);
    if (trou && v) {
      const neuf = nu(trou.neuf);
      if (!trou.dessin) res.push({ id: `E:${h.id}/trou`, cle: `E|trou|${n}|${trou.cle}`, sujet: { genre: 'etage', plan: neuf, morceau: 'trou', n, trou: trou.vu }, place });
      else { const dessin = Object.fromEntries(Object.entries(trou.dessin).map(([k, x]) => [k, cran(x)])) as unknown as DessinChantier; res.push({ id: `E:${h.id}/trou`, cle: `E|batir|${n}|${Object.values(dessin).join()}|${trou.cle}`, sujet: { genre: 'etage', plan: neuf, morceau: 'chantier', n, dessin }, place }); }
    }
    if (!nestQuUnTrou(plan)) { const p = nu(plan); const etais = etaisDe(etat, h, plan); res.push({ id: `E:${h.id}/autour`, cle: `E|autour|${n}|${cleDe(p)}|${etais.map((e) => `${e.x},${e.y}`).join()}`, sujet: { genre: 'etage', plan: p, morceau: 'autour', n, etais }, place }); }
  }
  if (!n) ajouter(ici, 'toit', { avecToit: true });
  if (n) ajouter(ici, 'dessous');
  ajouter(debout, 'dedans', { dedans: true });
  ajouter(debout, 'dehors');
  if (attendues.length) {
    const voile = { ...h, liaisons: attendues };
    ajouter(voile, 'dedans', { dedans: true, voile: true });
    ajouter(voile, 'dehors', { voile: true });
  }
  fleches();
  // L'étage que l'on bâtit : il monte à la place du toit que l'on a ôté.
  if (!n) for (const v of niveauxBatis(h)) {
    const o = origineDe(v)!;
    if (o.n < 0 || o.n === GRENIER || niveauPret(etat, h, o.n)) continue;
    const e = etapeMaison(etat, v.id);
    if (!e || e.finie || !(e.avancement > 0)) continue;
    const dessin = Object.fromEntries(Object.entries(e.dessin).map(([k, x]) => [k, cran(x)])) as unknown as DessinChantier;
    res.push({ id: `E:${h.id}/chantier`, cle: `E|chantier|${Object.values(dessin).join()}|${cleDe(h)}`, sujet: { genre: 'etage', plan: { ...v, x: 0, y: 0 }, morceau: 'chantier', n: o.n, dessin }, place, avecToit: true });
  }
  return res;
}
/** La place qu'il prend, autour de l'origine : rien n'en dépasse. */
export function boiteDuSujet(s: SujetEtage): Boite {
  const b = boiteMaison({ ...s.plan, x: 0, y: 0 });
  // Un balcon, un escalier du dehors : ils ne dépassent que là.
  const d = s.morceau === 'dehors' || s.morceau === 'fleches' ? MARGE_ETAGES : 2.2;
  return { x0: b.x0 - d, y0: b.y0 - d, x1: b.x1 + d, y1: b.y1 + d };
}
/** Les objets d'un de ces sujets, autour de l'origine. */
export function objetsDuSujet(s: SujetEtage): ObjetScene[] {
  if (s.morceau === 'trou') return creerTrou(s.plan, s.trou!);
  if (s.morceau === 'autour') return creerAutour(s.plan, s.n, s.etais ?? []);
  if (s.morceau === 'chantier' && s.n < 0) return creerMaisonEnChantier(s.plan, s.dessin!, { abords: false, opaciteToit: 0 });
  if (s.morceau !== 'chantier') return creerMorceauEtage(s.plan, s.morceau, s.n);
  return creerMaisonEnChantier({ ...s.plan, pieces: s.plan.pieces }, s.dessin!, { tas: false, opaciteToit: 1 }).map(({ dessinerOmbre: _o, ...o }): ObjetScene => ({ ...o, couche: 'toit' }));
}
/** Y a-t-il un balcon au-dessus de ce point de la galerie ? */
export const aUnBalcon = (plan: PlanMaison): boolean => niveauxFaits(plan).some((n) => n > 0 && balconsDe(plan, n).length > 0);
