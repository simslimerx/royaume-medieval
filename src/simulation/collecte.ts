import type { EtatJeu } from '../jeu/contrat';
import { petitAide } from './ages';
import { pailleDesBetes } from './attelage';
import type { Consigne, Personne, ZoneDeTravail } from './contrat';
import { FROIDEUR_FEU } from './donnees/besoins';
import { OUVRAGES } from './donnees/chantiers';
import { BUCHES_GARDEES } from './donnees/entrepots';
import { type IdGlanage, RAMASSAGE } from './donnees/travaux';
import { ajouterTache, preparer } from './designation';
import { quantitesManquantes } from './entrepots';
import { enSaisonDeRamasser, trouverDansLaZone, trouverOu } from './lieux';
import { type Monde, froideur, quantite, raccourcir, retirer, vue } from './monde';
import { horsDesFeux } from './stocks';
import { type ResultatTache, commander } from './taches';
import { type Travail, estInaccessible, raisonBlocage, travailDe } from './travaux';
import { chezUneFamille } from './familles-union';
import { dansLaZone } from './zone-peinte';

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
  // Quand il fait froid, de quoi garnir le feu aussi : la même quantité que celle que le jeu met de côté pour lui (`dispoDe`).
  const feu = froideur(m) >= FROIDEUR_FEU && m.sim.stocks.some((s) => s.genre === 'foyer') ? OUVRAGES.boisDuFeu : 0;
  if (r === 'paille') return Math.max(garder, pailleDesBetes(m));
  return Math.max(garder, r === 'bois' ? Math.max(BUCHES_GARDEES, feu) - horsDesFeux(m, 'bois') : 0);
}
/** Il y va de lui-même : que l'endroit soit hors d'atteinte ne regarde pas le joueur. */
export const deLuiMeme = (m: Pick<Monde, 'sim'>, cle: string): boolean => { const t = m.sim.taches.find((x) => `t:${x.id}` === cle); return t?.genre === 'glaner' && t.pour !== undefined && t.priorite === 1 && m.sim.personnes.some((p) => p.id === t.pour && p.statut === 'solde'); };
const PAR_VOYAGE: Readonly<Record<'bois' | 'pierre' | 'paille', number>> = { ...RAMASSAGE, paille: 10 };
/** Combien il en manque encore, une fois rapporté ce que d'autres sont partis chercher. */
const resteAChercher = (m: Monde, r: IdGlanage): number => manque(m, r) - m.sim.taches.reduce((s, t) => s + (t.genre === 'glaner' && !estInaccessible(m, `t:${t.id}`) ? quantite(t.produit, r) : 0), 0);
/** Sa liste dit « Ramasser » dans une zone peinte : il ne ramasse que là (décision du créateur). */
const sesZones = (p: Pick<Personne, 'consignes'>): ZoneDeTravail[] => p.consignes.flatMap((c) => (c.zone && c.travaux.includes('glaner') ? [c.zone] : []));
const ouDansLaZone = (m: Monde, p: Personne, z: ZoneDeTravail, r: IdGlanage, pris: ReadonlySet<string>): ReturnType<typeof trouverDansLaZone> =>
  enSaisonDeRamasser(m.etat, r) ? trouverDansLaZone(m.etat, r, z, p, pris, (q) => chezUneFamille(vue(m), q.x, q.y)) : null;
/** « Ramasser » dans sa zone, à son rang dans la liste : ce qui manque, au plus près de lui. Assez de tout : il passe au travail suivant. */
export function ramasserDansSaZone(m: Monde, p: Personne, c: Consigne): Travail | null {
  const { zone } = c;
  if (!zone || !c.travaux.includes('glaner') || m.sim.importances.glaner === 0) return null;
  // Ce qu'il était parti chercher dehors avant d'avoir sa zone ne compte plus, et ne le fait pas sortir.
  const zones = sesZones(p);
  for (const t of [...m.sim.taches]) if (t.genre === 'glaner' && t.pour === p.id && t.priorite === 1 && !zones.some((z) => dansLaZone(z, t))) retirer(m.sim.taches, t.id);
  const pris = new Set(m.sim.taches.flatMap((t) => (t.genre === 'glaner' ? [t.sauvageId ?? t.exterieurId ?? `${t.x},${t.y}`] : [])));
  for (const r of PAR_TERRE) {
    if (resteAChercher(m, r) < 1) continue;
    const ou = ouDansLaZone(m, p, zone, r, pris);
    if (!ou || ou === 'epuise') continue;
    const { x, y, ...pied } = ou;
    const n = preparer(m.etat, { genre: 'glaner', ressource: r, point: { x, y }, quantite: PAR_VOYAGE[r as keyof typeof PAR_VOYAGE], ...pied });
    if ('raison' in n) continue;
    const t = travailDe(m, `t:${ajouterTache(m, n, 1, p.id)}`);
    if (t && !estInaccessible(m, t.cle) && !raisonBlocage(m, t, p.id)) return t;
    raccourcir(m.sim.taches, m.sim.taches.length - 1);
  }
  return null;
}
/** Où en est « Ramasser » dans cette zone, pour sa liste : `va`, il peut y aller ; `assez` ; `revient`, tout est pris pour quelques jours ; `regler`, rien ne dit combien en garder ; `rien`, cette zone ne donne rien ; `saison`. */
export function etatDuRamassage(m: Monde, p: Personne, zone: ZoneDeTravail): { etat: 'va' | 'assez' | 'revient' | 'rien' | 'saison' } | { etat: 'regler'; r: IdGlanage } {
  const la = PAR_TERRE.map((r) => ({ r, ou: ouDansLaZone(m, p, zone, r, new Set()), manque: manque(m, r) >= 1 })).filter((x) => x.ou);
  if (la.some((x) => x.manque && x.ou !== 'epuise')) return { etat: 'va' };
  if (la.some((x) => x.manque)) return { etat: 'revient' };
  if (!la.length) return { etat: m.climat.saison === 'hiver' ? 'saison' : 'rien' };
  // Le bois a toujours ses dix bûches ; la pierre et la paille, seulement ce qu'un dépôt demande.
  const regle = (r: IdGlanage): boolean => r === 'bois' || !!m.sim.entrepots?.some((e) => e.regles[r]?.garder) || (r === 'paille' && !!m.sim.attelage?.betes.length);
  return la.some((x) => regle(x.r)) ? { etat: 'assez' } : { etat: 'regler', r: la[0]!.r };
}
/** Ce qu'il va ramasser ; null : rien ne manque, ou il n'y en a pas dehors en cette saison. */
export function collecter(m: Monde, p: Personne): Travail | null {
  if (!m.sim.entrepots || !p.autonome || !collecteSeul(m.sim, p) || petitAide(m, p) || m.sim.importances.glaner === 0 || sesZones(p).length) return null;
  const siennes = m.sim.taches.filter((t) => t.genre === 'glaner' && t.pour !== undefined);
  // Un endroit où l'on ne peut pas aller ne le retient pas : il en cherche un autre, et y reviendra si le passage s'ouvre.
  const deja = siennes.find((t) => t.pour === p.id && !estInaccessible(m, `t:${t.id}`));
  const bon = (t: Travail | null): Travail | null => (t && !estInaccessible(m, t.cle) && !raisonBlocage(m, t, p.id) ? t : null);
  if (deja) return bon(travailDe(m, `t:${deja.id}`));
  if (m.sim.pas % 30) return null;
  const pris = new Set(siennes.map((t) => t.sauvageId ?? `${t.x},${t.y}`));
  for (const r of PAR_TERRE) {
    // Ce que les autres sont partis chercher compte déjà.
    if (resteAChercher(m, r) < 1) continue;
    const ou = trouverOu(m.etat, r, pris);
    const x = ou && preparer(m.etat, { genre: 'glaner', ressource: r, point: { x: ou.x, y: ou.y }, quantite: PAR_VOYAGE[r as keyof typeof PAR_VOYAGE], ...('sauvageId' in ou.cible && { sauvageId: ou.cible.sauvageId }) });
    if (!x || 'raison' in x) continue;
    const t = bon(travailDe(m, `t:${ajouterTache(m, x, 1, p.id)}`));
    if (t) return t;
  }
  return null;
}
