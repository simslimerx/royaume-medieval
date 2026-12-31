import type { EtatJeu } from '../jeu/contrat';
import { petitAide } from './ages';
import type { Personne } from './contrat';
import { BUCHES_GARDEES } from './donnees/entrepots';
import { type IdGlanage, RAMASSAGE } from './donnees/travaux';
import { ajouterTache, preparer } from './designation';
import { quantitesManquantes } from './entrepots';
import { trouverOu } from './lieux';
import { type Monde, quantite } from './monde';
import { horsDesFeux } from './stocks';
import { type ResultatTache, commander } from './taches';
import { type Travail, estInaccessible, raisonBlocage, travailDe } from './travaux';

/**
 * COLLECTER TOUT SEUL (décision du créateur) : ceux de ses gens qui n'ont rien de mieux à faire vont chercher les roches, les branches mortes
 * et les herbes sèches par terre, là où il en manque. Oui pour tout le monde, tant qu'on ne l'ôte pas. Rien ne se coupe ni ne se casse.
 */
const PAR_TERRE: readonly IdGlanage[] = ['bois', 'pierre', 'paille'];

export const collecteSeul = (sim: Pick<Monde['sim'], 'collecte'>, p: Pick<Personne, 'id' | 'statut'>): boolean => p.statut === 'solde' && !sim.collecte?.non.includes(p.id);
export const reglerCollecte = (etat: EtatJeu, personneId: string, actif: boolean): ResultatTache =>
  commander(etat, (m) => {
    if (!m.sim.personnes.some((x) => x.id === personneId && x.statut === 'solde')) return { raison: 'Cette personne ne travaille pas pour toi.' };
    const non = (m.sim.collecte?.non ?? []).filter((id) => id !== personneId && m.sim.personnes.some((x) => x.id === id));
    if (!actif) non.push(personneId);
    m.sim.collecte = non.length ? { non } : undefined;
    return undefined;
  });
/** Combien il en manque : ce que ses rangements doivent garder, et les dernières bûches. */
function manque(m: Monde, r: IdGlanage): number {
  const garder = quantitesManquantes(m).reduce((n, t) => n + (t.r === r ? t.garder - t.la : 0), 0);
  return Math.max(garder, r === 'bois' ? BUCHES_GARDEES - horsDesFeux(m, 'bois') : 0);
}
/** Ce qu'il va ramasser ; null : rien ne manque, ou il n'y en a pas dehors en cette saison. */
export function collecter(m: Monde, p: Personne): Travail | null {
  if (!m.sim.entrepots || !p.autonome || !collecteSeul(m.sim, p) || petitAide(m, p) || m.sim.importances.glaner === 0) return null;
  const siennes = m.sim.taches.filter((t) => t.genre === 'glaner' && t.pour !== undefined);
  const deja = siennes.find((t) => t.pour === p.id);
  const bon = (t: Travail | null): Travail | null => (t && !estInaccessible(m, t.cle) && !raisonBlocage(m, t, p.id) ? t : null);
  if (deja) return bon(travailDe(m, `t:${deja.id}`));
  if (m.sim.pas % 30) return null;
  const pris = new Set(siennes.map((t) => t.sauvageId ?? `${t.x},${t.y}`));
  for (const r of PAR_TERRE) {
    // Ce que les autres sont partis chercher compte déjà.
    const n = manque(m, r) - m.sim.taches.reduce((s, t) => s + (t.genre === 'glaner' ? quantite(t.produit, r) : 0), 0);
    if (n < 1) continue;
    const ou = trouverOu(m.etat, r, pris);
    const x = ou && preparer(m.etat, { genre: 'glaner', ressource: r, point: { x: ou.x, y: ou.y }, quantite: { ...RAMASSAGE, paille: 10 }[r as 'bois' | 'pierre' | 'paille'], ...('sauvageId' in ou.cible && { sauvageId: ou.cible.sauvageId }) });
    if (!x || 'raison' in x) continue;
    const t = bon(travailDe(m, `t:${ajouterTache(m, x, 1, p.id)}`));
    if (t) return t;
  }
  return null;
}
