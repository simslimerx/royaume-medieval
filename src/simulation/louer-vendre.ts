import { JOURS_ANNEE } from '../carte/contrat';
import type { EtatJeu, Masque } from '../jeu/contrat';
import { type PlanMaison, prixCase } from '../modele';
import { boiteMaison, contoursMonde } from '../modele/etat';
import { contient } from '../modele/geometrie';
import { casesDes, contientCase, masqueVide, nombreCases } from '../modele/masque';
import { rayonGenant, segmentsTrace } from '../modele/regles';
import type { Vec } from '../rendu/contrat';
import { valeurDeLaMaison } from './avoir';
import { estFait } from './bati';
import { LOYER, METIERS_FAMILLES, PARCELLE, VENUE } from './donnees/familles';
import { POIDS } from './donnees/impots';
import type { Famille, TerreFamille } from './familles-etat';
import { changer, comptantDe, eauDe, examiner, installer, loger, pretAEntendre, produitDe, refusLogement, trouver } from './familles';
import { tauxVoulus, vitIci } from './familles-compte';
import { valeurMaison } from './familles-maisons';
import type { Parcelle } from './familles-plans';
import { MINUTES_JOUR, type Monde, entrees } from './monde';
import { RACHAT, prixConseille, repondreRachat } from './rachat';
import { type ResultatTache, commander } from './taches';
import { ecrireZones, estATous, lesZones, zonesDuMonde } from './terres';
import { partirDIci, prendreMaison } from './village';
import { type SorteZone, type Zone, prendreZone, rendreZone, zoneDe } from './zones';
import { coinDeMaison } from './zones-formes';

/**
 * LOUER ET VENDRE une terre peinte (étape 6 des zones). `zones.ts` dit qui a quel droit, `zones-formes.ts` où l'on bâtit, `rachat.ts` ce que vaut une
 * offre ; ici on relie tout cela aux familles. Une famille prend une zone entière : dans la maison du joueur qui s'y trouve, sinon sur le plus grand
 * rectangle libre, où elle bâtit. Sans `simulation.terres`, rien de tout cela ne sert : la parcelle se trace à la main, comme avant.
 */
type ALouer = Extract<SorteZone, 'louer' | 'vendre'>;
export const seDonne = (z: Pick<Zone, 'sorte'>): z is Zone & { sorte: ALouer } => z.sorte === 'louer' || z.sorte === 'vendre';
const nombre = (n: number): string => String(Math.round(n)).replace(/\B(?=(\d{3})+$)/g, '\u202f');

// ───────────── Les prix ─────────────

/** On accepte jusqu'à tant de plus que le prix conseillé : le même « au plus » que pour un rachat. */
const VENTE_AU_PLUS = 1 + RACHAT.auPlus;
/** Ce que gagne la moins riche des familles qui passent : le loyer conseillé doit convenir à toutes. */
const GAIN_MINIMUM = Math.min(...METIERS_FAMILLES.map((x) => x.produit));
const casesDu = (m: Masque): Iterable<{ x: number; y: number }> => casesDes(m.lignes.entries());
const sols = new WeakMap<Masque, number>();
/** Une terre vaut toujours pareil : on ne la compte qu'une fois. */
const valeurDuSol = (etat: EtatJeu, m: Masque): number => { let s = sols.get(m); if (s === undefined) { s = 0; for (const c of casesDu(m)) s += prixCase(etat, c.x, c.y); sols.set(m, s); } return s; };
export interface Conseil { /** À louer : pas un loyer n'est porté avant le rang de paysan libre. */ plusTard?: true; conseille: number; /** Au-delà, personne ne vient. */ auPlus: number }
/** Le prix que le jeu conseille. À vendre : la terre, et la maison du joueur qui s'y trouve. À louer, pour un an : la part de la page Impôts, sur ce que gagne une famille modeste. */
export function conseilPrix(etat: EtatJeu, sorte: ALouer, masque: Masque): Conseil {
  if (sorte === 'vendre') {
    const conseille = Math.max(1, Math.round(valeurDuSol(etat, masque) + maisonsDans(etat, masque).reduce((s, h) => s + valeurDeLaMaison(etat, h.maison.id), 0)));
    return { conseille, auPlus: Math.floor(conseille * VENTE_AU_PLUS) };
  }
  const auPlus = Math.floor((GAIN_MINIMUM * POIDS.supportable) / 100);
  return { conseille: Math.min(auPlus, Math.round((GAIN_MINIMUM * (tauxVoulus(etat.simulation?.familles).loyer || LOYER.taux * 100)) / 100)), auPlus, ...((etat.simulation?.richesse?.rang ?? 1) < LOYER.rang && { plusTard: true as const }) };
}

// ───────────── Ce qu'il y a dans une zone ─────────────

/** Les maisons du joueur que la zone touche ; `entiere` : elle les couvre tout à fait. */
function maisonsDans(etat: EtatJeu, masque: Masque): { maison: PlanMaison; entiere: boolean }[] {
  return etat.maisons.flatMap((h) => {
    const [b, contours] = [boiteMaison(h), contoursMonde(h)];
    let [dedans, tout] = [0, 0];
    for (let y = Math.floor(b.y0); y < Math.ceil(b.y1); y++) for (let x = Math.floor(b.x0); x < Math.ceil(b.x1); x++) {
      if (!contours.some((k) => contient(k, { x: x + 0.5, y: y + 0.5 }))) continue;
      tout++;
      if (contientCase(masque, x, y)) dedans++;
    }
    return dedans ? [{ maison: h, entiere: dedans === tout }] : [];
  });
}
/** Ce qu'une famille y trouverait : une maison toute faite, ou le rectangle où bâtir ; `raison` : pourquoi personne ne la prendra. */
export type Accueil = { maisonId: string } | { parcelle: Parcelle } | { raison: string };
function examinerZone(etat: EtatJeu, masque: Masque): Accueil {
  const sim = etat.simulation!;
  const dans = (p: Vec): boolean => contientCase(masque, Math.floor(p.x), Math.floor(p.y));
  const maisons = maisonsDans(etat, masque);
  if (maisons.some((h) => !h.entiere)) return { raison: 'Une maison n’est peinte qu’à moitié : peins-la toute, ou pas du tout.' };
  if (maisons.length > 1) return { raison: 'Il y a plusieurs maisons ici : peins une zone pour chacune.' };
  const maisonId = maisons[0]?.maison.id;
  const refus = maisonId === undefined ? null : refusLogement(etat, maisonId);
  if (refus) return { raison: refus };
  // Il arriverait chez eux, et le joueur ne pourrait plus le reprendre.
  if (maisonId !== undefined && etat.meubles.some((x) => x.maisonId === maisonId && !estFait(etat, x.id))) return { raison: 'Un meuble n’y est pas encore posé : attends, ou enlève-le.' };
  // Ce qui est à toi ne se donne pas avec la terre : tu n'y aurais plus accès.
  if (sim.stocks.some((s) => s.genre !== 'foyer' && s.etage === undefined && dans(s) && entrees(s.contenu).some(([r, q]) => q > 0.01 && !estATous(s, r)))) return { raison: 'Tes affaires y sont encore : fais-les ranger ailleurs d’abord.' };
  if ([...(sim.parcelles ?? []), ...(sim.elevage?.pres ?? [])].some((p) => p.cases.some((c) => contientCase(masque, c.x, c.y)))) return { raison: 'Un de tes champs ou de tes prés est dedans : peins à côté.' };
  if (maisonId !== undefined) return { maisonId };
  const cases = [...casesDu(masque)];
  let [x0, y0, x1, y1] = [Infinity, Infinity, -Infinity, -Infinity];
  for (const c of cases) [x0, y0, x1, y1] = [Math.min(x0, c.x), Math.min(y0, c.y), Math.max(x1, c.x + 1), Math.max(y1, c.y + 1)];
  const faute = examiner(etat, { x0, y0, x1, y1 });
  const lignes: number[][] = masqueVide(masque.largeur, masque.hauteur).lignes.map(() => []);
  for (const c of cases.sort((p, q) => p.y - q.y || p.x - q.x)) if (faute(c) === null) { const l = lignes[c.y]!; if (l.at(-1) === c.x) l[l.length - 1] = c.x + 1; else l.push(c.x, c.x + 1); }
  const parcelle = coinDeMaison({ ...masque, lignes }, PARCELLE.cote);
  if (!parcelle) return { raison: `Il faut ${PARCELLE.cote} m sur ${PARCELLE.cote} de terre libre : agrandis-la, ou enlève ce qui gêne.` };
  const eau = eauDe(etat, { x: parcelle.x + parcelle.l / 2, y: parcelle.y + parcelle.h / 2 }, 200);
  return !eau || eau.distance > VENUE.eau ? { raison: `C’est trop loin de l’eau : il en faut à moins de ${VENUE.eau} m.` } : { parcelle };
}
const vus = new WeakMap<Zone, { de: readonly unknown[]; r: Accueil }>();
/** Le même examen, gardé une heure tant que rien n'a bougé autour : l'écran le demande à chaque image. */
export function accueilDe(etat: EtatJeu, z: Zone): Accueil {
  const sim = etat.simulation!;
  const de = [Math.floor(sim.pas / 60), etat.maisons, etat.exterieurs, etat.traces, etat.dallages, etat.carte, sim.parcelles, sim.elevage?.pres, sim.familles?.familles.length, sim.familles?.laissees, sim.chantiers.length, etat.meubles, sim.faits];
  const vu = vus.get(z);
  if (vu && vu.de.every((x, i) => x === de[i])) return vu.r;
  const r = examinerZone(etat, z.masque);
  vus.set(z, { de, r });
  return r;
}
/** Une zone que l'on est en train de peindre : son prix conseillé, et ce qui retiendrait les familles d'y venir. Rien n'est gardé. */
export function essayerZone(etat: EtatJeu, sorte: ALouer, cases: readonly { x: number; y: number }[]): Conseil & { raison?: string } {
  const { possede } = etat.carte!;
  const lignes: number[][] = masqueVide(possede.largeur, possede.hauteur).lignes.map(() => []);
  for (const c of [...cases].sort((p, q) => p.y - q.y || p.x - q.x)) { const l = lignes[c.y]!; if (l.at(-1) === c.x) l[l.length - 1] = c.x + 1; else l.push(c.x, c.x + 1); }
  const masque = { ...possede, lignes };
  const a = examinerZone(etat, masque);
  return { ...conseilPrix(etat, sorte, masque), ...('raison' in a && { raison: a.raison }) };
}
/** La terre où bâtir, pas plus grande que ce qu'ils peuvent tenir : le reste de la zone est leur jardin. */
function aLeurTaille(p: Parcelle, f: Pick<Famille, 'surface'>): Parcelle {
  let { l, h } = p;
  while (l * h > f.surface * PARCELLE.trop && Math.max(l, h) > PARCELLE.cote) if (l >= h) l--; else h--;
  return { ...p, l, h };
}

// ───────────── Une famille se présente ─────────────

const prixDe = (etat: EtatJeu, z: Zone & { sorte: ALouer }): number => z.prix ?? conseilPrix(etat, z.sorte, z.masque).conseille;
/** Pourquoi ces gens-là n'en veulent pas à ce prix ; null : il leur va. */
function tropCher(etat: EtatJeu, z: Zone & { sorte: ALouer }, f: Famille): string | null {
  const prix = prixDe(etat, z);
  if (z.sorte === 'louer') return prix * 100 > produitDe(f) * POIDS.supportable ? 'Le loyer est trop haut pour eux.' : null;
  if (prix > conseilPrix(etat, 'vendre', z.masque).auPlus) return 'Le prix est trop haut.';
  return comptantDe(f, prix).peutAcheter ? null : `Ils n’ont que ${nombre(f.bourse)} pièces : il en faut ${nombre(comptantDe(f, prix).comptant)}, le tiers du prix.`;
}
/** La zone qu'ils demandent : une de celles qui leur vont, selon leur rang d'arrivée. `raison` : pourquoi aucune ne va. */
function zonePour(etat: EtatJeu, zones: readonly Zone[], f: Famille): { zone: Zone & { sorte: ALouer }; accueil: Exclude<Accueil, { raison: string }> } | { raison: string } | null {
  const libres = zones.filter(seDonne).filter((z) => z.famille === undefined).sort((a, b) => (a.id < b.id ? -1 : 1));
  if (!libres.length) return null;
  let raison = '';
  const bonnes = libres.flatMap((zone) => {
    const accueil = accueilDe(etat, zone);
    const non = 'raison' in accueil ? accueil.raison : tropCher(etat, zone, f);
    if (non !== null || 'raison' in accueil) { raison ||= non!; return []; }
    return [{ zone, accueil }];
  });
  return bonnes.length ? bonnes[f.numero % bonnes.length]! : { raison };
}
/** Le matin, avant de se mettre en route : y a-t-il une zone pour eux ? */
export const uneZonePour = (m: Monde, f: Famille): boolean => { const r = m.sim.terres && zonePour(m.etat, zonesDuMonde(m) ?? [], f); return !!r && 'zone' in r; };

export interface OffreDeZone { zoneId: string; sorte: ALouer; surface: number; /** Le prix, ou le loyer d'un an. */ prix: number; /** À vendre : ce qu'ils paient tout de suite. */ comptant: number; /** Dans ta maison ; sinon ils bâtissent. */ maison: boolean; ou: Vec; phrase: string }
/** Ce que demandent ceux qui attendent ta réponse ; `raison` : ce qui les en empêche. Null : dans ce pays, la terre se trace à la main. */
export function lireOffre(etat: EtatJeu, f: Famille): OffreDeZone | { raison: string } | null {
  const zones = lesZones(etat);
  if (!zones || !pretAEntendre(f)) return null;
  const r = zonePour(etat, zones, f);
  if (!r) return { raison: 'Peins une zone à louer ou à vendre : ils la regarderont.' };
  if ('raison' in r) return r;
  const { zone, accueil } = r;
  const [prix, surface] = [prixDe(etat, zone), nombreCases(zone.masque)];
  const { comptant } = comptantDe(f, prix);
  const ou = milieuDe(zone.masque);
  const quoi = 'maisonId' in accueil ? `ta maison et ses ${surface} m²` : `ta terre de ${surface} m²`;
  const phrase = zone.sorte === 'louer' ? `Ils veulent louer ${quoi}, pour ${nombre(prix)} pièces par an${(etat.simulation?.richesse?.rang ?? 1) < LOYER.rang ? ', dès que tu seras paysan libre' : ''}.`
    : `Ils veulent acheter ${quoi}, ${nombre(prix)} pièces${comptant < prix ? ` : ${nombre(comptant)} tout de suite, le reste sur leur récolte, en deux ans` : ''}.`;
  return { zoneId: zone.id, sorte: zone.sorte, surface, prix, comptant, maison: 'maisonId' in accueil, ou, phrase };
}
/** Une case de la zone, vers le milieu. */
function milieuDe(m: Masque): Vec { const l = [...casesDu(m)]; const c = l[Math.floor(l.length / 2)]!; return { x: c.x + 0.5, y: c.y + 0.5 }; }
/** « Accepter » : ils prennent cette zone, au prix que tu as mis. */
export const accepterFamille = (recu: EtatJeu, id: string): ResultatTache =>
  commander(recu, (m) => {
    const f = trouver(m, id);
    if (!pretAEntendre(f)) return { raison: 'Ils ne sont plus là.' };
    const r = zonePour(m.etat, zonesDuMonde(m) ?? [], f);
    if (!r) return { raison: 'Peins d’abord une zone à louer ou à vendre.' };
    if ('raison' in r) return r;
    const { zone: z, accueil } = r;
    const vendre = z.sorte === 'vendre';
    const prix = prixDe(m.etat, z);
    const conclu = { prix: vendre ? prix : 0, ...(!vendre && { loyer: prix }) };
    const dit = 'maisonId' in accueil ? loger(m, f, accueil.maisonId, vendre, conclu) : installer(m, f, vendre ? 'vendue' : 'loue', aLeurTaille(accueil.parcelle, f), conclu);
    const ici = !('raison' in dit) && vendre ? trouver(m, id) : undefined;
    if (ici?.terre) changer(m, { ...ici, terre: { ...ici.terre, convenu: prix } });
    // Ils ont pu s'en retourner, à cause de ton habit : la zone reste libre.
    if (!('raison' in dit) && trouver(m, id)?.terre) ecrireZones(m, prendreZone(zonesDuMonde(m)!, z.id, id, !('maisonId' in accueil)));
    return dit;
  });

// ───────────── Une famille s'en va ─────────────

const saPlace = (etat: EtatJeu, t: TerreFamille): Vec | null => {
  if (t.parcelle) return { x: t.parcelle.x + t.parcelle.l / 2, y: t.parcelle.y + t.parcelle.h / 2 };
  const h = etat.maisons.find((x) => x.id === t.maisonId);
  if (!h) return null;
  const b = boiteMaison(h);
  return { x: (b.x0 + b.x1) / 2, y: (b.y0 + b.y1) / 2 };
};
/** Une fois par heure : partie, elle rend sa zone ; une famille qui reprend la maison laissée là prend la zone avec. */
export function tenirLesPrises(m: Monde): void {
  let zones = zonesDuMonde(m);
  if (!zones?.some(seDonne)) return;
  const avant = zones;
  const chezElles = (m.sim.familles?.familles ?? []).filter((f) => f.terre);
  for (const z of zones) if (z.famille !== undefined && !chezElles.some((f) => f.id === z.famille)) zones = rendreZone(zones, z.id);
  for (const f of chezElles) {
    if (zones.some((z) => z.famille === f.id)) continue;
    const ici = saPlace(m.etat, f.terre!);
    const z = ici && zoneDe(zones, ici);
    if (z && seDonne(z) && z.famille === undefined) zones = prendreZone(zones, z.id, f.id, !!f.terre!.parcelle);
  }
  if (zones !== avant) ecrireZones(m, zones);
}

// ───────────── Chez eux ─────────────

const memePose = (a: { x: number; y: number; type: string; angle?: number }, b: typeof a): boolean => a.x === b.x && a.y === b.y && a.type === b.type && a.angle === b.angle;
/** Ce geste a-t-il touché à une zone prise ? Vendue, ou bâtie par eux : rien n'y bouge. Louée avec ta maison : les murs seulement, jamais les meubles ni les affaires. */
export function empieteSurUneZone(avant: EtatJeu, apres: EtatJeu): string | null {
  const prises = lesZones(avant)?.filter((z) => z.famille !== undefined);
  if (!prises?.length) return null;
  const change = <T extends { id: string }>(a: readonly T[] = [], b: readonly T[] = [], pareil?: (p: T, q: T) => boolean): T[] => {
    if (a === b) return [];
    const [la, lb] = [new Map(a.map((x) => [x.id, x])), new Map(b.map((x) => [x.id, x]))];
    const autre = (x: T, l: Map<string, T>): boolean => { const y = l.get(x.id); return !y || (y !== x && !pareil?.(x, y)); };
    return [...a.filter((x) => autre(x, lb)), ...b.filter((x) => autre(x, la))];
  };
  interface Touche { x0: number; y0: number; x1: number; y1: number }
  const autour = (x: number, y: number, r: number): Touche => ({ x0: x - r, y0: y - r, x1: x + r, y1: y + r });
  const murs: Touche[] = [
    ...[...change(avant.maisons, apres.maisons), ...change(avant.enceintes, apres.enceintes)].map(boiteMaison),
    ...[...change(avant.traces, apres.traces)].flatMap((t) => segmentsTrace(t).map(([a, b]) => ({ x0: Math.min(a.x, b.x), y0: Math.min(a.y, b.y), x1: Math.max(a.x, b.x), y1: Math.max(a.y, b.y) }))),
  ];
  const meubles = change(avant.meubles, apres.meubles, memePose);
  const affaires: Touche[] = [...change(avant.exterieurs, apres.exterieurs, memePose).map((x) => autour(x.x, x.y, Math.min(1, rayonGenant(x)))), ...meubles.filter((x) => x.maisonId === null).map((x) => autour(x.x, x.y, 0.2))];
  const terrain = avant.carte?.possede !== apres.carte?.possede;
  const dalles = avant.dallages !== apres.dallages;
  const solEn = (e: EtatJeu, x: number, y: number): string => [[0, 0], [1, 0], [0, 1], [1, 1]].map(([i, j]) => e.dallages?.find((q) => contientCase(q.cases, 2 * x + i!, 2 * y + j!))?.sol ?? '').join();
  if (!dalles && !murs.length && !affaires.length && !meubles.length && !terrain) return null;
  const touche = (z: Zone, l: readonly Touche[]): boolean => l.some((b) => { for (let y = Math.floor(b.y0); y <= Math.floor(b.y1); y++) for (let x = Math.floor(b.x0); x <= Math.floor(b.x1); x++) if (contientCase(z.masque, x, y)) return true; return false; });
  for (const z of prises) {
    const f = avant.simulation?.familles?.familles.find((x) => x.id === z.famille);
    if (!f) continue;
    const dedans = f.terre?.maisonId !== undefined && meubles.some((x) => x.maisonId === f.terre!.maisonId);
    if (f.terre?.maisonId !== undefined && avant.maisons.some((h) => h.id === f.terre!.maisonId) && !apres.maisons.some((h) => h.id === f.terre!.maisonId)) return `Les ${f.nom} vivent dans cette maison : tu ne peux pas l’enlever.`;
    if (terrain) for (const c of casesDu(z.masque)) if (!contientCase(apres.carte!.possede, c.x, c.y)) return `Les ${f.nom} vivent sur cette terre : tu ne peux pas la rendre.`;
    if (dalles && (z.sorte === 'vendre' || z.leurMaison)) for (const c of casesDu(z.masque)) if (solEn(avant, c.x, c.y) !== solEn(apres, c.x, c.y)) return `Cette terre est aux ${f.nom} : tu ne peux rien y changer.`;
    if (z.sorte === 'louer' && !z.leurMaison) { if (dedans || touche(z, affaires)) return `Chez les ${f.nom}, tu peux changer les murs, mais pas les meubles ni les affaires.`; } else if (dedans || touche(z, murs) || touche(z, affaires)) return z.sorte === 'vendre' ? `Cette terre est aux ${f.nom} : tu ne peux rien y changer.` : `Les ${f.nom} ont bâti ici eux-mêmes : tu ne peux rien y changer.`;
  }
  return null;
}
/** Le nom de ceux chez qui le joueur n'entre pas : la maison est vendue. Null : il entre. */
export function maisonFermee(etat: EtatJeu, p: Vec): string | null {
  const z = lesZones(etat) && zoneDe(lesZones(etat)!, p);
  if (!z || z.famille === undefined || z.sorte !== 'vendre') return null;
  const f = etat.simulation?.familles?.familles.find((x) => x.id === z.famille);
  const h = etat.maisons.find((x) => x.id === f?.terre?.maisonId);
  return f && h && contoursMonde(h).some((k) => contient(k, p)) ? f.nom : null;
}

// ───────────── Racheter ─────────────

const vendue = (f: Famille): boolean => f.terre?.facon === 'vendue' || !!f.terre?.vendue;
const saZone = (zones: readonly Zone[] | null, f: Famille): Zone | undefined => zones?.find((z) => z.famille === f.id && z.sorte === 'vendre');
export interface VueRachat { /** Le prix conseillé : le moins qu'ils acceptent. */ conseille: number; /** Ce qu'ils te doivent encore, retiré de ce que tu paies. */ du: number; /** Ils viennent de refuser : jours avant de redemander. */ attendre: number }
/** De quoi racheter une terre vendue ; null : elle ne se rachète pas. */
export function lireRachat(etat: EtatJeu, f: Famille): VueRachat | null {
  const z = vitIci(f) && vendue(f) ? saZone(lesZones(etat), f) : undefined;
  if (!z || !vitIci(f)) return null;
  const { pas } = etat.simulation!;
  const t = f.terre!;
  const valeur = valeurDuSol(etat, z.masque) + (t.maisonId === undefined ? valeurMaison(etat, f) : valeurDeLaMaison(etat, t.maisonId));
  const depuis = t.refus === undefined ? null : (pas - t.refus) / MINUTES_JOUR;
  return {
    // Jamais moins que ce qu'ils ont payé : vendre au plus cher puis racheter aussitôt rapporterait des pièces.
    conseille: Math.max(Math.ceil(t.prix ?? 0), Math.ceil(t.convenu ?? 0), prixConseille(valeur, (pas - t.depuis) / (JOURS_ANNEE * MINUTES_JOUR), f.compte.bonheur)), du: Math.ceil(t.du ?? 0),
    attendre: depuis === null ? 0 : Math.max(0, Math.ceil(RACHAT.redemander - depuis)),
  };
}
/** Ce que le joueur sort vraiment de sa bourse pour cette offre. */
export const aPayer = (offre: number, v: Pick<VueRachat, 'du'>): number => Math.max(0, Math.round(offre) - v.du);
/** « Offrir » : au prix conseillé ou plus, ils acceptent, et s'en vont ; la terre et la maison sont de nouveau à lui. Moins : ils refusent, et s'en souviennent douze jours. */
export const racheterTerre = (recu: EtatJeu, id: string, offre: number): ResultatTache =>
  commander(recu, (m) => {
    const f = trouver(m, id);
    const v = f && lireRachat(m.etat, f);
    if (!f || !v || !vitIci(f)) return { raison: 'Cette terre ne se rachète pas.' };
    const prix = aPayer(offre, v);
    if (prix > m.sim.pieces) return { raison: `Il te manque ${nombre(Math.ceil(prix - m.sim.pieces))} pièces.` };
    const r = repondreRachat(offre, v.conseille, Infinity, f.terre!.refus === undefined ? null : (m.sim.pas - f.terre!.refus) / MINUTES_JOUR);
    if (!r.oui) {
      if (v.attendre) return { raison: r.raison };
      changer(m, { ...f, terre: { ...f.terre!, refus: m.sim.pas } });
      return { avis: `Les ${f.nom} refusent : ils en veulent ${nombre(v.conseille)} pièces au moins. Tu pourras redemander dans ${RACHAT.redemander} jours.` };
    }
    const z = saZone(zonesDuMonde(m), f)!;
    partirDIci(m, f, 'rachat');
    const l = m.sim.familles!.laissees?.find((x) => x.id === `laissee-${f.numero}`);
    if (l) prendreMaison(m, l, prix);
    ecrireZones(m, rendreZone(zonesDuMonde(m)!, z.id));
    return { avis: `Les ${f.nom} acceptent${prix ? ` ${nombre(prix)} pièces` : ''}, et s’en vont. Cette terre est de nouveau à toi.` };
  });
