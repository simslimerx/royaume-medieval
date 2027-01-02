import type { EtatJeu } from '../jeu/contrat';
import { contoursMonde, estHalle, pieceSous } from '../modele';
import { centreDeGravite } from '../modele/geometrie';
import { sauvagesPres } from '../modele/monde';
import { hacher } from '../rendu/alea';
import type { Vec } from '../rendu/contrat';
import type { Alerte } from './alertes';
import { etatDebout, maisonDebout } from './agrandir';
import { estCouverte } from './bati';
import type { Activite, Parcelle, Personne } from './contrat';
import { TOUTES_CULTURES } from './donnees/cultures';
import { BOUE, FOUDRE, GELEE, METEO, PAILLAGE, type Temps } from './donnees/meteo';
import { ROUTE } from './donnees/besoins';
import { TRAVAUX } from './donnees/travaux';
import { TEMPETE } from './donnees/usure';
import { prochainePeriode } from './eau';
import type { Pre } from './elevage-etat';
import { chezUneFamille, maisonsDesFamilles, maisonsPrises } from './familles-union';
import { aUnePorte, caseLibre, grilleDe } from './grille';
import { type CielDuJour, cielDu, forceA } from './meteo-ciel';
import type { EtatMeteo } from './meteo-etat';
import { MINUTES_JOUR, type Monde, memoire, noter, remplacer } from './monde';
import { ordreActif } from './ordres';
import { prelever, recetteTenue } from './peche';
import { creuseDe, demeureEn } from './roche';
import { poserASol } from './stocks';
import { type ResultatTache, commander } from './taches';
import { type Travail, estInaccessible, raisonBlocage, travailDe } from './travaux';
import { promene } from './voyage';

/**
 * LA MÉTÉO. Le ciel vient de `meteo-ciel.ts` ; ici, ce qu'il change. Rien ne tourne tant que `simulation.meteo` est absent (`activerMeteo`).
 * Trois promesses : la santé ne baisse jamais à cause de la pluie seule ; rien n'est perdu d'un coup ; rien n'arrive sans être annoncé la veille.
 */

/** RÉGLAGE. À partir de là, il pleut, il vente et il neige, après `METEO.calme` jours tranquilles. L'état lui-même si c'est déjà fait. */
export const activerMeteo = (etat: EtatJeu): ResultatTache =>
  etat.simulation?.meteo ? { ok: true, etat } : commander(etat, (m) => {
    if (m.sim.seulement) return { raison: 'Le temps ne change pas encore ici.' };
    m.sim.meteo = { depuis: m.sim.pas };
    return undefined;
  });

type Lu = { etat: Pick<EtatJeu, 'carte'>; jour: number; heure: number; sim: { pas: number; meteo?: EtatMeteo; usure?: { depuis: number } } };
/** Jour (avec sa fraction) où finissent les jours tranquilles. */
const finDuCalme = (m: Lu): number => Math.round(m.jour * MINUTES_JOUR - (m.sim.pas - m.sim.meteo!.depuis)) / MINUTES_JOUR + METEO.calme;
/** Le ciel d'un jour tel qu'il est vraiment dans ce pays : pas de pluie pendant les jours tranquilles, pas de tempête avant que l'usure ne soit là. */
function cielVrai(m: Lu, jour: number): CielDuJour {
  const c = cielDu(m.etat.carte!.graine, jour);
  const nu = (): CielDuJour => ({ temps: 'nuage', debut: 0, fin: 24, force: 0.5, vers: c.vers });
  if (c.temps === 'tempete') {
    const { usure } = m.sim;
    return usure && Math.round((jour + TEMPETE.debut / 24) * MINUTES_JOUR) >= Math.round(m.jour * MINUTES_JOUR - (m.sim.pas - usure.depuis)) + MINUTES_JOUR ? c : nu();
  }
  if (jour + c.debut / 24 >= finDuCalme(m)) return c;
  if (c.temps === 'pluie' || c.temps === 'orage' || c.temps === 'neige' || c.temps === 'vent') return nu();
  const { gelee: _gelee, ...reste } = c;
  return reste;
}

/** Ce que le temps change à cet instant. Tout se lit d'ici ; `RIEN_DU_TOUT` : il ne change rien. */
export interface Effets {
  readonly temps: Temps;
  /** 0..1, chacun pour l'écran. */
  readonly force: number;
  readonly vers: number;
  /** Il pleut, d'une pluie quelconque ; il neige. */
  readonly pluie: boolean;
  readonly neige: boolean;
  /** Gros temps : on s'abrite. */
  readonly abri: boolean;
  /** Un jour de vent sec. */
  readonly vent: boolean;
  /** La terre colle encore. */
  readonly boue: boolean;
  /** Il a plu depuis moins d'un jour : l'herbe pousse mieux. */
  readonly mouille: boolean;
  /** Part de l'ouvrage que l'on fait encore dehors. */
  readonly dehors: number;
}
export const RIEN_DU_TOUT: Effets = { temps: 'beau', force: 0, vers: 0, pluie: false, neige: false, abri: false, vent: false, boue: false, mouille: false, dehors: 1 };
const gros = (c: CielDuJour): boolean => c.temps === 'orage' || c.temps === 'tempete';
const mouillant = (c: CielDuJour): boolean => c.temps === 'pluie' || gros(c);
function calculer(m: Lu): Effets {
  const jour = Math.floor(m.jour);
  const [c, hier] = [cielVrai(m, jour), jour > 0 ? cielVrai(m, jour - 1) : null];
  const force = forceA(c, m.heure);
  const tombe = force > 0.1;
  const pluie = tombe && mouillant(c);
  const abri = gros(c) && force >= METEO.abri.force;
  const neige = tombe && c.temps === 'neige';
  const vent = c.temps === 'vent';
  const boue = !(vent && m.heure >= BOUE.sec) && ((gros(c) && m.heure > c.debut + 0.5) || (!!hier && gros(hier) && m.heure + 24 < hier.fin + BOUE.heures));
  return {
    temps: c.temps, force, vers: c.vers, pluie, neige, abri, vent, boue,
    mouille: (mouillant(c) && m.heure > c.debut) || (!!hier && mouillant(hier) && m.heure + 24 < hier.debut + METEO.herbe.heures),
    dehors: abri ? METEO.dehors.orage : pluie ? METEO.dehors.pluie : neige ? METEO.dehors.neige : 1,
  };
}
const vus = memoire<Effets>();
/** Une seule fois par minute de jeu, pour tout le monde. */
export const effetsDuTemps = (m: Lu): Effets => (!m.sim.meteo || !m.etat.carte ? RIEN_DU_TOUT : vus([m.etat.carte.graine, m.jour, m.heure, m.sim.pas, m.sim.meteo.depuis, m.sim.usure?.depuis], () => calculer(m)));
/** Le même, pour l'écran, entre deux minutes : au dixième d'heure près, sans refaire le calcul à chaque image. */
export function effetsVus(etat: EtatJeu): Effets {
  const s = etat.simulation;
  if (!s?.meteo || !etat.carte) return RIEN_DU_TOUT;
  const minute = Math.floor(etat.horloge.heure * 60 + 1e-6);
  const jour = etat.horloge.jour ?? 0;
  return ecran([etat.carte.graine, jour, minute, s.pas, s.meteo.depuis, s.usure?.depuis], () => calculer({ etat, jour: jour + minute / MINUTES_JOUR, heure: minute / 60, sim: s }));
}
const ecran = memoire<Effets>();

/** Heures où un gros temps force à s'abriter ce jour-là ; null : aucun. C'est su dès le matin : les familles (`familles-vie.ts`) en font leur journée. */
export function heuresDAbri(m: Omit<Lu, 'heure'>): readonly [number, number] | null {
  if (!m.sim.meteo || !m.etat.carte) return null;
  return abris([m.etat.carte.graine, Math.round(m.jour * MINUTES_JOUR) - m.sim.pas, Math.floor(m.jour), m.sim.meteo.depuis, m.sim.usure?.depuis], () => {
    const c = cielVrai({ ...m, heure: 0 }, Math.floor(m.jour));
    if (!gros(c)) return null;
    const l = Array.from({ length: 24 * 60 }, (_, k) => k / 60).filter((h) => forceA(c, h) >= METEO.abri.force);
    return l.length ? ([l[0]!, l[l.length - 1]!] as const) : null;
  });
}
const abris = memoire<readonly [number, number] | null>();

// ───────────── Dehors, dedans ─────────────

/** Sous un toit, une halle ou la roche : ni pluie, ni orage. */
export function sousUnToit(m: Pick<Monde, 'etat'>, p: Vec & { etage?: number }): boolean {
  if (p.etage !== undefined || demeureEn(m.etat, p)) return true;
  // Une rallonge en chantier est à ciel ouvert : seule compte la maison telle qu'elle tient debout.
  const h = m.etat.maisons.length ? pieceSous(etatDebout(m.etat), p)?.maison : undefined;
  return !!h && estCouverte(m.etat, h);
}
/** Ce que le temps laisse à qui travaille là. */
export const ouvrageDehors = (m: Monde, p: Personne): number => { const { dehors } = effetsDuTemps(m); return dehors === 1 || sousUnToit(m, p) ? 1 : dehors; };
/** Mouillé, on se refroidit un peu plus vite, mais jamais au point de s'affaiblir. */
export const froidMouille = (m: Monde, p: Personne, froid: number): number => (froid > 0 && p.besoins.froid < METEO.froid.plafond && effetsDuTemps(m).pluie && !sousUnToit(m, p) ? froid * (1 + METEO.froid.plus) : froid);
/** Ce que coûte un mètre quand la terre colle. `sentier` : ce que l'herbe foulée y fait gagner d'ordinaire ; `roues` : une charrette, une brouette. */
export const coutBoueux = (cout: number, sentier: number, roues: boolean, pave: number): number => (cout / sentier) * (roues && cout > pave + 1e-6 ? BOUE.charrette : 1);

// ───────────── S'abriter ─────────────

/** Le toit le plus proche, à soixante mètres au plus ; null : il n'y en a pas, on continue dehors. */
function toitProche(m: Monde, p: Personne): Activite | null {
  if (sousUnToit(m, p)) return { genre: 's_abriter', etape: 'faire' };
  const { rayon } = METEO.abri;
  let mieux: { id: string; ou: Vec; portee: number } | null = null;
  let d: number = rayon;
  const voir = (id: string, ou: Vec): void => {
    const e = Math.hypot(ou.x - p.x, ou.y - p.y);
    if (e < d && !estInaccessible(m, `m:${id}`)) [mieux, d] = [{ id, ou, portee: 1 }, e];
  };
  // Une maison à soi où vit une famille est à elle : on ne s'y abrite pas.
  const prises = maisonsPrises(m.etat);
  for (const voulue of m.etat.maisons) {
    if (prises.has(voulue.id)) continue;
    const h = maisonDebout(m.etat, voulue);
    const halle = h.pieces.every((q) => estHalle(h, q.id));
    if (!estCouverte(m.etat, h) || (!halle && !aUnePorte(h))) continue;
    voir(h.id, centreDeGravite([contoursMonde(h)[halle ? 0 : Math.max(0, h.pieces.findIndex((q) => !estHalle(h, q.id)))]!]));
  }
  for (const s of creuseDe(m.etat).demeures) voir(s.id, s.centre);
  const la = mieux as { id: string; ou: Vec; portee: number } | null;
  return la && { genre: 's_abriter', etape: 'aller', vers: la.id, lieu: { ...la.ou, portee: la.portee } };
}
/** On n'abandonne pas : un feu à éteindre ou à garnir, de l'eau à puiser, le repas qui cuit. */
const PRESSE = /^(r:|b:|u:|d:soif\/)/;
const FIN: Activite = { genre: 'oisif', etape: 'faire' };
/** Toutes les cinq minutes, qui est à l'abri regarde s'il y a de l'ouvrage dedans. */
const REGARD = 5;
/**
 * Le gros temps passe avant l'ouvrage du dehors, jamais avant un besoin. Rend ce qu'il faut faire à la place ; null : il continue.
 * `dedans` : un ouvrage à faire sous un toit, s'il y en a un (`gens.ts`). Ses ordres et son voyage l'attendent.
 */
export function fuirLOrage(m: Monde, p: Personne, dedans: () => Activite | null): Activite | null {
  const { abri } = effetsDuTemps(m);
  const a = p.activite;
  if (!abri) return a.genre === 's_abriter' ? FIN : null;
  if (a.genre === 's_abriter') {
    if (a.etape !== 'faire' || m.sim.pas % REGARD) return null;
    const o = ordreActif(p);
    const t = o?.genre === 'travailler' && !o.quoi ? travailDe(m, o.cle) : null;
    if (t && !t.transport && sousUnToit(m, t) && !raisonBlocage(m, t, p.id)) return { genre: 'travailler', etape: 'aller', cle: t.cle, ordre: o!.id };
    return dedans();
  }
  if (p.statut === 'libre' || p.etage !== undefined || p.mene || a.halte || (a.cle && PRESSE.test(a.cle))) return null;
  // Une petite course au doigt se finit ; un long voyage s'arrête sous un toit, puis repart de lui-même.
  if (promene(p) ? Math.hypot(a.lieu!.x - p.x, a.lieu!.y - p.y) <= ROUTE.pres : a.genre !== 'travailler' && a.genre !== 'porter' && a.genre !== 'vaquer' && !(a.genre === 'oisif' && p.voyage)) return null;
  const t = a.genre === 'travailler' ? travailDe(m, a.cle) : null;
  if (t && sousUnToit(m, t)) return null;
  return toitProche(m, p);
}
/** Sans occupation, et le gros temps est là : un ouvrage dedans, sinon un toit. Null : pas d'orage, ou pas de toit. */
export const attendreDedans = (m: Monde, p: Personne, dedans: () => Activite | null): Activite | null => (!effetsDuTemps(m).abri || p.statut === 'libre' || p.etage !== undefined || p.mene ? null : dedans() ?? toitProche(m, p));
export const aFaireDedans = (m: Monde) => (t: Travail): boolean => !t.transport && t.genre !== 'poser' && sousUnToit(m, t);

// ───────────── Le foin ─────────────

/** Il pleut ou il va pleuvoir, aujourd'hui ou demain : ce que chacun sait en regardant le ciel. `jours` : plus loin, pour qui sent le temps venir. */
export function pluieEnVue(m: Lu, jours = 1): { dans: number; ciel: CielDuJour; jour: number } | null {
  if (!m.sim.meteo || !m.etat.carte) return null;
  const jour = Math.floor(m.jour);
  for (let j = jour; j <= jour + jours; j++) {
    const c = cielVrai(m, j);
    if (mouillant(c) && (j > jour || m.heure < c.fin)) return { dans: Math.max(0, (j - jour) * 24 + c.debut - m.heure), ciel: c, jour: j };
  }
  return null;
}
/** Personne ne fauche de lui-même si la pluie doit tomber avant que le foin ne soit rentré : on sent le temps venir. Sur ordre du joueur, si. */
export const attendLeBeau = (m: Monde, t: Pick<Travail, 'genre' | 'fait'>): boolean => t.genre === 'faucher_foin' && t.fait === 0 && pluieEnVue(m, METEO.sentir) !== null;
/** Une heure de séchage de plus : le vent sec l'avance, la pluie mouille, une seule fois. L'objet reçu si rien ne change. */
export function foinAuSoleil(m: Monde, p: Pre): Pre {
  const e = effetsDuTemps(m);
  if (e.pluie && !p.mouille) return { ...p, mouille: true };
  return e.vent && p.phase === 'seche' ? { ...p, depuis: Math.max(0, p.depuis - 60 * (METEO.sechage - 1)) } : p;
}
/** À moitié sec, et la pluie vient : on peut déjà le rentrer. */
export const rentrerVert = (m: Monde, p: Pre, secher: number): boolean => p.phase === 'seche' && !p.mouille && m.sim.pas - p.depuis >= (secher / 2) * 60 && (p.fait > 0 || pluieEnVue(m) !== null);
/** Part du foin coupé qui reste. */
export const partDuFoin = (p: Pick<Pre, 'mouille' | 'phase'>): number => (p.mouille ? 1 - METEO.foin : 1) * (p.phase === 'seche' ? VERT : 1);
/** Rentré un peu vert, il en reste neuf dixièmes. */
const VERT = 0.9;
/** L'herbe d'un pré ou d'un enclos, après la pluie. */
export const herbeMouillee = (m: Monde): number => (effetsDuTemps(m).mouille ? METEO.herbe.plus : 1);

// ───────────── Les champs ─────────────

/** Ces jeunes pousses craignent-elles la gelée, et combien y perdraient-elles ? 0 : rien. */
export const perteAuGel = (p: Pick<Parcelle, 'culture' | 'phase' | 'croissance'>): number =>
  p.phase !== 'pousse' || TOUTES_CULTURES[p.culture].gel !== undefined ? 0 : GELEE.perte * Math.max(0, 1 - p.croissance / GELEE.jeune);
const MATINS = ['ce matin', 'demain matin', 'après-demain matin'] as const;
/** La gelée tardive qui vient, deux jours avant ; null : rien en vue. */
export function geleeEnVue(m: Lu): { dans: number; quand: string } | null {
  if (!m.sim.meteo || !m.etat.carte) return null;
  const jour = Math.floor(m.jour);
  for (let j = jour; j <= jour + GELEE.annonce; j++) if (cielVrai(m, j).gelee) {
    const dans = (j - jour) * 24 + GELEE.heure - m.heure;
    if (dans > 0) return { dans, quand: MATINS[j - jour]! };
  }
  return null;
}
const pailleDe = (m: Monde, id: string): NonNullable<EtatMeteo['paille']>[string] | undefined => m.sim.meteo?.paille?.[id];
const bottes = (p: Pick<Parcelle, 'surface'>): number => Math.max(1, Math.ceil(p.surface / PAILLAGE.surface));
function ecrirePaille(m: Monde, id: string, x: NonNullable<EtatMeteo['paille']>[string] | null): void {
  const { paille: { [id]: _avant, ...autres } = {}, ...reste } = m.sim.meteo!;
  const paille = x ? { ...autres, [id]: x } : autres;
  m.sim.meteo = { ...reste, ...(Object.keys(paille).length && { paille }) };
}
const CLE = 'd:meteo/paille/';
/** « d:meteo/paille/<champ> ». Null : on ne l'a pas demandé, c'est fait, ou il n'y a plus de gelée en vue. */
export function travailMeteo(m: Monde, reste: string): Travail | null {
  const id = reste.slice('paille/'.length);
  const x = pailleDe(m, id);
  const p = x && !x.couvert ? m.sim.parcelles.find((q) => q.id === id) : undefined;
  if (!p || !geleeEnVue(m) || !perteAuGel(p)) return null;
  const heures = p.surface * PAILLAGE.heures;
  const fait = Math.min(heures, x!.fait);
  const c = p.cases[Math.min(p.cases.length - 1, Math.floor((fait / heures) * p.cases.length))];
  return { cle: `${CLE}${id}`, genre: 'pailler', priorite: 3, x: c ? c.x + 0.5 : p.x, y: c ? c.y + 0.5 : p.y, portee: c ? 1 : 2.4, heures, fait, ensemble: TRAVAUX.pailler.ensemble };
}
export const travauxMeteo = (m: Monde): Travail[] => Object.keys(m.sim.meteo?.paille ?? {}).flatMap((id) => travailMeteo(m, `paille/${id}`) ?? []);
export function blocageMeteo(m: Monde, t: Travail): string | null {
  const id = t.cle.slice(CLE.length);
  const p = m.sim.parcelles.find((q) => q.id === id);
  return !p || pailleDe(m, id)?.pris || recetteTenue(m, [{ paille: bottes(p) }]) ? null : `Il faut ${bottes(p)} botte${bottes(p) > 1 ? 's' : ''} de paille pour couvrir ce champ : fauche des herbes hautes.`;
}
export function ouvrerMeteo(m: Monde, t: Travail, heures: number): boolean {
  const id = t.cle.slice(CLE.length);
  const [x, p] = [pailleDe(m, id), m.sim.parcelles.find((q) => q.id === id)];
  if (!x || !p) return true;
  if (!x.pris && !prelever(m, { paille: bottes(p) })) return true;
  const fait = t.fait + heures;
  const fini = fait >= t.heures - 1e-9;
  ecrirePaille(m, id, { fait: Math.min(fait, t.heures), pris: true, ...(fini && { couvert: true as const }) });
  return fini;
}
/** « Couvrir de paille » : pour cette gelée-là seulement. */
export const couvrirChamp = (recu: EtatJeu, parcelleId: string, oui = true): ResultatTache =>
  commander(recu, (m) => {
    const p = m.sim.meteo && m.sim.parcelles.find((q) => q.id === parcelleId);
    if (!p) return { raison: 'Ce champ n’est plus là.' };
    if (!oui) return pailleDe(m, parcelleId)?.pris ? { raison: 'La paille y est déjà en partie : autant finir.' } : (ecrirePaille(m, parcelleId, null), undefined);
    if (!geleeEnVue(m)) return { raison: 'Aucune gelée n’est annoncée : garde ta paille.' };
    if (!perteAuGel(p)) return { raison: 'Ce champ ne craint pas la gelée.' };
    if (!recetteTenue(m, [{ paille: bottes(p) }])) return { raison: `Il te faut ${bottes(p)} botte${bottes(p) > 1 ? 's' : ''} de paille pour couvrir ce champ.` };
    if (!pailleDe(m, parcelleId)) ecrirePaille(m, parcelleId, { fait: 0 });
    return undefined;
  });

// ───────────── Une heure de plus ─────────────

/** Chaque heure : la pluie arrose, la gelée mord, la foudre tombe. */
export function passerMeteo(m: Monde): void {
  const e = effetsDuTemps(m);
  const jour = Math.floor(m.jour);
  if (e.pluie && m.sim.cuisine) {
    // Mouillé, un champ tient deux jours : cela ne se retient que s'il a soif, ou si le temps sec arrive. Sinon la terre a déjà ce qu'il lui faut.
    const sec = prochainePeriode(m);
    const jusqua = m.sim.pas + METEO.arrose * MINUTES_JOUR;
    if (sec && sec.debut - m.jour <= METEO.arrose) for (const p of m.sim.parcelles) if (p.phase === 'pousse' && (p.arrose ?? 0) < jusqua) remplacer(m.sim.parcelles, { ...p, arrose: jusqua });
  }
  if (Math.floor(m.heure) === GELEE.heure && cielVrai(m, jour).gelee) for (const p of m.sim.parcelles) {
    const perte = pailleDe(m, p.id)?.couvert ? 0 : perteAuGel(p);
    if (perte > 0) remplacer(m.sim.parcelles, { ...p, soin: p.soin * (1 - perte) });
  }
  // La gelée est passée : la paille se mêle à la terre, et l'on oublie ce qu'on n'a pas eu le temps de faire.
  if (m.sim.meteo!.paille && !geleeEnVue(m)) { const { paille: _paille, ...reste } = m.sim.meteo!; m.sim.meteo = reste; }
  foudroyer(m, jour);
}
/** Un arbre à l'écart perd quelques branches. Il reste debout ; personne n'est à moins de quinze mètres. */
function foudroyer(m: Monde, jour: number): void {
  const c = cielVrai(m, jour);
  if (c.temps !== 'orage' || Math.floor(m.heure) !== Math.floor((c.debut + c.fin) / 2)) return;
  const graine = m.etat.carte!.graine;
  const h = m.etat.maisons.find((x) => estCouverte(m.etat, x));
  if (!h || hacher(graine, jour, 1, 403) >= FOUDRE.chance) return;
  const o = centreDeGravite(contoursMonde(h));
  const { loin, pres, loinDesGens } = FOUDRE;
  // Ni sur la terre d'une famille, ni tout près de chez elle : ce bois-là doit pouvoir se ramasser.
  const voisins = maisonsDesFamilles(m.etat);
  const arbres = sauvagesPres(m.etat, { x0: o.x - loin, y0: o.y - loin, x1: o.x + loin, y1: o.y + loin }, 0).filter((s) => {
    const d = Math.hypot(s.x - o.x, s.y - o.y);
    return s.sorte === 'arbre' && d >= pres && d <= loin && !chezUneFamille(m.etat, s.x, s.y) && !voisins.some((v) => Math.hypot(v.x - s.x, v.y - s.y) < pres) && !m.sim.personnes.some((p) => Math.hypot(p.x - s.x, p.y - s.y) < loinDesGens);
  });
  const s = arbres[Math.floor(hacher(graine, jour, 2, 403) * arbres.length)];
  const la = s && caseLibre(grilleDe(m.etat), s, 3);
  if (!la) return;
  poserASol(m, 'bois', FOUDRE.bois, la.x, la.y);
  noter(m, 'recolte', 'bois', FOUDRE.bois);
  m.sim.meteo = { ...m.sim.meteo!, foudre: { jour, x: la.x, y: la.y } };
}

// ───────────── Pour l'écran ─────────────

const NOMS: Readonly<Record<Temps, string>> = { beau: 'beau', nuage: 'nuageux', pluie: 'pluie', orage: 'orage', vent: 'vent sec', brume: 'brume', neige: 'neige', tempete: 'tempête', sec: 'beau et sec' };
/** « ce matin », « l'après-midi » : quand cela tombe. Beau et nuageux ne se situent pas. */
function quand(c: CielDuJour): string {
  if (c.temps === 'beau' || c.temps === 'nuage' || c.temps === 'sec' || c.temps === 'vent') return '';
  const [d, milieu] = [c.fin - c.debut, (c.debut + c.fin) / 2];
  return d > 10 ? ' presque toute la journée' : milieu < 11 ? ' le matin' : milieu < 14 ? ' vers midi' : milieu < 18 ? ' l’après-midi' : ' le soir';
}
export interface VueJour {
  temps: Temps;
  /** « pluie l'après-midi ». */
  dit: string;
  /** Heures où elle tombe ; absentes par beau temps. */
  heures?: readonly [number, number];
  /** Ce que cela change, en une phrase courte ; absent : rien. */
  effet?: string;
}
const EFFETS: Readonly<Partial<Record<Temps, string>>> = {
  pluie: 'Les champs boivent. Dehors, l’ouvrage va un peu moins vite.',
  orage: 'Le temps de l’orage, on s’abrite. Les sentiers seront boueux un jour.',
  tempete: 'On s’abrite. Un toit de chaume peut perdre quelques bottes.',
  vent: 'Le foin sèche deux fois plus vite.',
  neige: 'Dehors, l’ouvrage va un peu moins vite.',
};
const vueJour = (c: CielDuJour): VueJour => ({ temps: c.temps, dit: `${NOMS[c.temps]}${quand(c)}`, ...(quand(c) && { heures: [c.debut, c.fin] as const }), ...(EFFETS[c.temps] && { effet: EFFETS[c.temps]! }) });
export interface VueMeteo {
  /** Ce que montre l'icône en ce moment : le temps du jour tant qu'il n'est pas passé. */
  maintenant: Temps;
  /** Il tombe, il souffle ou il voile en ce moment, 0..1. */
  force: number;
  aujourdhui: VueJour;
  demain: VueJour;
  /** Gelée annoncée : « demain matin », « après-demain matin ». */
  gelee?: string;
  /** La terre colle : heures qu'il reste. */
  boue?: true;
  /** Jours tranquilles qui restent. */
  calme?: number;
  /** « Aujourd'hui, beau. Demain, pluie l'après-midi. » */
  phrase: string;
}
export function vueMeteo(m: Monde): VueMeteo | null {
  if (!m.sim.meteo || !m.etat.carte) return null;
  const jour = Math.floor(m.jour);
  const [c, d] = [cielVrai(m, jour), cielVrai(m, jour + 1)];
  const e = effetsDuTemps(m);
  const gel = geleeEnVue(m);
  const [aujourdhui, demain] = [vueJour(c), vueJour(d)];
  const calme = Math.ceil(finDuCalme(m) - m.jour - 1e-9);
  return {
    maintenant: m.heure >= c.fin ? (c.temps === 'pluie' || gros(c) || c.temps === 'neige' ? 'nuage' : 'beau') : c.temps, force: e.force, aujourdhui, demain,
    ...(gel && { gelee: gel.quand }), ...(e.boue && { boue: true as const }), ...(calme > 0 && { calme }),
    phrase: `Aujourd’hui, ${aujourdhui.dit}. Demain, ${demain.dit}.`,
  };
}
/** Le temps qu'il fait, pour le dessin : à lire quelques fois par seconde. */
export interface CielVu { temps: Temps; force: number; vers: number }
export const cielVu = (etat: EtatJeu): CielVu => effetsVus(etat);

/** Seulement ce où l'on peut agir : le foin coupé, la gelée ; et l'orage, qui explique pourquoi l'ouvrage s'arrête. */
export function alertesMeteo(m: Monde): Alerte[] {
  const res: Alerte[] = [];
  const reste = finDuCalme(m) - m.jour;
  if (reste <= 2 && reste > -1) res.push({ id: 'meteo', niveau: 'info', phrase: 'Le temps va changer dans ton pays : pluie, orage, vent et neige. Touche l’heure pour savoir s’il pleut demain.' });
  const e = effetsDuTemps(m);
  if (e.abri && e.temps === 'orage') res.push({ id: 'orage', niveau: 'info', phrase: `L’orage est là : chacun s’abrite, et l’ouvrage du dehors reprendra vers ${Math.ceil(cielVrai(m, Math.floor(m.jour)).fin)} h.` });
  const { foudre } = m.sim.meteo!;
  if (foudre?.jour === Math.floor(m.jour)) res.push({ id: 'foudre', niveau: 'info', phrase: `La foudre est tombée sur un arbre à l’écart, sans blesser personne : ${FOUDRE.bois} bûches t’attendent à son pied.`, ou: { x: foudre.x, y: foudre.y } });
  const pluie = pluieEnVue(m);
  if (pluie && m.sim.elevage) for (const p of m.sim.elevage.pres) {
    if (p.phase === 'pousse' || p.mouille || !travailDe(m, `d:elevage/pre/${p.id}`)) continue;
    const qui = pluie.dans < 1 ? 'La pluie arrive' : pluie.jour === Math.floor(m.jour) ? 'Il va pleuvoir aujourd’hui' : 'Pluie demain';
    res.push({ id: `foin_pluie:${p.id}`, niveau: 'attention', phrase: `${qui}, et ton foin est coupé : rentre-le avant, sinon un tiers sera perdu.`, ou: { x: p.x, y: p.y } });
  }
  const gel = geleeEnVue(m);
  if (gel) {
    const frais = m.sim.parcelles.filter((p) => perteAuGel(p) >= 0.02 && !pailleDe(m, p.id)).sort((a, b) => perteAuGel(b) * b.surface - perteAuGel(a) * a.surface);
    const p = frais[0];
    if (p) {
      const { mots } = TOUTES_CULTURES[p.culture];
      const n = bottes(p);
      res.push({ id: `gelee:${p.id}`, niveau: 'attention', phrase: `Il va geler ${gel.quand} : couvre ton champ ${mots.de} avec ${n} botte${n > 1 ? 's' : ''} de paille, ou il perdra un peu de sa récolte.`, ou: { x: p.x, y: p.y } });
    }
  }
  return res;
}
/** Le champ dont parle la gelée : il craint, il est couvert, ou on le couvre. Null : rien à en dire. */
export function gelDuChamp(m: Monde, parcelleId: string): { quand: string; bottes: number; etat: 'craint' | 'demande' | 'couvert'; perte: number; possible: boolean } | null {
  const gel = geleeEnVue(m);
  const p = gel && m.sim.parcelles.find((q) => q.id === parcelleId);
  if (!p || !perteAuGel(p)) return null;
  const x = pailleDe(m, p.id);
  return { quand: gel.quand, bottes: bottes(p), etat: x?.couvert ? 'couvert' : x ? 'demande' : 'craint', perte: perteAuGel(p), possible: !!recetteTenue(m, [{ paille: bottes(p) }]) };
}
