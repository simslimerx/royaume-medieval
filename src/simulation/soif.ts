import { eauBue, vinFauteDEau } from './vin';
import { COTE_DEPART } from '../carte/contrat';
import type { EtatJeu } from '../jeu/contrat';
import { carteDe, contoursMonde, estAMoi, poserExterieur, poserMeuble, poseMonde, solPeintEn, supprimerExterieur } from '../modele';
import { centreDeGravite, distancePolygone } from '../modele/geometrie';
import { sauvagesPres } from '../modele/monde';
import type { Vec } from '../rendu/contrat';
import { quantiteEnClair } from '../economie';
import type { Alerte } from './alertes';
import { estCouverte, estFait, meubleDe } from './bati';
import { LIBRE_CARAVANE } from './caravane';
import { champDans } from './champs';
import type { But } from './chemin';
import { manqueEnTout, manquePour, materiauxAttendus } from './chantiers';
import type { Activite, Besoins, Chantier, Contenu, Ordre, Personne, Priorite } from './contrat';
import { ajouterTache, preparer } from './designation';
import { ALLURE, CUISINE, GENE, SANTE, SIGNES } from './donnees/besoins';
import { ABRIS } from './donnees/chantiers';
import { boisAVenir } from './entames';
import { BALUCHON, ID_JOUEUR } from './donnees/depart';
import { CRUCHES, EQUIPEMENT_PUITS, GORGEES, OUTRE, POINTS_DEAU, PUITS, RESERVE, SOIF, VERRE } from './donnees/soif';
import { TRAVAUX } from './donnees/travaux';
import { estFemme } from './embauche';
import { EAU } from './donnees/eau';
import { type PointDEau, pointDEau, puitsBatis } from './eau';
import { trouverOu } from './lieux';
import { gorgeesDOutre } from './metiers';
import { DT, MINUTES_JOUR, type Monde, changer, entrees, grille, heureDeRepos, memoire, noter, nouvelId, quantite, rangDe, remplacer, selonSaison, vue } from './monde';
import { entend } from './ordres';
import { ouPrendre, prelever, recetteTenue } from './peche';
import { logementDe } from './roche';
import type { EtatSoif } from './soif-etat';
import { abordStock, poserASol, prendre, stockDe, horsDesFeux } from './stocks';
import { attendsLaFin, pasEntendu, type ResultatTache, commander } from './taches';
import { eauLaPlusProche, terreDe } from './terre';
import { type Travail, estInaccessible } from './travaux';

/**
 * La soif, la cruche et l'outre. On boit à peu près une fois par jour : à table si l'eau est à côté, en passant près d'une eau, à son outre, à
 * la cruche, au tonnelet de la caravane, au puits ou à la rive ; et, faute d'eau, à un tonneau de bière ou de vin. Toute eau est bonne.
 *
 * Le reste du jeu n'appelle ce fichier que si `simulation.soif` est là. État et relecture : `soif-etat.ts` ; la jauge : `Besoins.soif` ; les
 * réglages : `donnees/soif.ts`, et `GENE`, `SIGNES` (`donnees/besoins.ts`). L'eau se compte en gorgées : elle n'est pas une ressource.
 * Travaux, « d:soif/… » : `cruche/<meuble>`, aller la remplir ; `outre/<personne>`, en coudre une. Ordres seulement, jamais des travaux :
 * `boire/<personne>` et `plein/<personne>` (remplir son outre). Ce que l'écran voit : `facades/soif.ts`.
 */

const CLE = 'd:soif/';
/** Le tonnelet de la caravane se compte avec les cruches, sous ce nom, et se remplit comme elles : un débutant ne fait pas la route chaque jour. */
const TONNELET = 'caravane';
const PETIT = 1e-6;
const etat = (m: Monde): EtatSoif => m.sim.soif!;
const ecrire = (m: Monde, e: Partial<EtatSoif>): void => void (m.sim.soif = { ...etat(m), ...e });
const soifDe = (p: Pick<Personne, 'besoins'>): number => p.besoins.soif ?? 0;
const siens = (m: Monde): Personne[] => m.sim.personnes.filter((p) => p.statut !== 'libre');
const loinDe = (a: Vec, b: Vec): number => Math.hypot(a.x - b.x, a.y - b.y);
const jours = (n: number): string => `${n} jour${n > 1 ? 's' : ''}`;
const enRepit = (m: Monde): boolean => (etat(m).repit ?? 0) > m.sim.pas;
/** Encore loin de la fin du répit : personne ne s'occupe du puits. */
const rienNePresse = (m: Monde): boolean => (etat(m).repit ?? 0) - SOIF.avance * MINUTES_JOUR > m.sim.pas;

/**
 * RÉGLAGE. L'état lui-même si c'est déjà fait. Un pays neuf a un tonnelet d'eau dans sa caravane, plus gros s'il n'y a pas d'eau à portée ;
 * et de quoi creuser un puits de fortune ; un pays déjà commencé a dix jours tranquilles. Personne n'a soif d'emblée.
 */
export const activerSoif = (recu: EtatJeu): ResultatTache =>
  recu.simulation?.soif ? { ok: true, etat: recu } : commander(recu, (m) => {
    if (m.sim.seulement) return { raison: 'Personne n’a encore de besoins ici : on boira plus tard.' };
    const neuf = m.sim.pas === 0;
    const c = m.sim.caravane;
    const tonnelet = neuf && c ? (eauLaPlusProche(vue(m), c, POINTS_DEAU.portee) ? GORGEES.caravane : GORGEES.caravaneSansEau) : 0;
    m.sim.soif = { depuis: m.sim.pas, ...(!neuf && { repit: m.sim.pas + SOIF.repit * MINUTES_JOUR }), cruches: tonnelet ? { [TONNELET]: tonnelet } : {}, outres: {} };
    if (neuf && c) dechargerLEquipement(m, c);
    return undefined;
  });
/** Les pierres et les bûches du puits, avec celles du baluchon. */
function dechargerLEquipement(m: Monde, c: Vec): void {
  for (const [r, q] of entrees(EQUIPEMENT_PUITS.materiaux)) {
    const s = m.sim.stocks.find((x) => x.baluchon);
    noter(m, 'depart', r, q);
    if (s) remplacer(m.sim.stocks, { ...s, contenu: changer(s.contenu, r, q) });
    else poserASol(m, r, q, c.x + LIBRE_CARAVANE.x, c.y + LIBRE_CARAVANE.y);
  }
}
const enReserve = (m: Monde, r: 'pierre' | 'bois'): number => horsDesFeux(m, r);
/** Ce qu'on a sans toucher aux pierres du foyer ni aux bûches de l'hiver, comptées comme au départ. */
const libre = (m: Monde, r: 'pierre' | 'bois'): number => Math.max(0, enReserve(m, r) - quantite(BALUCHON, r));
const deQuoiCreuser = (m: Monde): boolean => (['pierre', 'bois'] as const).every((r) => libre(m, r) >= quantite(EQUIPEMENT_PUITS.materiaux, r) - PETIT);
/** La corde et le seau attendent dans la caravane, tant qu'aucun puits n'est bâti. */
const equipementLa = (m: Monde): boolean => etat(m).depuis === 0 && m.sim.caravane !== undefined && !puitsBatis(m.etat).length;

// ───────────── Les réserves ─────────────

interface Cruche { id: string; but: But; gorgees: number; plein: number }
const posees = memoire<readonly { id: string; but: But }[]>();
/** Où sont les cruches bâties. Gardé tant qu'aucun meuble n'est posé, déplacé, retiré ni fini. */
const cruchesPosees = (m: Monde): readonly { id: string; but: But }[] => posees([m.etat.meubles, m.etat.maisons, m.etat.simulation?.faits], () => m.etat.meubles.filter((f) => CRUCHES.includes(f.type) && estFait(m.etat, f.id)).map((f) => {
  const { x, y } = poseMonde(m.etat, f);
  return { id: f.id, but: { x, y, portee: 1.4 } };
}));
/** Les cruches bâties. */
const cruches = (m: Monde): Cruche[] => cruchesPosees(m).map(({ id, but }) => ({ id, but, gorgees: etat(m).cruches[id] ?? 0, plein: GORGEES.cruche }));
function tonnelet(m: Monde): Cruche | null {
  const c = m.sim.caravane;
  const gorgees = etat(m).cruches[TONNELET];
  return c && gorgees !== undefined ? { id: TONNELET, but: { x: c.x + LIBRE_CARAVANE.x, y: c.y + LIBRE_CARAVANE.y, portee: 1.4 }, gorgees, plein: GORGEES.caravane } : null;
}
const reservesGardees = memoire<readonly Cruche[]>();
/** Gardées tant que personne n'a bu ni versé, et que rien n'est posé ni retiré. */
const reserves = (m: Monde): readonly Cruche[] => reservesGardees([cruchesPosees(m), etat(m).cruches, m.sim.caravane], () => { const t = tonnelet(m); return t ? [...cruches(m), t] : cruches(m); });
const parNom = memoire<ReadonlyMap<string, Cruche>>();
const reserveNommee = (m: Monde, id: string): Cruche | undefined => { const l = reserves(m); return parNom([l], () => new Map(l.map((c) => [c.id, c]))).get(id); };
/** Prend une gorgée à cette cruche ; faux s'il n'y en a plus. */
function puiserA(m: Monde, id: string): boolean {
  const reste = etat(m).cruches[id] ?? 0;
  if (reste < 1 - PETIT) return false;
  ecrire(m, { cruches: { ...etat(m).cruches, [id]: Math.max(0, reste - 1) } });
  return true;
}
/** Vide ou pleine : l'outre de cette personne, si elle en a une. */
const outreDe = (m: Monde, id: string): number | undefined => (Object.hasOwn(etat(m).outres, id) ? etat(m).outres[id] : undefined);
function remplirOutreDe(m: Monde, id: string): void {
  const reste = outreDe(m, id);
  if (reste !== undefined && reste < gorgeesDOutre(m, GORGEES.outre)) ecrire(m, { outres: { ...etat(m).outres, [id]: gorgeesDOutre(m, GORGEES.outre) } });
}
const garder = (r: Readonly<Record<string, number>>, la: (id: string) => boolean): Readonly<Record<string, number>> =>
  Object.keys(r).every(la) ? r : Object.fromEntries(Object.entries(r).filter(([id]) => la(id)));
/** Le monde a changé (`accorder`, `temps.ts`) : une cruche enlevée perd son eau ; qui est parti emporte son outre. */
export function accorderSoif(m: Monde): void {
  const e = etat(m);
  // Rangée ou en main d'un joueur qui la déplace, une cruche posée ailleurs garde son nom, donc son eau.
  const la = garder(e.cruches, (id) => (id === TONNELET ? m.sim.caravane !== undefined : meubleDe(m.etat, id) !== undefined || !!m.sim.ranges?.some((r) => r.id === id)));
  const siennes = garder(e.outres, (id) => rangDe(m.sim.personnes, id) >= 0);
  const orphelin = e.ouvrage && !m.sim.personnes.some((p) => p.id === e.ouvrage!.pour);
  if (la === e.cruches && siennes === e.outres && !orphelin) return;
  const { ouvrage, ...reste } = e;
  m.sim.soif = { ...reste, cruches: la, outres: siennes, ...(ouvrage && !orphelin && { ouvrage }) };
}

// ───────────── La jauge ─────────────

/** À chaque minute, pour chacun (`subir`, `gens.ts`) : sa soif, 0..1. En passant tout près d'une eau, on boit sans s'arrêter. */
export function monterLaSoif(m: Monde, p: Personne): number {
  // Un passant a sa gourde.
  if (p.statut === 'libre') return 0;
  if (p.id === ID_JOUEUR && m.sim.pas % MINUTES_JOUR === CHAQUE_MATIN) menerLePuits(m);
  const { genre, etape } = p.activite;
  const dort = genre === 'dormir' && etape === 'faire';
  const effort = dort ? SOIF.sommeil : genre === 'travailler' || genre === 'porter' ? SOIF.ouvrage : 1;
  const soif = Math.min(enRepit(m) ? SOIF.plafond : 1, soifDe(p) + (effort * selonSaison(m.climat, (s) => SOIF.saison[s]) * DT) / SOIF.heures);
  if (dort || soif < SOIF.passage || p.etage !== undefined || m.sim.pas % 3 || !auBordDeLEau(m, p)) return soif;
  remplirOutreDe(m, p.id);
  eauBue(m, p.id);
  return 0;
}
/** Minutes après minuit où l'on songe au puits commandé. */
const CHAQUE_MATIN = 5 * 60;
const auBordDeLEau = (m: Monde, p: Vec): boolean =>
  eauLaPlusProche(vue(m), p, POINTS_DEAU.passage) !== null || puitsBatis(m.etat).some((e) => Math.hypot(e.x - p.x, e.y - p.y) < POINTS_DEAU.passage);
/** Santé perdue par jour à cause de la soif (`subir`), 0..1. Plus doux que la faim. */
export const santeDeLaSoif = (_m: Monde, b: Besoins): number => ((b.soif ?? 0) >= SANTE.bout ? 1 / SOIF.jours : 0);
/** Part de ses moyens que lui laisse la soif (`vigueur`), 0..1. */
export const geneDeSoif = (p: Personne): number => 1 - (1 - GENE.soif.reste) * Math.max(0, (soifDe(p) - GENE.soif.seuil) / (1 - GENE.soif.seuil));
/** De l'eau : toute la soif s'en va, et la tête s'éclaircit pour qui ne buvait plus que du vin. */
const deLEau = (m: Monde, p: Personne): Personne => (eauBue(m, p.id), desaltere(p));
const desaltere = (p: Personne): Personne => ({ ...p, besoins: { ...p.besoins, soif: 0 } });

/** À la fin d'un repas (`gens.ts`, `cuisine.ts`) : un verre de bière ou de vin désaltère ; sinon, l'eau qui est à côté de la table. */
export function boireATable(m: Monde, p: Personne, verre: boolean): Personne {
  if (p.statut === 'libre') return p;
  if (verre) return desaltere(p);
  if (soifDe(p) < SOIF.repas) return p;
  if (p.etage === undefined) {
    const eau = pointDEau(m, p, POINTS_DEAU.table);
    if (eau) return remplirOutreDe(m, p.id), deLEau(m, p);
    const la = reserves(m).filter((c) => c.gorgees >= 1 - PETIT && loinDe(c.but, p) <= POINTS_DEAU.table).sort((a, b) => loinDe(a.but, p) - loinDe(b.but, p))[0];
    if (la && puiserA(m, la.id)) return deLEau(m, p);
  }
  const outre = outreDe(m, p.id) ?? 0;
  return outre >= 1 - PETIT ? (ecrire(m, { outres: { ...etat(m).outres, [p.id]: outre - 1 } }), deLEau(m, p)) : p;
}

// ───────────── Où boire ─────────────

export type GenreDeau = 'puits' | 'rive' | 'cruche' | 'caravane' | 'outre' | 'tonneau';
interface Source { genre: GenreDeau; de: string; lieu?: But; distance: number }
const cleDuPoint = (q: Vec): string => `eau:${q.x},${q.y}`;
/** L'eau sans fin la plus proche que l'on peut atteindre. Si la rive d'en face est barrée, on cherche la suivante un peu plus loin. */
function eauSansFin(m: Monde, p: Vec, loin: number): (PointDEau & { distance: number }) | null {
  const terre = terreDe(m.etat);
  // Tout ce dont dépend la réponse : les puits bâtis, les rives, le sol où l'on se tient, et les endroits auxquels on a renoncé pour un temps.
  const vues = eauxVues([m.etat.carte?.graine, m.etat.carte?.taille, m.etat.exterieurs, m.etat.simulation?.faits, terre.canaux, terre.remblais, grille(m).numero, eauxOubliees(m)], () => new Map());
  const cle = `${p.x},${p.y},${loin}`;
  let r = vues.get(cle);
  if (r === undefined) {
    if (vues.size > 5000) vues.clear();
    vues.set(cle, (r = chercherEauSansFin(m, p, loin)));
  }
  return r;
}
const eauxVues = memoire<Map<string, (PointDEau & { distance: number }) | null>>();
const oubliees = memoire<string>();
/** Les points d'eau auxquels on a renoncé en ce moment : un texte qui change quand l'un s'ajoute ou redevient permis. */
const eauxOubliees = (m: Monde): string => oubliees([m.sim.inaccessibles, m.sim.pas], () => Object.keys(m.sim.inaccessibles).filter((k) => k.startsWith('eau:') && estInaccessible(m, k)).join(';'));
function chercherEauSansFin(m: Monde, p: Vec, loin: number): (PointDEau & { distance: number }) | null {
  const permis = (q: Vec): boolean => !estInaccessible(m, cleDuPoint(q));
  const avec = (q: PointDEau | null): (PointDEau & { distance: number }) | null => q && { ...q, distance: loinDe(q, p) };
  const droit = avec(pointDEau(m, p, loin, permis));
  if (droit || !eauLaPlusProche(vue(m), p, loin)) return droit;
  let mieux: (PointDEau & { distance: number }) | null = null;
  for (const r of [15, 35]) for (let k = 0; k < 8; k++) {
    const q = avec(pointDEau(m, { x: Math.round(p.x + Math.cos((k * Math.PI) / 4) * r), y: Math.round(p.y + Math.sin((k * Math.PI) / 4) * r) }, loin, permis));
    if (q && q.distance <= loin && q.distance < (mieux?.distance ?? Infinity)) mieux = q;
  }
  return mieux;
}
const verreDe = (c: Contenu): 'biere' | 'vin' | undefined => (['biere', 'vin'] as const).find((r) => quantite(c, r) >= CUISINE.verre - PETIT);
/** Où il irait boire maintenant ; null : rien à sa portée. `sansFin` : au puits ou à la rive seulement, pour remplir une outre. */
function ouBoire(m: Monde, p: Personne, soif: number, sansFin = false): Source | null {
  if (!sansFin && (outreDe(m, p.id) ?? 0) >= 1 - PETIT) return { genre: 'outre', de: 'outre', distance: 0 };
  const loin = soif >= SOIF.loin || sansFin ? POINTS_DEAU.secours : POINTS_DEAU.portee;
  const eau = eauSansFin(m, p, loin);
  let mieux: Source | null = eau && { genre: eau.genre, de: 'eau', lieu: { x: eau.x, y: eau.y, portee: eau.portee }, distance: eau.distance };
  if (sansFin) return mieux;
  let d = mieux ? mieux.distance : Infinity;
  for (const c of reserves(m)) {
    const e = loinDe(c.but, p);
    if (c.gorgees < 1 - PETIT || e > loin || e + POINTS_DEAU.detour >= d || estInaccessible(m, cleDuPoint(c.but))) continue;
    [mieux, d] = [{ genre: c.id === TONNELET ? 'caravane' : 'cruche', de: c.id, lieu: c.but, distance: e }, e + POINTS_DEAU.detour];
  }
  if (mieux) return mieux;
  // Pas une goutte d'eau : la bière et le vin désaltèrent aussi.
  for (const s of m.sim.stocks) {
    const e = loinDe(s, p);
    if (s.genre === 'foyer' || s.etage !== undefined || !verreDe(s.contenu) || e > loin || e >= d || estInaccessible(m, s.id)) continue;
    const { x, y, portee } = abordStock(m.etat, s);
    [mieux, d] = [{ genre: 'tonneau', de: `k:${s.id}`, lieu: { x, y, portee }, distance: e }, e];
  }
  return mieux;
}
/** Là où il irait boire à cet instant ; null : nulle part. Son outre est sur lui. */
export const versLaBoisson = (m: Monde, p: Personne): Vec | null => { const s = ouBoire(m, p, 1); return s ? s.lieu ?? { x: p.x, y: p.y } : null; };
/** Il puise une gorgée pour quelqu'un d'autre, là où il est venu la chercher ; faux : on a vidé la cruche avant lui. */
export const puiserPourUnAutre = (m: Monde, de: string): boolean => {
  if (de === 'eau') return true;
  if (!de.startsWith('k:')) return puiserA(m, de);
  const s = stockDe(m, de.slice(2));
  const r = s && verreDe(s.contenu);
  if (!s || !r) return false;
  prendre(m, s, r, CUISINE.verre);
  noter(m, 'mange', r, CUISINE.verre);
  return true;
};
/** On lui a porté à boire. */
export const abreuver = (p: Personne): Personne => desaltere(p);
/** Où un bien portant va chercher à boire pour un autre : jamais son outre. */
export const eauPourUnAutre = (m: Monde, p: Personne): Activite | null => { const s = ouBoire(m, { ...p, id: '' }, 1); return s && s.lieu ? versLEau(s) : null; };
/** Il est à bout et il a soif : boire au plus près, sans attendre ni prendre la cruche. */
export const boireAuPlusPres = (m: Monde, p: Personne): Activite | null => { const s = ouBoire(m, p, 1); return s && versLEau(s); };
const versLEau = (s: Source): Activite => (s.lieu ? { genre: 'boire', etape: 'aller', de: s.de, lieu: { ...s.lieu } } : { genre: 'boire', etape: 'faire', de: s.de, reste: SOIF.gourde });

/** Ce que demande son ordre du moment : boire, ou remplir son outre. */
function demandeDe(p: Personne): 'boire' | 'plein' | null {
  const cle = p.ordres.find((o) => o.transmis && o.attend === undefined)?.cle;
  return cle === `${CLE}boire/${p.id}` ? 'boire' : cle === `${CLE}plein/${p.id}` ? 'plein' : null;
}
/** Il rapporte de l'eau, ou il part en chercher parce qu'il a soif : rien ne l'arrête en chemin, pas même un ordre (`gens.ts`). */
export const vaPuiser = (m: Monde, p: Personne): boolean =>
  !!m.sim.soif && p.activite.genre === 'travailler' && !!p.activite.cle?.startsWith(`${CLE}cruche/`) && ((p.activite.reste ?? 0) > PETIT || soifDe(p) >= SOIF.boire);
/** Il a soif, pas une goutte d'eau, mais un puits est commandé : le creuser passe avant l'ouvrage (comme `batirUnFeu`). */
const puitsCommande = (m: Monde): Chantier | undefined => m.sim.chantiers.find((c) => c.genre === 'exterieur' && c.absent === undefined && EAU.puits.includes(c.type ?? ''));

/** Un besoin qui passe avant l'ouvrage (`decider`), après la faim : l'activité `boire`, avec son `lieu` ; null : il n'a pas à y aller. `des` : à partir de quelle soif. */
export function allerBoire(m: Monde, p: Personne, enRoute = false, des: number = SOIF.boire): Activite | null {
  if (p.statut === 'libre') return null;
  const demande = demandeDe(p);
  const soif = soifDe(p);
  if (demande) {
    const s = ouBoire(m, p, 1, demande === 'plein');
    return s && versLEau(s);
  }
  // On n'y regarde que toutes les cinq minutes.
  if (soif < des || m.sim.pas % 5 || vaPuiser(m, p)) return null;
  const s = ouBoire(m, p, soif);
  if (!s || (s.distance > POINTS_DEAU.nuit && soif < SOIF.loin && heureDeRepos(m))) return null;
  // Quitte à faire la route, il emporte la cruche vide ; pas en plein voyage.
  const vide = !enRoute && s.de === 'eau' && s.distance > POINTS_DEAU.nuit ? aRemplir(m).find((c) => loinDe(c.but, p) <= POINTS_DEAU.portee && !m.sim.personnes.some((q) => q.id !== p.id && q.activite.cle === `${CLE}cruche/${c.id}`) && !estInaccessible(m, `${CLE}cruche/${c.id}`)) : undefined;
  return vide ? { genre: 'travailler', etape: 'aller', cle: `${CLE}cruche/${vide.id}` } : versLEau(s);
}
/** Aucune eau à portée de chez soi : ni rive, ni puits bâti. */
const sansEauChezSoi = (m: Monde): boolean => (eauDeChezSoi(m)?.distance ?? Infinity) > POINTS_DEAU.portee;
/**
 * Un puits est commandé et l'eau va manquer (ou il a grand soif et rien à boire) : les travaux qui le finissent, dans l'ordre, à faire avant
 * le reste (`gens.ts`). Y bâtir, y porter, puis chercher les pierres et le bois qui lui manquent. Vide : rien ne presse.
 */
export function puitsAuPlusVite(m: Monde, p: Personne): readonly string[] {
  const c = p.statut === 'libre' ? undefined : puitsCommande(m);
  if (!c || demandeDe(p) || rienNePresse(m)) return [];
  const presse = soifDe(p) >= SOIF.loin ? !ouBoire(m, p, soifDe(p)) : joursDEau(m) < RESERVE.presser && sansEauChezSoi(m);
  if (!presse) return [];
  const voulus = manquePour(vue(m), c).map((x) => x.ressource);
  return [`c:${c.id}`, `a:${c.id}`, ...m.sim.taches.filter((t) => t.genre !== 'deplacer_rocher' && voulus.some((r) => quantite(t.produit, r) > 0)).map((t) => `t:${t.id}`)];
}

type Rejoindre = (m: Monde, p: Personne, but: But) => { ou: 'la' | 'route' | 'impossible'; p: Personne };
const OISIF: Activite = { genre: 'oisif', etape: 'faire' };
/** On n'y arrive pas à pied : on n'y pense plus pendant une heure. */
const renoncerA = (m: Monde, cle: string): void => void (m.sim.inaccessibles = { ...m.sim.inaccessibles, [cle]: m.sim.pas + 60 });
/** Une minute de l'activité `boire` : y aller, puis boire. */
export function boireLEau(m: Monde, p: Personne, rejoindre: Rejoindre): Personne {
  const a = p.activite;
  const rien: Personne = { ...p, activite: OISIF, chemin: [] };
  const de = a.de;
  if (de === undefined) return rien;
  const stock = de.startsWith('k:') ? stockDe(m, de.slice(2)) : undefined;
  if (a.etape !== 'faire') {
    if (!a.lieu) return rien;
    const r = rejoindre(m, p, a.lieu);
    if (r.ou === 'impossible') return renoncerA(m, stock ? stock.id : cleDuPoint(a.lieu)), rien;
    return r.ou === 'route' ? r.p : { ...r.p, activite: { ...a, etape: 'faire', reste: SOIF.duree } };
  }
  if ((a.reste ?? 0) > DT) return { ...p, activite: { ...a, reste: a.reste! - DT } };
  const demande = demandeDe(p);
  const fini = (q: Personne): Personne => ({ ...desaltere(q), ...(demande && { ordres: q.ordres.filter((o) => o.cle !== `${CLE}${demande}/${p.id}`) }) });
  if (de === 'eau') return remplirOutreDe(m, p.id), eauBue(m, p.id), fini(rien);
  if (de === 'outre') {
    const reste = outreDe(m, p.id) ?? 0;
    if (reste < 1 - PETIT) return rien;
    ecrire(m, { outres: { ...etat(m).outres, [p.id]: reste - 1 } });
    eauBue(m, p.id);
    return fini(rien);
  }
  if (stock || de.startsWith('k:')) {
    const r = stock && verreDe(stock.contenu);
    if (!stock || !r) return rien;
    prendre(m, stock, r, CUISINE.verre);
    noter(m, 'mange', r, CUISINE.verre);
    // Là où l'on s'est mis au vin, il n'apaise qu'une part de la soif : il ne remplace pas l'eau.
    if (r === 'vin' && m.sim.vin) { const q = vinFauteDEau(m, rien); return { ...fini(q), besoins: q.besoins, moral: Math.min(1, p.moral + VERRE.entrain) }; }
    return fini({ ...rien, moral: Math.min(1, p.moral + VERRE.entrain) });
  }
  // Quelqu'un a pu la vider avant lui.
  return puiserA(m, de) ? (eauBue(m, p.id), fini(rien)) : rien;
}

// ───────────── Les travaux ─────────────

const auPuits = (m: Monde, ou: Vec): (PointDEau & { distance: number }) | null => eauSansFin(m, ou, POINTS_DEAU.secours);
/** Les cruches et le tonnelet à moitié vides. Tant qu'il y reste une gorgée, cela attend un moment creux (`confort`). */
const aRemplir = (m: Monde): Cruche[] => reserves(m).filter((c) => c.gorgees <= c.plein * RESERVE.remplir + PETIT);
const heuresPour = (c: Cruche, eau: { distance: number }): number => (2 * eau.distance) / ALLURE + 2 * SOIF.duree;
function travailCruche(m: Monde, id: string): Travail | null {
  const c = reserveNommee(m, id);
  if (!c || c.gorgees >= c.plein - PETIT) return null;
  const eau = auPuits(m, c.but);
  return eau && { cle: `${CLE}cruche/${id}`, genre: 'puiser', priorite: 2, ...c.but, heures: heuresPour(c, eau), fait: 0, ensemble: TRAVAUX.puiser.ensemble, ...(c.gorgees >= 1 - PETIT && { confort: true as const }) };
}
function travailOutre(m: Monde, pour: string): Travail | null {
  const { ouvrage } = etat(m);
  if (ouvrage?.pour !== pour) return null;
  const r = recetteTenue(m, OUTRE.recettes);
  const ou = r && ouPrendre(m, r, m.sim.personnes.find((p) => p.id === pour) ?? m.sim.personnes[0]!);
  return ou ? { cle: `${CLE}outre/${pour}`, genre: 'puiser', priorite: 2, ...ou, portee: 1.8, heures: OUTRE.heures, fait: ouvrage.fait, ensemble: 1 } : null;
}
const couper = (id: string): [string, string] => { const i = id.indexOf('/'); return [id.slice(0, i), id.slice(i + 1)]; };
/** Remplir une cruche, coudre une outre, dans leur état du moment ; null : plus rien à y faire. */
export function travailSoif(m: Monde, id: string): Travail | null {
  const [quoi, qui] = couper(id);
  return quoi === 'cruche' ? travailCruche(m, qui) : quoi === 'outre' ? travailOutre(m, qui) : null;
}
/** Tous ceux du moment : les cruches presque vides, et l'outre commandée. */
export const travauxSoif = (m: Monde): Travail[] => [...aRemplir(m).map((c) => travailCruche(m, c.id)), etat(m).ouvrage ? travailOutre(m, etat(m).ouvrage!.pour) : null].filter((t) => t !== null);
/** Ajoute des heures à l'outre. Vrai : finie, ou plus moyen d'avancer. */
export function ouvrerSoif(m: Monde, t: Travail, heures: number, _soin: number): boolean {
  const { ouvrage, ...reste } = etat(m);
  if (!ouvrage || t.cle !== `${CLE}outre/${ouvrage.pour}`) return true;
  const fait = ouvrage.fait + heures;
  if (fait < OUTRE.heures) return ecrire(m, { ouvrage: { ...ouvrage, fait } }), false;
  const r = recetteTenue(m, OUTRE.recettes);
  if (!r || !prelever(m, r)) return true;
  m.sim.soif = { ...reste, outres: { ...reste.outres, [ouvrage.pour]: 0 } };
  return true;
}
/** Rien ne les arrête : sans eau ni peau, ces travaux n'existent pas, et les alertes le disent. */
export const blocageSoif = (_m: Monde, _t: Travail, _sauf?: string): string | null => null;
/** Est-ce une cruche à remplir ? Elle a sa propre marche (`remplirLaCruche`). */
export const estCruche = (cle: string): boolean => cle.startsWith(`${CLE}cruche/`);
/**
 * Une minute à remplir une cruche : aller à l'eau, y boire, revenir verser. `activite.reste` : gorgées qu'il rapporte. Null : c'est fini.
 * « impossible » : on n'y arrive pas à pied.
 */
export function remplirLaCruche(m: Monde, p: Personne, cle: string, rejoindre: Rejoindre): Personne | 'impossible' | null {
  const a = p.activite;
  const c = reserveNommee(m, cle.slice(CLE.length + 'cruche/'.length));
  if (!c) return null;
  if (!((a.reste ?? 0) > PETIT)) {
    const eau = auPuits(m, c.but);
    if (!eau) return null;
    const r = rejoindre(m, p, { x: eau.x, y: eau.y, portee: eau.portee });
    // Cette rive-là ne va pas : la prochaine fois, une autre.
    if (r.ou === 'impossible') return renoncerA(m, cleDuPoint(eau)), eauSansFin(m, c.but, POINTS_DEAU.secours) ? { ...p, chemin: [] } : 'impossible';
    if (r.ou === 'route') return { ...r.p, activite: { ...a, etape: 'aller' } };
    remplirOutreDe(m, p.id);
    return { ...deLEau(m, r.p), activite: { ...a, etape: 'aller', reste: c.plein } };
  }
  const r = rejoindre(m, p, c.but);
  if (r.ou === 'impossible') return 'impossible';
  if (r.ou === 'route') return { ...r.p, activite: { ...a, etape: 'aller' } };
  ecrire(m, { cruches: { ...etat(m).cruches, [c.id]: c.plein } });
  return null;
}

// ───────────── Chez soi ─────────────

/** Le milieu de sa première maison couverte ; sinon sa caravane ; sinon là où il est. */
function chezSoi(m: Monde): Vec {
  const h = m.etat.maisons.find((x) => estCouverte(m.etat, x) && x.pieces.length);
  if (h) return centreDeGravite([contoursMonde(h)[0]!]);
  const c = m.sim.caravane ?? m.etat.exterieurs.find((e) => Object.hasOwn(ABRIS, e.type) && estFait(m.etat, e.id));
  if (c) return { x: c.x, y: c.y };
  // Sans toit ni caravane : l'endroit de son arrivée, et non lui, qui marche ; la distance de l'eau changerait à chaque pas.
  const d = carteDe(m.etat)?.depart;
  const p = m.sim.personnes.find((x) => x.id === ID_JOUEUR) ?? m.sim.personnes[0]!;
  return d ? { x: d.x + COTE_DEPART / 2, y: d.y + COTE_DEPART / 2 } : { x: p.x, y: p.y };
}
/** L'eau sans fin la plus proche de chez soi, sans regarder si l'on a renoncé à une rive : une réponse qui ne saute pas. */
const eauDeChezSoi = (m: Monde): { distance: number; ou: Vec } | null => {
  const chez = chezSoi(m);
  const q = pointDEau(m, chez, POINTS_DEAU.secours);
  return q && { distance: loinDe(q, chez), ou: { x: q.x, y: q.y } };
};
/** Jours d'eau en réserve pour tous, outres comprises. */
function joursDEau(m: Monde): number {
  const total = reserves(m).reduce((s, c) => s + c.gorgees, 0) + siens(m).reduce((s, p) => s + (outreDe(m, p.id) ?? 0), 0);
  return total / Math.max(1, siens(m).length);
}
const aUneCruche = (m: Monde): boolean => tonnelet(m) !== null || m.etat.meubles.some((f) => CRUCHES.includes(f.type));

// ───────────── Les alertes ─────────────

/** Un bouton qui remédie à la soif. La commande de chacun : `boireMaintenant`, `creuserPuitsDeFortune`, `annulerPuits`, `faireCruche`, `faireOutre`, `rentrerParLeGue`. */
export interface RemedeSoif { genre: 'rentrer' | 'boire' | 'puits' | 'annuler_puits' | 'cruche' | 'outre' | 'passer_le_gue'; nom: string; personneId?: string }
const CREUSER: RemedeSoif = { genre: 'puits', nom: 'Creuser un puits de fortune' };
const NOMS_EAU: Readonly<Record<GenreDeau, string>> = { puits: 'au puits', rive: 'à la rive', cruche: 'à la cruche', caravane: 'au tonnelet de la caravane', outre: 'à son outre', tonneau: 'au tonneau' };
/** Pourquoi il ne peut pas boire, en une phrase ; null : il le peut. */
function raisonSansEau(m: Monde, p: Personne): string | null {
  if (ouBoire(m, p, 1)) return null;
  const barree = eauLaPlusProche(vue(m), p, POINTS_DEAU.secours);
  return puitsCommande(m) ? 'Il n’y a pas d’eau à portée : finis ton puits, il passe avant le reste.'
    : barree ? 'L’eau est là, mais on ne peut pas l’atteindre à pied : ouvre un passage, ou creuse un puits de fortune.'
    : 'Il n’y a pas d’eau à portée : creuse un puits de fortune.';
}
export function alertesSoif(m: Monde): Alerte[] {
  const res: Alerte[] = [];
  const chez = chezSoi(m);
  const eau = eauDeChezSoi(m);
  const attend = joursDEau(m);
  const n = Math.floor(attend + PETIT);
  const puits = puitsCommande(m);
  if (enRepit(m) && m.sim.pas - etat(m).depuis < 2 * MINUTES_JOUR) res.push({ id: 'soif_nouvelle', niveau: 'info', phrase: `Il te faut maintenant boire chaque jour. ${eau ? 'L’eau la plus proche est par ici.' : 'Tu as dix jours pour creuser un puits de fortune.'}`, ...(eau && { ou: eau.ou }) });
  if (puits && puits.id === etat(m).puits) res.push({ id: 'puits_seul', niveau: 'info', phrase: 'Ton personnage creuse un puits de fortune : l’eau allait manquer.', ou: { x: puits.x, y: puits.y }, ...(puits.fait <= 0 && { remede: { genre: 'annuler_puits', nom: 'Annuler' } }) });
  if (!puits && (!eau || eau.distance > POINTS_DEAU.portee)) {
    const reserve = attend >= 1 ? `, et il t’en reste pour ${jours(n)}` : '';
    res.push({ id: 'eau_absente', niveau: attend < RESERVE.prevenir && !enRepit(m) ? 'attention' : 'info', phrase: `Il n’y a pas d’eau près de chez toi${reserve} : creuse un puits de fortune${equipementLa(m) && deQuoiCreuser(m) ? ', ta caravane a apporté tout ce qu’il faut' : `, avec ${quantiteEnClair('pierre', 20)} et ${quantiteEnClair('bois', 6)}`}.`, ou: chez, remede: CREUSER });
  } else if (!puits && eau && eau.distance > POINTS_DEAU.cruche && !aUneCruche(m) && attend < RESERVE.prevenir) {
    res.push({ id: 'eau_loin', niveau: 'info', phrase: `L’eau est à ${Math.round(eau.distance / 5) * 5} mètres de chez toi : fais une cruche, avec deux paniers d’argile et de la paille, ou creuse un puits de fortune.`, ou: eau.ou, remede: m.etat.maisons.some((h) => estCouverte(m.etat, h)) ? { genre: 'cruche', nom: 'Faire une cruche' } : CREUSER });
  }
  for (const p of siens(m)) {
    const soif = soifDe(p);
    if (soif < SIGNES.soif) continue;
    const s = ouBoire(m, p, 1);
    // Il y va de lui-même : rien à dire tant que cela ne le gêne pas.
    if (s && soif < GENE.soif.seuil) continue;
    const moi = p.id === ID_JOUEUR;
    const etatDit = soif >= SANTE.bout ? (moi ? 'Tu t’affaiblis faute d’eau' : `${p.nom} s’affaiblit faute d’eau`)
      : `${moi ? 'Tu as' : `${p.nom} a`} soif${soif >= GENE.soif.seuil ? (moi ? ' et travailles moins bien' : ' et travaille moins bien') : ''}`;
    const suite = s ? `${moi ? 'envoie-toi' : 'envoie-le'} boire ${moi && s.genre === 'outre' ? 'à ton outre' : NOMS_EAU[s.genre]}` : puits ? 'finis ton puits, il passe avant le reste' : 'il n’y a pas d’eau à portée, creuse un puits de fortune';
    res.push({ id: `soif:${p.id}`, niveau: soif >= SANTE.bout ? 'grave' : 'attention', phrase: `${etatDit} : ${suite}.`, court: { titre: moi ? 'Toi' : p.nom, etat: !s ? 'Soif, pas d’eau' : moi ? 'Tu as très soif' : `${estFemme(p) ? 'Elle' : 'Il'} a très soif` }, ou: { x: p.x, y: p.y }, personneId: p.id, ...(s ? { remede: { genre: 'boire', nom: 'Boire', personneId: p.id } } : !puits && { remede: CREUSER }) });
  }
  return res;
}

// ───────────── Les commandes du joueur ─────────────

const PAS_ACTIF = 'Personne n’a encore soif ici.';
const ORDRES_MAX = 12;
/** Un ordre à passer avant les autres, à son personnage ou à quelqu'un de sa solde. */
function passerDevant(m: Monde, personneId: string, cle: (p: Personne) => string | { raison: string }): { raison: string } | { avis: string } | undefined {
  if (!m.sim.soif) return { raison: PAS_ACTIF };
  const p = m.sim.personnes.find((x) => x.id === personneId);
  if (!p) return { raison: 'Cette personne n’est plus là.' };
  if (p.statut === 'libre') return { raison: `${p.nom} n’est pas à ton service et mène sa propre vie.` };
  const c = cle(p);
  if (typeof c !== 'string') return c;
  if (p.ordres.length >= ORDRES_MAX) return { raison: attendsLaFin(p) };
  const transmis = entend(m, p, ID_JOUEUR);
  const ordre: Ordre = { id: nouvelId(m, 'ordre'), donnePar: ID_JOUEUR, transmis, presse: true, genre: 'travailler', cle: c };
  const { refus: _refus, ...reste } = p;
  remplacer(m.sim.personnes, { ...reste, ordres: [ordre, ...p.ordres.filter((o) => o.cle !== c)], ...(transmis && p.activite.halte && { activite: OISIF }) });
  return transmis ? undefined : { avis: pasEntendu(p) };
}
/** « Boire » : il va à l'eau la plus proche, puis reprend ses ordres. */
export const boireMaintenant = (recu: EtatJeu, personneId: string = ID_JOUEUR): ResultatTache =>
  commander(recu, (m) => passerDevant(m, personneId, (p) => (soifDe(p) < 0.1 ? { raison: 'Pas besoin de boire maintenant.' } : ((raison) => (raison ? { raison } : `${CLE}boire/${p.id}`))(raisonSansEau(m, p)))));
/** « Remplir l'outre » : au puits ou à la rive ; il y boit aussi. */
export const remplirOutre = (recu: EtatJeu, personneId: string = ID_JOUEUR): ResultatTache =>
  commander(recu, (m) => passerDevant(m, personneId, (p) => {
    const reste = outreDe(m, p.id);
    if (reste === undefined) return { raison: 'Il faut d’abord une outre : une peau et trois heures d’ouvrage.' };
    if (reste >= gorgeesDOutre(m, GORGEES.outre)) return { raison: 'Son outre est déjà pleine.' };
    return ouBoire(m, p, 1, true) ? `${CLE}plein/${p.id}` : { raison: 'Il n’y a ni puits ni rive à portée pour la remplir.' };
  }));
/** « Remplir la cruche » : il va à l'eau et revient. `caravane` : le tonnelet du départ. */
export const remplirCruche = (recu: EtatJeu, meubleId: string, personneId: string = ID_JOUEUR): ResultatTache =>
  commander(recu, (m) => passerDevant(m, personneId, () => {
    const c = reserves(m).find((x) => x.id === meubleId);
    if (!c) return { raison: 'Cette cruche n’est pas encore faite.' };
    if (c.gorgees >= c.plein - PETIT) return { raison: 'Elle est déjà pleine.' };
    return auPuits(m, c.but) ? `${CLE}cruche/${c.id}` : { raison: 'Il n’y a ni puits ni rive à portée pour la remplir.' };
  }));
const refusOutre = (m: Monde, pour: string): string | null =>
  outreDe(m, pour) !== undefined ? 'Cette personne a déjà une outre.'
    : etat(m).ouvrage ? 'Une outre est déjà en train de se faire : attends qu’elle soit finie.'
    : recetteTenue(m, OUTRE.recettes) ? null : 'Il faut une peau ou une pièce de cuir : tends des collets, quatre prises donnent une peau.';
/** Coudre une outre, pour soi ou pour quelqu'un de sa solde. C'est son personnage qui la coud. */
export const faireOutre = (recu: EtatJeu, pour: string = ID_JOUEUR): ResultatTache =>
  commander(recu, (m) => {
    if (!m.sim.soif) return { raison: PAS_ACTIF };
    if (!siens(m).some((p) => p.id === pour)) return { raison: 'Cette personne n’est pas à ton service.' };
    const raison = refusOutre(m, pour);
    if (raison) return { raison };
    ecrire(m, { ouvrage: { pour, fait: 0 } });
    return passerDevant(m, ID_JOUEUR, () => `${CLE}outre/${pour}`);
  });
/** Une cruche dans sa maison, à la première place libre : le meuble « Cruche et bols », à fabriquer comme les autres. */
export function faireCruche(recu: EtatJeu): ResultatTache {
  if (!recu.simulation?.soif) return { ok: false, raison: PAS_ACTIF };
  const chez = recu.maisons.filter((h) => estCouverte(recu, h) && h.pieces.length);
  if (!chez.length) return { ok: false, raison: 'Il te faut d’abord une maison couverte, pour y garder une cruche.' };
  for (const h of chez) for (const c of contoursMonde(h)) {
    const [xs, ys] = [c.map((q) => q.x), c.map((q) => q.y)];
    for (let y = Math.min(...ys) + 0.5; y < Math.max(...ys); y += 0.5) for (let x = Math.min(...xs) + 0.5; x < Math.max(...xs); x += 0.5) {
      const r = poserMeuble(recu, { type: CRUCHES[0]!, point: { x, y } });
      const f = r.ok ? r.etat.meubles.at(-1)! : null;
      if (r.ok && f && logementDe(r.etat, f) !== null) return r;
    }
  }
  return { ok: false, raison: 'Il n’y a pas la place pour une cruche dans ta maison.' };
}
/** Où creuser, tout près de chez soi et sur sa terre ; null : aucune place. */
function poserLePuits(recu: EtatJeu, chez: Vec): EtatJeu | null {
  for (let r = PUITS.pres; r <= PUITS.loin; r += 1.5) for (let k = 0; k < 12; k++) {
    const point = { x: Math.round((chez.x + Math.cos((k * Math.PI) / 6) * r) * 2) / 2, y: Math.round((chez.y + Math.sin((k * Math.PI) / 6) * r) * 2) / 2 };
    if (!estAMoi(recu, point.x, point.y)) continue;
    // Ni sur un chemin peint, ni sur le pas d'une porte, ni là où l'on dépose les matériaux d'un chantier, ni dans un champ.
    if ([[0, 0], [0.8, 0], [-0.8, 0], [0, 0.8], [0, -0.8]].some(([dx, dy]) => solPeintEn(recu, { x: point.x + dx!, y: point.y + dy! }) !== null)) continue;
    if (recu.maisons.some((h) => contoursMonde(h).some((c) => distancePolygone(c, point) < PUITS.mur)) || recu.simulation!.chantiers.some((c) => loinDe(c, point) < PUITS.mur)) continue;
    if (recu.simulation!.parcelles.some((q) => champDans(q, { x0: point.x - 1, y0: point.y - 1, x1: point.x + 1, y1: point.y + 1 }))) continue;
    const e = poserExterieur(recu, { type: PUITS.type, point });
    if (e.ok) return e.etat;
  }
  return null;
}
/** De quoi le bâtir : les rochers et les arbres les plus proches, à ramasser ou à abattre avant le reste. */
function ramasserPour(m: Monde, ressource: 'pierre' | 'bois', manque: number, chez: Vec, priorite: Priorite): void {
  const aVenir = (t: Parameters<typeof boisAVenir>[1]): number => (ressource === 'bois' ? boisAVenir(m.sim, t) : quantite(t.produit, ressource));
  for (const t of m.sim.taches) if (quantite(t.produit, ressource) > 0 && t.priorite < priorite) remplacer(m.sim.taches, { ...t, priorite });
  let reste = manque - m.sim.taches.reduce((s, t) => s + aVenir(t), 0);
  const R = POINTS_DEAU.portee;
  const la = sauvagesPres(m.etat, { x0: chez.x - R, y0: chez.y - R, x1: chez.x + R, y1: chez.y + R }, 0)
    .filter((s) => s.sorte === (ressource === 'pierre' ? 'rocher' : 'arbre') && !m.sim.taches.some((t) => t.sauvageId === s.id)).sort((a, b) => loinDe(a, chez) - loinDe(b, chez));
  for (const s of la) {
    if (reste <= PETIT) return;
    const n = estAMoi(m.etat, s.x, s.y) ? preparer(m.etat, ressource === 'pierre' ? { genre: 'enlever_rocher', sauvageId: s.id } : { genre: 'abattre', sauvageId: s.id }) : { raison: '' };
    if ('raison' in n) continue;
    ajouterTache(m, n, priorite);
    reste -= aVenir(n);
  }
  // Pas assez chez soi : ce qui se ramasse alentour, au pied des rochers et des arbres.
  for (const s of la) {
    if (reste <= PETIT) return;
    if (estAMoi(m.etat, s.x, s.y)) continue;
    const n = preparer(m.etat, { genre: 'glaner', ressource, point: { x: s.x, y: s.y }, sauvageId: s.id });
    if ('raison' in n) continue;
    ajouterTache(m, n, priorite);
    reste -= quantite(n.produit, ressource);
  }
  const ou = reste > PETIT ? trouverOu(m.etat, ressource) : null;
  const n = ou && preparer(m.etat, { genre: 'glaner', ressource, point: { x: ou.x, y: ou.y }, ...('sauvageId' in ou.cible && { sauvageId: ou.cible.sauvageId }) });
  if (n && !('raison' in n)) ajouterTache(m, n, priorite);
}
/** Le bois et les pierres de ce puits. `tout` : tout ce qu'il demande, sauf ce qu'on a déjà en plus des pierres du foyer et des bûches de l'hiver (`libre`). */
function chercherPour(m: Monde, c: Chantier, chez: Vec, priorite: Priorite, tout: boolean): void {
  const manque = (l: readonly { ressource: string; manque: number }[], r: string): number => l.find((x) => x.ressource === r)?.manque ?? 0;
  const siens = manquePour(vue(m), c);
  const recette = materiauxAttendus(m.etat, c);
  const pierres = tout ? quantite(recette, 'pierre') - libre(m, 'pierre') : Math.max(manque(siens, 'pierre'), Math.min(PUITS.pierres, manque(manqueEnTout(vue(m)), 'pierre')));
  if (pierres > PETIT) ramasserPour(m, 'pierre', pierres, chez, priorite);
  const buches = tout ? quantite(recette, 'bois') - libre(m, 'bois') : manque(siens, 'bois');
  if (buches > PETIT) ramasserPour(m, 'bois', buches, chez, priorite);
}
/**
 * Le puits commandé loin de toute eau doit se finir, même si un foyer a pris ses pierres entre-temps : quand les réserves baissent, on va
 * chercher ce qui manque, puis il passe avant le reste. Celui qui a de l'eau à portée le bâtit quand il veut.
 */
function menerLePuits(m: Monde): void {
  const c = puitsCommande(m);
  if (!c) return creuserDeSoiMeme(m);
  if (rienNePresse(m) || joursDEau(m) >= RESERVE.chercher || !sansEauChezSoi(m)) return;
  const priorite = joursDEau(m) < RESERVE.presser ? 3 : c.priorite;
  if (priorite !== c.priorite) remplacer(m.sim.chantiers, { ...c, priorite });
  chercherPour(m, c, chezSoi(m), priorite === 1 ? 2 : priorite, false);
}
/**
 * Sa survie (décision du créateur) : l'eau va manquer, rien n'est commandé, et il a toutes les pierres et les bûches : il pose le puits
 * lui-même, une seule fois. Le joueur garde la main : il peut l'enlever ou le déplacer, et son personnage ne recommence pas dans son dos.
 */
function creuserDeSoiMeme(m: Monde): void {
  if (rienNePresse(m) || etat(m).puits !== undefined || joursDEau(m) >= RESERVE.presser || !sansEauChezSoi(m)) return;
  if (!(['pierre', 'bois'] as const).every((r) => enReserve(m, r) >= quantite(EQUIPEMENT_PUITS.materiaux, r) - PETIT)) return;
  const chez = chezSoi(m);
  const pose = poserLePuits(vue(m), chez);
  if (!pose) return;
  // Les bûches du puits manqueraient au feu à la fin de l'hiver : un arbre les remplace, à un moment creux.
  ramasserPour(m, 'bois', quantite(EQUIPEMENT_PUITS.materiaux, 'bois') - libre(m, 'bois'), chez, 1);
  // Le chantier s'ouvre de lui-même à la fin de cette minute (`accorder`, `temps.ts`).
  m.etat = { ...pose, simulation: m.etat.simulation! };
  ecrire(m, { puits: pose.exterieurs.at(-1)!.id });
}
/** « Annuler » : tant que rien n'est creusé. */
export function annulerPuits(recu: EtatJeu): ResultatTache {
  if (!recu.simulation?.soif) return { ok: false, raison: PAS_ACTIF };
  const c = recu.simulation.chantiers.find((x) => x.genre === 'exterieur' && x.absent === undefined && x.type === PUITS.type);
  if (!c) return { ok: false, raison: 'Aucun puits de fortune n’est commandé.' };
  if (c.fait > 0) return { ok: false, raison: 'Ce puits est déjà commencé : laisse-le finir, ou enlève-le comme un autre objet.' };
  const r = supprimerExterieur(recu, c.id);
  return r.ok ? commander(r.etat, () => undefined) : r;
}
/** LE BOUTON DU DÉBUTANT : pose un puits de fortune tout près de chez soi, et fait chercher les pierres et le bois qui manquent. En priorité seulement si l'eau va manquer. */
export function creuserPuitsDeFortune(recu: EtatJeu): ResultatTache {
  if (!recu.simulation?.soif) return { ok: false, raison: PAS_ACTIF };
  const sans = commander(recu, (m) => (puitsCommande(m) ? { raison: 'Un puits est déjà commandé : il passe avant le reste.' } : undefined));
  if (!sans.ok) return sans;
  let chez: Vec = { x: 0, y: 0 };
  commander(recu, (m) => void (chez = chezSoi(m)));
  const pose = poserLePuits(recu, chez);
  if (!pose) return { ok: false, raison: 'Il n’y a pas de place près de chez toi : pose le puits de fortune toi-même, depuis les objets du jardin.' };
  return commander(pose, (m) => {
    const c = puitsCommande(m);
    if (!c) return { raison: 'Ce puits ne peut pas se creuser ici.' };
    // Il reste de l'eau pour quelques jours : le champ et le toit d'abord, le puits aux moments creux.
    const priorite = joursDEau(m) < RESERVE.presser ? 3 : 1;
    const presse = { ...c, priorite: priorite as 1 | 3 };
    remplacer(m.sim.chantiers, presse);
    chercherPour(m, presse, chez, priorite as 1 | 3, true);
    return undefined;
  });
}

// ───────────── Ce que l'écran voit ─────────────

export interface VueBuveur {
  id: string;
  nom: string;
  /** LA JAUGE, comme les autres de la barre du haut : 1, il a bien bu ; 0, à bout. */
  part: number;
  mot: 'Bien' | 'Un peu soif' | 'Soif' | 'Grande soif' | 'À bout';
  /** Où il irait boire maintenant, à combien de mètres, et le temps d'aller (heures). Absent : rien à portée, et `raison` dit pourquoi. */
  ou?: { genre: GenreDeau; nom: string; x: number; y: number; distance: number; heures: number };
  raison?: string;
  /** Gorgées dans son outre ; absent : il n'en a pas. */
  outre?: number;
}
export interface VueCruche {
  /** Identifiant du meuble ; `caravane` pour le tonnelet du départ. À donner à `remplirCruche`. */
  id: string;
  x: number;
  y: number;
  gorgees: number;
  plein: number;
  /** Quelqu'un est en route pour la remplir. */
  enRoute?: true;
}
export interface VueSoif {
  /** Gorgées par meuble et par personne, telles que l'état les garde. */
  cruches: Readonly<Record<string, number>>;
  outres: Readonly<Record<string, number>>;
  /** Le joueur d'abord. */
  gens: readonly VueBuveur[];
  reserves: readonly VueCruche[];
  /** Ce que tient une outre pleine : une gorgée vaut une journée. */
  outrePleine: number;
  /** Jours d'eau en réserve pour tous. */
  jours: number;
  /** Mètres de chez soi à l'eau la plus proche ; absent : il n'y en a pas à 200 mètres. */
  eau?: { distance: number; x: number; y: number };
  /** Jours tranquilles qu'il reste à un pays déjà commencé. */
  repit?: number;
  /** L'outre en train de se faire, 0..1. */
  ouvrage?: { pour: string; part: number };
  /** Pourquoi on ne peut pas coudre une outre pour le joueur ; absent : on le peut (`faireOutre`). */
  refusOutre?: string;
  /** Un puits est commandé et pas encore fini. */
  puits?: true;
  /** Dans la caravane d'un pays neuf : la corde et le seau du puits, tant qu'aucun n'est bâti. Les pierres et les bûches sont dans le tas du départ. `pret` : il y a de quoi creuser tout de suite. */
  equipement?: { objets: readonly { id: 'corde_puits' | 'seau_puits'; nom: string }[]; materiaux: Contenu; pret: boolean };
}
const motDe = (soif: number): VueBuveur['mot'] => (soif >= SANTE.bout ? 'À bout' : soif >= GENE.soif.seuil ? 'Grande soif' : soif >= SIGNES.soif ? 'Soif' : soif >= SOIF.repas ? 'Un peu soif' : 'Bien');
function buveur(m: Monde, p: Personne): VueBuveur {
  const s = ouBoire(m, p, 1);
  const raison = s ? null : raisonSansEau(m, p);
  const outre = outreDe(m, p.id);
  const la = s?.lieu ?? p;
  return {
    id: p.id, nom: p.nom, part: 1 - soifDe(p), mot: motDe(soifDe(p)),
    ...(s && { ou: { genre: s.genre, nom: NOMS_EAU[s.genre], x: la.x, y: la.y, distance: s.distance, heures: s.distance / ALLURE } }),
    ...(raison && { raison }), ...(outre !== undefined && { outre }),
  };
}
/** Lue par `lireSoif` (`lectures.ts`). */
export function vueSoif(m: Monde): VueSoif | null {
  if (!m.sim.soif) return null;
  const { cruches: tenues, outres, ouvrage, repit } = m.sim.soif;
  const eau = eauDeChezSoi(m);
  const refus = refusOutre(m, ID_JOUEUR);
  return {
    cruches: tenues, outres, outrePleine: gorgeesDOutre(m, GORGEES.outre), jours: joursDEau(m),
    gens: [...siens(m)].sort((a, b) => Number(b.id === ID_JOUEUR) - Number(a.id === ID_JOUEUR)).map((p) => buveur(m, p)),
    reserves: reserves(m).map((c) => ({ id: c.id, x: c.but.x, y: c.but.y, gorgees: c.gorgees, plein: Math.max(c.plein, c.gorgees), ...(m.sim.personnes.some((p) => p.activite.cle === `${CLE}cruche/${c.id}`) && { enRoute: true as const }) })),
    ...(eau && { eau: { distance: eau.distance, ...eau.ou } }), ...(repit !== undefined && repit > m.sim.pas && { repit: Math.ceil((repit - m.sim.pas) / MINUTES_JOUR) }),
    ...(ouvrage && { ouvrage: { pour: ouvrage.pour, part: Math.min(1, ouvrage.fait / OUTRE.heures) } }), ...(refus && { refusOutre: refus }), ...(puitsCommande(m) && { puits: true as const }),
    ...(equipementLa(m) && { equipement: { objets: EQUIPEMENT_PUITS.objets, materiaux: EQUIPEMENT_PUITS.materiaux, pret: deQuoiCreuser(m) } }),
  };
}
/** La jauge seule, pour la barre du haut : 1, il a bien bu ; 0, à bout. Null : réglage éteint, ou personne de ce nom. Ne calcule rien d'autre. */
export function jaugeDeSoif(recu: EtatJeu, personneId: string = ID_JOUEUR): { nom: 'Eau'; part: number; mot: VueBuveur['mot'] } | null {
  const p = recu.simulation?.soif && !recu.simulation.seulement ? recu.simulation.personnes.find((x) => x.id === personneId) : undefined;
  return p ? { nom: 'Eau', part: 1 - soifDe(p), mot: motDe(soifDe(p)) } : null;
}
