import type { Vec } from '../../rendu/contrat';
import { MEUBLES } from '../../donnees/meubles';
import { contourCible, poseMonde } from '../../modele';
import type { EtatJeu } from '../contrat';
import { ID_JOUEUR, aQuiEstLeLit, donnerLeLit, litADonner, placesDuLit, quiDortLa, sonLit } from './lectures';
import type { Fiche, LigneFiche } from './fiches';
import { majuscule } from './atelier';

/**
 * À qui est chaque lit : « À qui ? » dans le menu d'un lit, fini ou en chantier ; « Son lit » dans la fiche d'une personne ; et la petite
 * pastille au pied du lit. Les règles sont dans `simulation/lits.ts` (choix du créateur : `maquettes-lits/DECISIONS-LITS.md`).
 */

type Personne = NonNullable<EtatJeu['simulation']>['personnes'][number];
const siens = (etat: EtatJeu): readonly Personne[] => etat.simulation?.personnes.filter((p) => p.statut !== 'libre') ?? [];
const nomDuLit = (etat: EtatJeu, id: string): string => MEUBLES[etat.meubles.find((f) => f.id === id)?.type ?? '']?.nom ?? 'Lit';
/** À qui est ce lit ; dans des lits superposés, tous les deux. */
const leursNoms = (etat: EtatJeu, id: string): readonly { id: string; nom: string }[] => { const a = aQuiEstLeLit(etat, id); return placesDuLit(etat.meubles.find((f) => f.id === id)?.type ?? '') > 1 ? quiDortLa(etat, id) : a ? [a] : []; };
const nomDe = (p: { id: string; nom: string }): string => (p.id === ID_JOUEUR ? 'Toi' : p.nom);

/** « À qui ? », dans le menu d'un lit : à qui il est, et de quoi en changer. */
export function ligneAQui(etat: EtatJeu, meubleId: string): LigneFiche[] {
  if (!litADonner(etat, meubleId)) return [];
  const a = leursNoms(etat, meubleId);
  return [{ id: 'a-qui', nom: 'À qui ?', bouton: 'Choisir', detail: 'Dire qui y dort. Il est gardé, même vide.', sous: !a.length ? 'Au premier venu' : majuscule(a.map((x) => (x.id === ID_JOUEUR ? 'à toi' : `à ${x.nom}`)).join(' et ')), sorte: 'proposee', vers: { lit: meubleId } }];
}
/** La liste des noms, et « Au premier venu ». */
export function ficheAQui(etat: EtatJeu, meubleId: string): Fiche | null {
  if (!litADonner(etat, meubleId)) return null;
  const a = leursNoms(etat, meubleId);
  const donner = (id: string | null) => (e: EtatJeu): ReturnType<typeof donnerLeLit> => donnerLeLit(e, meubleId, id);
  return {
    choix: true, sansPause: true, details: null, titre: 'À qui ?', dit: nomDuLit(etat, meubleId),
    lignes: [
      ...siens(etat).map((p): LigneFiche => {
        const sien = a.some((x) => x.id === p.id);
        const sous = sien ? (p.id === ID_JOUEUR ? 'C’est ton lit' : 'C’est son lit') : sonLit(etat, p.id) ? 'A déjà un lit' : 'Sans lit';
        return { id: `a-qui-${p.id}`, nom: nomDe(p), bouton: 'Donner', detail: `${sous}.`, petit: sous, sous, sorte: 'proposee', ...(sien && { choisie: true as const }), ordre: donner(p.id) };
      }),
      { id: 'a-qui-premier', nom: 'Au premier venu', bouton: 'Laisser', detail: 'Qui n’a pas de lit y dort.', petit: 'Qui n’en a pas y dort', sous: 'Qui n’en a pas y dort', sorte: 'proposee', ...(!a.length && { choisie: true as const }), ordre: donner(null) },
    ],
  };
}
/** « Son lit », dans la fiche d'une personne : on touche ensuite un lit sur la carte. */
export function ligneSonLit(etat: EtatJeu, personneId: string): LigneFiche[] {
  if (!etat.simulation || etat.simulation.seulement) return [];
  const l = sonLit(etat, personneId);
  const base = { id: 'son-lit', nom: personneId === ID_JOUEUR ? 'Mon lit' : 'Son lit', bouton: l ? 'Changer' : 'Choisir' };
  const sous = !l ? 'Aucun' : l.fini ? nomDuLit(etat, l.meubleId) : `${nomDuLit(etat, l.meubleId)}, en chantier`;
  return etat.meubles.some((f) => litADonner(etat, f.id))
    ? [{ ...base, sorte: 'proposee', geste: 'pointer', detail: 'Touche ensuite un lit, fini ou en chantier.', sous, pastille: base.bouton }]
    // Les premiers jours, « Débuts » le lui dit déjà.
    : personneId === ID_JOUEUR ? [] : [{ ...base, sorte: 'refusee', detail: 'Pose d’abord un lit dans une maison.', court: 'Pose d’abord un lit' }];
}
/** Autour d'un lit, le doigt déborde un peu (m). */
const PRES = 0.5;
/** Le lit que l'on touche, parmi ceux qui se donnent. */
export function litSous(etat: EtatJeu, p: Vec): string | null {
  let mieux: string | null = null;
  let d = PRES;
  for (const f of etat.meubles) {
    if (!litADonner(etat, f.id)) continue;
    const points = contourCible(etat, { genre: 'meuble', meubleId: f.id })?.points ?? [];
    if (!points.length) continue;
    const [xs, ys] = [points.map((q) => q.x), points.map((q) => q.y)];
    const e = Math.hypot(Math.max(Math.min(...xs) - p.x, 0, p.x - Math.max(...xs)), Math.max(Math.min(...ys) - p.y, 0, p.y - Math.max(...ys)));
    if (e < d) [mieux, d] = [f.id, e];
  }
  return mieux;
}
/** Les contours des lits que l'on peut toucher, pendant que l'on choisit. */
export const contoursDesLits = (etat: EtatJeu): Vec[][] => etat.meubles.filter((f) => litADonner(etat, f.id)).flatMap((f) => { const k = contourCible(etat, { genre: 'meuble', meubleId: f.id })?.points; return k?.length ? [k] : []; });

/** La pastille au pied d'un lit : l'initiale de son dormeur. Pâle tant que le lit est en chantier. */
export interface PastilleDeLit { x: number; y: number; initiale: string; pale: boolean }
/** Celles des maisons que l'on voit ouvertes. Deux noms qui commencent pareil prennent une lettre de plus. */
export function pastillesDesLits(etat: EtatJeu, ouvertes: ReadonlySet<string>): PastilleDeLit[] {
  const noms = siens(etat).map(nomDe);
  const initiale = (nom: string): string => (noms.filter((n) => n[0] === nom[0]).length > 1 ? nom.slice(0, 2) : nom.slice(0, 1));
  return etat.meubles.flatMap((f) => {
    if (!litADonner(etat, f.id) || (f.maisonId !== null && !ouvertes.has(f.maisonId))) return [];
    const gens = leursNoms(etat, f.id);
    if (!gens.length) return [];
    const { x, y, angle } = poseMonde(etat, f);
    const pied = (f.h ?? MEUBLES[f.type]!.h) / 2;
    // Deux dormeurs : chacun sa pastille, côte à côte.
    return gens.map((a, i) => { const u = (i - (gens.length - 1) / 2) * 0.75; return { x: x - Math.sin(angle) * pied + Math.cos(angle) * u, y: y + Math.cos(angle) * pied + Math.sin(angle) * u, initiale: initiale(nomDe(a)), pale: !sonLit(etat, a.id)?.fini && sonLit(etat, a.id)?.meubleId === f.id }; });
  });
}

/** Derrière « Changer » : le prochain toucher désigne un lit. */
export function demandeUnLit(personneId: string): { texte: string; dit: string; lits: true; faire(etat: EtatJeu, p: Vec): ReturnType<typeof donnerLeLit> } {
  return {
    texte: 'Touche un lit, fini ou en chantier.', dit: 'C’est noté.', lits: true,
    faire: (e, p) => { const id = litSous(e, p); return id === null ? { ok: false, raison: 'Touche un lit, dans une maison.' } : donnerLeLit(e, id, personneId); },
  };
}
