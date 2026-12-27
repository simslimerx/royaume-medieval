import { DUREE_JOUR_S, type EtatJeu, type Horloge } from '../jeu/contrat';
import type { Climat } from '../carte/contrat';
import { LEVER } from '../rendu/env';
import { climatBranche } from './monde';
import { faitNuit } from './portes';
import { type ResultatDetaille, echec } from './resultat';

/** Les vitesses du jeu, ×5 compris (décision du créateur) : `Horloge['vitesse']` du contrat ne la nomme pas encore. */
export type Vitesse = Horloge['vitesse'] | 5;
export const VITESSES: readonly Vitesse[] = [0, 1, 2, 3, 5];
/** Combien de fois plus vite que la vitesse 1 : le numéro de la vitesse dit exactement son allure. */
export const ALLURES: Record<Vitesse, number> = { 0: 0, 1: 1, 2: 2, 3: 3, 5: 5 };

/** Facteur réel d'une vitesse, pour l'afficher (« ×2 ») sans l'écrire en dur. */
export const facteurVitesse = (vitesse: Vitesse): number => ALLURES[vitesse];

const boucler = (h: number): number => {
  const r = ((h % 24) + 24) % 24;
  return r >= 24 ? 0 : r;
};

/**
 * Le temps passe de l'heure `depuis` à l'heure `jusque` (qui peut dépasser 24). Si le matin arrive entre les deux, les volets
 * ouverts ou fermés à la main suivent de nouveau l'habitude de leur maison. Sinon, rend l'état lui-même.
 */
export function auMatin(etat: EtatJeu, depuis: number, jusque: number): EtatJeu {
  if (!etat.volets || Math.floor((jusque - LEVER) / 24) <= Math.floor((depuis - LEVER) / 24)) return etat;
  const { volets: _volets, ...reste } = etat;
  return reste;
}

export function reglerHeure(etat: EtatJeu, heure: number): ResultatDetaille {
  if (!Number.isFinite(heure)) return echec('Cette heure n’existe pas.');
  const h = boucler(heure);
  // De la nuit au jour : on est au matin, même si le joueur recule l'aiguille.
  const base = faitNuit(etat.horloge.heure) && !faitNuit(h) ? auMatin(etat, LEVER - 1, LEVER) : etat;
  return { ok: true, etat: { ...base, horloge: { ...etat.horloge, heure: h } } };
}

export function reglerVitesse(etat: EtatJeu, vitesse: number): ResultatDetaille {
  if (!(VITESSES as readonly number[]).includes(vitesse)) return echec('Cette vitesse n’existe pas.');
  return { ok: true, etat: etat.horloge.vitesse === vitesse ? etat : { ...etat, horloge: { ...etat.horloge, vitesse: vitesse as Horloge['vitesse'] } } };
}

/** Avance le temps de `dt` secondes réelles. En pause, renvoie l'état lui-même. À appeler à chaque image. */
export function avancer(etat: EtatJeu, dt: number): EtatJeu {
  const heures = ((dt * 24) / DUREE_JOUR_S) * ALLURES[etat.horloge.vitesse];
  if (!(heures > 0) || !Number.isFinite(heures)) return etat;
  const total = etat.horloge.heure + heures;
  etat = auMatin(etat, etat.horloge.heure, total);
  const heure = boucler(total);
  // Sans calendrier (Atelier), les jours ne se comptent pas.
  if (!etat.carte) return { ...etat, horloge: { ...etat.horloge, heure } };
  return { ...etat, horloge: { ...etat.horloge, heure, jour: jourEntier(etat) + Math.round((total - heure) / 24) } };
}

const jourEntier = (etat: EtatJeu): number => etat.horloge.jour ?? 0;

/** Jours écoulés depuis le début de la partie, avec la fraction du jour en cours. 0 en Atelier. */
export const jourDe = (etat: EtatJeu): number => (etat.carte ? jourEntier(etat) + etat.horloge.heure / 24 : 0);

/** Place la partie au jour voulu (0 : le premier), sans changer l'heure. Pour les essais et les captures d'une saison. */
export function reglerJour(etat: EtatJeu, jour: number): ResultatDetaille {
  if (!etat.carte) return echec('Dans l’Atelier, il n’y a pas de calendrier.');
  if (!Number.isSafeInteger(jour) || jour < 0) return echec('Ce jour n’existe pas.');
  return { ok: true, etat: { ...etat, horloge: { ...etat.horloge, jour } } };
}

/** Le climat de l'Atelier : un bel été qui ne finit pas. */
export const ETE: Climat = Object.freeze({ saison: 'ete', jourDeSaison: 1, annee: 1, poids: Object.freeze({ printemps: 0, ete: 1, automne: 0, hiver: 0 }), neige: 0, gel: 0 });

/** Saison, date, neige et gel du moment. */
export function climatDe(etat: EtatJeu): Climat {
  const climat = climatBranche();
  if (!etat.carte || !climat) return ETE;
  const jour = jourDe(etat);
  // Demandé des centaines de fois au même instant.
  if (!dernier || dernier.de !== climat || dernier.jour !== jour) dernier = { de: climat, jour, climat: climat(jour) };
  return dernier.climat;
}
let dernier: { de: unknown; jour: number; climat: Climat } | null = null;
