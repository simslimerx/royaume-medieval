import { dansLaZone } from './zone-peinte';
import { BABILLARD } from './donnees/vocations';
import type { IdMetier } from '../donnees/metiers';
import { METIERS } from '../donnees/metiers';
import type { EtatJeu } from '../jeu/contrat';
import { estFait } from './bati';
import type { Avis, GenreTravail, Consigne, Ordre, Personne, Priorite } from './contrat';
import { ID_JOUEUR } from './donnees/depart';
import { AVIS_MAX, CONTRAT, ZONE } from './donnees/embauche';
import { TRAVAUX } from './donnees/travaux';
import { type Attrait, attraitDe, couchages, embaucher, estFemme, sEnAller } from './embauche';
import { panneau } from './avis';
import type { Sauvage } from '../carte/contrat';
import { estAMoi, estBuisson } from '../modele';
import { sauvagesPres } from '../modele/monde';
import type { Vec } from '../rendu/contrat';
import { lire } from './lecture';
import { repondA, tousLesTravaux } from './travaux';
import { type Monde, MINUTES_JOUR, nouvelId, remplacer } from './monde';
import { entend, faceAFace } from './ordres';
import { type ResultatTache, commander } from './taches';

/** Les commandes du joueur envers ses gens : engager, payer, renvoyer, et ce qu'il affiche au babillard. */

const tropLoin = (p: Personne): string => (estFemme(p) ? 'Elle n’entend pas : approche-toi d’elle.' : 'Il n’entend pas : approche-toi de lui.');
const pres = (m: Monde, p: Personne): boolean => entend(m, p, ID_JOUEUR);
const salaireLisible = (n: number): boolean => Number.isInteger(n) && n >= 0 && n <= CONTRAT.salaireMax;

/** Peut-on accueillir quelqu'un, et sinon que faut-il ? Pour la page Royaume. */
export function attrait(etat: EtatJeu): Attrait | null {
  const m = lire(etat);
  return m && !m.sim.seulement ? attraitDe(m) : null;
}
/** Où dormira-t-il ? `dePlus` : lui, quand il n'est pas encore des nôtres. Vide : il y a un lit. */
const sansLit = (m: Monde, p: Personne, dePlus: number): string =>
  couchages(m.etat) < m.sim.personnes.filter((x) => x.statut !== 'libre').length + dePlus ? ` ${p.nom} n’a pas de lit : pose-en un sous un toit, ou une hutte, sinon ${estFemme(p) ? 'elle' : 'il'} partira.` : '';
/** Engage un journalier qui se présente. `salaire` : pièces par jour ; 0, nourri et logé. Sans être face à lui, c'est refusé ; avec `aller`, le personnage va d'abord lui parler (`avis` le dit), et l'engage en arrivant. */
export const engager = (etat: EtatJeu, personneId: string, options: { salaire?: number; aller?: true } = {}): ResultatTache =>
  commander(etat, (m) => {
    const p = m.sim.personnes.find((x) => x.id === personneId);
    const { salaire = 0 } = options;
    if (!p) return { raison: 'Cette personne n’est plus là.' };
    if (p.statut !== 'libre') return { raison: `${p.nom} travaille déjà pour toi.` };
    if (!p.venue || p.venue.etape === 'repartir') return { raison: `${p.nom} ne cherche pas de travail.` };
    if (!salaireLisible(salaire)) return { raison: `Propose un salaire de 0 à ${CONTRAT.salaireMax} pièces par jour.` };
    const enFace = faceAFace(m, m.sim.personnes.find((x) => x.id === ID_JOUEUR)!, p);
    if (!enFace && !options.aller) return { raison: tropLoin(p) };
    if (!enFace) {
      // Il va lui parler, et l'engage en arrivant.
      if (salaire > m.sim.pieces) return { raison: 'Tu n’as pas de quoi payer sa première journée.' };
      const joueur = m.sim.personnes.find((x) => x.id === ID_JOUEUR)!;
      const ordre: Ordre = { id: nouvelId(m, 'ordre'), donnePar: ID_JOUEUR, transmis: true, genre: 'prevenir', personneId, embauche: { salaire } };
      remplacer(m.sim.personnes, { ...joueur, ordres: [ordre, ...joueur.ordres.filter((o) => o.personneId !== personneId)], ...(joueur.activite.halte && { activite: { genre: 'oisif', etape: 'faire' } }) });
      return { avis: `Ton personnage va parler à ${p.nom}, et l’engagera en arrivant.${sansLit(m, p, 1)}` };
    }
    const faute = embaucher(m, p, salaire);
    if (faute) return { raison: faute };
    const avis = sansLit(m, p, 0).trim();
    return avis ? { avis } : undefined;
  });
const aMoi = (m: Monde, id: string): Personne | { raison: string } => {
  const p = m.sim.personnes.find((x) => x.id === id);
  if (p?.parente) return { raison: `${p.nom} est de ta famille : ni salaire, ni renvoi.` };
  return p?.statut === 'solde' && p.contrat ? p : { raison: 'Cette personne ne travaille pas pour toi.' };
};
/** Change son salaire à partir de demain. */
export const reglerSalaire = (etat: EtatJeu, personneId: string, salaire: number): ResultatTache =>
  commander(etat, (m) => {
    const p = aMoi(m, personneId);
    if ('raison' in p) return p;
    if (!salaireLisible(salaire)) return { raison: `Propose un salaire de 0 à ${CONTRAT.salaireMax} pièces par jour.` };
    if (!pres(m, p)) return { raison: tropLoin(p) };
    // Passer à nourri et logé n'efface pas ce qu'on lui doit : les jours en retard se paient d'abord.
    if (du(m, p) > 0 && salaire < p.contrat!.salaire) return { raison: `Paie d’abord à ${p.nom} ce que tu lui dois.` };
    return remplacer(m.sim.personnes, { ...p, contrat: { ...p.contrat!, salaire, payeJusqua: Math.max(p.contrat!.payeJusqua, p.contrat!.salaire ? 0 : m.sim.pas) } });
  });
/** Pièces dues pour les jours déjà travaillés sans paie. */
const du = (m: Pick<Monde, 'sim'>, p: Personne): number => (p.contrat?.salaire ? Math.max(0, Math.ceil((m.sim.pas - p.contrat.payeJusqua) / MINUTES_JOUR)) * p.contrat.salaire : 0);
export const ceQuOnDoit = (etat: EtatJeu, personneId: string): number => {
  const p = etat.simulation?.personnes.find((x) => x.id === personneId);
  return p ? du({ sim: etat.simulation! } as Pick<Monde, 'sim'>, p) : 0;
};
/** Paie d'avance tant de jours (les retards d'abord). La paie se fait sinon toute seule, chaque jour, tant qu'il y a des pièces. */
export const payer = (etat: EtatJeu, personneId: string, jours = 1): ResultatTache =>
  commander(etat, (m) => {
    const p = aMoi(m, personneId);
    if ('raison' in p) return p;
    const c = p.contrat!;
    if (!c.salaire) return { raison: `${p.nom} est ${estFemme(p) ? 'nourrie et logée' : 'nourri et logé'} : tu ne lui dois pas de pièces.` };
    if (!(Number.isInteger(jours) && jours > 0 && jours <= 30)) return { raison: 'Choisis de un à trente jours.' };
    if (m.sim.pieces < jours * c.salaire) return { raison: `Il te manque ${Math.ceil(jours * c.salaire - m.sim.pieces)} pièces.` };
    m.sim.pieces -= jours * c.salaire;
    remplacer(m.sim.personnes, { ...p, contrat: { ...c, payeJusqua: c.payeJusqua + jours * MINUTES_JOUR } });
    return undefined;
  });
/** Renvoie quelqu'un. Il pose ce qu'il porte et quitte le pays. */
export const renvoyer = (etat: EtatJeu, personneId: string): ResultatTache =>
  commander(etat, (m) => {
    const p = aMoi(m, personneId);
    if ('raison' in p) return p;
    if (!pres(m, p)) return { raison: tropLoin(p) };
    const reste = du(m, p);
    if (reste > m.sim.pieces) return { raison: `Paie-lui d’abord ce que tu lui dois : ${reste} pièces.` };
    m.sim.pieces -= reste;
    remplacer(m.sim.personnes, sEnAller(m, p, `${p.nom} s’en va : tu l’as ${estFemme(p) ? 'renvoyée' : 'renvoyé'}.`));
    return undefined;
  });

// ───────────── Le babillard ─────────────

/** Le rond que trace le doigt, du centre au bord, pour un ordre permanent ou un avis : au moins `ZONE.min` mètres, au plus `ZONE.max`. */
export const zoneAuDoigt = (centre: Vec, bord: Vec): NonNullable<Consigne['zone']> => ({ x: centre.x, y: centre.y, rayon: Math.min(ZONE.max, Math.max(ZONE.min, Math.hypot(bord.x - centre.x, bord.y - centre.y))) });
/** Ce qu'il y a à faire là pour ces travaux, à montrer pendant le geste : arbres, rochers et buissons à soi, et travaux déjà en attente. */
export function aFaireDans(etat: EtatJeu, c: Consigne): number {
  const m = lire(etat);
  if (!m) return 0;
  const attente = tousLesTravaux(m).filter((t) => repondA(t, c)).length;
  if (!c.zone) return attente;
  const { zone } = c;
  const { x, y, rayon } = zone;
  const vises = new Set(m.sim.taches.map((t) => t.sauvageId));
  const sorte = (s: Sauvage): GenreTravail | null => (s.sorte === 'arbre' ? 'abattre' : s.sorte === 'rocher' ? 'enlever_rocher' : estBuisson(s) ? 'debroussailler' : null);
  return attente + sauvagesPres(etat, { x0: x - rayon, y0: y - rayon, x1: x + rayon, y1: y + rayon }, 0).filter((s) => {
    const g = sorte(s);
    return g !== null && c.travaux.includes(g) && dansLaZone(zone, s) && estAMoi(etat, s.x, s.y) && !vises.has(s.id);
  }).length;
}
export interface DemandeAvis {
  /** Comme un ordre permanent. Sans zone ni champ : toute la zone du panneau. */
  travail: Consigne;
  /** Revient chaque jour ; sinon la feuille s'en va une fois le travail fait. */
  permanent?: boolean;
  priorite?: Priorite;
  /** Gens utiles ensemble. */
  bras?: number;
  /** Réservé à ce métier. */
  metier?: IdMetier;
}
/** Prépare une feuille. Elle ne vaut qu'une fois clouée, par ton personnage ou par l'intendant du panneau. */
export const preparerAvis = (etat: EtatJeu, babillardId: string, d: DemandeAvis): ResultatTache & { avisId?: string } =>
  commander(etat, (m) => {
    const e = panneau(m.etat, babillardId);
    if (!e) return { raison: 'Ce babillard n’existe plus.' };
    if (!m.sim.visiteurs) return { raison: 'Personne ne lit encore les avis.' };
    if (m.sim.seulement || !estFait(m.etat, e.id)) return { raison: 'Ce babillard n’est pas encore bâti.' };
    if ((m.sim.avis ?? []).filter((a) => a.babillardId === babillardId).length >= AVIS_MAX) return { raison: `Le panneau est plein : ${AVIS_MAX} feuilles au plus.` };
    if (d.travail.zone && !(Number.isFinite(d.travail.zone.x) && Number.isFinite(d.travail.zone.y) && d.travail.zone.rayon > 0)) return { raison: 'Cette zone est illisible.' };
    if (!d.travail.travaux.length || d.travail.travaux.some((g) => !Object.hasOwn(TRAVAUX, g))) return { raison: 'Choisis au moins un travail à faire.' };
    if (d.travail.parcelleId !== undefined && !m.sim.parcelles.some((x) => x.id === d.travail.parcelleId)) return { raison: 'Ce champ n’existe plus.' };
    if (d.metier !== undefined && !Object.hasOwn(METIERS, d.metier)) return { raison: 'Ce métier n’existe pas.' };
    const avis: Avis = {
      id: nouvelId(m, 'avis'), babillardId, etat: 'a_afficher', travail: d.travail, permanent: d.permanent ?? false, priorite: d.priorite ?? 2, bras: Math.max(1, Math.min(10, Math.round(d.bras ?? 1))), pris: [], ...(d.metier !== undefined && { metier: d.metier }),
    };
    m.sim.avis = [...(m.sim.avis ?? []), avis];
    return { avisId: avis.id } as object;
  });
/** « On cherche un orfèvre » : une feuille au babillard le plus proche de `pres`. Clouée, elle fait venir quelqu'un de ce métier. */
export const chercherMetier = (etat: EtatJeu, metier: IdMetier, pres: { x: number; y: number }): ResultatTache =>
  commander(etat, (m) => {
    if (!Object.hasOwn(METIERS, metier)) return { raison: 'Ce métier n’existe pas.' };
    if (!m.sim.visiteurs || m.sim.seulement) return { raison: 'Personne ne lit encore les avis.' };
    const la = m.sim.avis?.find((a) => a.cherche === metier && a.etat !== 'a_retirer');
    if (la) return { raison: 'Cet avis est déjà écrit.' };
    const batis = m.etat.exterieurs.filter((e) => e.type === BABILLARD.type && estFait(m.etat, e.id)).sort((a, b) => Math.hypot(a.x - pres.x, a.y - pres.y) - Math.hypot(b.x - pres.x, b.y - pres.y));
    if (!batis.length) return { raison: 'Pose un babillard.' };
    const e = batis.find((x) => (m.sim.avis ?? []).filter((a) => a.babillardId === x.id).length < AVIS_MAX);
    if (!e) return { raison: `Le panneau est plein : ${AVIS_MAX} feuilles au plus.` };
    m.sim.avis = [...(m.sim.avis ?? []), { id: nouvelId(m, 'avis'), babillardId: e.id, etat: 'a_afficher', travail: { travaux: [] }, permanent: false, priorite: 2, bras: 1, pris: [], cherche: metier }];
    return undefined;
  });
/** Retire une feuille. Pas encore clouée, elle s'oublie aussitôt ; clouée, quelqu'un ira l'ôter. */
export const retirerAvis = (etat: EtatJeu, avisId: string): ResultatTache =>
  commander(etat, (m) => {
    const a = m.sim.avis?.find((x) => x.id === avisId);
    if (!a) return { raison: 'Cet avis n’est plus là.' };
    m.sim.avis = a.etat === 'a_afficher' ? m.sim.avis!.filter((x) => x !== a) : m.sim.avis!.map((x) => (x === a ? { ...a, etat: 'a_retirer' as const } : x));
    return undefined;
  });
/** Confie un panneau à quelqu'un, qui clouera et retirera les feuilles à ta place ; null : tu le reprends. */
export const nommerIntendant = (etat: EtatJeu, babillardId: string, personneId: string | null): ResultatTache =>
  commander(etat, (m) => {
    if (!panneau(m.etat, babillardId)) return { raison: 'Ce babillard n’existe plus.' };
    const { [babillardId]: _avant, ...reste } = m.sim.intendants ?? {};
    if (personneId === null) return void (m.sim.intendants = reste);
    const p = aMoi(m, personneId);
    if ('raison' in p) return p;
    m.sim.intendants = { ...reste, [babillardId]: personneId };
    return undefined;
  });
