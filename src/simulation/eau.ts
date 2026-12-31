import { JOURS_ANNEE, JOURS_SAISON, SAISONS } from '../carte/contrat';
import type { EtatJeu, ExterieurPose } from '../jeu/contrat';
import { rayonGenant } from '../modele/regles';
import { hacher } from '../rendu/alea';
import type { Vec } from '../rendu/contrat';
import { estFait } from './bati';
import type { Cuisine } from './cuisine-etat';
import type { Parcelle, Personne } from './contrat';
import { EAU, SECHERESSE } from './donnees/eau';
import { TOUTES_CULTURES } from './donnees/cultures';
import { coutEn } from './grille';
import { DT, MINUTES_JOUR, type Monde, RIEN, grille, memoire, remplacer, vue } from './monde';
import { eauLaPlusProche, estEau } from './terre';

/** L'eau des champs : les périodes sèches, la soif des plantes, et l'arrosage au seau. */

// ───────────── Les périodes sèches ─────────────

/** Une période sèche, en jours depuis le début de la partie. */
export interface Periode { debut: number; fin: number }
/** Les périodes sèches d'une année (0 : la première). Toujours les mêmes pour un pays donné. */
export function periodesSeches(graine: number, annee: number): Periode[] {
  const res: Periode[] = [];
  let debutSaison = annee * JOURS_ANNEE;
  for (const [i, s] of SAISONS.entries()) {
    const longueur = JOURS_SAISON[s];
    const h = (k: number): number => hacher(graine, annee + 1, i, 70 + k);
    // Jamais la première saison d'un pays neuf.
    if (!(annee === 0 && i === 0) && h(0) < SECHERESSE.chance[s]) {
      const [a, b] = annee === 0 ? SECHERESSE.premiereAnnee : SECHERESSE.duree;
      const duree = a + Math.floor(h(1) * (b - a + 1));
      const debut = debutSaison + 1 + Math.floor(h(2) * Math.max(1, longueur - duree - 1));
      res.push({ debut, fin: debut + duree });
    }
    debutSaison += longueur;
  }
  return res;
}
type Reglee = { etat: Pick<EtatJeu, 'carte'>; sim: { cuisine?: Cuisine; pas: number }; jour: number };
/** La période sèche en cours, ou la prochaine de l'année ; null s'il n'y en a pas, ou si le réglage est éteint. */
export function prochainePeriode(m: Reglee): Periode | null {
  const { cuisine } = m.sim;
  if (!cuisine || !m.etat.carte) return null;
  // Un pays ancien qui allume ce réglage a quelques jours tranquilles.
  const calme = m.jour - (m.sim.pas - cuisine.depuis) / MINUTES_JOUR + SECHERESSE.repit;
  const annee = Math.floor(m.jour / JOURS_ANNEE);
  return [annee, annee + 1].flatMap((a) => periodesSeches(m.etat.carte!.graine, a)).find((p) => p.fin > m.jour && p.debut >= calme) ?? null;
}
export const faitSec = (m: Reglee): boolean => secVu([m.sim.cuisine?.depuis, m.sim.pas, m.jour, m.etat.carte?.graine], () => {
  const p = prochainePeriode(m);
  return !!p && p.debut <= m.jour;
});
const secVu = memoire<boolean>();

// ───────────── La soif ─────────────

/** Ce champ garde-t-il son fond d'eau, tout près d'une rivière, d'un lac ou d'un canal ? */
export const presDeLEau = (m: Monde, p: Vec): boolean => eauLaPlusProche(vue(m), p, EAU.proche) !== null;
export const estArrose = (pas: number, p: Pick<Parcelle, 'arrose'>): boolean => (p.arrose ?? 0) > pas;
/** Une heure de plus pour la soif d'un champ. L'objet reçu s'il n'y a rien à changer. */
export function assoiffer(m: Monde, p: Parcelle, sec: boolean, heures: number): Parcelle {
  const avant = p.soif ?? 0;
  const seche = sec && p.phase === 'pousse' && !estArrose(m.sim.pas, p);
  if (!seche && !avant) return p;
  const part = TOUTES_CULTURES[p.culture].soif * (presDeLEau(m, p) ? EAU.partProche : 1);
  const soif = Math.max(0, Math.min(1, avant + (seche ? (part * heures) / 24 / SECHERESSE.assoiffer : -heures / 24 / SECHERESSE.remettre)));
  const { soif: _soif, ...reste } = p;
  if (!soif) return reste;
  // Négligé longtemps, il perd un peu de sa récolte, jamais tout.
  const soin = soif > SECHERESSE.souffre && seche ? Math.min(p.soin, Math.max(SECHERESSE.reste, p.soin - (SECHERESSE.perte * heures) / 24)) : p.soin;
  return { ...reste, soif, soin };
}
/** À quelle vitesse il pousse encore. */
export const vitesseAssoiffee = (p: Pick<Parcelle, 'soif'>): number => 1 - SECHERESSE.ralenti * (p.soif ?? 0);

// ───────────── Arroser ─────────────

/** La rive la plus proche où remplir son seau, rivière, lac, étang ou canal : une case où l'on se tient, au bord de l'eau. */
function rive(m: Monde, p: Vec, loin: number): Vec | null {
  const eau = eauLaPlusProche(vue(m), p, loin);
  if (!eau) return null;
  const g = grille(m);
  let mieux: Vec | null = null;
  let d = Infinity;
  for (let dy = -2; dy <= 2; dy++) for (let dx = -2; dx <= 2; dx++) {
    const q = { x: eau.x + dx, y: eau.y + dy };
    const e = Math.hypot(dx, dy) * 3 + Math.hypot(q.x - p.x, q.y - p.y);
    if (e < d && coutEn(g, q) > 0 && !estEau(m.etat, q)) [mieux, d] = [q, e];
  }
  return mieux;
}
const puits = memoire<readonly ExterieurPose[]>();
/** Les puits bâtis, dans l'ordre où on les a posés. Gardés tant que rien dehors n'est posé, retiré ni fini. */
export const puitsBatis = (etat: EtatJeu): readonly ExterieurPose[] => puits([etat.exterieurs, etat.simulation?.faits], () => etat.exterieurs.filter((e) => EAU.puits.includes(e.type) && estFait(etat, e.id)));
export interface PointDEau extends Vec { portee: number; genre: 'puits' | 'rive' }
/** Où puiser pour ce champ : le puits ou la rive, au plus proche. Null : rien à `loin` mètres. `permis` : écarte un endroit qu'on n'a pas pu atteindre (`soif.ts`). */
export function pointDEau(m: Monde, p: Vec, loin: number = EAU.loin, permis: (q: PointDEau) => boolean = () => true): PointDEau | null {
  let mieux: PointDEau | null = null;
  let d = loin;
  for (const e of puitsBatis(m.etat)) {
    const q: PointDEau = { x: e.x, y: e.y, portee: rayonGenant(e) + 0.95, genre: 'puits' };
    const k = Math.hypot(e.x - p.x, e.y - p.y);
    if (k < d && permis(q)) [mieux, d] = [q, k];
  }
  const b = rive(m, p, loin);
  const q: PointDEau | null = b && { ...b, portee: 0.9, genre: 'rive' };
  if (q && Math.hypot(q.x - p.x, q.y - p.y) < d && permis(q)) mieux = q;
  return mieux;
}
/** Y a-t-il lieu d'arroser ce champ maintenant ? */
export const aArroser = (m: Monde, p: Parcelle): boolean => !!m.sim.cuisine && p.phase === 'pousse' && !estArrose(m.sim.pas, p) && faitSec(m);
/** Pourquoi pas, en une phrase ; null : il peut l'être. */
export function refusArroser(m: Monde, p: Parcelle): string | null {
  if (!m.sim.cuisine || p.phase !== 'pousse') return 'Rien ne pousse ici pour le moment : il n’y a rien à arroser.';
  if (estArrose(m.sim.pas, p)) return 'La terre est encore humide : ce champ n’a pas besoin d’eau.';
  if (!faitSec(m)) return 'Il pleut assez : ce champ n’a pas besoin d’eau.';
  return pointDEau(m, p) ? null : 'L’eau est trop loin pour arroser ce champ : bâtis un puits à côté, ou sème le prochain plus près de la rivière.';
}
/** Mètres carrés arrosés en plus. Rend vrai quand tout le champ l'est. */
function mouiller(m: Monde, p: Parcelle, surface: number): boolean {
  const c = m.sim.cuisine!;
  const fait = (c.arrosages[p.id] ?? 0) + surface;
  const { [p.id]: _avant, ...autres } = c.arrosages;
  const fini = fait >= p.surface - RIEN;
  m.sim.cuisine = { ...c, arrosages: fini ? autres : { ...autres, [p.id]: fait } };
  if (fini) remplacer(m.sim.parcelles, { ...p, arrose: m.sim.pas + EAU.tient * MINUTES_JOUR });
  return fini;
}
type Rejoindre = (p: Personne, but: Vec & { portee: number }) => { ou: 'la' | 'route' | 'impossible'; p: Personne };
/**
 * Une minute à arroser : remplir ses seaux, puis verser case après case. `activite.reste` : mètres carrés d'eau qu'il a encore dans ses seaux.
 * `force` : habileté et vigueur. Null : le travail est fini. « impossible » : on n'y arrive pas à pied.
 */
export function arroser(m: Monde, p: Personne, parcelleId: string, ici: Vec & { portee: number }, force: number, rejoindre: Rejoindre): Personne | 'impossible' | null {
  const champ = m.sim.parcelles.find((x) => x.id === parcelleId);
  if (!champ || !aArroser(m, champ)) return null;
  const a = p.activite;
  const seau = a.reste ?? 0;
  if (seau <= RIEN) {
    const eau = pointDEau(m, champ);
    if (!eau) return null;
    const r = rejoindre(p, eau);
    if (r.ou === 'impossible') return 'impossible';
    if (r.ou === 'route') return { ...r.p, activite: { ...a, etape: 'aller' } };
    return { ...r.p, activite: { ...a, etape: 'aller', reste: EAU.seau } };
  }
  const surPlace = a.etape === 'faire' && Math.hypot(ici.x - p.x, ici.y - p.y) <= 6;
  const r = rejoindre(p, ici);
  if (r.ou === 'impossible' && !surPlace) return 'impossible';
  if (r.ou === 'route' && !surPlace) return { ...r.p, activite: { ...a, etape: 'aller' } };
  const verse = Math.min(seau, (force * DT) / EAU.heures);
  if (mouiller(m, champ, verse)) return null;
  return { ...r.p, activite: { ...a, etape: 'faire', reste: seau - verse } };
}
/** Le champ a disparu, ou il pleut de nouveau : on oublie ce qui était commencé. */
export function oublierArrosages(m: Monde): void {
  const c = m.sim.cuisine;
  if (!c || !Object.keys(c.arrosages).length) return;
  const sec = faitSec(m);
  const reste = Object.entries(c.arrosages).filter(([id]) => sec && m.sim.parcelles.some((p) => p.id === id && p.phase === 'pousse'));
  if (reste.length !== Object.keys(c.arrosages).length) m.sim.cuisine = { ...c, arrosages: Object.fromEntries(reste) };
}

// ───────────── Pour l'écran ─────────────

export interface Secheresse {
  /** Il fait sec en ce moment. */
  enCours: boolean;
  /** Jours avant qu'elle n'arrive (0 : en cours), et jours qu'elle durera encore, ou en tout si elle n'est pas là. */
  dans: number;
  reste: number;
  /** Champs qui ont soif, le plus assoiffé d'abord. */
  champs: readonly { parcelleId: string; soif: number; eau: boolean }[];
  phrase: string;
}
const jours = (n: number): string => `${n} jour${n > 1 ? 's' : ''}`;
/** La période sèche en cours, ou celle qu'on annonce ; null quand rien n'est en vue. */
export function secheresseDe(m: Monde): Secheresse | null {
  const p = prochainePeriode(m);
  if (!p || p.debut - m.jour > SECHERESSE.annonce) return null;
  const enCours = p.debut <= m.jour;
  const dans = enCours ? 0 : Math.max(1, Math.ceil(p.debut - m.jour));
  const reste = Math.max(1, Math.ceil(p.fin - Math.max(m.jour, p.debut)));
  const pousse = m.sim.parcelles.filter((x) => x.phase === 'pousse');
  const champs = pousse.filter((x) => (x.soif ?? 0) >= SECHERESSE.visible && !estArrose(m.sim.pas, x)).map((x) => ({ parcelleId: x.id, soif: x.soif!, eau: pointDEau(m, x) !== null })).sort((a, b) => b.soif - a.soif);
  const premier = champs.find((x) => x.eau) ?? champs[0];
  const champ = premier && m.sim.parcelles.find((x) => x.id === premier.parcelleId)!;
  const de = champ && TOUTES_CULTURES[champ.culture].mots;
  const phrase = !enCours ? `Il fera sec dans ${jours(dans)}, pendant ${jours(reste)} environ : sème près de la rivière, ou garde du temps pour arroser.`
    : !premier ? `Il fait sec encore ${jours(reste)} : tes champs tiennent bon.`
    : premier.eau ? `Il fait sec : arrose ton champ ${de!.de}, ou sème plus près de la rivière.`
    : `Il fait sec et l’eau est loin de ton champ ${de!.de} : il pousse moins vite, mais la pluie revient dans ${jours(reste)}. Sème le prochain plus près de la rivière.`;
  return { enCours, dans, reste, champs, phrase };
}
