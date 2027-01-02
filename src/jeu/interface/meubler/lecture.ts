import type { EntreeCatalogue } from '../../../catalogue/index';
import { ficheExterieur } from '../../../donnees/exterieur';
import { METIERS } from '../../../donnees/metiers';
import { D_ATELIER, type EffetMeuble, MEUBLES, OU_SE_FAIT } from '../../../donnees/meubles';
import { ficheMobilier } from '../../../donnees/mobilier';
import { type IdRessource, RESSOURCES, estBrute } from '../../../donnees/ressources';
import { nombre, quantiteEnClair, recetteExterieur, recetteMeuble } from '../../../economie';
import { SOMMEIL } from '../../../simulation/donnees/besoins';
import { ABRIS, SANS_METIER } from '../../../simulation/donnees/chantiers';
import { CUISINIER, FEUX, IDS_RECETTES, RECETTES_CUISINE } from '../../../simulation/donnees/cuisine';
import { EAU } from '../../../simulation/donnees/eau';
import { POULAILLER, RUCHES } from '../../../simulation/donnees/elevage';
import { ATELIERS, type IdAtelier, RECETTES_FOUR, type RecetteFour } from '../../../simulation/donnees/fours';
import { FORGE, MEULE_AFFUTER, REPARER_OUTIL } from '../../../simulation/donnees/outils';
import { FOURNEES, PLAT_AU_GARDE_MANGER, RANGEMENT, SALE, lieuDuType } from '../../../simulation/donnees/rangement';
import { BAIN, BAINS, BEAUTE, BOIS_SEC, ETUDE, LITS, SAISIE, SEL, TABLE, TRIES, VEILLEE } from '../../../simulation/donnees/roles';
import { BOIS_DU_POELE, MIEUX, MONTEE_POULIE, RAYON_DU_CHAT, sorteRiche } from '../../../donnees/richesses-meubles';
import { placesDuLit, sommeilRiche } from '../../../simulation/meubles-riches';
import { LANTERNES } from '../../../simulation/donnees/lanternes';
import { LIT_POUR_DEUX } from '../../../simulation/donnees/lignee';
import { EPOUVANTAIL } from '../../../simulation/donnees/travaux';
import { accepteIci, capaciteIci, minerauxRanges } from '../../../simulation/stocks';
import type { EtatJeu } from '../../contrat';
import { devisObjet, etatCarte } from '../devis';
import { devisAuMetre, lireTresor } from '../lectures';
import { auxNiveaux, offre, offreCle } from '../tiroirs/offre';
import { usageDe } from '../utilite';
import { nommerPlutot, vit } from './donnees';

/** Le petit « i » : ce que fait un meuble, ce que l'on y range, et ce qu'il coûte. Tout est lu dans les fiches et les règles. Sans DOM. */

export interface LigneRangee {
  ressource: IdRessource;
  /** « paniers de légumes » ; seule, avec son compte : « 12 outils ». */
  texte: string;
}
export interface LignePrixInfo {
  ressource: IdRessource;
  /** « 6 planches ». */
  texte: string;
  /** « tu en as 2 » ; vide en Atelier. */
  la: string;
  manque: boolean;
}
export interface LectureMeuble {
  nom: string;
  usage: string;
  /** `phrase` : combien, ou pourquoi rien. */
  rangement: { phrase: string; lignes: LigneRangee[] };
  /** Ce qu'il change, une phrase chacun ; vide : rien de plus. */
  effets: string[];
  prix: { lignes: LignePrixInfo[]; /** « Tu peux le faire toi-même », « environ 2 jours de travail » ; une phrase chacun. */ phrases: string[]; /** Pourquoi on ne saurait pas le faire aujourd'hui. */ raison?: string };
}

const enumerer = (l: readonly string[], et = 'et'): string => (l.length < 2 ? l.join('') : `${l.slice(0, -1).join(', ')} ${et} ${l.at(-1)}`);
const pourCent = (x: number): string => `${Math.round(x * 100)} %`;
const AN = 48;
const jours = (n: number): string => (n >= AN && n % AN === 0 ? `${n / AN} an${n > AN ? 's' : ''}` : `${nombre(n)} jour${n > 1 ? 's' : ''}`);
const majuscule = (t: string): string => t.charAt(0).toUpperCase() + t.slice(1);
const un = (metier: keyof typeof METIERS): string => `un ${METIERS[metier].nom}`;

/** Un morceau brut se montre avec ce qu'il donne. */
const DONNE: Readonly<Partial<Record<IdRessource, string>>> = { lapis_brut: 'lapis_lazuli', emeraude_brute: 'emeraude', diamant_brut: 'diamant' };
/** Le joueur peut-il connaître cette ressource ? Comme au catalogue : ni ce que rien ne donne encore, ni ce qui est bien au-dessus de son niveau. */
export function ressourceConnue(etat: EtatJeu, r: IdRessource): boolean {
  if (estBrute(r) && !minerauxRanges(etat)) return false;
  return offreCle(etat, `matiere/${DONNE[r] ?? r.replace(/^minerai_/, '')}`).visible;
}
/** Les ressources que ce meuble accepte dans ce pays, et que le joueur connaît. */
export const ressourcesDe = (etat: EtatJeu, type: string): IdRessource[] =>
  (capaciteIci(etat, type) ? (Object.keys(RESSOURCES) as IdRessource[]).filter((r) => accepteIci(etat, type, r) && ressourceConnue(etat, r)) : []);

function lireRangement(etat: EtatJeu, type: string): LectureMeuble['rangement'] {
  const c = capaciteIci(etat, type);
  const tresor = MEUBLES[type]?.capacite;
  // Les pièces s'y comptent toutes seules : rien à porter.
  if (tresor && 'or' in tresor) {
    const pieces = `Garde ${nombre(tresor.or)} pièces à l’abri, sans rien à y porter.`;
    // Maisons allumées : ses places à part, pour de vrais bijoux.
    return c ? { phrase: `${pieces} À part : ${c.quantite > 1 ? `${nombre(c.quantite)} places` : 'une place'} pour tes bijoux et tes pierres fines.`, lignes: [] } : { phrase: pieces, lignes: [] };
  }
  const l = ressourcesDe(etat, type);
  if (!c || !l.length) return { phrase: 'On n’y range rien.', lignes: [] };
  if (l.length === 1) return { phrase: '', lignes: [{ ressource: l[0]!, texte: quantiteEnClair(l[0]!, c.quantite) }] };
  // Des cases : une seule sorte dans chacune.
  if (c.cases) return { phrase: c.cases === 1 ? `Une case de ${nombre(c.quantite)}, d’une seule sorte à la fois :` : `${nombre(c.cases)} cases de ${nombre(c.quantite / c.cases)}, une seule sorte par case :`, lignes: l.map((r) => ({ ressource: r, texte: RESSOURCES[r].compte[1] })) };
  return { phrase: `${nombre(c.quantite)} en tout, au choix ou mélangés :`, lignes: l.map((r) => ({ ressource: r, texte: RESSOURCES[r].compte[1] })) };
}

const portee = (e: EffetMeuble): string => (e.rayon === undefined ? '' : `, à ${nombre(e.rayon)} m au plus`);
/** Ce que change chaque petit avantage. `support` : c'est au modèle, on n'en dit rien. */
const DITS: Readonly<Record<EffetMeuble['genre'], ((e: EffetMeuble) => string) | null>> = {
  epargne_bois: (e) => `Le feu voisin brûle ${pourCent(e.valeur)} de bois en moins${portee(e)}.`,
  rations: (e) => `Les plats cuits à côté nourrissent ${pourCent(e.valeur)} de plus${portee(e)} du feu.`,
  aromates: (e) => `La cuisine demande ${pourCent(e.valeur)} d’herbes en moins${portee(e)} du feu.`,
  entrain_boisson: (e) => `De la bière ou du vin dedans : on mange de meilleure humeur à côté${portee(e)}.`,
  gout: (e) => `Les repas pris à côté ont meilleur goût${portee(e)}.`,
  temps_cuisine: (e) => `On cuisine ${pourCent(e.valeur)} plus vite${portee(e)} du feu.`,
  entrain_reveil: () => 'On se lève de meilleure humeur dans cette maison.',
  support: null,
  chaleur: (e) => `Chauffe ${pourCent(e.valeur)} mieux qu’un feu ordinaire.`,
  sante: (e) => `Les malades guérissent plus vite à côté${portee(e)}.`,
  prestige: () => 'Donne du prestige à ton domaine.',
};
/** Ces avantages ne comptent que si l'on cuisine. */
const DE_CUISINE: ReadonlySet<EffetMeuble['genre']> = new Set(['rations', 'aromates', 'entrain_boisson', 'gout', 'temps_cuisine']);

function direFeu(etat: EtatJeu, type: string): string[] {
  const plats = IDS_RECETTES.filter((r) => RECETTES_CUISINE[r].feu !== 'aucun' && FEUX[type]?.includes(RECETTES_CUISINE[r].feu) && offreCle(etat, `plat/${r}`).visible);
  // Les plus riches d'abord : ce sont eux qui distinguent un four d'un simple foyer.
  const noms = [...plats].sort((a, b) => RECETTES_CUISINE[b].palier - RECETTES_CUISINE[a].palier).slice(0, 3).map((r) => RECETTES_CUISINE[r].nom.toLowerCase());
  return [`Chauffe la maison quand il fait froid, tant qu’il y reste des bûches.`, ...(noms.length ? [`On y cuit ${plats.length > noms.length ? `${plats.length} plats, dont ` : ''}${enumerer(noms)}.`] : [])];
}
function direAtelier(etat: EtatJeu, type: IdAtelier): string[] {
  const f = ATELIERS[type];
  const l = (Object.values(RECETTES_FOUR) as RecetteFour[]).filter((r) => r.atelier === type && !r.ancienne && (r.meuble !== undefined || ressourceConnue(etat, r.produit.ressource)) && (Object.keys(r.materiaux) as IdRessource[]).every((x) => ressourceConnue(etat, x)));
  const metiers = [...new Set(l.flatMap((r) => r.metiers))];
  return [
    ...(l.length > 3 ? [`On y fait : ${enumerer(l.map((r) => r.nom.toLowerCase()))}.`]
      : l.map((r) => `${enumerer((Object.entries(r.materiaux) as [IdRessource, number][]).map(([x, q]) => quantiteEnClair(x, q)))}${r.chaleur ? ' et du charbon' : ''} : ${r.meuble ? `une ${MEUBLES[r.meuble]!.nom.toLowerCase()}` : `jusqu’à ${quantiteEnClair(r.produit.ressource, r.produit.quantite)}`}.`)),
    ...(metiers.length ? [l.every((r) => r.metierObligatoire) ? `Il faut ${enumerer(metiers.map(un), 'ou')} pour s’en servir.` : `Mieux ou plus vite avec ${enumerer(metiers.map(un), 'ou')}.`] : []),
    ...(f.dedans ? ['À poser dans une pièce couverte.'] : []),
    ...(f.eau ? [`À poser à ${f.eau} m au plus d’un puits ou d’une rive.`] : []),
    ...(f.feu ? [`À poser à ${f.feu} m au plus d’un feu.`] : []),
    ...(f.loinDesToits ? [`À poser à ${f.loinDesToits} m au moins des toits${f.raisonDesToits ? `, ${f.raisonDesToits}` : ''}.`] : []),
  ];
}
/** Ce que l'on gagne à y ranger des vivres : l'exemple où cela se voit le mieux. */
function direGarde(etat: EtatJeu, type: string): string[] {
  const garde = (r: IdRessource): number => SALE[type]?.[r] ?? RANGEMENT[r]!.durees[lieuDuType(type)];
  const l = ressourcesDe(etat, type).filter((r) => RANGEMENT[r] && garde(r) > RANGEMENT[r]!.durees.dehors).sort((a, b) => garde(b) / RANGEMENT[b]!.durees.dehors - garde(a) / RANGEMENT[a]!.durees.dehors);
  const f = FOURNEES[type];
  const p = PLAT_AU_GARDE_MANGER;
  return [
    ...l.slice(0, 2).map((r) => `${RESSOURCES[r].nom} : se garde ${jours(garde(r))}, au lieu de ${jours(RANGEMENT[r]!.durees.dehors)} par terre dehors.`),
    ...(f ? [`On y ${f.quoi === 'frais' ? 'fume la viande et le poisson' : 'sèche les herbes'}, ${f.parFournee} à la fois${f.bois ? `, avec ${quantiteEnClair('bois', f.bois)}` : ''}.`] : []),
    ...(p.types.includes(type) ? [`Un plat déjà cuit s’y garde ${jours(p.heures / 24)}, si le feu est à ${p.rayon} m au plus.`] : []),
  ];
}
const signe = (x: number): string => `${x < 0 ? '−' : '+'}${nombre(Math.abs(Math.round(x * 1000)) / 10)} %`;
/** Le rôle de ce meuble (`simulation/roles.ts`), avec les chiffres des règles. Rien dans un pays où elles ne sont pas allumées. */
function direRole(etat: EtatJeu, type: string, dehors: boolean): string[] {
  if (vit(etat) && !etat.simulation?.roles) return [];
  if (dehors) return type === BOIS_SEC.type ? [`Son bois est sec : à moins de ${BOIS_SEC.rayon} m, les feux en brûlent ${pourCent(BOIS_SEC.part)} de moins.`]
    : type === 'tas_pierres' ? [`Les pierres y sont triées : à moins de ${TRIES.tas_pierres.rayon} m, on les taille et on les polit ${pourCent(TRIES.tas_pierres.moins)} plus vite.`]
    : type === 'tas_sable' ? [`L’argile y reste molle : à moins de ${TRIES.tas_sable.rayon} m, on remplit une meule ou un four de potier ${pourCent(TRIES.tas_sable.moins)} plus vite.`]
    : type === 'parc_minerai' ? [`Le minerai y est trié : à moins de ${TRIES.parc_minerai.rayon} m, on charge un four ${pourCent(TRIES.parc_minerai.moins)} plus vite.`] : [];
  const f = MEUBLES[type];
  if (!f) return [];
  const [bain, musique] = [BAINS[type], VEILLEE.instruments[type]];
  const tresor = f.capacite && 'or' in f.capacite ? lireTresor(etat) : null;
  return [
    ...(f.categorie === 'lit' && !sorteRiche(type) ? [((s, r) => `${s === 1 ? 'On y dort bien' : `On y récupère ${pourCent(s - 1)} plus vite que dans un lit de planches`}${r ? `, et l’on se lève avec ${signe(r)} d’entrain` : ''}.`)(LITS.sommeil[f.niveau - 1]!, LITS.reveil[f.niveau - 1]!)] : []),
    ...(f.categorie === 'table' ? [`Manger assis devant donne ${signe(TABLE.entrain + TABLE.parNiveau * (f.niveau - 1))} d’entrain à chaque repas. Il faut un siège contre elle.`, ((n) => `${n} personne${n > 1 ? 's' : ''} au plus autour.${n >= TABLE.noces ? ` Assez grande pour des noces : ${signe(TABLE.fete)} d’entrain pour tous.` : ''}`)(Math.max(1, Math.floor((2 * (f.l + f.h)) / TABLE.couvert)))] : []),
    ...(f.categorie === 'siege' ? [((n) => `${n > 1 ? `${n} personnes s’y assoient` : 'On s’y assoit'} pour manger, s’il touche une table. On s’y repose en même temps.`)(Math.max(1, Math.floor(Math.max(f.l, f.h) / TABLE.assise)))] : []),
    ...(bain ? [`Tous les ${BAIN.tous} jours, le soir, on s’y lave de soi-même : ${signe(bain.entrain)} d’entrain, et l’on tient ${pourCent(bain.sain - 1)} plus longtemps au froid avant un rhume.`, `Il faut de l’eau à moins de ${BAIN.eau} m, et une bûche au feu de la maison. Froid, il fait moitié moins de bien, et l’hiver on s’en passe.`] : []),
    ...(f.categorie === 'bureau' ? [`Qui dort dans cette maison apprend son métier ${pourCent(ETUDE.base + ETUDE.parNiveau * (f.niveau - 1))} plus vite. Les enfants y étudient aussi.`] : []),
    ...(musique ? [`Chaque soir à ${VEILLEE.heure} h : ${signe(musique)} d’entrain pour ceux qui dorment dans cette maison.`] : []),
    ...((SAISIE.coffres as readonly string[]).includes(type) ? ['Si tu ne rends pas un prêt, le prêteur ne prend rien de ce qui est dedans.'] : []),
    ...(tresor ? [`Si tu ne rends pas un prêt à temps, le prêteur n’y touche pas. ${tresor.abri ? `En tout, ${nombre(tresor.abri)} pièces sont à l’abri chez toi.` : 'Ce que tu as en plus peut être saisi.'}`] : f.capacite && 'or' in f.capacite ? ['Si tu ne rends pas un prêt à temps, le prêteur n’y touche pas. Ce que tu as en plus peut être saisi.'] : []),
    ...(f.usage ? [`${f.usage.postes > 1 ? `${f.usage.postes} personnes de plus peuvent` : 'Une personne de plus peut'} aider à cuisiner, à ${CUISINIER.plan} m au plus du feu, quand elles n’ont rien d’autre à faire.`.replace('quand elles n’ont', f.usage.postes > 1 ? 'quand elles n’ont' : 'quand elle n’a')] : []),
    ...((SEL.types as readonly string[]).includes(type) ? [`Avec du sel, la viande et le poisson se gardent moitié plus longtemps : un sac par an pour ${nombre(Math.round(1 / (SEL.parJour * AN)))} quartiers. Sans sel, rien ne change.`] : []),
    ...(f.niveau >= BEAUTE.niveau ? [`Un beau meuble : chaque sorte ajoute ${nombre(BEAUTE.parSorte)} point d’estime par jour au village (${nombre(BEAUTE.max)} au plus), et fait venir plus de gens.`] : []),
  ];
}
/** Ce que ce lit repose, par rapport à un lit de planches : pareil pour tous dans un pays sans le rôle des meubles. */
const reposDuLit = (etat: EtatJeu, type: string, niveau: number): number => (vit(etat) && !etat.simulation?.roles ? 1 : sommeilRiche(type) ?? LITS.sommeil[niveau - 1]!);
/** Ce que fait l'un des sept meubles neufs, avec les chiffres des règles ; et comment en avoir un plus riche. */
function direRiche(type: string): string[] {
  const s = sorteRiche(type);
  if (!s) return [];
  const plus = MIEUX[s.richesse];
  return [
    ...(s.famille === 'lits_superposes' && plus ? [`On y récupère ${pourCent(plus)} plus vite que dans les simples.`] : []),
    ...(s.famille === 'poele' ? [`Brûle ${pourCent(1 - BOIS_DU_POELE)} de bois en moins qu’un autre feu.`] : []),
    ...((s.famille === 'malle_basse' || s.famille === 'banc_coffre') && plus ? [`${pourCent(plus)} de place en plus que le simple.`] : []),
    ...(s.famille === 'panier_chat' ? [`Le chat garde le grain à ${nombre(Math.round(RAYON_DU_CHAT * (1 + plus) * 10) / 10)} m autour de lui, dans la même maison.`] : []),
    ...(s.famille === 'poulie' ? [`Les charges montent au grenier ${nombre(Math.round(MONTEE_POULIE * (1 + plus) * 10) / 10)} fois plus vite.`] : []),
    ...(s.famille === 'lanterne' ? [`Brûle ${LANTERNES[s.richesse]!.nuits} nuits, ${s.richesse === 1 ? 'deux' : s.richesse === 2 ? 'quatre' : 'sept'} fois plus qu’une simple.`] : []),
    ...(s.richesse < 3 ? ['Ne s’améliore pas : pour plus riche, on en fabrique un autre, tout neuf.'] : []),
  ];
}
function lireEffets(etat: EtatJeu, type: string, dehors: boolean): string[] {
  const f = dehors ? undefined : MEUBLES[type];
  const ext = dehors ? ficheExterieur(type) : undefined;
  const mob = dehors ? ficheMobilier(type) : undefined;
  const cuisine = !vit(etat) || !!etat.simulation?.cuisine;
  const lumiere = f?.eclairage?.rayon ?? ext?.lumiere?.rayon;
  const abri = dehors && Object.hasOwn(ABRIS, type) ? ABRIS[type]! : undefined;
  const ruche = dehors ? RUCHES[type] : undefined;
  const miel = (c: Readonly<Partial<Record<IdRessource, number>>>): string => enumerer((Object.entries(c) as [IdRessource, number][]).map(([r, q]) => quantiteEnClair(r, q)));
  return [
    ...(f?.categorie === 'lit' ? [`Sous un toit, on y récupère ${pourCent((SOMMEIL.lit * reposDuLit(etat, type, f.niveau)) / SOMMEIL.toit - 1)} plus vite que couché par terre.`, placesDuLit(type) > 1 ? 'Loge deux personnes, chacune dans son lit.' : f.l >= LIT_POUR_DEUX ? 'Assez large pour un couple.' : 'Il en faut un par personne à loger.', ...(vit(etat) && !etat.simulation?.roles ? ['Tous les lits reposent autant : un plus riche est seulement plus beau.'] : [])] : []),
    ...direRole(etat, type, dehors),
    ...(dehors ? [] : direRiche(type)),
    ...(f?.categorie === 'cuisson' ? direFeu(etat, type) : []),
    ...(f?.effets ?? []).flatMap((e) => (cuisine || !DE_CUISINE.has(e.genre) ? DITS[e.genre]?.(e) ?? [] : [])),
    ...(type === 'garde_feu' ? ['Arrête presque toutes les étincelles qui mettraient le feu au toit.'] : []),
    ...(Object.hasOwn(ATELIERS, type) ? direAtelier(etat, type as IdAtelier) : []),
    ...(FORGE.pieces.some((p) => p.type === type) && !(type in ATELIERS) ? [`À poser à ${FORGE.rayon} m au plus d’un foyer.`] : []),
    ...direGarde(etat, type),
    ...(abri ? [`${abri.dormeurs > 1 ? `${abri.dormeurs} personnes y dorment` : 'Une seule personne y dort'}.`] : []),
    ...(type === EPOUVANTAIL.type ? [`Protège les champs à ${EPOUVANTAIL.rayon} m autour de lui.`] : []),
    ...(type === MEULE_AFFUTER ? [`Un outil s’y répare en ${nombre(REPARER_OUTIL.meule * 60)} minutes, au lieu de ${nombre(REPARER_OUTIL.heures * 60)}.`] : []),
    ...(dehors && EAU.puits.includes(type) ? [`On vient y puiser pour arroser les champs, de ${EAU.loin} m au plus.`] : []),
    ...(ruche ? [`Chaque année : ${miel(ruche.sans)}.`, `Avec un apiculteur : ${miel(ruche.main)}.`] : []),
    ...(type === POULAILLER.type ? [`${POULAILLER.places} volailles au plus.`] : []),
    ...(lumiere ? [f?.categorie === 'cuisson' ? 'Éclaire la pièce quand il brûle.' : `Éclaire la nuit, à ${nombre(lumiere)} m autour.`] : []),
    ...(mob && 'texteLibre' in mob && mob.texteLibre ? [`On y écrit ce que l’on veut, en ${mob.texteLibre.longueurMax} lettres au plus.`] : []),
    ...(f && auxNiveaux(etat) ? ['Compte dans ta richesse.'] : []),
  ];
}

/** Qui sait le faire. Comme aux chantiers : ce qui est simple, tout le monde ; plus riche, un homme du métier. */
function direQui(type: string, dehors: boolean): string[] {
  try {
    const { metier } = dehors ? recetteExterieur(type) : recetteMeuble(type);
    const niveau = (dehors ? ficheExterieur(type)?.niveau : MEUBLES[type]?.niveau) ?? 1;
    if (niveau <= SANS_METIER.niveau || metier === 'paysan') return [`Tu peux le faire toi-même.${metier === 'paysan' ? '' : ` ${majuscule(un(metier))} le fait mieux et plus vite.`}`];
    return [`Il faut ${un(metier)}.`];
  } catch {
    return [];
  }
}
function lirePrix(etat: EtatJeu, e: EntreeCatalogue, dehors: boolean): LectureMeuble['prix'] {
  if (!vit(etat)) return { lignes: [], phrases: ['Gratuit ici : tu le poses tout de suite.'] };
  if (D_ATELIER.has(e.id)) return { lignes: [], phrases: [`Ne se commande pas ici : ${OU_SE_FAIT[e.id] ?? 'il se fait à son atelier'}.`] };
  const la = (n: number): string => `tu en as ${nombre(n)}`;
  if (e.taille?.forme === 'trace') {
    const d = devisAuMetre(etat, { genre: 'trace', type: e.id }, 1);
    return d.materiaux.length ? { phrases: ['Pour un mètre.', ...direQui(e.id, dehors)], lignes: d.materiaux.map((l) => ({ ressource: l.ressource, texte: quantiteEnClair(l.ressource, l.voulu), la: la(Math.floor(l.enReserve)), manque: l.enReserve < l.voulu })) } : { lignes: [], phrases: ['Gratuit.'] };
  }
  const d = devisObjet(etat, dehors ? 'exterieur' : 'meuble', e.id);
  if (!d) return { lignes: [], phrases: ['Gratuit.'] };
  // Tout prêt dans la caravane : rien à fournir.
  if (!d.lignes.length) return { lignes: [], phrases: [`${majuscule(d.duree)}, dans ta caravane : rien à payer.`] };
  const { raison } = etatCarte(etat, e);
  return {
    lignes: d.lignes.map((l) => ({ ressource: l.ressource, texte: quantiteEnClair(l.ressource, l.voulu), la: la(l.la), manque: l.manque > 0 })),
    // « Il faut un menuisier » ne se dit pas deux fois : la raison le dit déjà, avec quoi faire.
    phrases: [...(raison?.startsWith('Il faut') ? [] : direQui(e.id, dehors)), `${majuscule(d.duree.replace(' seul', ''))} de travail, seul.`], ...(raison && { raison: nommerPlutot(etat, e, raison) }),
  };
}

export const estDehors = (e: Pick<EntreeCatalogue, 'source'>): boolean => e.source !== 'meuble';
/** Tout ce que dit le petit « i » de cette fiche. */
export function lireMeuble(etat: EtatJeu, e: EntreeCatalogue): LectureMeuble {
  const dehors = estDehors(e);
  // Où le poser se dit une fois, avec le chiffre des règles.
  const usage = Object.hasOwn(ATELIERS, e.id) ? usageDe(e.id, dehors).replace(/ À poser .*$/, '') : usageDe(e.id, dehors);
  // Déjà à soi, mais bien au-dessus de son niveau : on n'en propose pas de neuf, donc pas de prix.
  const prix = offre(etat, e).permis || (vit(etat) && D_ATELIER.has(e.id)) ? lirePrix(etat, e, dehors) : { lignes: [], phrases: ['Tu l’as déjà : tu ne peux pas encore en refaire un.'] };
  return { nom: e.nom, usage, rangement: lireRangement(etat, e.id), effets: lireEffets(etat, e.id, dehors), prix };
}
