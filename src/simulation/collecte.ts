import type { EtatJeu } from '../jeu/contrat';
import type { Vec } from '../rendu/contrat';
import { petitAide } from './ages';
import { consigneDe } from './avis';
import { pailleDesBetes } from './attelage';
import type { Consigne, Personne, Tache, ZoneDeTravail } from './contrat';
import { FROIDEUR_FEU } from './donnees/besoins';
import { OUVRAGES } from './donnees/chantiers';
import { BUCHES_GARDEES } from './donnees/entrepots';
import { type IdGlanage, RAMASSAGE } from './donnees/travaux';
import { ajouterTache, preparer } from './designation';
import { quantitesManquantes } from './entrepots';
import { enSaisonDeRamasser, trouverDansLaZone, trouverOu } from './lieux';
import { type Monde, froideur, quantite, raccourcir, retirer, vue } from './monde';
import { promesses } from './ramassage';
import { horsDesFeux } from './stocks';
import { type ResultatTache, commander } from './taches';
import { type Travail, estInaccessible, lePlusUtile, raisonBlocage, travailDe } from './travaux';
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
function manque(m: Monde, r: IdGlanage, enChemin = 0): number {
  const garder = quantitesManquantes(m).reduce((n, t) => n + (t.r === r ? t.garder - t.la : 0), 0) - enChemin;
  // Quand il fait froid, de quoi garnir le feu aussi : la même quantité que celle que le jeu met de côté pour lui (`dispoDe`).
  const feu = froideur(m) >= FROIDEUR_FEU && m.sim.stocks.some((s) => s.genre === 'foyer') ? OUVRAGES.boisDuFeu : 0;
  if (r === 'paille') return Math.max(garder, pailleDesBetes(m));
  return Math.max(garder, r === 'bois' ? Math.max(BUCHES_GARDEES, feu) - horsDesFeux(m, 'bois') : 0);
}
/** Il y va de lui-même : que l'endroit soit hors d'atteinte ne regarde pas le joueur. */
export const deLuiMeme = (m: Pick<Monde, 'sim'>, cle: string): boolean => { const t = m.sim.taches.find((x) => `t:${x.id}` === cle); return t?.genre === 'glaner' && t.pour !== undefined && t.priorite === 1 && m.sim.personnes.some((p) => p.id === t.pour && p.statut === 'solde'); };
const PAR_VOYAGE: Readonly<Record<'bois' | 'pierre' | 'paille', number>> = { ...RAMASSAGE, paille: 10 };
/** Combien il en manque encore, une fois rapporté ce que d'autres sont partis chercher. */
const partis = (m: Monde, r: IdGlanage): number => m.sim.taches.reduce((s, t) => s + (t.genre === 'glaner' && !estInaccessible(m, `t:${t.id}`) ? quantite(t.produit, r) : 0), 0);
const resteAChercher = (m: Monde, r: IdGlanage): number => manque(m, r) - partis(m, r);
/** Ce qui est déjà par terre, ou dans les bras de qui le rentre, et que rien d'autre n'attend : il n'y a plus qu'à le ranger. Un tas que l'on n'a pas pu rejoindre ne compte pas. */
const dejaLa = (m: Monde, r: IdGlanage): number =>
  m.sim.stocks.reduce((n, s) => n + (s.genre === 'sol' && !s.baluchon && !s.charrette && quantite(s.contenu, r) > 0 && !estInaccessible(m, s.id) && !estInaccessible(m, `g:${s.id}`) ? Math.max(0, quantite(s.contenu, r) - (promesses(m).get(s.id)?.parts.get(r) ?? 0)) : 0), 0)
  + m.sim.personnes.reduce((n, q) => n + (q.statut !== 'libre' && q.activite.genre === 'porter' && (q.activite.cle === undefined || q.activite.cle[0] === 'g') ? quantite(q.porte, r) : 0), 0);
/** Ce qui manque encore, une fois rentré tout cela. */
const manqueEncore = (m: Monde, r: IdGlanage): number => { const n = manque(m, r); return n < 1 ? n : manque(m, r, dejaLa(m, r)); };
/** Et une fois revenus ceux qui sont partis en chercher. */
const aAllerChercher = (m: Monde, r: IdGlanage): number => manqueEncore(m, r) - partis(m, r);
/** Sa liste dit « Ramasser » dans une zone peinte : il ne ramasse que là (décision du créateur). */
const zoneARamasser = (c: Consigne): ZoneDeTravail[] => (c.zone && c.travaux.includes('glaner') ? [c.zone] : []);
/** Celles de sa liste, et celles des avis qu'il a pris au babillard. */
const sesZones = (m: Pick<Monde, 'etat' | 'sim'>, p: Pick<Personne, 'id' | 'consignes'>): ZoneDeTravail[] =>
  [...p.consignes.flatMap(zoneARamasser), ...(m.sim.avis ?? []).flatMap((a) => (a.etat === 'affiche' && a.pris.includes(p.id) && a.travail.travaux.includes('glaner') ? zoneARamasser(consigneDe(m, a)) : []))];
/** Ce qu'il s'est noté de lui-même, et non ce que le joueur a désigné. */
const deSonChef = (p: Pick<Personne, 'id'>, t: Tache): boolean => t.genre === 'glaner' && t.pour === p.id && t.priorite === 1;
const ressourceDe = (t: Tache): IdGlanage => Object.keys(t.produit)[0] as IdGlanage;
/** L'endroit de sa zone qu'il n'a pas pu rejoindre : gardé en mémoire pour ne pas y retourner, mais ce n'est pas un travail qui l'attend. */
export const endroitFerme = (m: Monde, p: Personne, cle: string): boolean => { const t = estInaccessible(m, cle) ? m.sim.taches.find((x) => `t:${x.id}` === cle) : undefined; return !!t && deSonChef(p, t) && sesZones(m, p).length > 0; };
/** Il s'en va, ou sa liste change : ce qu'il s'était noté dans sa zone n'est à personne d'autre. Sans zone, rien ne change. */
export function oublierSaZone(m: Monde, p: Personne): void {
  if (sesZones(m, p).length) for (const t of [...m.sim.taches]) if (deSonChef(p, t)) retirer(m.sim.taches, t.id);
}
/** Un endroit à ramasser que l'on n'a pas pu rejoindre (`inaccessibles`) ; cela s'oublie tout seul. */
const FERME = 'ramasse/';
const fermes = (m: Monde): string[] => Object.keys(m.sim.inaccessibles).flatMap((k) => (k.startsWith(FERME) && estInaccessible(m, k) ? [k.slice(FERME.length)] : []));
/** Il rend une feuille du babillard : ce qu'il s'était noté là ne l'attend plus, sauf si sa liste l'y envoie aussi. Rien ne reste à son nom : c'est l'endroit fermé que l'on retient, le même temps, sans quoi la feuille serait relue aussitôt. */
export function oublierLaFeuille(m: Monde, personneId: string, c: Consigne): void {
  const p = m.sim.personnes.find((x) => x.id === personneId);
  const [zone] = zoneARamasser(c);
  if (!p || !zone) return;
  const liste = p.consignes.flatMap(zoneARamasser);
  for (const t of [...m.sim.taches]) {
    if (!deSonChef(p, t) || !dansLaZone(zone, t) || liste.some((z) => dansLaZone(z, t))) continue;
    if (estInaccessible(m, `t:${t.id}`)) m.sim.inaccessibles = { ...m.sim.inaccessibles, [`${FERME}${piedDeLaTache(t)}`]: m.sim.inaccessibles[`t:${t.id}`]! };
    retirer(m.sim.taches, t.id);
  }
}
/** Une feuille « Ramasser » est-elle faite ? Pas tant qu'il en manque : ce qui est ramassé reviendra, et la feuille attend. */
export function feuilleRamassee(m: Monde, p: Personne, c: Consigne): boolean {
  const [zone] = zoneARamasser(c);
  return !zone || ['assez', 'par_terre', 'rien'].includes(etatDuRamassage(m, p, zone).etat);
}
/** Avant de choisir : ce qui est hors de ses zones, ou dont on n'a plus besoin, ne l'attend plus. */
export function relireSaZone(m: Monde, p: Personne): void {
  const zones = sesZones(m, p);
  if (!zones.length) return;
  const reste = new Map<IdGlanage, number>();
  for (const t of [...m.sim.taches]) {
    if (!deSonChef(p, t)) continue;
    if (!zones.some((z) => dansLaZone(z, t))) { retirer(m.sim.taches, t.id); continue; }
    if (estInaccessible(m, `t:${t.id}`)) continue;
    // Plusieurs endroits qui se rouvrent ensemble : il n'en garde que ce qu'il faut.
    const r = ressourceDe(t);
    const n = reste.get(r) ?? manqueEncore(m, r);
    if (t.fait === 0 && n < 1) retirer(m.sim.taches, t.id);
    else reste.set(r, n - quantite(t.produit, r));
  }
}
/** L'état du moment, et non celui du début de l'avance : un arbre vidé à l'instant l'est pour de bon. */
const ouDansLaZone = (m: Monde, p: Personne, z: ZoneDeTravail, r: IdGlanage, pris: ReadonlySet<string>): ReturnType<typeof trouverDansLaZone> => {
  const e = vue(m);
  return enSaisonDeRamasser(e, r) ? trouverDansLaZone(e, r, z, p, pris, (q) => chezUneFamille(e, q.x, q.y)) : null;
};
const piedDeLaTache = (t: Tache): string => t.sauvageId ?? t.exterieurId ?? `${t.x},${t.y}`;
/** Un tas tombé au pied de l'arbre peut être un pas plus loin que la zone. */
const auBord = (z: ZoneDeTravail, p: Vec): boolean => [0, 2, 4.5].some((d) => [[d, 0], [-d, 0], [0, d], [0, -d]].some(([x, y]) => dansLaZone(z, { x: p.x + x!, y: p.y + y! })));
/** Rentrer ce qu'il a ramassé là fait partie du travail. */
export const rentreSaCollecte = (c: Consigne, t: Travail): boolean => !!c.zone && c.travaux.includes('glaner') && t.genre === 'ranger' && !!t.transport && PAR_TERRE.includes(t.transport.ressource as IdGlanage) && auBord(c.zone, t);
/** « Ramasser » dans sa zone, à son rang dans la liste : ce qui manque, au plus près de lui. Assez de tout : il passe au travail suivant. */
export function ramasserDansSaZone(m: Monde, p: Personne, c: Consigne): Travail | null {
  const { zone } = c;
  // Un voyage prend la journée : trop long pour un enfant, qui n'aide que trois heures, comme dans `collecter`.
  if (!zone || !c.travaux.includes('glaner') || m.sim.importances.glaner === 0 || petitAide(m, p)) return null;
  const rentre = lePlusUtile(m, p, (t) => rentreSaCollecte(c, t));
  if (rentre) return rentre;
  const pris = new Set([...m.sim.taches.flatMap((t) => (t.genre === 'glaner' ? [piedDeLaTache(t)] : [])), ...fermes(m)]);
  for (const r of PAR_TERRE) {
    if (aAllerChercher(m, r) < 1) continue;
    const ou = ouDansLaZone(m, p, zone, r, pris);
    if (!ou || ou === 'epuise') continue;
    const { x, y, ...pied } = ou;
    const n = preparer(vue(m), { genre: 'glaner', ressource: r, point: { x, y }, quantite: PAR_VOYAGE[r as keyof typeof PAR_VOYAGE], ...pied });
    if ('raison' in n) continue;
    const t = travailDe(m, `t:${ajouterTache(m, n, 1, p.id)}`);
    if (t && !estInaccessible(m, t.cle) && !raisonBlocage(m, t, p.id)) return t;
    raccourcir(m.sim.taches, m.sim.taches.length - 1);
  }
  return null;
}
/**
 * Où en est « Ramasser » dans cette zone, pour sa liste : `va`, il peut y aller ; `assez` ; `revient`, tout est pris pour quelques jours ; `ferme`, on ne peut
 * pas le rejoindre ; `autre`, quelqu'un en rapporte déjà assez ; `petit`, c'est un enfant ; `par_terre`, le compte y est mais pas encore rangé ; `regler`, rien ne dit combien en garder ; `rien`, cette zone ne donne rien ; `saison` ; `arrete`.
 */
export type Ramassage = { etat: 'va' | 'assez' | 'revient' | 'rien' | 'saison' | 'autre' | 'petit' | 'par_terre' } | { etat: 'ferme' | 'arrete'; phrase: string } | { etat: 'regler'; r: IdGlanage };
export function etatDuRamassage(m: Monde, p: Personne, zone: ZoneDeTravail): Ramassage {
  if (m.sim.importances.glaner === 0) return { etat: 'arrete', phrase: '« Ramasser » est arrêté : remonte son importance' };
  if (petitAide(m, p)) return { etat: 'petit' };
  const notes = m.sim.taches.filter((t) => dansLaZone(zone, t) && endroitFerme(m, p, `t:${t.id}`));
  const oublies = fermes(m);
  const pris = new Set([...notes.map(piedDeLaTache), ...oublies]);
  const la = PAR_TERRE.map((r) => ({ r, ou: ouDansLaZone(m, p, zone, r, pris), manque: manqueEncore(m, r) >= 1 })).filter((x) => x.ou);
  const utiles = la.filter((x) => x.manque && x.ou !== 'epuise');
  if (utiles.length) return { etat: utiles.some((x) => aAllerChercher(m, x.r) >= 1) ? 'va' : 'autre' };
  if (la.some((x) => x.manque)) return { etat: 'revient' };
  const ferme = notes.find((t) => manqueEncore(m, ressourceDe(t)) >= 1);
  if (ferme) { const t = travailDe(m, `t:${ferme.id}`); return { etat: 'ferme', phrase: (t && raisonBlocage(m, t, p.id)) ?? 'Aucun chemin jusque-là' }; }
  // Ce qu'elle donnerait sans les endroits fermés : ceux d'une autre zone ne comptent pas ici.
  const fermeIci = la.length || !oublies.length ? [] : PAR_TERRE.filter((r) => ouDansLaZone(m, p, zone, r, new Set()));
  if (fermeIci.some((r) => manqueEncore(m, r) >= 1)) return { etat: 'ferme', phrase: 'Aucun chemin jusque-là' };
  if (!la.length) return { etat: notes.length || fermeIci.length ? 'assez' : m.climat.saison === 'hiver' ? 'saison' : 'rien' };
  // Le bois a toujours ses dix bûches ; la pierre et la paille, seulement ce qu'un dépôt demande.
  const regle = (r: IdGlanage): boolean => r === 'bois' || !!m.sim.entrepots?.some((e) => e.regles[r]?.garder) || (r === 'paille' && !!m.sim.attelage?.betes.length);
  if (la.some((x) => manque(m, x.r) >= 1)) return { etat: 'par_terre' };
  return la.some((x) => regle(x.r)) ? { etat: 'assez' } : { etat: 'regler', r: la[0]!.r };
}
/** Ce qu'il va ramasser ; null : rien ne manque, ou il n'y en a pas dehors en cette saison. */
export function collecter(m: Monde, p: Personne): Travail | null {
  if (!m.sim.entrepots || !p.autonome || !collecteSeul(m.sim, p) || petitAide(m, p) || m.sim.importances.glaner === 0 || sesZones(m, p).length) return null;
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
