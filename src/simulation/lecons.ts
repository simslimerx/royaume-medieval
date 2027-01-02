import { type IdMetier, METIERS } from '../donnees/metiers';
import type { EtatJeu } from '../jeu/contrat';
import type { Alerte } from './alertes';
import type { Ordre, Personne } from './contrat';
import { ID_JOUEUR } from './donnees/depart';
import { LECON, OUVRE } from './donnees/lecons';
import { SUCCESSION } from './donnees/lignee';
import { ORDRES_MAX } from './donnees/vocations';
import { lire } from './lecture';
import { minuteDesMetiers } from './metiers';
import { MINUTES_JOUR, type Monde, nouvelId, remplacer } from './monde';
import { type ResultatTache, commander } from './taches';
import { etudeDe } from './roles';
import type { Travail } from './travaux';

/**
 * Apprendre un métier : une leçon payante de quelqu'un qui le connaît (un journalier de passage, ou un de ses gens), puis la pratique. Rien
 * ici ne dépend du métier. Le savoir est `personne.metiers` : tout ce qui demande un métier s'ouvre donc de lui-même. Réglages : `donnees/lecons.ts`.
 */
export interface Lecon {
  readonly id: string;
  readonly metier: IdMetier;
  readonly maitreId: string;
  readonly nomMaitre: string;
  readonly x: number;
  readonly y: number;
  /** Pièces données, et heures faites. */
  readonly pieces: number;
  readonly fait: number;
}
export interface EtatLecons {
  readonly enCours?: Lecon;
  /** Métiers appris ainsi. */
  readonly apprises: readonly IdMetier[];
  /** La dernière finie, ou celle que le maître a dû laisser (`rendu` : pièces rendues) : on l'annonce un jour. */
  readonly derniere?: { readonly metier: IdMetier; readonly pas: number; readonly rendu?: number };
}

const etat = (m: Monde): EtatLecons => m.sim.lecons ?? { apprises: [] };
const joueurDe = (m: Monde): Personne | undefined => m.sim.personnes.find((p) => p.id === ID_JOUEUR);
/** « de forgeron » : le métier que le joueur apprend, à son genre à lui. */
const de = (metier: IdMetier): string => ((n) => `${/^[aeiouéèê]/.test(n) ? 'd’' : 'de '}${n}`)(METIERS[metier].lui ?? METIERS[metier].nom);
const ouvre = (metier: IdMetier): string => OUVRE[metier] ?? `faire les ouvrages d’un ${METIERS[metier].nom}`;
export const prixLecon = (metier: IdMetier): number => METIERS[metier].salaire * LECON.salaires;
/** Il est là, et peut enseigner. */
const present = (p: Personne): boolean => p.statut === 'solde' || p.venue?.etape === 'attendre';
const enseigne = (p: Personne, metier: IdMetier): boolean => p.id !== ID_JOUEUR && present(p) && (p.metiers[metier] ?? 0) >= LECON.maitre;
/** L'élève y va encore : son maître l'attend. */
export const attendSonEleve = (m: Monde, p: Personne): boolean => {
  const l = m.sim.lecons?.enCours;
  return l?.maitreId === p.id && !!joueurDe(m)?.ordres.some((o) => o.cle === `i:${l.id}`);
};

export function travailLecon(m: Monde, id: string): Travail | null {
  const l = m.sim.lecons?.enCours;
  return l?.id === id && l.fait < LECON.heures && m.sim.personnes.some((p) => p.id === l.maitreId && present(p)) ? { cle: `i:${id}`, genre: 'apprendre', priorite: 2, x: l.x, y: l.y, portee: 1.8, heures: LECON.heures, fait: l.fait, ensemble: 2 } : null;
}
/** Un peu de leçon. Elle n'avance que s'ils y sont tous les deux ; un de ses gens compte pour moitié de chaque côté, car lui aussi y travaille. */
export function apprendre(m: Monde, t: Travail, heures: number): boolean {
  const l = m.sim.lecons?.enCours;
  const [eleve, maitre] = [joueurDe(m), m.sim.personnes.find((p) => p.id === l?.maitreId)];
  if (!l || !eleve || !maitre) return true;
  const la = (p: Personne): boolean => p.activite.cle === t.cle && p.activite.etape === 'faire';
  const attend = maitre.venue?.etape === 'attendre' && maitre.activite.genre !== 'dormir' && Math.hypot(maitre.x - l.x, maitre.y - l.y) <= LECON.portee;
  if (!la(eleve) || !(attend || la(maitre))) return false;
  const fait = Math.min(LECON.heures, l.fait + heures * (attend ? 1 : 0.5) * (1 + etudeDe(m, eleve)));
  m.sim.lecons = { ...etat(m), enCours: { ...l, fait } };
  return fait >= LECON.heures;
}
/** Ce que l'on gagne à pratiquer, comparé à tout le monde. Un employé qui a changé de métier se fait la main aussi vite que le joueur après sa leçon. */
export const ardeurDApprenti = (m: Monde, p: Personne, metier: IdMetier): number =>
  ((p.metiers[metier] ?? 1) < LECON.maitre && (p.id === ID_JOUEUR ? m.sim.lecons?.apprises.includes(metier) : m.sim.metiersNouveaux && p.vocation === metier) ? LECON.pratique : 1) * (p.id === ID_JOUEUR && m.sim.lignee?.savoir?.includes(metier) ? SUCCESSION.vite : 1);
/** Ce qui n'a pas servi d'une leçon interrompue : les heures qui restaient, en pièces. */
export const resteDeLaLecon = (l: { readonly pieces: number; readonly fait: number }): number => Math.round(l.pieces * (1 - l.fait / LECON.heures));
/** Au début de chaque minute, quand personne n'est en train d'agir : la leçon est finie, le métier est su ; ou le maître s'en est allé, et il rend ce qui n'a pas servi. */
export function tenirLecons(m: Monde): void {
  if (m.sim.metiersNouveaux) minuteDesMetiers(m);
  const l = m.sim.lecons?.enCours;
  if (!l) return;
  const eleve = joueurDe(m);
  if (eleve && l.fait >= LECON.heures) {
    remplacer(m.sim.personnes, { ...eleve, metiers: { ...eleve.metiers, [l.metier]: Math.max(eleve.metiers[l.metier] ?? 0, LECON.habilete) } });
    m.sim.lecons = { apprises: [...etat(m).apprises.filter((x) => x !== l.metier), l.metier], derniere: { metier: l.metier, pas: m.sim.pas } };
    return;
  }
  if (m.sim.personnes.some((p) => p.id === l.maitreId && present(p))) return;
  const rendu = resteDeLaLecon(l);
  m.sim.pieces += rendu;
  m.sim.lecons = { apprises: etat(m).apprises, derniere: { metier: l.metier, pas: m.sim.pas, rendu } };
}
export function alertesLecon(m: Monde): Alerte[] {
  const d = m.sim.lecons?.derniere;
  if (!d || m.sim.pas - d.pas >= MINUTES_JOUR) return [];
  return [{ id: 'lecon', niveau: 'info', phrase: d.rendu === undefined ? `Tu connais le métier ${de(d.metier)} : tu peux ${ouvre(d.metier)}. Lentement d’abord : la main vient en travaillant.` : `Ta leçon est interrompue, celui qui te l’apprenait est parti. Il t’a rendu ${d.rendu} pièces.` }];
}

export interface OffreLecon {
  personneId: string;
  nom: string;
  metier: IdMetier;
  /** « Leçon de forgeron ». */
  titre: string;
  pieces: number;
  heures: number;
  /** Ce qu'elle ouvre, en une phrase. */
  ouvre: string;
  faisable: boolean;
  raison?: string;
  /** 0..1 : elle est commencée ; la redemander la reprend, sans repayer. */
  avancement?: number;
}
function refus(m: Monde, p: Personne | undefined, metier: IdMetier): string | null {
  const l = m.sim.lecons?.enCours;
  if (!p || !enseigne(p, metier)) return 'Cette personne ne peut pas t’apprendre ce métier.';
  if (joueurDe(m)?.metiers[metier] !== undefined) return 'Tu connais déjà ce métier : c’est en travaillant que tu progresseras.';
  if (l && (l.maitreId !== p.id || l.metier !== metier)) return 'Finis d’abord la leçon commencée.';
  return !l && m.sim.pieces < prixLecon(metier) ? `Il te manque ${Math.ceil(prixLecon(metier) - m.sim.pieces)} pièces pour cette leçon.` : null;
}
const offre = (m: Monde, p: Personne, metier: IdMetier): OffreLecon => {
  const raison = refus(m, p, metier);
  const l = m.sim.lecons?.enCours;
  return { personneId: p.id, nom: p.nom, metier, titre: `Leçon ${de(metier)}`, pieces: prixLecon(metier), heures: LECON.heures, ouvre: `Tu pourras ${ouvre(metier)}.`, faisable: !raison, ...(raison && { raison }), ...(l?.maitreId === p.id && l.metier === metier && { avancement: l.fait / LECON.heures }) };
};
/** Les leçons que l'on peut recevoir aujourd'hui : de chacun, les métiers que l'on ne connaît pas encore. Sans vrais outils : rien. */
export function lecons(recu: EtatJeu): OffreLecon[] {
  const m = lire(recu);
  const moi = m && joueurDe(m);
  if (!m?.sim.outils || !moi || m.sim.seulement) return [];
  return m.sim.personnes.flatMap((p) => (Object.keys(p.metiers) as IdMetier[]).filter((x) => enseigne(p, x) && moi.metiers[x] === undefined).map((x) => offre(m, p, x)));
}
/** Paie la leçon et y va tout de suite ; redemandée, la reprend. Un de ses gens vient aussi, s'il entend. */
export const prendreLecon = (recu: EtatJeu, personneId: string, metier: IdMetier): ResultatTache =>
  commander(recu, (m) => {
    const p = m.sim.personnes.find((x) => x.id === personneId);
    const moi = joueurDe(m);
    if (!m.sim.outils || !moi || m.sim.seulement) return { raison: 'On n’apprend pas encore de métier.' };
    const raison = refus(m, p, metier);
    if (raison || !p) return { raison: raison! };
    if (p.ordres.length >= ORDRES_MAX || moi.ordres.length >= ORDRES_MAX) return { raison: 'Cela fait déjà beaucoup d’ordres : attends qu’ils soient finis.' };
    let l = etat(m).enCours;
    if (!l) {
      // Près de celui qui attend ; un de ses gens se déplace jusqu'à l'élève.
      const ou = p.statut === 'solde' ? moi : p;
      l = { id: nouvelId(m, 'lecon'), metier, maitreId: p.id, nomMaitre: p.nom, x: ou.x, y: ou.y, pieces: prixLecon(metier), fait: 0 };
      m.sim.pieces -= l.pieces;
      m.sim.lecons = { ...etat(m), enCours: l };
    }
    const cle = `i:${l.id}`;
    for (const q of p.statut === 'solde' ? [moi, p] : [moi]) {
      const ordre: Ordre = { id: nouvelId(m, 'ordre'), donnePar: ID_JOUEUR, transmis: true, presse: true, genre: 'travailler', cle };
      remplacer(m.sim.personnes, { ...q, ordres: [ordre, ...q.ordres.filter((o) => o.cle !== cle)] });
    }
    return undefined;
  });

/** Relit une sauvegarde. Ce qui est illisible est laissé. */
export function relireLecons(v: unknown): EtatLecons | undefined {
  const objet = (x: unknown): Record<string, unknown> | null => (typeof x === 'object' && x !== null && !Array.isArray(x) ? (x as Record<string, unknown>) : null);
  const nombre = (x: unknown): number => (typeof x === 'number' && Number.isFinite(x) && x > 0 ? x : 0);
  const metier = (x: unknown): IdMetier | null => (typeof x === 'string' && Object.hasOwn(METIERS, x) ? (x as IdMetier) : null);
  const o = objet(v);
  if (!o) return undefined;
  const [l, d] = [objet(o['enCours']), objet(o['derniere'])];
  const [ml, md] = [metier(l?.['metier']), metier(d?.['metier'])];
  return {
    apprises: (Array.isArray(o['apprises']) ? o['apprises'] : []).flatMap((x) => metier(x) ?? []),
    ...(l && ml && typeof l['id'] === 'string' && typeof l['maitreId'] === 'string' && { enCours: { id: l['id'], metier: ml, maitreId: l['maitreId'], nomMaitre: typeof l['nomMaitre'] === 'string' ? l['nomMaitre'] : '', x: nombre(l['x']), y: nombre(l['y']), pieces: nombre(l['pieces']), fait: nombre(l['fait']) } }),
    ...(d && md && { derniere: { metier: md, pas: nombre(d['pas']), ...(typeof d['rendu'] === 'number' && { rendu: nombre(d['rendu']) }) } }),
  };
}
