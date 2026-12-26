import type { EtatJeu } from '../jeu/contrat';
import { type EtatModele, compteurDe } from './etat';
import { unir } from './masque';

/**
 * Annuler et refaire. Immuable comme l'état : chaque fonction renvoie un nouvel historique.
 * L'horloge n'en fait pas partie : annuler ne remonte pas le temps. Le brouillard dissipé non plus : ce qu'on a vu reste vu.
 */
export interface Historique {
  readonly present: EtatJeu;
  readonly passe: readonly EtatJeu[];
  readonly futur: readonly EtatJeu[];
  /** État au début du geste en cours, ou null. */
  readonly geste: EtatJeu | null;
  readonly limite: number;
}

export const creerHistorique = (etat: EtatJeu, limite = 100): Historique => ({ present: etat, passe: [], futur: [], geste: null, limite });

const memeContenu = (a: EtatJeu, b: EtatJeu): boolean =>
  a.maisons === b.maisons && a.enceintes === b.enceintes && a.dallages === b.dallages && a.ponts === b.ponts && a.meubles === b.meubles && a.exterieurs === b.exterieurs && a.traces === b.traces && a.terrain === b.terrain && a.carte === b.carte;

function noter(h: Historique, avant: EtatJeu, present: EtatJeu): Historique {
  if (memeContenu(avant, present)) return { ...h, present, geste: null };
  return { ...h, present, passe: [...h.passe, avant].slice(-h.limite), futur: [], geste: null };
}

/** Enregistre un nouvel état. Le même état ne fait rien ; un simple changement d'heure ne crée pas de pas ; pendant un geste non plus. */
export const pousser = (h: Historique, etat: EtatJeu): Historique => (etat === h.present ? h : h.geste ? { ...h, present: etat } : noter(h, h.present, etat));

/** Le temps a passé (`avancerPartie` de la simulation) : l'état présent change, sans pas d'annulation, même si un arbre est tombé. */
export const passerLeTemps = (h: Historique, etat: EtatJeu): Historique => (etat === h.present ? h : { ...h, present: etat });

/** Début d'un geste continu : tout ce qui est poussé jusqu'à `finGeste` ne fera qu'UN pas. */
export const debutGeste = (h: Historique): Historique => (h.geste ? h : { ...h, geste: h.present });
export const finGeste = (h: Historique): Historique => (h.geste ? noter(h, h.geste, h.present) : h);
/** Abandonne le geste : retour à l'état de départ (le temps, lui, a passé). */
export const annulerGeste = (h: Historique): Historique => (h.geste ? { ...h, present: aujourdhui(h.geste, h.present), geste: null } : h);

/** L'état `cible`, avec l'heure et le compteur d'identifiants d'`actuel`. */
function aujourdhui(cible: EtatJeu, actuel: EtatJeu): EtatJeu {
  // Portes et volets restent comme ils sont : les ouvrir ou les barrer n'est pas construire.
  const { portes: _portes, volets: _volets, ...reste } = cible;
  const etat: EtatModele = garderLeTravail({ ...reste, ...(actuel.portes && { portes: actuel.portes }), ...(actuel.volets && { volets: actuel.volets }), horloge: actuel.horloge, compteur: Math.max(compteurDe(cible), compteurDe(actuel)) }, actuel);
  const [a, b] = [etat.carte, actuel.carte];
  if (!a || !b || a.decouvert === b.decouvert || a.graine !== b.graine || a.taille !== b.taille) return etat;
  return { ...etat, carte: { ...a, decouvert: unir(b.decouvert, a.decouvert) } };
}

/** Annuler ne défait pas la vie des gens : stocks, travail, arbres abattus et rochers déplacés restent. */
function garderLeTravail(etat: EtatModele, actuel: EtatJeu): EtatModele {
  const { simulation, carte } = actuel;
  if (!simulation) return etat;
  const enleves = new Set(simulation.enleves);
  const faits = carte?.sauvages.filter((s) => s.parTravail) ?? [];
  const connus = new Set(etat.carte?.sauvages);
  const ids = new Set(faits.map((s) => s.id));
  return {
    ...etat,
    simulation,
    ...(etat.exterieurs.some((e) => enleves.has(e.id)) && { exterieurs: etat.exterieurs.filter((e) => !enleves.has(e.id)) }),
    ...(etat.carte && faits.some((s) => !connus.has(s)) && { carte: { ...etat.carte, sauvages: [...etat.carte.sauvages.filter((s) => !ids.has(s.id)), ...faits] } }),
  };
}

export const peutAnnuler = (h: Historique): boolean => h.passe.length > 0 || (h.geste !== null && !memeContenu(h.geste, h.present));
export const peutRefaire = (h: Historique): boolean => h.futur.length > 0 && !h.geste;

/** Revient d'un pas (pendant un geste : le termine d'abord). Sans rien à annuler, renvoie le même historique. */
export function annuler(h0: Historique): Historique {
  const h = finGeste(h0);
  const avant = h.passe[h.passe.length - 1];
  if (!avant) return h;
  return { ...h, present: aujourdhui(avant, h.present), passe: h.passe.slice(0, -1), futur: [h.present, ...h.futur] };
}

export function refaire(h: Historique): Historique {
  const apres = h.futur[0];
  if (!apres || h.geste) return h;
  return { ...h, present: aujourdhui(apres, h.present), passe: [...h.passe, h.present].slice(-h.limite), futur: h.futur.slice(1) };
}
