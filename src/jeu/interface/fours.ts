import { type IdRessource, RESSOURCES } from '../../donnees/ressources';
import { MEUBLES } from '../../donnees/meubles';
import { ficheExterieur } from '../../donnees/exterieur';
import { nombre, quantiteEnClair } from '../../economie';
import type { EtatJeu } from '../contrat';
import type { Fiche, LigneFiche } from './fiches';
import { type IdAtelier, type VuePierre, ATELIERS, allerA, estFait, lireFours, reglerTri, stocks } from './lectures';
import { estConservoir } from './conserves';
import { ligneRanger } from './vivres';

/**
 * Les rangements des minéraux : ce que dit leur fiche, et ce que l'on peut y demander. Tout vient des règles (`lireFours`) ; chaque bouton porte
 * sa commande. Sans élément de page. Réglage éteint : rien ne répond ici, et ces objets se voient comme avant. Les ateliers ont leur fenêtre (`atelier.ts`).
 */

const RANGEMENTS: ReadonlySet<string> = new Set(['parc_minerai', 'appentis_charbon', 'ratelier_barres', 'ecrin_gemmes']);
const petit = (s: string): string => s.charAt(0).toLowerCase() + s.slice(1);
const combien = (r: IdRessource, q: number): string => quantiteEnClair(r, Math.ceil(q - 1e-6));

const typeDe = (etat: EtatJeu, id: string): string | undefined => (etat.exterieurs.find((e) => e.id === id) ?? etat.meubles.find((m) => m.id === id))?.type;
const nomDObjet = (type: string): string => MEUBLES[type]?.nom ?? ficheExterieur(type)?.nom ?? 'Réserve';
/** Un four, une meule, le fumoir, le séchoir, ou un rangement de minéraux, bâti : le toucher ouvre sa fiche. */
export function estMinerale(etat: EtatJeu, id: string): boolean {
  if (!etat.simulation?.fours) return false;
  if (estConservoir(etat, id)) return true;
  const type = typeDe(etat, id);
  return type !== undefined && (Object.hasOwn(ATELIERS, type) || RANGEMENTS.has(type)) && estFait(etat, id);
}
/** Un atelier bâti : sa fenêtre est `tiroirs/atelier.ts`. */
export const estAtelier = (etat: EtatJeu, id: string): boolean => estMinerale(etat, id) && !RANGEMENTS.has(typeDe(etat, id)!);
/** La fenêtre dit tout ; ici, son nom seulement. */
const ficheAtelier = (etat: EtatJeu, id: string): Fiche | null => (estAtelier(etat, id) ? { titre: ATELIERS[typeDe(etat, id) as IdAtelier]?.nom ?? nomDObjet(typeDe(etat, id)!), jauges: [], lignes: [], details: null } : null);

// ───────────── Les rangements ─────────────

/** Tailler une pierre fine : combien on veut en garder. */
function lignesPierre(p: VuePierre): LigneFiche[] {
  const nom = petit(p.nom);
  const encore = Math.max(p.garder, p.finies) + 1;
  return [
    { id: `tri-${p.pierre}`, nom: `Tailler\u00a0: ${nom}`, bouton: 'Tailler', donne: p.pierre, court: p.garder > p.finies ? `${nombre(p.garder - p.finies)} en vue` : `${p.nombre} brutes`, sous: p.garder > p.finies ? `${nombre(p.garder - p.finies)} en vue` : `Il faut ${combien(p.brute, p.nombre)}`, detail: p.raison ?? `Il faut ${combien(p.brute, p.nombre)} pour une pierre. Tu en as ${nombre(Math.floor(p.brutes))}.`, sorte: 'proposee', dit: (e) => lireFours(e)?.pierres.find((x) => x.pierre === p.pierre)?.raison ?? 'Ce sera taillé.', ordre: (e) => reglerTri(e, p.pierre, encore) },
    ...(p.garder > p.finies ? [{ id: `tri-stop-${p.pierre}`, nom: `Ne plus tailler\u00a0: ${nom}`, bouton: 'Arrêter', detail: 'Les brutes restent rangées.', sorte: 'proposee' as const, dit: () => 'On n’en taille plus.', ordre: (e: EtatJeu) => reglerTri(e, p.pierre, 0) }] : []),
  ];
}
/** Le parc, l'appentis, le râtelier, l'écrin : ce qu'ils gardent, sorte par sorte. */
export function ficheRangement(etat: EtatJeu, id: string): Fiche | null {
  if (!estMinerale(etat, id)) return null;
  const type = typeDe(etat, id)!;
  const s = RANGEMENTS.has(type) ? stocks(etat).find((x) => x.objetId === id) : undefined;
  if (!s) return null;
  const sortes = (Object.entries(s.contenu) as [IdRessource, number][]).filter(([, q]) => q >= 1).sort((a, b) => b[1] - a[1]);
  const pierres = (lireFours(etat)?.pierres ?? []).filter((p) => type === 'ecrin_gemmes' || (s.contenu[p.brute] ?? 0) >= 1);
  return {
    titre: nomDObjet(type), jauges: [],
    ...(s.capacite && { avance: { texte: `${nombre(Math.floor(s.occupe))} sur ${nombre(s.capacite)}`, part: s.occupe / s.capacite } }),
    infos: sortes.length ? sortes.map(([ressource, q]) => ({ ressource, texte: RESSOURCES[ressource].nom, etat: nombre(Math.floor(q)) })) : [{ texte: 'Rien dedans pour le moment.' }],
    lignes: [...pierres.flatMap(lignesPierre), ...ligneRanger(etat), { id: 'aller', nom: 'Aller à côté', bouton: 'Y aller', detail: 'On y rapporte de soi-même ce qui s’y range.', sorte: 'proposee', dit: () => 'Il y va.', ordre: (e) => allerA(e, s) }],
  };
}

export const ficheMinerale = (etat: EtatJeu, id: string): Fiche | null => ficheAtelier(etat, id) ?? ficheRangement(etat, id);
