import { JOURS_ANNEE, JOURS_SAISON, SAISONS, type Saison } from '../carte/contrat';
import { hacher } from '../rendu/alea';
import { GELEE, HEURES, JOURS_DE, MONTEE, NUAGEUX, PLUIE_LONGUE, type Temps } from './donnees/meteo';
import { TEMPETE } from './donnees/usure';
import { periodesSeches } from './eau';
import { tempetesDe } from './usure';

/**
 * Le calendrier du ciel. Tout y sort du numéro du pays et de la date, par un hachage à part (sel 401 et suivants) : aucun autre tirage du jeu n'en est
 * décalé, et deux lectures du même jour disent toujours la même chose. Rien ici ne lit la partie : `meteo.ts` décide de ce qui compte.
 */
export interface CielDuJour {
  readonly temps: Temps;
  /** Heures du jour où il se montre, et sa force au plus haut, 0..1. Beau et nuageux : toute la journée. */
  readonly debut: number;
  readonly fin: number;
  readonly force: number;
  /** Où va le vent (rad). */
  readonly vers: number;
  /** Il gèle ce matin-là, au printemps. */
  readonly gelee?: true;
}
const SEL = 401;
const entre = (b: readonly [number, number], h: number): number => b[0] + (b[1] - b[0]) * h;

function composer(graine: number, annee: number): CielDuJour[] {
  const premier = annee * JOURS_ANNEE;
  const h = (jour: number, k: number): number => hacher(graine, jour + 1, k, SEL);
  const secs = new Set(periodesSeches(graine, annee).flatMap((p) => Array.from({ length: p.fin - p.debut }, (_, i) => p.debut + i)));
  const tempetes = new Set(tempetesDe(graine, annee + 1));
  const jours: CielDuJour[] = [];
  const poser = (jour: number, temps: Temps): void => {
    const vers = h(jour, 5) * Math.PI * 2;
    // La tempête garde son vent à elle (`tempeteDe`).
    if (temps === 'tempete') return void (jours[jour - premier] = { temps, debut: TEMPETE.debut, fin: TEMPETE.debut + TEMPETE.duree, force: 1, vers: (hacher(graine, jour, 9, 317) * 2 + 1) * Math.PI });
    if (temps !== 'pluie' && temps !== 'orage' && temps !== 'neige' && temps !== 'vent' && temps !== 'brume') return void (jours[jour - premier] = { temps, debut: 0, fin: 24, force: temps === 'nuage' ? 0.5 : 0, vers });
    if (temps === 'pluie' && h(jour, 6) < PLUIE_LONGUE.chance) return void (jours[jour - premier] = { temps, debut: PLUIE_LONGUE.des, fin: PLUIE_LONGUE.fin, force: PLUIE_LONGUE.force, vers });
    const f = HEURES[temps];
    const duree = entre(f.duree, h(jour, 7));
    const debut = f.des + h(jour, 8) * Math.max(0, f.avant - f.des - duree);
    // Au quart d'heure : ce que l'annonce dit et ce que l'on voit tombent d'accord.
    jours[jour - premier] = { temps, debut: Math.round(debut * 4) / 4, fin: Math.round((debut + duree) * 4) / 4, force: entre(f.force, h(jour, 9)), vers };
  };
  let debut = premier;
  for (const [i, s] of SAISONS.entries()) {
    const longueur = JOURS_SAISON[s];
    const tous = Array.from({ length: longueur }, (_, k) => debut + k);
    // Une nuit froide demande un ciel clair, la veille aussi.
    const gel = s === 'printemps' && annee > 0 && hacher(graine, annee + 1, 2, SEL + 1) < GELEE.chance ? premier + GELEE.jours[0] + Math.floor(hacher(graine, annee + 1, 3, SEL + 1) * (GELEE.jours[1] - GELEE.jours[0] + 1)) : null;
    const libres = tous.filter((j) => !secs.has(j) && !tempetes.has(j) && j !== gel && j + 1 !== gel).sort((a, b) => h(a, 1) - h(b, 1) || a - b);
    const { orage: [a, b], ...n } = JOURS_DE[s as Saison];
    const orages = a + Math.floor(hacher(graine, annee + 1, 10 + i, SEL + 1) * (b - a + 1));
    // Jamais de gros temps le premier printemps d'un pays : de la pluie à la place.
    const premiers = annee === 0 && s === 'printemps';
    const liste: Temps[] = [...Array<Temps>(orages).fill(premiers ? 'pluie' : 'orage'), ...(['pluie', 'neige', 'vent', 'brume'] as const).flatMap((t) => Array<Temps>(n[t]).fill(t))];
    for (const j of tous) poser(j, secs.has(j) ? 'sec' : tempetes.has(j) ? 'tempete' : h(j, 2) < NUAGEUX && j !== gel ? 'nuage' : 'beau');
    libres.slice(0, liste.length).forEach((j, k) => poser(j, liste[k]!));
    if (gel !== null) jours[gel - premier] = { ...jours[gel - premier]!, gelee: true };
    debut += longueur;
  }
  return jours;
}
const annees = new Map<string, readonly CielDuJour[]>();
let derniere: { graine: number; annee: number; jours: readonly CielDuJour[] } | null = null;
/** Le ciel des quarante-huit jours d'une année (0 : la première). On le demande à chaque minute : la dernière année lue se rend sans rien chercher. */
export function cielDeLAnnee(graine: number, annee: number): readonly CielDuJour[] {
  if (derniere?.graine === graine && derniere.annee === annee) return derniere.jours;
  const cle = `${graine},${annee}`;
  let r = annees.get(cle);
  if (!r) {
    if (annees.size > 40) annees.clear();
    annees.set(cle, (r = composer(graine, annee)));
  }
  derniere = { graine, annee, jours: r };
  return r;
}
/** Le ciel d'un jour, compté depuis le début de la partie (0 : le premier). */
export const cielDu = (graine: number, jour: number): CielDuJour => cielDeLAnnee(graine, Math.floor(jour / JOURS_ANNEE))[((jour % JOURS_ANNEE) + JOURS_ANNEE) % JOURS_ANNEE]!;
/** Sa force à cette heure : il se lève, tient, puis passe. */
export function forceA(c: CielDuJour, heure: number): number {
  if (c.temps === 'beau' || c.temps === 'sec') return 0;
  if (c.temps === 'nuage') return c.force;
  if (heure <= c.debut || heure >= c.fin) return 0;
  // La tempête garde sa courbe à elle (`tempeteDe`).
  if (c.temps === 'tempete') return Math.sin((Math.PI * (heure - c.debut)) / (c.fin - c.debut));
  return c.force * Math.min(1, (heure - c.debut) / MONTEE.debut, (c.fin - heure) / MONTEE.fin);
}
