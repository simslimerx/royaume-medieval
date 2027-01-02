import type { IdRessource } from '../donnees/ressources';
import type { EtatJeu } from '../jeu/contrat';
import type { Alerte } from './alertes';
import type { Consigne, GenreTravail, Personne } from './contrat';
import { ID_JOUEUR } from './donnees/depart';
import { OUTILS_VRAIS } from './donnees/outils';
import { SCIAGE } from './donnees/chantiers';
import { TRAVAUX } from './donnees/travaux';
import { horsDesFeux, stockDe, tientDansLeSac } from './stocks';
import { endroitFerme, etatDuRamassage, rentreSaCollecte } from './collecte';
import { lire } from './lecture';
import { type Monde, entrees } from './monde';
import { aPrendreIci } from './ordres';
import { outilDuTravail, raisonOutil } from './outils';
import { faisable } from './outils-a-soi';
import { METIERS } from '../donnees/metiers';
import { METIER_VOULU } from './donnees/embauche';
import { saitLeMetier, travauxIci } from './zone-de-travail';
import { refusDePecher } from './peche';
import { assezDeBois, ceQuiArrete, dispoDe, planchesQuiManquent, nulNeSEnCharge } from './production';
import { type Fait, type Pastille, couleurs } from './sommaire';
import { entrepotDe, lieuDeLaConsigne, pourCeDepot, refusDeRemplir, remplirSelonSaListe, transitFerme, vueEntrepots } from './entrepots';
import { vivresHorsDuCommun } from './cuisine';
import { arbresPlantes, fruitiersIci, nombreAReplanter, replanterPour } from './replante';
import { horsDuCommun } from './fours';
import { type Travail, auTravail, raisonBlocage, repondA, tousLesTravaux, travailDe } from './travaux';

/** SES TRAVAUX, UN PAR UN : ce qu'il en fait, ou ce qu'il attend. La couleur vient de `sommaire.ts` ; ici, les faits. */

const DES_CHAMPS: ReadonlySet<GenreTravail> = new Set(['becher', 'semer', 'apporter_graines', 'desherber', 'recolter', 'faucher_foin', 'botteler', 'vendanger', 'tailler_vigne']);
const D_ATELIER: ReadonlySet<GenreTravail> = new Set(['ouvrager', 'fondre', 'trier', 'conserver', 'tailler']);
/** A-t-il encore un arbre à couper, chez lui ou choisi par le joueur ? Assez de bois : il s'y remettra dès qu'il en manque. */
const peutCouper = (m: Monde, q: Personne): boolean => assezDeBois(m) || tousLesTravaux(m).some((t) => t.genre === 'abattre' && (t.pour === undefined || t.pour === q.id) && q.consignes.some((c) => repondA(t, c))) || q.consignes.some((c) => aPrendreIci(m, q, c, 'abattre').length > 0);
const possible = (phrase = ''): Fait => ({ phrase, possible: true });
const repos = (phrase: string): Fait => ({ phrase, possible: false, repos: true });
/** Moins d'un de chaque : un reste par terre, sans place où le ranger, ne vaut ni une alerte ni un meuble de plus. */
export const miettes = (m: Monde, t: Travail): boolean => { const s = t.genre === 'ranger' ? stockDe(m, t.cle.slice(2)) : undefined; return !!s && entrees(s.contenu).every(([, q]) => q < 1); };
/** Ses provisions, dans le baluchon où elles se gardent : rien à ranger là. */
const auSec = (m: Monde, t: Travail): boolean => { const s = t.genre === 'ranger' ? stockDe(m, t.cle.slice(2)) : undefined; return !!s?.baluchon && entrees(s.contenu).every(([r]) => tientDansLeSac(r)); };
function faitDe(m: Monde, p: Personne, c: Consigne, tous: readonly Travail[]): Fait {
  const metier = c.travaux.every((g) => !saitLeMetier(p, g)) ? METIER_VOULU[c.travaux[0]!]?.[0] : undefined;
  if (metier) return { phrase: `Il faut être ${METIERS[metier].nom}`, possible: false };
  const tout = tous.filter((t) => repondA(t, c) && (t.pour === undefined || t.pour === p.id) && !endroitFerme(m, p, t.cle) && !((miettes(m, t) || auSec(m, t)) && !faisable(m, p, t)));
  // « Ranger » accompagne un bouquet : un tas sans place n'arrête pas « Tenir les champs ».
  const sansRanger = (x: readonly Travail[]): readonly Travail[] => (c.travaux.length > 1 && !x.some((t) => faisable(m, p, t)) ? x.filter((t) => t.genre !== 'ranger') : x);
  const ouverts = sansRanger(tout);
  // Toutes les places y sont prises : ce n'est pas son tour qu'il attend. Une seule bûche par terre, et un autre la porte.
  const pris = ouverts.filter((t) => auTravail(m, t.cle, p.id) >= t.ensemble);
  const l = sansRanger(ouverts.filter((t) => !pris.includes(t)));
  const bon = l.find((t) => faisable(m, p, t));
  if (bon) return possible(sansOutil(m, p, bon));
  if ((['abattre', 'enlever_rocher', 'debroussailler'] as const).some((g) => aPrendreIci(m, p, c, g).length)) return possible();
  if (l.length) return { phrase: raisonBlocage(m, l[0]!, p.id, false) ?? raisonOutil(m, l[0]!, p.id) ?? '', possible: false, viendra: l.some((t) => t.fait > 0) };
  const autre = pris[0] && !c.travaux.some((g) => g === 'abattre' || g === 'scier' || g === 'approvisionner') ? m.sim.personnes.find((q) => q.id !== p.id && q.activite.cle === pris[0]!.cle) : undefined;
  if (autre) return repos(autre.id === ID_JOUEUR ? 'Ton personnage s’en occupe' : `${autre.nom} s’en occupe`);
  if (c.travaux.includes('approvisionner')) {
    const l = lieuDeLaConsigne(m, c);
    if (c.depot && !l) return { phrase: 'Ce dépôt n’est plus là', possible: false };
    const e = entrepotDe(m, l);
    if (c.depot ? !e : !m.sim.entrepots) return { phrase: 'Règle d’abord ses quantités à garder', possible: false };
    if (remplirSelonSaListe(m, p, c, true)) return possible();
    if (e?.transit && transitFerme(m, p, l)) return { phrase: 'Ce dépôt n’est pas dans une zone commune : il n’y touche pas', possible: false };
    if (e?.transit) { const { bloque } = vueEntrepots(m).find((v) => v.id === e.id)?.transit ?? {}; return bloque ? { phrase: bloque.replace(/\.$/, ''), possible: false } : repos('Le transit est vide'); }
    const manque = c.depot ? e && refusDeRemplir(m, p, e.id) : null;
    return manque && !manque.startsWith('Tout est là') ? { phrase: manque.replace(/\.$/, ''), possible: false, viendra: true } : repos(c.depot ? 'Tout y est' : 'Tous les dépôts ont leur compte');
  }
  if (c.travaux.includes('replanter')) return replanterPour(m, p, c) ? possible() : repos(nombreAReplanter(m, c) ? 'Plus de place autour des souches' : 'Un arbre remis pour chaque arbre coupé');
  if (c.travaux.includes('scier')) {
    if (planchesQuiManquent(m) < 1) return repos('Il y a assez de planches');
    // Du bois, il y en a : ce qui l'arrête est ailleurs (plus de place, ou un bois que l'on garde).
    const ceux = m.sim.personnes.filter((q) => q.id !== p.id && q.statut !== 'libre' && q.consignes.some((x) => x.travaux.includes('abattre')));
    const qui = ceux.find((q) => peutCouper(m, q)) ?? ceux[0];
    const coupe = qui ? peutCouper(m, qui) : p.consignes.some((x) => x.travaux.includes('abattre'));
    // Ce bois-là est gardé, et quelqu'un en coupe : il attend, c'est tout.
    const arret = horsDesFeux(m, 'bois') >= SCIAGE.bois && !(coupe && dispoDe(m)('bois') < SCIAGE.bois) ? ceQuiArrete(m, p, ['scier']) : null;
    if (arret) return { phrase: arret.phrase.replace(/\.$/, ''), possible: false, viendra: arret.etat === 'attente' };
    return coupe
      ? { phrase: qui ? `Attend du bois : ${qui.nom} en coupe` : 'Attend du bois : il en coupera', possible: false, viendra: true }
      : { phrase: qui ? `Plus de bois à scier, et ${qui.nom} n’a plus d’arbre à couper` : 'Plus de bois à scier, et personne n’en coupe', possible: false };
  }
  if (c.travaux.includes('abattre')) {
    if (assezDeBois(m)) return repos('Il y a assez de bois');
    if (c.zone && arbresPlantes(m, c.zone).length) return { phrase: 'Les arbres plantés dans sa zone grandissent encore', possible: false, viendra: true };
    if (c.zone && fruitiersIci(m, c.zone)) return { phrase: 'Il n’y a que des arbres fruitiers dans sa zone : il n’y touche pas', possible: false };
    return { phrase: c.zone ? 'Plus un arbre à couper dans sa zone' : 'Aucun arbre à couper : montre-lui où', possible: false };
  }
  if (c.zone && c.travaux.includes('glaner')) {
    const r = etatDuRamassage(m, p, c.zone);
    switch (r.etat) {
      case 'va': return possible();
      case 'assez': return repos('Il y en a assez');
      case 'par_terre': return repos('Il y en a déjà par terre, à ranger');
      case 'petit': return repos('Encore trop jeune pour y aller tout seul');
      case 'autre': return repos('On en rapporte déjà assez');
      case 'arrete': return repos(r.phrase);
      case 'ferme': return { phrase: r.phrase.replace(/\.$/, ''), possible: false };
      case 'revient': return { phrase: 'Tout est ramassé dans sa zone : ça revient en quelques jours', possible: false, viendra: true };
      case 'saison': return repos('Rien à ramasser là en hiver');
      case 'regler': return { phrase: `Dis d’abord combien garder ${r.r === 'paille' ? 'de paille' : 'de pierre'} dans un dépôt`, possible: false };
      // Un bouquet de travaux a mieux à dire que celui-là.
      case 'rien': if (c.travaux.length === 1) return { phrase: 'Rien à ramasser dans sa zone', possible: false };
    }
  }
  if (c.travaux.includes('chasser')) return repos(m.climat.saison === 'printemps' ? 'Au printemps, on laisse les bêtes' : 'Souffle entre deux parties de chasse');
  if (c.travaux.includes('pecher') && !c.zone) return { phrase: 'Peins-lui où pêcher, au bord de l’eau', possible: false };
  if (c.travaux.includes('pecher') && !travauxIci(m.etat, c.zone!).includes('pecher')) return { phrase: 'Pas d’eau où pêcher dans sa zone', possible: false };
  if (c.travaux.includes('pecher')) { const refus = refusDePecher(m); if (refus) return repos(refus.replace(/\.$/, '')); if (!m.sim.taches.some((t) => t.genre === 'pecher' && t.pour === p.id)) return repos('Attend que ça morde de nouveau'); }
  if (c.travaux.includes('poser_collet')) return repos('Les collets sont tendus, on attend le matin');
  if (m.climat.saison === 'hiver' && c.travaux.some((g) => DES_CHAMPS.has(g))) return repos('Les champs dorment jusqu’au printemps');
  const prive = c.travaux.includes('cuisiner') ? vivresHorsDuCommun(m, p) : null;
  if (prive) return { phrase: prive.replace(/\.$/, ''), possible: false };
  const attend = c.travaux.some((g) => D_ATELIER.has(g)) ? (m.sim.fours?.fournees ?? []).map((f) => horsDuCommun(m, f)).find((x) => x) : undefined;
  if (attend) return { phrase: attend.replace(/\.$/, ''), possible: false };
  const arret = c.travaux.some((g) => D_ATELIER.has(g)) ? ceQuiArrete(m, p, c.travaux) : null;
  if (arret) return { phrase: arret.phrase.replace(/\.$/, ''), possible: false, viendra: arret.etat === 'attente' };
  return repos('Rien à y faire pour le moment');
}
/** « Se taille d'abord une hache » ; vide s'il a son outil. */
function sansOutil(m: Monde, p: Personne, t: Travail): string {
  const g = m.sim.outils && raisonOutil(m, t, p.id) ? outilDuTravail(m, t) : null;
  return g ? `Se taille d’abord ${OUTILS_VRAIS[g.outil].feminin ? 'une' : 'un'} ${OUTILS_VRAIS[g.outil].nom.toLowerCase()}` : '';
}
const PAUSES: Readonly<Partial<Record<Personne['activite']['genre'], string>>> = { travailler: 'Finit d’abord son ouvrage', porter: 'Finit d’abord son ouvrage', dormir: 'Reprend à son réveil', manger: 'Reprend après son repas', boire: 'Reprend après avoir bu', se_laver: 'Reprend après son bain', se_chauffer: 'Se chauffe d’abord', souffler: 'Reprend après son repos', garnir: 'Va d’abord chercher des bougies', s_abriter: 'Reprend après le gros temps' };
function pastilles(m: Monde, p: Personne): Pastille[] {
  if (!p.consignes.length) return [];
  const tous = tousLesTravaux(m);
  const t = p.activite.ordre === undefined ? travailDe(m, p.activite.cle) : null;
  const rang = t ? p.consignes.findIndex((c) => rentreSaCollecte(c, t) || (repondA(t, c) && (t.genre !== 'approvisionner' || pourCeDepot(m, c, t.cle)))) : -1;
  const pause = rang < 0 ? PAUSES[p.activite.genre] : undefined;
  const faits = p.consignes.map((c, i) => (i === rang ? possible(`${TRAVAUX[t!.genre].fait[0]!.toUpperCase()}${TRAVAUX[t!.genre].fait.slice(1)}`) : faitDe(m, p, c, tous)));
  // Aucun de ses travaux n'est en cours : sous le premier qui l'attend, on dit ce qui l'en tient éloigné. Endormi, c'est vrai de tous : aucun n'attend son tour.
  const attend = (f: Fait): boolean => f.possible && !f.repos && !f.phrase;
  const premier = pause ? faits.findIndex(attend) : -1;
  return couleurs(faits.map((f, i) => (i === premier || (p.activite.genre === 'dormir' && attend(f)) ? { ...f, phrase: pause! } : f)), rang < 0 ? null : rang);
}
/** Une couleur et une phrase par travail de sa liste, dans l'ordre. */
export function sesTravaux(etat: EtatJeu, personneId: string): Pastille[] {
  const m = lire(etat);
  const p = m?.sim.personnes.find((x) => x.id === personneId);
  return m && p ? pastilles(m, p) : [];
}
/** Des choses à garder qui se fabriquent, des employés, et pas un travail confié à personne : rien ne se fera. Surtout les parties d'avant, où ils fabriquaient sans qu'on le demande. */
function rienDeConfie(m: Monde): boolean {
  const gens = m.sim.personnes.filter((p) => p.statut === 'solde');
  // Un seul a sa liste : les autres attendent quand même, tant que ce qu'on veut garder n'est l'affaire de personne.
  return gens.some((p) => !p.consignes.length && !p.consignesEnAttente) && !m.sim.fabrication && !!m.sim.entrepots?.some((e) => (Object.keys(e.regles) as IdRessource[]).some((r) => e.regles[r]!.garder && nulNeSEnCharge(m, r)));
}
export const LISTES_A_DONNER = 'Donne une liste à chaque employé. Sans liste, il ne scie et ne fabrique rien.';
/** À dire à l'ouverture d'une partie ; null : rien à dire. */
export const direLesListes = (etat: EtatJeu): string | null => { const m = lire(etat); return m && !m.sim.seulement && rienDeConfie(m) ? LISTES_A_DONNER : null; };
/** Un travail confié que rien ni personne ne débloquera : on le dit, une fois par raison. `deja` : les raisons qu'une autre alerte dit déjà. */
export function alertesDesListes(m: Monde, deja: ReadonlySet<string>): Alerte[] {
  const dites = new Set(deja);
  if (rienDeConfie(m)) return [{ id: 'listes', niveau: 'attention', phrase: LISTES_A_DONNER }];
  return m.sim.personnes.flatMap((p): Alerte[] => {
    if (p.statut !== 'solde') return [];
    const mal = pastilles(m, p).find((x) => x.couleur === 'rouge');
    if (!mal || dites.has(mal.phrase)) return [];
    dites.add(mal.phrase);
    return [{ id: `liste:${p.id}`, niveau: 'attention', phrase: `${p.nom} attend. ${mal.phrase.replace(/\.$/, '')}.`, ou: { x: p.x, y: p.y } }];
  });
}
