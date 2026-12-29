import { JOURS_ANNEE } from '../carte/contrat';
import type { EtatJeu } from '../jeu/contrat';
import { graineTexte, hacher } from '../rendu/alea';
import { creerApparence } from '../rendu/personnages/apparence';
import type { GenreTravail, Personne } from './contrat';
import { ID_JOUEUR } from './donnees/depart';
import { NOMS_JOURNALIERES } from './donnees/embauche';
import { AGES_VIE, AIDE_ENFANT, DANGEREUX, DOUX, FORCES, MALADIES } from './donnees/lignee';
import type { Sexe } from './familles-etat';
import type { EtatLignee, Vie } from './lignee-etat';
import type { Monde } from './monde';

/**
 * L'âge de chacun. Tant que le joueur n'a ni conjoint ni enfant, rien n'est écrit : l'âge est une formule, et il ne pèse sur rien. Le jour où une
 * famille se fonde, `Vie.ne` s'écrit pour tous (`lignee.ts`), et l'âge compte : ouvrage, marche, travaux permis.
 */
export const PAS_PAR_AN = JOURS_ANNEE * 1440;
type Qui = Pick<Personne, 'id' | 'nom'> & { vie?: Vie | undefined };
export const sexeDe = (p: Qui): Sexe => p.vie?.sexe ?? (p.id !== ID_JOUEUR && (NOMS_JOURNALIERES as readonly string[]).includes(p.nom) ? 'femme' : 'homme');
const vieuxVus = new Map<string, boolean>();
/** Le jeu le dessine-t-il déjà les cheveux gris ? */
const paraitVieux = (id: string): boolean => {
  let v = vieuxVus.get(id);
  if (v === undefined) vieuxVus.set(id, (v = creerApparence({ graine: graineTexte(id), role: 'manoeuvre' }).voute));
  return v;
};
/** Pas de sa naissance, tel qu'il s'écrirait aujourd'hui. */
export function naissance(p: Qui & Pick<Personne, 'contrat' | 'venue'>, pas: number): number {
  if (p.vie?.ne !== undefined) return p.vie.ne;
  if (p.id === ID_JOUEUR) return pas - Math.min(AGES_VIE.depart * PAS_PAR_AN + pas, (AGES_VIE.seulAuPlus + 0.5) * PAS_PAR_AN);
  const g = graineTexte(p.id);
  const [a, b] = AGES_VIE.ouvrier;
  const age = paraitVieux(p.id) ? AGES_VIE.grisonnant : a + Math.floor(hacher(g, 6001) * (b - a + 1));
  const ne = (p.contrat?.depuis ?? p.venue?.depuis ?? pas) - Math.round((age + 0.2 + 0.6 * hacher(g, 6002)) * PAS_PAR_AN);
  // Au plus quarante-cinq ans et demi le jour où les âges commencent à compter : personne n'est vieux avant longtemps.
  return Math.max(ne, pas - (AGES_VIE.grisonnant + 0.5) * PAS_PAR_AN);
}
export const annees = (ne: number, pas: number): number => Math.max(0, Math.floor((pas - ne) / PAS_PAR_AN));
export const ageDePersonne = (etat: EtatJeu, p: Personne): number => annees(naissance(p, etat.simulation!.pas), etat.simulation!.pas);
export const forceDe = (age: number): (typeof FORCES)[number] => FORCES.filter((f) => age >= f.des).at(-1)!;
/** Ce que son âge change, prêt à écrire ; rien pour un adulte en pleine force. */
export function selonLAge(vie: Vie, pas: number): Vie {
  const { ouvrage: _o, marche: _m, faim: _f, ...v } = vie;
  if (v.ne === undefined) return v;
  const force = forceDe(annees(v.ne, pas));
  const f = v.mal ? { ...force, ouvrage: force.ouvrage * MALADIES.ouvrage } : force;
  return { ...v, ...(f.ouvrage !== 1 && { ouvrage: f.ouvrage }), ...(f.marche !== 1 && { marche: f.marche }), ...(f.faim !== 1 && { faim: f.faim }) };
}

// ───────────── Ce que l'âge permet ─────────────

/** Étapes d'une maison que l'on fait les pieds par terre. */
const AU_SOL: ReadonlySet<string> = new Set(['piquets', 'fondations', 'sols']);
/** Pourquoi cette personne ne fait pas ce travail ; null : son âge le permet. Toujours null pour qui n'a pas d'âge écrit. */
export function interditParLAge(m: Pick<Monde, 'sim'>, p: Personne, t: { genre: GenreTravail; cle?: string }): string | null {
  const v = p.vie;
  if (v?.ne === undefined || p.statut === 'joueur') return null;
  const age = annees(v.ne, m.sim.pas);
  if ((v.repos ?? 0) > m.sim.pas && !DOUX.has(t.genre)) return `${p.nom} se repose : rien que des travaux doux.`;
  if (v.retraite) return DOUX.has(t.genre) ? null : `${p.nom} se repose : rien que des travaux doux.`;
  if (age >= AGES_VIE.adulte && age < AGES_VIE.ancien) return null;
  if (age < AGES_VIE.apprend) return DOUX.has(t.genre) ? null : `${p.nom} est trop jeune pour cela : ${sexeDe(p) === 'femme' ? 'elle' : 'il'} peut cueillir, désherber, ranger ou garnir le feu.`;
  if (age >= AGES_VIE.vieux) return DOUX.has(t.genre) ? null : `À cet âge, ${p.nom} ne fait plus que des travaux doux.`;
  const chantier = t.genre === 'batir' ? m.sim.chantiers.find((c) => c.id === t.cle?.slice(2)) : undefined;
  const enHaut = chantier?.genre === 'maison' && !AU_SOL.has(chantier.etape);
  if (age >= AGES_VIE.ancien) return enHaut || t.genre === 'creuser' || t.genre === 'extraire' ? `${p.nom} ne va plus à la mine ni sur les toits.` : null;
  return enHaut || DANGEREUX.has(t.genre) || chantier?.genre === 'roche' ? `C’est trop dangereux : ${p.nom} n’a pas dix-huit ans.` : null;
}
/** Ce que mangent les petits de trois à sept ans : une demi-ration chacun. */
export const bouchesDesPetits = (sim: { readonly pas: number; readonly lignee?: EtatLignee | undefined } | undefined): number => (sim?.lignee?.enfants.length ? sim.lignee.enfants.filter((e) => annees(e.ne, sim.pas) >= AGES_VIE.berceau).length * 0.5 : 0);
/** Un enfant de moins de douze ans, et si c'est son heure d'aider. */
export const petitAide = (m: Pick<Monde, 'sim'>, p: Personne): boolean => p.vie?.ne !== undefined && annees(p.vie.ne, m.sim.pas) < AGES_VIE.apprend;
export const heureDAider = (heure: number): boolean => AIDE_ENFANT.some(([a, b]) => heure >= a && heure < b);
