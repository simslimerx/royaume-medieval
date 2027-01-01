import { JOURS_ANNEE } from '../carte/contrat';
import { D_ATELIER, MEUBLES, TROPHEES } from '../donnees/meubles';
import { TAPIS } from './donnees/roles';
import { VIN_FAMILLES } from './donnees/vin';
import { libreDe, prendreLibre } from './cote';
import { METIERS } from '../donnees/metiers';
import { type IdRessource, RESSOURCES } from '../donnees/ressources';
import { RECETTES_MEUBLES } from '../donnees/recettes';
import { coutRessource, nombre } from '../economie';
import type { EtatJeu, MeublePose } from '../jeu/contrat';
import type { Alerte } from './alertes';
import { estCouverte } from './bati';
import { marchandDe } from './commerce';
import type { Personne } from './contrat';
import { ID_JOUEUR } from './donnees/depart';
import { FONDER, REPOS_TOUS_LES } from './donnees/familles';
import { placeDeLaPlanche } from './familles-vie';
import { EVOLUER } from './donnees/maisons-familles';
import { type AnneeRecolte } from './donnees/village';
import { ACHETER_A_MANGER, ARTISANS, BRAS, CLIENTS, COMMANDE, COURSES, GARDE_PIECES, GARDE_VENTE, GOURMAND, JOUR_DES_COURSES, LARGESSE, MARCHAND_FAMILLES, PART_DU_MEUNIER, PIECES_RARES, PLAISIR_DU_RESTE, PLANCHE, PRIX_VILLAGE } from './donnees/marche';
import { JOURS_VERSEMENT } from './donnees/impots';
import { BONHEUR, COMPTE_FAMILLE, PORTEE_COMMUN } from './donnees/village';
import { anneeDe, besoinsDe, enClair, jourDeVersement, metierAuVillage, nourritureDe, tousDe, villageDe, vitIci } from './familles-compte';
import { changer, ecrire, fonderUneFamille, trouver } from './familles';
import { DETTE, METIERS_VILLAGE } from './donnees/prets';
import { detteDe } from './prets-etat';
import { remercier } from './village';
import type { AnneeFamille, Commande, CompteFamille, DetteFamille, EtatVillage, Famille, LivreVillage } from './familles-etat';
import { ameliorations, degreDe, heriter, valeurMaison } from './familles-maisons';
import { lire } from './lecture';
import { MARCHAND } from './donnees/commerce';
import { heuresDAbri } from './meteo';
import { MINUTES_JOUR, type Monde, nouvelId, noter, parEtat, quantite, remplacer, saisonLe } from './monde';
import { finitionNeuve } from '../economie';
import { maisonPourRanger, refusDeLivrer, valeur as valeurMeuble } from './mobilier';
import { poserASol } from './stocks';
import { type ResultatTache, commander } from './taches';
import { type Regard, deplaire, malusDe, refusDeTenue, regardDeFamille, seVendAToi } from './tenue';
import { estOffert } from './richesse';

/**
 * L'argent circule (chapitre 5, lots A6 et A7) : les familles achètent l'une chez l'autre, chez le joueur, au marchand ; elles vendent leur ouvrage ; leur maison s'améliore.
 * DEUX LOIS, vérifiées par des essais. Une pièce ne change de main qu'entre deux bourses, ou par une ligne du grand livre (`piecesVenues`, `piecesParties`). Une chose vendue quitte
 * le grenier de l'un pour celui de l'autre, à sa valeur du catalogue ; ce qui va au joueur ou en vient passe par `vendu` et `achete`.
 */
type Installee = Famille & { compte: CompteFamille };
type Livre = Partial<Record<keyof LivreVillage, number>>;
const entre = (x: number, a: number, b: number): number => Math.max(a, Math.min(b, x));
const siens = (m: Pick<Monde, 'sim'>): Installee[] => (m.sim.familles?.familles ?? []).filter(vitIci);
const ecrireVillage = (m: Monde, v: Partial<EtatVillage>): void => ecrire(m, { village: { ...villageDe(m.sim.familles), ...v } });
function inscrire(m: Monde, l: Livre): void {
  const livre = { ...villageDe(m.sim.familles).livre } as Record<keyof LivreVillage, number>;
  for (const [k, v] of Object.entries(l) as [keyof LivreVillage, number][]) livre[k] += v;
  ecrireVillage(m, { livre });
}
const relire = (m: Monde, id: string): Installee => trouver(m, id) as Installee;
/** Change sa bourse et son compte : jamais au-dessous de zéro. */
function bouger(m: Monde, id: string, o: { bourse?: number; grenier?: number; an?: Partial<AnneeFamille>; compte?: Partial<CompteFamille> }): void {
  const f = relire(m, id);
  const c = f.compte;
  let { grenier, cote } = c;
  const g = o.grenier ?? 0;
  if (g >= 0) grenier += g; else { const a = Math.min(grenier, -g); grenier -= a; cote = Math.max(0, cote - (-g - a)); }
  const an = o.an ? (Object.fromEntries(Object.entries(c.an).map(([k, v]) => [k, (v as number) + (o.an![k as keyof AnneeFamille] ?? 0)])) as unknown as AnneeFamille) : c.an;
  // Ce qui entre ou sort par le commerce n'est pas une récolte : le repère du dernier versement suit.
  changer(m, { ...f, bourse: Math.max(0, f.bourse + (o.bourse ?? 0)), compte: { ...c, grenier, cote, repere: Math.max(0, c.repere + (grenier - c.grenier)), an, ...o.compte } });
}

// ───────────── Les prix ─────────────

/** Combien de familles vivent de ce métier. */
const memeMetier = (l: readonly Installee[], f: Pick<Famille, 'metier'>): number => l.filter((x) => x.metier === f.metier).length;
/** De 0 à 1 : la part de son temps que ses clients lui prennent. Le joueur compte comme une famille. Absent de la table : toujours de l'ouvrage. */
function occupation(m: Pick<Monde, 'sim'>, f: Installee): number {
  const sert = ARTISANS[f.metier]?.sert;
  if (!sert) return 1;
  const l = siens(m);
  const commande = f.compte.commande !== undefined && m.sim.pas - f.compte.commande < CLIENTS.jours * MINUTES_JOUR ? CLIENTS.commande : 0;
  return Math.min(1, l.length / (sert * memeMetier(l, f)) + CLIENTS.dehors + commande);
}
/** Ce que l'on voudra au village, rapporté à ce qu'on peut y faire, pour cette chose. */
function rarete(m: Pick<Monde, 'sim'>, r: IdRessource): number {
  const l = siens(m);
  const vendeurs = l.filter((f) => ARTISANS[f.metier]?.vend.includes(r));
  if (!vendeurs.length) return PRIX_VILLAGE.plein;
  const place = vendeurs.reduce((s, f) => s + (ARTISANS[f.metier]!.sert ?? 5), 0);
  return PRIX_VILLAGE.plein * (Math.max(1, l.length) / place) ** PRIX_VILLAGE.doux;
}
const saison = (m: Pick<Monde, 'jour' | 'etat'>, r: IdRessource): number => {
  if (!PRIX_VILLAGE.grain.includes(r)) return 1;
  const an: AnneeRecolte = anneeDe(m.etat.carte!.graine, Math.floor(m.jour));
  const s = saisonLe(m.jour).saison;
  return (s === 'hiver' || s === 'printemps' ? PRIX_VILLAGE.soudure : 1) * (an === 'disette' ? PRIX_VILLAGE.disette : an === 'bonne' ? PRIX_VILLAGE.bonne : 1);
};
/** Ce vers quoi va le prix, en part de la valeur du catalogue. */
export const prixVise = (m: Pick<Monde, 'sim' | 'jour' | 'etat'>, r: IdRessource): number => entre(rarete(m, r) * saison(m, r), PRIX_VILLAGE.min, PRIX_VILLAGE.max);
/** Un boutiquier au village : les prix s'écartent moitié moins de la valeur. */
const adouci = (m: Pick<Monde, 'sim'>, part: number): number => (metierAuVillage(m, 'boutiquier') ? 1 + (part - 1) * METIERS_VILLAGE.boutiquier.ecart : part);
/** Le prix du jour, chez cette famille : celui du village, un peu moins chez un généreux, un peu plus chez un méfiant. */
const partDuPrix = (m: Pick<Monde, 'sim' | 'jour' | 'etat'>, f: Pick<Famille, 'caractere'>, r: IdRessource): number => entre(adouci(m, villageDe(m.sim.familles).prix?.[r] ?? prixVise(m, r)) * (PRIX_VILLAGE.caractere[f.caractere] ?? 1), PRIX_VILLAGE.min, PRIX_VILLAGE.max);
/** Des pièces entières, et jamais rien de gratuit. */
const enPieces = (x: number): number => Math.max(1, Math.round(x));

// ───────────── Les courses ─────────────

/** Le jour où cette famille fait ses courses. */
export const jourDesCourses = (f: Pick<Famille, 'numero'>, jour: number): boolean => (jour + f.numero) % JOURS_VERSEMENT === JOUR_DES_COURSES;
/** Ce qu'elle te paie à ton étal : un peu moins que ton prix, si ton habit n'est pas à son niveau. Elle ne refuse jamais d'y acheter. */
const chezToi = (m: Monde, f: Famille, prix: number): number => prix * (1 - malusDe(m, regardDeFamille(m, f)));
/** Chez qui elle prendrait cette chose : le moins cher, le joueur compris s'il en vend. Null : personne n'en a. */
function moinsCher(m: Monde, f: Installee, r: IdRessource): { id: string; part: number } | null {
  const v = villageDe(m.sim.familles);
  const l = siens(m).filter((x) => x.id !== f.id && ARTISANS[x.metier]?.vend.includes(r) && disponible(m, x) >= coutRessource(r)).map((x) => ({ id: x.id, part: partDuPrix(m, x, r) }));
  const e = v.etal?.[r];
  if (e && aVendre(m, r) >= 1) l.push({ id: ID_JOUEUR, part: chezToi(m, f, e.prix) });
  return l.sort((a, b) => a.part - b.part || (a.id < b.id ? -1 : 1))[0] ?? null;
}
/** Ce que le joueur a de cette chose au-delà de ce qu'il garde. */
const aVendre = (m: Pick<Monde, 'sim'>, r: IdRessource): number => Math.floor(libreDe(m, r) - (villageDe(m.sim.familles).etal?.[r]?.garde ?? 0) + 1e-6);
const enReserve = (m: Pick<Monde, 'sim'>, r: IdRessource): number => m.sim.stocks.reduce((s, x) => s + (x.genre === 'foyer' ? 0 : quantite(x.contenu, r)), 0);
/** Ce qu'elle peut vendre sans avoir faim, au prix des choses. */
const disponible = (m: Pick<Monde, 'sim'>, f: Installee): number => Math.max(0, f.compte.grenier + f.compte.cote - GARDE_VENTE * (nourritureDe(f, m.sim.pas) + besoinsDe(f)));
/** Ce qu'une personne de cette famille voudrait de vin en un an, en pièces : plus la maison est riche, plus on en boit. 0 tant que le pays ne s'est pas mis au vin. */
const vinVoulu = (m: Pick<Monde, 'sim' | 'etat'>, f: Installee): number => (m.sim.vin && f.maison ? (VIN_FAMILLES.courses.filter(([des]) => degreDe(valeurMaison(m.etat, f)) >= des).at(-1)?.[1] ?? 0) : 0);
/** Ce qui s'achète et se vend au village : les courses de toujours, et le vin là où l'on en boit. */
const seVendIci = (m: Pick<Monde, 'sim'>, r: IdRessource): boolean => COURSES[r] !== undefined || (r === 'vin' && !!m.sim.vin);
const choses = (m: Pick<Monde, 'sim'>): IdRessource[] => [...(Object.keys(COURSES) as IdRessource[]), ...(m.sim.vin ? ['vin' as const] : [])];
/** Ce qu'elle voudrait acheter aujourd'hui : six jours de courses, et ce qui n'avait pas fait une unité la fois d'avant. */
function voulu(m: Pick<Monde, 'sim' | 'etat'>, f: Installee): [IdRessource, number][] {
  return [...(Object.entries(COURSES) as [IdRessource, number][]), ...((n) => (n > 0 ? [['vin', n] as [IdRessource, number]] : []))(vinVoulu(m, f))].filter(([r]) => !ARTISANS[f.metier]?.vend.includes(r))
    .map(([r, parAn]) => [r, (f.compte.envies?.[r] ?? 0) + ((parAn * tousDe(f, m.sim.pas) * JOURS_VERSEMENT) / JOURS_ANNEE) * (f.caractere === 'bon_vivant' && (r === 'biere' || r === 'pain') ? GOURMAND : 1) * entre(f.bourse / LARGESSE.des, 1, LARGESSE.max)]);
}
/** Où elle ira faire ses courses aujourd'hui : la porte de celui qui a ce qu'elle veut le plus, ou la maison du joueur. Null : elle reste chez elle. */
export function ouFaireLesCourses(m: Monde, f: Famille): { x: number; y: number } | 'toi' | null {
  if (!vitIci(f) || !jourDesCourses(f, Math.floor(m.jour)) || f.bourse <= GARDE_PIECES) return null;
  for (const [r, valeur] of voulu(m, f)) {
    const chez = valeur >= coutRessource(r) ? moinsCher(m, f, r) : null;
    if (chez) return chez.id === ID_JOUEUR ? 'toi' : (trouver(m, chez.id)?.chemins?.['entree']?.[0] ?? null);
  }
  return null;
}
function sortirDuJoueur(m: Monde, r: IdRessource, q: number): void {
  noter(m, 'vendu', r, q);
  prendreLibre(m, r, q);
}
function faireLesCourses(m: Monde, id: string): void {
  const f = relire(m, id);
  const envies: Partial<Record<IdRessource, number>> = {};
  for (const [r, valeur] of voulu(m, f)) {
    const prix = coutRessource(r);
    // Personne n'en vend, ou plus de quoi payer : on s'en passe, et l'envie ne grandit pas sans fin.
    envies[r] = Math.min(valeur, prix * 6);
    const chez = moinsCher(m, relire(m, id), r);
    if (!chez) {
      // Le boutiquier fait venir ce que personne ne fait ici.
      const pris = chezLeBoutiquier(m, id, r, Math.floor(valeur / prix + 1e-6));
      if (pris) { envies[r] = valeur - pris * prix; if (r === 'vin') bouger(m, id, { compte: { vin: m.sim.pas } }); }
      continue;
    }
    const bourse = relire(m, id).bourse - GARDE_PIECES;
    const chezLui = chez.id === ID_JOUEUR ? aVendre(m, r) : Math.floor(disponible(m, relire(m, chez.id)) / prix + 1e-6);
    let n = Math.min(Math.floor(valeur / prix + 1e-6), chezLui);
    while (n > 0 && enPieces(n * prix * chez.part) > bourse) n--;
    if (n <= 0) continue;
    const pieces = enPieces(n * prix * chez.part);
    envies[r] = valeur - n * prix;
    if (r === 'vin') bouger(m, id, { compte: { vin: m.sim.pas } });
    if (chez.id === ID_JOUEUR) {
      sortirDuJoueur(m, r, n);
      m.sim.pieces += pieces;
      bouger(m, id, { bourse: -pieces, grenier: n * prix, an: { depense: pieces } });
      inscrire(m, { achete: n * prix, piecesVersees: pieces });
      compterVente(m, r, n, pieces);
    } else {
      bouger(m, chez.id, { bourse: pieces, grenier: -n * prix, an: { gagne: pieces } });
      bouger(m, id, { bourse: -pieces, grenier: n * prix, an: { depense: pieces } });
      inscrire(m, { echange: pieces });
    }
  }
  bouger(m, id, { compte: { envies } });
}
/** Ce qu'une famille achète à la boutique : la chose vient du dehors, et le boutiquier garde sa part. Rend le nombre pris. */
function chezLeBoutiquier(m: Monde, id: string, r: IdRessource, voulues: number): number {
  const b = metierAuVillage(m, 'boutiquier');
  if (!b || (b !== 'toi' && b.id === id)) return 0;
  const [prix, part] = [coutRessource(r), METIERS_VILLAGE.boutiquier.prix];
  let n = Math.min(voulues, METIERS_VILLAGE.boutiquier.stock);
  while (n > 0 && enPieces(n * prix * part) > relire(m, id).bourse - GARDE_PIECES) n--;
  if (n <= 0) return 0;
  const pieces = enPieces(n * prix * part);
  const marge = Math.min(pieces, Math.round(n * prix * (part - 1) * METIERS_VILLAGE.boutiquier.marge));
  bouger(m, id, { bourse: -pieces, grenier: n * prix, an: { depense: pieces } });
  inscrire(m, { achete: n * prix, piecesParties: pieces - marge });
  garderLaMarge(m, b, marge);
  return n;
}
function garderLaMarge(m: Monde, b: Famille | 'toi', marge: number): void {
  if (!marge) return;
  if (b === 'toi') { m.sim.pieces += marge; inscrire(m, { piecesVersees: marge }); } else { bouger(m, b.id, { bourse: marge, an: { gagne: marge } }); inscrire(m, { echange: marge }); }
}
// ───────────── Manquer de pain, emprunter, rendre ─────────────

/** Des pièces et presque plus rien à manger : on achète du grain, au voisin, au joueur, sinon à ceux du dehors, plus cher. */
function acheterAManger(m: Monde, id: string): void {
  const f = relire(m, id);
  const jour = nourritureDe(f, m.sim.pas);
  if (f.compte.grenier + f.compte.cote >= jour * ACHETER_A_MANGER.sous) return;
  const [r, prix] = ['ble' as const, coutRessource('ble')];
  let reste = Math.ceil((jour * ACHETER_A_MANGER.jusqua - f.compte.grenier - f.compte.cote) / prix);
  const e = villageDe(m.sim.familles).etal?.[r];
  const chez = [...siens(m).filter((x) => x.id !== id && x.metier === 'paysan').map((x) => ({ id: x.id, part: partDuPrix(m, x, r) })), ...(e ? [{ id: ID_JOUEUR, part: chezToi(m, relire(m, id), e.prix) }] : [])].filter((x) => x.part <= ACHETER_A_MANGER.dehors).sort((a, b) => a.part - b.part);
  for (const x of [...chez, { id: '', part: ACHETER_A_MANGER.dehors }]) {
    const la = x.id === ID_JOUEUR ? aVendre(m, r) : x.id ? Math.floor(disponible(m, relire(m, x.id)) / prix + 1e-6) : Infinity;
    let n = Math.min(reste, la);
    while (n > 0 && enPieces(n * prix * x.part) > relire(m, id).bourse) n--;
    if (n <= 0) continue;
    const pieces = enPieces(n * prix * x.part);
    bouger(m, id, { bourse: -pieces, grenier: n * prix, an: { depense: pieces } });
    if (x.id === ID_JOUEUR) { sortirDuJoueur(m, r, n); m.sim.pieces += pieces; inscrire(m, { achete: n * prix, piecesVersees: pieces }); compterVente(m, r, n, pieces); }
    else if (x.id) { bouger(m, x.id, { bourse: pieces, grenier: -n * prix, an: { gagne: pieces } }); inscrire(m, { echange: pieces }); }
    else inscrire(m, { achete: n * prix, piecesParties: pieces });
    if ((reste -= n) <= 0) return;
  }
}
/** Ce qu'il lui faudrait emprunter ; 0 : elle se débrouille, ou elle doit déjà. */
function besoinDePret(m: Pick<Monde, 'sim'>, f: Installee): number {
  const c = f.compte;
  const jour = nourritureDe(f, m.sim.pas);
  if (c.dette || c.part || c.grenier + c.cote >= jour * ACHETER_A_MANGER.sous || f.bourse >= DETTE.min) return 0;
  return Math.round(entre(jour * ACHETER_A_MANGER.jusqua * ACHETER_A_MANGER.dehors - f.bourse, DETTE.min, DETTE.max));
}
const prendreUnPret = (m: Monde, id: string, a: 'toi' | 'marchand', somme: number): void => bouger(m, id, { bourse: somme, compte: { dette: { a, capital: somme, prete: somme, courus: 0, maj: m.sim.pas, depuis: m.sim.pas }, emprunte: m.sim.pas } });
/** Bourgeois, c'est au joueur qu'elles demandent ; sinon au marchand, quand il est là. */
function chercherUnPret(m: Monde): void {
  const v = villageDe(m.sim.familles);
  if (v.emprunt) {
    const f = trouver(m, v.emprunt.famille);
    if (!f || !vitIci(f) || m.sim.pas - v.emprunt.pas >= DETTE.attente * MINUTES_JOUR) { const { emprunt: _e, ...reste } = v; ecrire(m, { village: reste }); }
    return;
  }
  const chezToi = (m.sim.richesse?.rang ?? 1) >= DETTE.rang;
  const marchand = marchandDe(m)?.etal?.etape === 'tenir';
  for (const f of siens(m)) {
    const somme = besoinDePret(m, f);
    if (!somme || (chezToi && f.compte.emprunte !== undefined && m.sim.pas - f.compte.emprunte < DETTE.ecart * MINUTES_JOUR)) continue;
    if (chezToi) { bouger(m, f.id, { compte: { emprunte: m.sim.pas } }); ecrireVillage(m, { emprunt: { famille: f.id, somme, pas: m.sim.pas } }); return; }
    if (marchand) { prendreUnPret(m, f.id, 'marchand', somme); inscrire(m, { piecesVenues: somme }); }
  }
}
export const detteDeFamille = (d: DetteFamille, pas: number): number => detteDe(d, pas);
/** À chaque jour de versement, elle rend une part de sa dette. Trop longtemps endettée, elle vend un meuble ; puis elle part. */
function rendreSaDette(m: Monde, id: string): void {
  const f = relire(m, id);
  const d = f.compte.dette;
  if (!d) return;
  const { pas } = m.sim;
  const age = (pas - d.depuis) / MINUTES_JOUR;
  if (age > DETTE.vend && !d.vendu && f.maison) {
    const x = [...(f.meubles ?? [])].reverse().find((y) => y.maisonId === f.maison!.id && !/\/(lit-\d+|foyer|coffre)$/.test(y.id));
    const recu = x ? enPieces(valeurMeuble({ type: x.type, finition: finitionNeuve(x.type) }) * EVOLUER.occasion) : 0;
    changer(m, { ...f, bourse: f.bourse + recu, ...(x && { meubles: f.meubles!.filter((y) => y !== x) }), compte: { ...f.compte, dette: { ...d, vendu: true }, an: { ...f.compte.an, gagne: f.compte.an.gagne + recu } } });
    if (recu) inscrire(m, { piecesVenues: recu });
  }
  const g = relire(m, id);
  const e = g.compte.dette!;
  const du = Math.ceil(detteDe(e, pas) - 1e-9);
  const n = Math.min(du, Math.max(0, g.bourse - GARDE_PIECES), e.vendu ? Infinity : Math.max(1, Math.ceil(e.prete * DETTE.part)) + Math.ceil(e.courus));
  if (n > 0) {
    const courus = detteDe(e, pas) - e.capital;
    const { dette: _dette, part, ...reste } = g.compte;
    const an = { ...reste.an, rendu: reste.an.rendu + n, depense: reste.an.depense + n };
    changer(m, { ...g, bourse: g.bourse - n, compte: n >= du ? { ...reste, an, ...(part && part.cause !== 'dette' && { part }) } : { ...g.compte, an, dette: { ...e, maj: pas, courus: Math.max(0, courus - n), capital: e.capital - Math.max(0, n - courus) } } });
    if (e.a === 'toi') { m.sim.pieces += n; inscrire(m, { piecesVersees: n }); } else inscrire(m, { piecesParties: n });
  }
  const h = relire(m, id);
  if (h.compte.dette && age > DETTE.vend + DETTE.part_ && !h.compte.part) bouger(m, id, { compte: { part: { pas: pas + BONHEUR.preavis * MINUTES_JOUR, cause: 'dette' } } });
}
/** Répondre à une famille qui voudrait emprunter. */
export const repondreEmprunt = (recu: EtatJeu, oui: boolean): ResultatTache =>
  commander(recu, (m) => {
    const { emprunt, ...reste } = villageDe(m.sim.familles);
    const f = emprunt && trouver(m, emprunt.famille);
    if (!emprunt || !f || !vitIci(f)) return { raison: 'Ils ne demandent plus rien.' };
    if (oui && m.sim.pieces < emprunt.somme) return { raison: `Il te manque ${nombre(Math.ceil(emprunt.somme - m.sim.pieces))} pièces.` };
    ecrire(m, { village: reste });
    if (!oui) return { avis: `Les ${f.nom} se débrouilleront seuls.` };
    m.sim.pieces -= emprunt.somme;
    prendreUnPret(m, f.id, 'toi', emprunt.somme);
    inscrire(m, { piecesRecues: emprunt.somme });
    return { avis: `Tu prêtes ${emprunt.somme} pièces aux ${f.nom}. Ils te les rendront peu à peu, avec un dixième de plus par an.` };
  });
/** « Effacer leur dette » : cela vaut un cadeau. */
export const effacerDette = (recu: EtatJeu, id: string): ResultatTache =>
  commander(recu, (m) => {
    const f = trouver(m, id);
    if (!f || !vitIci(f) || f.compte.dette?.a !== 'toi') return { raison: 'Ils ne te doivent rien.' };
    const { dette: _dette, part, ...c } = f.compte;
    changer(m, { ...f, compte: { ...c, ...(part && part.cause !== 'dette' && { part }) } });
    remercier(m, relire(m, id), 'don');
    bouger(m, id, { compte: { cadeau: m.sim.pas, bonheur: Math.min(100, f.compte.bonheur + BONHEUR.cadeau) } });
    return { avis: `Les ${f.nom} ne te doivent plus rien. Ils ne l’oublieront pas.` };
  });
/** Ce que l'étal du joueur a rapporté, pour le lui dire. */
function compterVente(m: Monde, r: IdRessource, n: number, pieces: number): void {
  const e = villageDe(m.sim.familles).etal!;
  const x = e[r]!;
  ecrireVillage(m, { etal: { ...e, [r]: { ...x, vendu: (x.vendu ?? 0) + n, recu: (x.recu ?? 0) + pieces } } });
}
/** Le marchand passe chez elles aussi, avec une seconde bourse : il prend ce qu'elles ont de trop, et leur laisse du sel et du fer. */
function passerChezElles(m: Monde): void {
  for (const f0 of siens(m)) {
    const f = relire(m, f0.id);
    const trop = Math.max(0, f.compte.grenier - MARCHAND_FAMILLES.reste * (nourritureDe(f, m.sim.pas) + besoinsDe(f)));
    const recu = Math.floor(Math.min(MARCHAND_FAMILLES.achete, trop * MARCHAND.achat) + 1e-6);
    if (recu > 0) { bouger(m, f.id, { bourse: recu, grenier: -recu / MARCHAND.achat, an: { gagne: recu } }); inscrire(m, { vendu: recu / MARCHAND.achat, piecesVenues: recu }); }
    const paye = Math.min(MARCHAND_FAMILLES.vend, relire(m, f.id).bourse - GARDE_PIECES);
    if (paye >= 1) { const n = Math.floor(paye); bouger(m, f.id, { bourse: -n, grenier: n / MARCHAND.vente, an: { depense: n } }); inscrire(m, { achete: n / MARCHAND.vente, piecesParties: n }); }
  }
}

// ───────────── Le temps ─────────────

/** Une fois par heure, après les comptes. */
export function tenirMarche(m: Monde): void {
  const heure = Math.floor(m.heure);
  const jour = Math.floor(m.jour);
  if (heure === EVOLUER.nuit) { ameliorerLesMaisons(m); tenirCommandes(m); }
  if (heure === 10) for (const f of siens(m)) { acheterAManger(m, f.id); if (jourDesCourses(f, jour)) faireLesCourses(m, f.id); }
  if (heure === 9 || heure === MARCHAND_FAMILLES.heure) chercherUnPret(m);
  if (heure === 13) for (const f of siens(m)) if (f.compte.dette && jourDeVersement(f, jour)) rendreSaDette(m, f.id);
  if (heure === MARCHAND_FAMILLES.heure && marchandDe(m)?.etal?.etape === 'tenir') passerChezElles(m);
  if (heure === 8) { demanderDesBras(m); demanderUneTerre(m); }
  tenirBras(m);
  if (heure === COMPTE_FAMILLE.soir) finDuJourAuMarche(m);
}
function finDuJourAuMarche(m: Monde): void {
  const l = siens(m);
  if (!l.length) return;
  // Les prix glissent, jamais plus de cinq centièmes par jour.
  const avant = villageDe(m.sim.familles).prix ?? {};
  const vendus = new Set(l.flatMap((f) => ARTISANS[f.metier]?.vend ?? []));
  const prix = Object.fromEntries([...vendus].sort().map((r) => { const vise = prixVise(m, r); const p = avant[r]; return [r, p === undefined ? vise : p + entre(vise - p, -PRIX_VILLAGE.pas, PRIX_VILLAGE.pas)]; })) as Partial<Record<IdRessource, number>>;
  ecrireVillage(m, { prix });
  for (const f of l) { const clients = occupation(m, f); if (clients !== f.compte.clients) changer(m, { ...relire(m, f.id), compte: { ...relire(m, f.id).compte, clients } }); }
  laisserDeLaFarine(m, l);
}
/** Le moulin du joueur, hors d'une zone commune : qui y moud laisse un sac sur dix. */
function laisserDeLaFarine(m: Monde, l: readonly Installee[]): void {
  if ((m.sim.richesse?.rang ?? 1) < PART_DU_MEUNIER.rang || !m.sim.personnes.some((p) => p.statut === 'solde' && p.metiers.meunier !== undefined)) return;
  const zones = villageDe(m.sim.familles).zones ?? [];
  const moulin = m.etat.exterieurs.find((e) => (e.type === 'moulin_eau' || e.type === 'moulin_vent') && m.sim.faits?.some((x) => x.id === e.id) && !zones.some((z) => e.x >= z.x && e.x < z.x + z.l && e.y >= z.y && e.y < z.y + z.h));
  if (!moulin) return;
  const la = l.filter((f) => { const p = f.chemins?.['entree']?.[0]; return p && Math.hypot(p.x - moulin.x, p.y - moulin.y) <= PORTEE_COMMUN && disponible(m, f) > 20; });
  if (!la.length) return;
  const parJour = (PART_DU_MEUNIER.sacs * PART_DU_MEUNIER.part) / JOURS_ANNEE;
  const total = (villageDe(m.sim.familles).mouture ?? 0) + la.length * parJour;
  const n = Math.floor(total + 1e-9);
  ecrireVillage(m, { mouture: total - n });
  // Le grain qu'elles y laissent, à mesure.
  const valeur = parJour * coutRessource('farine');
  for (const f of la) bouger(m, f.id, { grenier: -valeur });
  inscrire(m, { verse: valeur * la.length });
  if (n) { noter(m, 'achete', 'farine', n); poserASol(m, 'farine', n, moulin.x, moulin.y + 3); }
}

// ───────────── Leur maison ─────────────

const reserveDe = (f: Installee): number => GARDE_PIECES + besoinsDe(f) * (f.caractere === 'econome' || f.caractere === 'depensier' ? EVOLUER.reserve[f.caractere] : EVOLUER.reserve.ordinaire);
/** De quoi améliorer sa maison : ce qu'elle a mis de côté, et ses pièces, moins ce qu'elle garde toujours. */
export const budgetDe = (f: Installee): number => Math.floor(f.compte.cote + Math.max(0, f.bourse - reserveDe(f)));
/** Le jour anniversaire de son arrivée, une fois par an : une chose de mieux. */
function ameliorerLesMaisons(m: Monde): void {
  for (const { id } of siens(m)) {
    const f = relire(m, id);
    const age = Math.floor(m.sim.pas / MINUTES_JOUR) - Math.floor(f.compte.depuis / MINUTES_JOUR);
    if (age <= 0 || age % JOURS_ANNEE !== 0 || f.compte.part || f.compte.faim > 0 || f.compte.toit > 0) continue;
    const etat: EtatJeu = m.etat;
    if (f.compte.dette) continue;
    if (f.maison) for (let tour = 0; tour < 3; tour++) {
      const g = relire(m, id);
      if (tour && budgetDe(g) < EVOLUER.riche && !(tour === 1 && g.caractere === 'depensier')) break;
      const a = ameliorations(etat, g, budgetDe(g));
      if (!a) break;
      const voisin = a.ancien && siens(m).filter((x) => x.id !== id && x.maison).sort((x, y) => x.bourse + x.compte.cote - y.bourse - y.compte.cote).map((x) => ({ x, apres: heriter(x, a.ancien!) })).find((y) => y.apres);
      payerLOuvrage(m, id, a.prix);
      const p = relire(m, id);
      changer(m, { ...p, ...garderChezSoi(a.apres), compte: { ...p.compte, achats: [...(p.compte.achats ?? []), { pas: m.sim.pas, quoi: a.quoi, prix: a.prix }].slice(-6) } });
      if (voisin?.apres) { const v = relire(m, voisin.x.id); changer(m, { ...v, ...garderChezSoi(voisin.apres), compte: { ...v.compte, achats: [...(v.compte.achats ?? []), { pas: m.sim.pas, quoi: `ce que les ${g.nom} n’utilisaient plus`, prix: 0 }].slice(-6) } }); }
    }
    depenserLeReste(m, id);
  }
}
/** La maison servie, ce qui dépasse encore sa réserve ne dort pas : une fête et des habits, chez les voisins d'abord ; et les plus riches aident le plus pauvre. */
function depenserLeReste(m: Monde, id: string): void {
  const avant = relire(m, id);
  const surplus = Math.max(0, avant.compte.cote - PLAISIR_DU_RESTE.cote) * PLAISIR_DU_RESTE.part;
  if (surplus > 0) { changer(m, { ...avant, compte: { ...avant.compte, cote: avant.compte.cote - surplus } }); inscrire(m, { besoins: surplus }); }
  const f = relire(m, id);
  const trop = f.bourse - reserveDe(f);
  if (trop < PLAISIR_DU_RESTE.des) return;
  let reste = Math.min(PLAISIR_DU_RESTE.max, Math.floor(trop * PLAISIR_DU_RESTE.part));
  const depense = reste;
  const l = siens(m).filter((x) => x.id !== id && ['tisserand', 'brasseur', 'boulanger', 'potier', 'boutiquier', 'barbier'].includes(x.metier));
  for (const x of l) {
    const n = Math.min(Math.ceil(depense / l.length), reste, Math.floor(disponible(m, relire(m, x.id))));
    if (n <= 0) continue;
    bouger(m, x.id, { bourse: n, grenier: -n, an: { gagne: n } });
    inscrire(m, { echange: n, besoins: n });
    reste -= n;
  }
  bouger(m, id, { bourse: -depense, an: { depense } });
  if (reste > 0) inscrire(m, { piecesParties: reste });
  let quoi = 'donné une fête, et des habits neufs à tous';
  const riche = relire(m, id);
  const pauvre = riche.bourse >= PLAISIR_DU_RESTE.riche ? siens(m).filter((x) => x.id !== id && x.bourse < PLAISIR_DU_RESTE.pauvre).sort((a, b) => a.bourse - b.bourse)[0] : undefined;
  if (pauvre) {
    const n = Math.min(PLAISIR_DU_RESTE.donMax, Math.floor(riche.bourse * PLAISIR_DU_RESTE.don));
    bouger(m, id, { bourse: -n, an: { depense: n } });
    bouger(m, pauvre.id, { bourse: n, an: { gagne: n } });
    inscrire(m, { echange: n });
    quoi = `donné une fête, et ${n} pièces aux ${pauvre.nom}`;
  }
  const g = relire(m, id);
  changer(m, { ...g, compte: { ...g.compte, achats: [...(g.compte.achats ?? []), { pas: m.sim.pas, quoi, prix: depense, fete: true }].slice(-6) } });
}
const garderChezSoi = (f: Famille): Pick<Famille, 'maison' | 'meubles' | 'exterieurs'> => ({ ...(f.maison && { maison: f.maison }), ...(f.meubles && { meubles: f.meubles }), ...(f.exterieurs && { exterieurs: f.exterieurs }) });
/** Une part vient de ce qu'elle avait mis de côté, de ses mains ; le reste se paie en pièces à un artisan du village, sinon à ceux du dehors. */
function payerLOuvrage(m: Monde, id: string, prix: number): void {
  const f = relire(m, id);
  const mains = Math.min(f.compte.cote, prix);
  const pieces = Math.min(f.bourse, Math.ceil(prix - mains - 1e-9));
  changer(m, { ...f, bourse: f.bourse - pieces, compte: { ...f.compte, cote: f.compte.cote - mains, an: { ...f.compte.an, maison: f.compte.an.maison + mains + pieces, depense: f.compte.an.depense + pieces } } });
  inscrire(m, { bati: mains });
  if (!pieces) return;
  const artisan = siens(m).find((x) => x.id !== id && COMMANDE.mains.includes(x.metier) && disponible(m, x) >= pieces);
  if (artisan) { bouger(m, artisan.id, { bourse: pieces, grenier: -pieces, an: { gagne: pieces }, compte: { commande: m.sim.pas } }); inscrire(m, { bati: pieces, echange: pieces }); }
  else inscrire(m, { piecesParties: pieces });
}

// ───────────── Commander ─────────────

/** Ce qui est prêt arrive sous ton toit ; rien tant que personne n'a rien commandé. */
export function tenirCommandes(m: Monde): void {
  const v = villageDe(m.sim.familles);
  if (!v.commandes?.length) return;
  const reste: Commande[] = [];
  for (const c of v.commandes) {
    const la = trouver(m, c.famille);
    // Partie avant d'avoir fini, elle livre ce qu'elle a promis en s'en allant.
    if (m.sim.pas < c.pret && la && vitIci(la)) { reste.push(c); continue; }
    const h = maisonPourRanger(m, c);
    if (!h || !m.sim.ranges) { reste.push({ ...c, attend: true }); continue; }
    m.sim.ranges = [...m.sim.ranges, { id: c.id, type: c.type, modele: c.modele, graine: c.graine, finition: finitionNeuve(c.type), qualite: 1, maisonId: h.id, depuis: m.sim.pas }];
    ecrireVillage(m, { livres: [...(villageDe(m.sim.familles).livres ?? []), { nom: c.nom, type: c.type, pas: m.sim.pas }].slice(-3) });
  }
  ecrireVillage(m, { commandes: reste });
}
/** Qui sait faire ce meuble au village, et ce qu'il en demande. */
function maitreDe(m: Monde, type: string): { f: Installee; prix: number; vaut: number } | null {
  const r = RECETTES_MEUBLES[type];
  // Un trophée se rapporte de la chasse : personne ne le fabrique.
  if (!r || !MEUBLES[type] || TROPHEES.has(type) || D_ATELIER.has(type)) return null;
  const vaut = Math.round(valeurMeuble({ type, finition: finitionNeuve(type) }));
  const l = siens(m).filter((f) => f.metier === r.metier || (f.metier === 'charpentier' && r.metier === 'menuisier')).map((f) => ({ f, vaut, prix: enPieces(vaut * partDuPrix(m, f, ARTISANS[f.metier]!.vend[0]!) * (1 + malusDe(m, regardDeFamille(m, f)))), refus: Number(refusDeTenue(m, regardDeFamille(m, f)) !== null) }));
  return l.sort((a, b) => a.refus - b.refus || a.prix - b.prix)[0] ?? null;
}
const joursPourLui = (m: Pick<Monde, 'sim'>, f: Installee, vaut: number): number => {
  const devant = (villageDe(m.sim.familles).commandes ?? []).filter((c) => c.famille === f.id).length;
  return COMMANDE.attente[Math.min(COMMANDE.attente.length, Math.max(1, m.sim.richesse?.rang ?? 1)) - 1]! + devant * 2 + Math.max(1, Math.ceil(vaut / COMMANDE.valeurParJour));
};
/** Ce qui arrivera sous ton toit, ce meuble compris, dans l'ordre où `tenirCommandes` le rangera : nuit après nuit, puis dans l'ordre des commandes. */
function fileDesLivraisons(m: Monde, type: string, x: { f: Installee; vaut: number }): readonly { type: string }[] {
  const prochaine = m.sim.pas + ((EVOLUER.nuit - m.heure + 24) % 24) * 60;
  const nuit = (pret: number): number => Math.max(0, Math.ceil((pret - prochaine) / MINUTES_JOUR - 1e-6));
  return [...(villageDe(m.sim.familles).commandes ?? []), { type, pret: m.sim.pas + joursPourLui(m, x.f, x.vaut) * MINUTES_JOUR }].sort((a, b) => nuit(a.pret) - nuit(b.pret));
}
function refusCommande(m: Monde, type: string): string | null {
  const x = maitreDe(m, type);
  if (!x) return 'Personne au village ne sait le faire.';
  const tenue = refusDeTenue(m, regardDeFamille(m, x.f));
  if (tenue) return tenue;
  if (!m.sim.ranges) return 'Tu ne peux pas encore ranger de meuble.';
  if ((villageDe(m.sim.familles).commandes ?? []).filter((c) => c.famille === x.f.id).length >= COMMANDE.max) return `Les ${x.f.nom} ont déjà trop d’ouvrage : attends qu’ils aient fini.`;
  if (disponible(m, x.f) < x.vaut) return `C’est un trop gros ouvrage pour les ${x.f.nom} en ce moment.`;
  const place = refusDeLivrer(m, { type }, fileDesLivraisons(m, type, x));
  if (place) return place;
  if (m.sim.pieces < x.prix) return `Il te manque ${nombre(Math.ceil(x.prix - m.sim.pieces))} pièces.`;
  return null;
}
/** « Commander » : on paie tout de suite ; il arrive sous ton toit quand il est fini. */
export const commanderMeuble = (recu: EtatJeu, type: string): ResultatTache =>
  commander(recu, (m) => {
    const raison = refusCommande(m, type);
    if (raison) return { raison };
    const { f, prix, vaut } = maitreDe(m, type)!;
    const jours = joursPourLui(m, f, vaut);
    m.sim.pieces -= prix;
    deplaire(m, regardDeFamille(m, f));
    const id = nouvelId(m, 'commande');
    bouger(m, f.id, { bourse: prix, grenier: -vaut, an: { gagne: prix }, compte: { commande: m.sim.pas } });
    inscrire(m, { vendu: vaut, piecesRecues: prix });
    ecrireVillage(m, { commandes: [...(villageDe(m.sim.familles).commandes ?? []), { id, type, modele: f.numero % MEUBLES[type]!.modeles.length, graine: 1 + (m.sim.pas % 900), famille: f.id, nom: f.nom, prix, pret: m.sim.pas + jours * MINUTES_JOUR }] });
    return { avis: `Les ${f.nom} s’en chargent : ce sera prêt dans ${jours} jour${jours > 1 ? 's' : ''}.` };
  });

// ───────────── Acheter chez elles, vendre chez soi ─────────────

const chezLe = (m: Monde, f: Installee, r: IdRessource): { quantite: number; part: number } => ({ quantite: Math.floor(disponible(m, f) / coutRessource(r) + 1e-6), part: partDuPrix(m, f, r) * (1 + malusDe(m, regardDeFamille(m, f))) });
/** « Chez le boutiquier » : ce que personne ne fait au village, dans les offres et les commandes. */
export const BOUTIQUE = 'boutique';
/** Le sien fait venir les choses au prix coûtant. */
const partBoutique = (b: Famille | 'toi'): number => METIERS_VILLAGE.boutiquier.prix - (b === 'toi' ? (METIERS_VILLAGE.boutiquier.prix - 1) * METIERS_VILLAGE.boutiquier.marge : 0);
/** Le sien ne regarde pas ton habit. */
const regardBoutique = (m: Monde, b: Famille | 'toi'): Regard | null => { if (b === 'toi') return null; const { plusieurs: _plusieurs, ...r } = regardDeFamille(m, b); return { ...r, nom: 'Le boutiquier' }; };
const faitIci = (m: Pick<Monde, 'sim'>, r: IdRessource): boolean => siens(m).some((f) => ARTISANS[f.metier]?.vend.includes(r) && disponible(m, f) >= coutRessource(r));
function acheterALaBoutique(m: Monde, r: IdRessource, n: number): { raison: string } | { avis: string } {
  const b = metierAuVillage(m, 'boutiquier');
  if (!b || !seVendIci(m, r) || faitIci(m, r)) return { raison: 'Le boutiquier n’en a pas.' };
  if (!Number.isInteger(n) || n < 1 || n > METIERS_VILLAGE.boutiquier.stock) return { raison: `Il n’en a que ${METIERS_VILLAGE.boutiquier.stock} à la fois.` };
  const regard = regardBoutique(m, b);
  const tenue = seVendAToi(r) ? null : refusDeTenue(m, regard);
  if (tenue) return { raison: tenue };
  const pieces = enPieces(n * coutRessource(r) * partBoutique(b) * (1 + malusDe(m, regard)));
  if (m.sim.pieces < pieces) return { raison: `Il te manque ${nombre(Math.ceil(pieces - m.sim.pieces))} pièces.` };
  m.sim.pieces -= pieces;
  deplaire(m, regard);
  const marge = b === 'toi' ? 0 : Math.min(pieces, Math.round(n * coutRessource(r) * (METIERS_VILLAGE.boutiquier.prix - 1) * METIERS_VILLAGE.boutiquier.marge));
  if (marge && b !== 'toi') { bouger(m, b.id, { bourse: marge, an: { gagne: marge }, compte: { commande: m.sim.pas } }); inscrire(m, { piecesRecues: marge }); }
  inscrire(m, { piecesParties: pieces - marge });
  const joueur = m.sim.personnes.find((p) => p.id === ID_JOUEUR)!;
  const ou = siens(m).find((f) => f.chemins?.['chezToi']?.length)?.chemins!['chezToi']!.at(-1) ?? joueur;
  noter(m, 'achete', r, n);
  poserASol(m, r, n, ou.x, ou.y);
  return { avis: `Le boutiquier pose devant chez toi ${enClair(r, n)}.` };
}
/** « Acheter » à une famille : on paie, et l'un des siens l'apporte devant chez toi. */
export const acheterAuVillage = (recu: EtatJeu, id: string, r: IdRessource, n: number): ResultatTache =>
  commander(recu, (m) => {
    if (id === BOUTIQUE) return acheterALaBoutique(m, r, n);
    const f = trouver(m, id);
    if (!f || !vitIci(f) || !ARTISANS[f.metier]?.vend.includes(r)) return { raison: 'Ils ne vendent pas cela.' };
    if (!Number.isInteger(n) || n < 1) return { raison: 'Choisis combien tu en veux.' };
    const regard = regardDeFamille(m, f);
    const tenue = seVendAToi(r) ? null : refusDeTenue(m, regard);
    if (tenue) return { raison: tenue };
    const x = chezLe(m, f, r);
    if (n > x.quantite) return { raison: x.quantite ? `Ils n’en ont que ${x.quantite} à vendre.` : 'Ils n’en ont plus à vendre.' };
    const pieces = enPieces(n * coutRessource(r) * x.part);
    if (m.sim.pieces < pieces) return { raison: `Il te manque ${nombre(Math.ceil(pieces - m.sim.pieces))} pièces.` };
    m.sim.pieces -= pieces;
    deplaire(m, regard);
    bouger(m, id, { bourse: pieces, grenier: -n * coutRessource(r), an: { gagne: pieces }, compte: { commande: m.sim.pas } });
    inscrire(m, { vendu: n * coutRessource(r), piecesRecues: pieces });
    const ou = f.chemins?.['chezToi']?.at(-1) ?? m.sim.personnes.find((p) => p.id === ID_JOUEUR) ?? f.sortie;
    noter(m, 'achete', r, n);
    poserASol(m, r, n, ou.x, ou.y);
    return { avis: `Les ${f.nom} posent devant chez toi ${enClair(r, n)}.` };
  });
/** « Vendre au village » : ce que le joueur met à la disposition des familles, à son prix (en part de la valeur), et ce qu'il garde pour lui. Null : il n'en vend plus. */
export const reglerEtal = (recu: EtatJeu, r: IdRessource, choix: { prix: number; garde: number } | null): ResultatTache =>
  commander(recu, (m) => {
    if (!m.sim.familles) return { raison: 'Les familles ne viennent pas encore ici.' };
    if (!seVendIci(m, r)) return { raison: 'Les familles n’achètent pas cela.' };
    const { [r]: avant, ...autres } = villageDe(m.sim.familles).etal ?? {};
    if (!choix) { ecrireVillage(m, { etal: autres }); return { avis: 'Tu n’en vends plus aux familles.' }; }
    if (!Number.isFinite(choix.prix) || !Number.isFinite(choix.garde)) return { raison: 'Ce prix ne se lit pas.' };
    ecrireVillage(m, { etal: { ...autres, [r]: { ...avant, prix: entre(choix.prix, PRIX_VILLAGE.min, PRIX_VILLAGE.max), garde: Math.max(0, Math.floor(choix.garde)) } } });
    return undefined;
  });

// ───────────── Les bras d'un ouvrier ─────────────

/** Le chef de famille demande toujours avant d'engager un ouvrier du joueur (décision du créateur). */
function demanderDesBras(m: Monde): void {
  const v = villageDe(m.sim.familles);
  if (v.bras) return;
  if (v.brasDit !== undefined && m.sim.pas - v.brasDit < BRAS.ecart * MINUTES_JOUR) return;
  const { saison: s } = saisonLe(m.jour);
  if (s === 'hiver') return;
  const ouvriers = m.sim.personnes.filter((p) => p.statut === 'solde' && !p.parente && p.autonome && !p.ordres.length && p.sante > 0.7 && !p.passage);
  if (!ouvriers.length) return;
  const prixDe = (p: Personne): number => Math.ceil((p.contrat?.salaire || METIERS.paysan.salaire) * BRAS.jours * BRAS.prix);
  // Celle qui a trop d'ouvrage : un artisan plein, ou un paysan à la moisson.
  const f = siens(m).find((x) => !x.compte.part && x.compte.faim === 0 && x.bourse >= BRAS.bourse && ((ARTISANS[x.metier]?.sert && (x.compte.clients ?? 0) >= 0.6) || (x.metier === 'paysan' && (s === 'ete' || s === 'automne'))));
  const p = f && ([...ouvriers].sort((a, b) => Number(b.metiers[f.metier] !== undefined) - Number(a.metiers[f.metier] !== undefined) || prixDe(a) - prixDe(b)).find((x) => prixDe(x) + GARDE_PIECES <= f.bourse));
  if (!f || !p) return;
  ecrireVillage(m, { bras: { famille: f.id, personne: p.id, prix: prixDe(p), depuis: m.sim.pas, etape: 'demande' }, brasDit: m.sim.pas });
}
const finirBras = (m: Monde): void => { const { bras: _bras, ...v } = villageDe(m.sim.familles); ecrire(m, { village: v }); };
const rendreLeSien = (m: Monde, id: string): void => { const p = m.sim.personnes.find((x) => x.id === id); if (p?.statut === 'solde') remplacer(m.sim.personnes, { ...p, autonome: true }); };
function tenirBras(m: Monde): void {
  const b = villageDe(m.sim.familles).bras;
  if (!b) return;
  const f = trouver(m, b.famille);
  const p = m.sim.personnes.find((x) => x.id === b.personne && x.statut === 'solde');
  const jours = (m.sim.pas - b.depuis) / MINUTES_JOUR;
  if (b.etape === 'demande') { if (!f || !vitIci(f) || !p || jours >= BRAS.attente) finirBras(m); return; }
  if (!f || !vitIci(f) || !p || jours >= BRAS.jours || p.autonome) { rendreLeSien(m, b.personne); return finirBras(m); }
  // Chaque soir, ce que ces bras ont ajouté à leur ouvrage.
  if (Math.floor(m.heure) === COMPTE_FAMILLE.soir) {
    const n = (p.contrat?.salaire || METIERS.paysan.salaire) * BRAS.rapporte;
    const g = relire(m, f.id);
    changer(m, { ...g, compte: { ...g.compte, grenier: g.compte.grenier + n, gagne: g.compte.gagne + n, an: { ...g.compte.an, produit: g.compte.an.produit + n } } });
    inscrire(m, { produit: n });
  }
  // Il y retourne chaque matin, sans qu'on le lui redise.
  // Un orage l'a fait rentrer : il y retourne aussi, une fois passé.
  const orage = heuresDAbri(m);
  const apres = !!orage && Math.floor(m.heure) === Math.ceil(orage[1]) && m.heure < 18 && !p.ordres.length;
  if (Math.floor(m.heure) === 7 || apres) allerChezEux(m, p, f);
}
function allerChezEux(m: Monde, p: Personne, f: Famille): void {
  const ou = f.chemins?.['entree']?.[0];
  if (ou) remplacer(m.sim.personnes, { ...p, autonome: false, ordres: [{ id: nouvelId(m, 'ordre'), donnePar: ID_JOUEUR, transmis: true, genre: 'aller', lieu: { x: ou.x, y: ou.y } }] });
}
/** Répondre à la famille : oui, et l'ouvrier va travailler chez elle quelques jours ; elle te paie d'avance. */
export const repondreBras = (recu: EtatJeu, oui: boolean): ResultatTache =>
  commander(recu, (m) => {
    const b = villageDe(m.sim.familles).bras;
    const f = b && trouver(m, b.famille);
    const p = b && m.sim.personnes.find((x) => x.id === b.personne);
    if (b?.etape !== 'demande' || !f || !vitIci(f) || !p) return { raison: 'Ils ne demandent plus rien.' };
    if (!oui) { finirBras(m); return { avis: `Les ${f.nom} feront sans lui.` }; }
    if (f.bourse < b.prix) { finirBras(m); return { raison: `Les ${f.nom} n’ont plus de quoi le payer.` }; }
    m.sim.pieces += b.prix;
    bouger(m, f.id, { bourse: -b.prix, an: { depense: b.prix } });
    inscrire(m, { piecesVersees: b.prix });
    ecrireVillage(m, { bras: { ...b, etape: 'la', depuis: m.sim.pas } });
    allerChezEux(m, p, relire(m, f.id));
    return { avis: `${p.nom} va travailler ${BRAS.jours} jours chez les ${f.nom}. Ils te donnent ${b.prix} pièces.` };
  });
/** Le rappeler avant la fin : les pièces reçues restent, la famille est déçue. */
export const rappelerBras = (recu: EtatJeu): ResultatTache =>
  commander(recu, (m) => {
    const b = villageDe(m.sim.familles).bras;
    if (b?.etape !== 'la') return { raison: 'Personne ne travaille chez eux.' };
    rendreLeSien(m, b.personne);
    finirBras(m);
    return { avis: 'Il revient travailler pour toi.' };
  });

/** De jour, qui a de quoi vendre sort une planche devant sa porte ; pas les jours de repos. Avec un joli mot : ce qu'il y a dessus. */
export const planchesDeVente = parEtat((etat: EtatJeu): readonly { id: string; x: number; y: number; angle: number; quoi: IdRessource; graine: number }[] => {
  const l = etat.simulation?.familles?.familles;
  const h = etat.horloge.heure;
  if (!l?.length || h < PLANCHE.de || h >= PLANCHE.a) return [];
  const m = { sim: etat.simulation! };
  const jour = Math.floor(etat.horloge.jour ?? 0);
  return l.flatMap((f) => {
    const r = ARTISANS[f.metier]?.vend[0] ?? (f.metier === 'boutiquier' ? ('biere' as const) : undefined);
    if (!r || !vitIci(f) || (jour + f.numero) % REPOS_TOUS_LES === 0 || (f.metier !== 'boutiquier' && disponible(m, f) < coutRessource(r))) return [];
    const ou = placeDeLaPlanche(etat, f);
    return ou ? [{ id: f.id, ...ou, quoi: r, graine: f.numero }] : [];
  });
});

// ───────────── Un ouvrier fonde une famille ─────────────

/** Après deux ans chez le joueur, un ouvrier peut demander une terre (question 7 de la conception). Seulement là où des familles vivent déjà, et s'il reste de la place. */
function demanderUneTerre(m: Monde): void {
  if (!siens(m).length || saisonLe(m.jour).saison === 'hiver') return;
  const refus = m.sim.familles!.refusFondateurs ?? {};
  const p = m.sim.personnes.find((x) => x.statut === 'solde' && x.contrat && !x.passage && x.autonome && m.sim.pas - x.contrat.depuis >= FONDER.jours * MINUTES_JOUR && (refus[x.id] === undefined || m.sim.pas - refus[x.id]! >= FONDER.apresRefus * MINUTES_JOUR));
  if (p) fonderUneFamille(m, p);
}

// ───────────── Ce que l'écran en montre ─────────────

export interface OffreVillage { famille: string; nom: string; metier: string; ressource: IdRessource; prix: number; /** En part de la valeur du catalogue. */ part: number; /** « bon marché », « cher ». */ dit: string; quantite: number; ou: { x: number; y: number } }
export interface LigneEtal { ressource: IdRessource; enReserve: number; prix: number; part: number; garde: number; actif: boolean; /** Le prix du voisin le moins cher ; absent : personne d'autre n'en vend. */ voisin?: number; vendu: number; recu: number; /** Ce que les familles en voudraient en un an, en unités. */ parAn: number }
export interface OffreMeuble { type: string; nom: string; prix: number; jours: number; famille: string; raison?: string }
export interface VueVillageMarche {
  offres: readonly OffreVillage[];
  etal: readonly LigneEtal[];
  meubles: readonly OffreMeuble[];
  commandes: readonly { id: string; nom: string; meuble: string; jours: number; attend: boolean }[];
  /** Pièces dans les bourses du village. */
  pieces: number;
  phrase: string;
  /** Une famille voudrait emprunter au joueur. */
  emprunt?: { famille: string; nom: string; somme: number };
  /** Celles qui doivent quelque chose, au joueur ou au marchand. */
  dettes: readonly { famille: string; nom: string; a: 'toi' | 'marchand'; du: number; prete: number }[];
  bras?: { famille: string; nom: string; personne: string; prix: number; jours: number; etape: 'demande' | 'la' };
}
const direPrix = (part: number): string => (part <= 0.85 ? 'bon marché' : part < 1.15 ? 'prix ordinaire' : part < 1.3 ? 'un peu cher' : 'cher');
export const lireAuVillage = parEtat((recu: EtatJeu): VueVillageMarche | null => {
  const m = recu.simulation?.familles ? lire(recu) : null;
  if (!m) return null;
  const l = siens(m);
  const v = villageDe(m.sim.familles);
  const offres = l.flatMap((f) => (ARTISANS[f.metier]?.vend ?? []).map((r): OffreVillage => {
    const x = chezLe(m, f, r);
    const fiche = METIERS[f.metier];
    return { famille: f.id, nom: f.nom, metier: fiche.nom, ressource: r, prix: coutRessource(r) * x.part, part: x.part, dit: direPrix(x.part), quantite: x.quantite, ou: f.chemins?.['entree']?.[0] ?? f.sortie };
  })).sort((a, b) => RESSOURCES[a.ressource].nom.localeCompare(RESSOURCES[b.ressource].nom, 'fr') || a.prix - b.prix);
  const b0 = metierAuVillage(m, 'boutiquier');
  if (b0) for (const r of choses(m)) if (!faitIci(m, r)) { const part = partBoutique(b0) * (1 + malusDe(m, regardBoutique(m, b0))); offres.push({ famille: BOUTIQUE, nom: b0 === 'toi' ? 'ton boutiquier' : `les ${b0.nom}`, metier: 'boutiquier', ressource: r, prix: coutRessource(r) * part, part, dit: 'venu du dehors', quantite: METIERS_VILLAGE.boutiquier.stock, ou: (b0 !== 'toi' && b0.chemins?.['entree']?.[0]) || l[0]?.sortie || { x: 0, y: 0 } }); }
  const etal = choses(m).map((r): LigneEtal => {
    const e = v.etal?.[r];
    const voisins = offres.filter((o) => o.ressource === r && o.quantite > 0);
    const part = e?.prix ?? 1;
    return { ressource: r, enReserve: Math.floor(enReserve(m, r) + 1e-6), part, prix: coutRessource(r) * part, garde: e?.garde ?? 0, actif: !!e, ...(voisins.length && { voisin: Math.min(...voisins.map((o) => o.prix)) }), vendu: e?.vendu ?? 0, recu: e?.recu ?? 0, parAn: Math.round(l.filter((f) => !ARTISANS[f.metier]?.vend.includes(r)).reduce((s, f) => s + (COURSES[r] ?? vinVoulu(m, f)) * tousDe(f, m.sim.pas), 0) / coutRessource(r)) };
  }).filter((x) => x.enReserve > 0 || x.actif);
  const mains = l.some((f) => COMMANDE.mains.includes(f.metier));
  const meubles = !mains ? [] : Object.values(MEUBLES).filter((x) => x.categorie !== 'cuisson' && !Object.hasOwn(TAPIS, x.id) && x.id !== 'chat' && x.id !== 'chien' && estOffert(recu, `meuble/${x.id}`).permis).flatMap((x): OffreMeuble[] => {
    const o = maitreDe(m, x.id);
    if (!o || o.vaut < COMMANDE.min) return [];
    const raison = refusCommande(m, x.id);
    return [{ type: x.id, nom: x.nom, prix: o.prix, jours: joursPourLui(m, o.f, o.vaut), famille: o.f.nom, ...(raison && { raison }) }];
  }).sort((a, b) => a.prix - b.prix);
  const b = v.bras;
  const brasDe = b && trouver(m, b.famille);
  const qui = b && m.sim.personnes.find((p) => p.id === b.personne);
  const pieces = l.reduce((s, f) => s + f.bourse, 0);
  return {
    offres, etal, meubles, commandes: (v.commandes ?? []).map((c) => ({ id: c.id, nom: c.nom, meuble: MEUBLES[c.type]?.nom ?? 'Meuble', jours: Math.max(0, Math.ceil((c.pret - m.sim.pas) / MINUTES_JOUR)), attend: !!c.attend })), pieces: Math.round(pieces),
    phrase: !l.length ? 'Quand des familles vivront ici, tu verras qui vend quoi, et à quel prix.' : pieces / l.length < PIECES_RARES ? 'Il manque de pièces au village : on y échange sans argent. Achète-leur quelque chose, et l’argent circulera.' : '',
    dettes: l.flatMap((f) => (f.compte.dette ? [{ famille: f.id, nom: f.nom, a: f.compte.dette.a, du: Math.ceil(detteDe(f.compte.dette, m.sim.pas) - 1e-9), prete: f.compte.dette.prete }] : [])),
    ...((x) => (x && trouver(m, x.famille) ? { emprunt: { famille: x.famille, nom: trouver(m, x.famille)!.nom, somme: x.somme } } : {}))(v.emprunt),
    ...(b && brasDe && qui && { bras: { famille: b.famille, nom: brasDe.nom, personne: qui.nom, prix: b.prix, jours: b.etape === 'la' ? Math.max(1, Math.ceil(BRAS.jours - (m.sim.pas - b.depuis) / MINUTES_JOUR)) : BRAS.jours, etape: b.etape } }),
  };
});
/** Ce que la fiche d'une famille en dit. */
export interface VueArgent {
  /** « 9 clients sur 10 », en part ; absent : ce métier n'attend pas de clients. */
  clients?: number;
  /** Ce qu'il en dit : « Il a des clients », « Peu de clients : il cultive et se loue à la journée ». */
  metier: string;
  gagne: number;
  depense: number;
  /** Ce que vaut la maison, et son degré sur trente. */
  maison?: { valeur: number; degre: number };
  achats: readonly { jours: number; quoi: string; prix: number }[];
  /** Jours avant qu'ils n'améliorent encore leur maison. */
  prochaine?: number;
  budget: number;
  /** Ce qu'elle doit. */
  dette?: { a: 'toi' | 'marchand'; du: number };
}
export function lireArgent(m: Monde, f: Installee): VueArgent {
  const c = f.compte;
  const sert = ARTISANS[f.metier]?.sert;
  const clients = c.clients ?? occupation(m, f);
  const an = c.avant ?? c.an;
  const age = Math.floor(m.sim.pas / MINUTES_JOUR) - Math.floor(c.depuis / MINUTES_JOUR);
  const valeur = Math.round(valeurMaison(m.etat, f));
  return {
    ...(sert && { clients }), metier: !sert ? 'Ils ont toujours de l’ouvrage.' : clients < CLIENTS.peu ? 'Presque pas de clients : ils cultivent et se louent à la journée.' : clients < 0.6 ? 'Quelques clients ; le reste du temps, ils cultivent.' : 'Ils ont des clients tous les jours.',
    gagne: Math.round(an.gagne), depense: Math.round(an.depense), ...(f.maison && { maison: { valeur, degre: degreDe(valeur) }, prochaine: JOURS_ANNEE - (((age % JOURS_ANNEE) + JOURS_ANNEE) % JOURS_ANNEE) }),
    achats: [...(c.achats ?? [])].reverse().map((x) => ({ jours: Math.floor((m.sim.pas - x.pas) / MINUTES_JOUR), quoi: x.quoi, prix: x.prix })), budget: budgetDe(f), ...(c.dette && { dette: { a: c.dette.a, du: Math.ceil(detteDe(c.dette, m.sim.pas) - 1e-9) } }),
  };
}
export function alertesMarche(m: Monde): Alerte[] {
  const v = villageDe(m.sim.familles);
  const l = siens(m);
  const res: Alerte[] = [];
  const ouDe = (f: Famille): { x: number; y: number } => f.chemins?.['entree']?.[0] ?? f.sortie;
  const b = v.bras;
  const [f, p] = [b && l.find((x) => x.id === b.famille), b && m.sim.personnes.find((x) => x.id === b.personne)];
  if (b?.etape === 'demande' && f && p) res.push({ id: `famille_bras:${f.id}`, niveau: 'info', phrase: `Les ${f.nom} ont trop d’ouvrage. « Nous prêterais-tu ${p.nom} ${BRAS.jours} jours ? Nous te donnerions ${b.prix} pièces. »`, ou: ouDe(f), familleId: f.id });
  const pret = v.emprunt && l.find((x) => x.id === v.emprunt!.famille);
  if (pret) res.push({ id: `famille_emprunt:${pret.id}`, niveau: 'attention', phrase: `Les ${pret.nom} n’ont presque plus rien. « Nous prêterais-tu ${v.emprunt!.somme} pièces ? »`, ou: ouDe(pret), familleId: pret.id });
  for (const x of l) for (const a of x.compte.achats ?? []) if (m.sim.pas - a.pas < 0.75 * MINUTES_JOUR && a.prix > 0) res.push({ id: `famille_maison:${x.id}`, niveau: 'info', phrase: a.fete ? `Les ${x.nom} ont ${a.quoi}.` : `Les ${x.nom} ont ${a.quoi} : leur maison s’améliore.`, ou: ouDe(x), familleId: x.id });
  for (const c of v.livres ?? []) if (m.sim.pas - c.pas < MINUTES_JOUR) res.push({ id: `commande:${c.pas}`, niveau: 'info', phrase: `${MEUBLES[c.type]?.nom ?? 'Ton meuble'} : les ${c.nom} l’ont livré. Il est rangé sous ton toit.` });
  if ((v.commandes ?? []).some((c) => c.attend)) res.push({ id: 'commande_attend', niveau: 'attention', phrase: 'Un meuble commandé est prêt, mais il n’y a plus de place sous ton toit : ressors ou vends un meuble.' });
  return res;
}
export type { MeublePose };
