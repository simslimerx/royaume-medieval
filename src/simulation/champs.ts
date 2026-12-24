import { JOURS_ANNEE } from '../carte/contrat';
import type { IdRessource } from '../donnees/ressources';
import { lieuSous } from '../modele';
import { estFait } from './bati';
import type { Vec } from '../rendu/contrat';
import type { GenreTravail, IdCulture, Parcelle } from './contrat';
import { CHAMP, CULTURES, FRUITIERS } from './donnees/travaux';
import { type Monde, MINUTES_JOUR, nouvelId, noter, remplacer, retirer, saisonLe, selonSaison } from './monde';
import { poserASol } from './stocks';

/** La vie des champs : pousser, mûrir, geler ; et ce qu'il y a à y faire. */

const vitesse = (culture: IdCulture, jour: number): number => selonSaison(saisonLe(jour), (s) => CULTURES[culture].vitesse[s]);

const previsions = new Map<string, number | null>();
/** Jour où une culture semée ce jour-là serait mûre ; null si le gel la tuerait avant. */
export function jourMur(culture: IdCulture, semis: number): number | null {
  const k = `${culture}/${semis}`;
  let r = previsions.get(k);
  if (r !== undefined) return r;
  const f = CULTURES[culture];
  let pousse = 0;
  r = null;
  for (let j = semis; j < semis + 2 * JOURS_ANNEE; j++) {
    if (!f.hiverne && saisonLe(j + 0.5).gel > CHAMP.gel) break;
    pousse += vitesse(culture, j + 0.5) / f.jours;
    if (pousse >= 1) {
      r = j + 1;
      break;
    }
  }
  if (previsions.size > 500) previsions.clear();
  previsions.set(k, r);
  return r;
}
/** Peut-on semer ce jour-là, et récolter un jour ? */
export const peutSemer = (culture: IdCulture, jour: number): boolean => CULTURES[culture].semis.includes(saisonLe(jour).saison) && jourMur(culture, Math.floor(jour)) !== null;
/** Jours à attendre avant de pouvoir semer (0 : tout de suite). */
export function attenteSemis(culture: IdCulture, jour: number): number {
  for (let d = 0; d <= JOURS_ANNEE; d++) if (peutSemer(culture, jour + d)) return d;
  return JOURS_ANNEE;
}

/** Travail à faire maintenant sur une parcelle, et heures qu'il demande en tout. */
export function travailParcelle(p: Parcelle, jour: number): { genre: GenreTravail & ('becher' | 'semer' | 'desherber' | 'recolter'); heures: number } | null {
  const h = CULTURES[p.culture].heures;
  if (p.phase === 'friche') return attenteSemis(p.culture, jour) <= CHAMP.avance ? { genre: 'becher', heures: h.becher * p.surface } : null;
  if (p.phase === 'bechee') return { genre: 'semer', heures: h.semer * p.surface };
  if (p.phase === 'mure') return { genre: 'recolter', heures: h.recolter * p.surface };
  return p.herbes >= CHAMP.desherber || p.fait > 0 ? { genre: 'desherber', heures: h.desherber * p.surface } : null;
}
export const grainesVoulues = (p: Parcelle): number => CULTURES[p.culture].graines * p.surface;
/** Ce que la parcelle donnerait, récoltée en l'état. */
export const recolteDe = (p: Parcelle): [IdRessource, number][] => (Object.entries(CULTURES[p.culture].recolte) as [IdRessource, number][]).map(([r, q]) => [r, q * p.surface * p.sol * p.soin]);

const passer = (m: Monde, p: Parcelle, phase: Parcelle['phase']): Parcelle => ({ ...p, phase, depuis: m.sim.pas, fait: 0 });

/** On récolte cette part du champ : elle est aussitôt là, à manger ou à ranger. Un champ à moitié fait nourrit déjà. */
export function moissonner(m: Monde, p: Parcelle, part: number): void {
  for (const [r, q] of recolteDe(p)) {
    poserASol(m, r, q * part, p.x, p.y);
    noter(m, 'recolte', r, q * part);
  }
}
/** Le travail en cours est fini : la parcelle change. */
export function acheverParcelle(m: Monde, p: Parcelle, genre: 'becher' | 'semer' | 'desherber' | 'recolter'): void {
  switch (genre) {
    case 'becher': return remplacer(m.sim.parcelles, passer(m, p, 'bechee'));
    case 'semer':
      noter(m, 'utilise', 'graines_plants', p.graines);
      return remplacer(m.sim.parcelles, { ...passer(m, p, 'pousse'), graines: 0, croissance: 0, herbes: 0, soin: 1 });
    case 'desherber': return remplacer(m.sim.parcelles, { ...p, herbes: 0, fait: 0 });
    case 'recolter':
      // Elle a déjà été rapportée à mesure : voir `moissonner`.
      return remplacer(m.sim.parcelles, { ...passer(m, p, 'friche'), croissance: 0, herbes: 0, soin: 1 });
  }
}

/** Une heure de plus pour tous les champs. */
export function pousser(m: Monde): void {
  const dt = 1 / 24;
  m.sim.parcelles.forEach((p, i) => {
    const f = CULTURES[p.culture];
    if (!f.hiverne && (p.phase === 'pousse' || p.phase === 'mure') && m.climat.gel > CHAMP.gel) m.sim.parcelles[i] = { ...passer(m, p, 'friche'), croissance: 0, herbes: 0, soin: 1 };
    else if (p.phase === 'mure' && m.sim.pas - p.depuis > CHAMP.attente * MINUTES_JOUR) m.sim.parcelles[i] = { ...passer(m, p, 'friche'), croissance: 0, herbes: 0, soin: 1 };
    else if (p.phase === 'pousse') {
      const v = vitesse(p.culture, m.jour);
      const croissance = Math.min(1, p.croissance + (v * dt) / f.jours);
      const herbes = Math.min(1, p.herbes + CHAMP.herbes * v * dt);
      const soin = herbes > CHAMP.gene ? Math.max(0, p.soin - (CHAMP.perte * v * dt * (herbes - CHAMP.gene)) / (1 - CHAMP.gene)) : p.soin;
      const q = { ...p, croissance, herbes, soin };
      m.sim.parcelles[i] = croissance >= 1 ? passer(m, q, 'mure') : v > 0 ? q : p;
    }
  });
}

/** Les potagers et les arbres fruitiers posés par le joueur entrent dans la simulation, et en sortent avec leur objet. */
let vus: { faits: unknown; maisons: unknown; exterieurs: unknown; parcelles: unknown; fruitiers: unknown } | null = null;
export function accorderPlantations(m: Monde): void {
  const { maisons, exterieurs, simulation } = m.etat;
  if (vus && vus.faits === simulation!.faits && vus.maisons === maisons && vus.exterieurs === exterieurs && vus.parcelles === simulation!.parcelles && vus.fruitiers === simulation!.fruitiers) return;
  const objets = new Map(exterieurs.filter((e) => estFait(m.etat, e.id)).map((e) => [e.id, e]));
  let change = false;
  for (const p of [...m.sim.parcelles]) {
    if (p.exterieurId === undefined) {
      // Une maison bâtie sur un champ en prend la place ; une halle, non.
      const cases = p.cases.filter((c) => lieuSous(m.etat, { x: c.x + 0.5, y: c.y + 0.5 }) !== 'dedans');
      if (cases.length === p.cases.length) continue;
      change = true;
      if (cases.length < CHAMP.min) supprimerParcelle(m, p);
      else remplacer(m.sim.parcelles, { ...p, cases, surface: cases.length });
      continue;
    }
    const e = objets.get(p.exterieurId);
    if (e && (e.x !== p.x || e.y !== p.y)) [change] = [true, remplacer(m.sim.parcelles, { ...p, x: e.x, y: e.y })];
    if (!e) [change] = [true, supprimerParcelle(m, p)];
  }
  const potagers = new Set(m.sim.parcelles.map((p) => p.exterieurId));
  const arbres = new Set(m.sim.fruitiers.map((f) => f.id));
  for (const e of objets.values()) {
    if (e.type === 'potager' && !potagers.has(e.id)) {
      change = true;
      m.sim.parcelles.push(nouvelleParcelle(m, 'legumes', { x: e.x, y: e.y }, [], CHAMP.potager, 1, e.id));
    }
    if (Object.hasOwn(FRUITIERS, e.type) && !arbres.has(e.id)) {
      change = true;
      m.sim.fruitiers.push({ id: e.id, depuis: m.sim.pas, cueilli: 0, fait: 0 });
    }
  }
  const reste = m.sim.fruitiers.filter((f) => objets.has(f.id));
  if (reste.length !== m.sim.fruitiers.length) [change, m.sim.fruitiers] = [true, reste];
  if (!change) vus = { faits: simulation!.faits, maisons, exterieurs, parcelles: simulation!.parcelles, fruitiers: simulation!.fruitiers };
}
export function nouvelleParcelle(m: Monde, culture: IdCulture, centre: Vec, cases: readonly Vec[], surface: number, sol: number, exterieurId?: string): Parcelle {
  return {
    id: nouvelId(m, 'parcelle'), culture, priorite: 2, ...(exterieurId !== undefined && { exterieurId }), cases, x: centre.x, y: centre.y, surface, sol,
    phase: 'friche', depuis: m.sim.pas, fait: 0, graines: 0, croissance: 0, herbes: 0, soin: 1,
  };
}
/** Abandonne une parcelle : ses graines pas encore semées restent à terre, l'herbe reprendra la terre nue. */
export function supprimerParcelle(m: Monde, p: Parcelle): void {
  retirer(m.sim.parcelles, p.id);
  poserASol(m, 'graines_plants', p.graines, p.x, p.y);
  m.sim.marques.push({ id: nouvelId(m, 'marque'), genre: 'terre_nue', x: p.x, y: p.y, rayon: Math.sqrt(p.surface / Math.PI), depuis: m.sim.pas });
}
