import { MEUBLES } from '../../donnees/meubles';
import { ficheExterieur } from '../../donnees/exterieur';
import { type IdRessource, RESSOURCES } from '../../donnees/ressources';
import { type PlanAChiffrer, coutExterieur, coutMeuble, devisMaison, nombre, quantiteEnClair, recettePoste } from '../../economie';
import type { EntreeCatalogue } from '../../catalogue/index';
import { OUVERTURES } from '../../donnees/ouvertures';
import { aire } from '../../modele/geometrie';
import { nomDuNiveauBati } from '../../simulation/etages-maisons';
import { GRENIER, estCommence, NOMS_NIVEAU, etageDe, type PlanTout, maisonDe, mursSous, typeDuStyle } from '../../modele';
import { type Chantier, type Ouvrage, type OuvrageAuMetre, avantHiver, besoinsActifs, caravane, chantierDe, devisChantier, disponible, estCouverte, faisable, maisonConseillee, ouTrouver } from './lectures';
import type { EtatJeu } from '../contrat';
import { type Compteur, compterMurs, compterPieces, direReste, fourni, litDuDepart, maisonEnPieces, pieceToutePrete } from './caravane';
import { type ProblemeSol, planPossible, problemeSol, solPossible } from './plancher';
import { enCourt, raisonClaire, selonLePays } from './raisons';
import { nommerPlutot } from './meubler/donnees';
import { entreeMeuble } from './meubler/rubriques';
import type { Session } from './session';

/** Ce que demande un ouvrage, à côté de ce que l'on a. Les chiffres viennent des recettes ; ici on ne fait que comparer. Sans DOM. */

export interface LigneDevis {
  ressource: IdRessource;
  voulu: number;
  la: number;
  /** Déjà livré au chantier ou posé dessus. Absent : rien n'a commencé. */
  apporte?: number;
  /** Ce qu'il reste à trouver, 0 si tout est là. */
  manque: number;
}
export interface Devis {
  /** « Hutte de branches ». */
  nom: string;
  lignes: LigneDevis[];
  /** « environ 12 jours de travail », une personne, marche et repas compris ; vide pour un morceau de maison. */
  duree: string;
  /** D'où vient ce qui manque : « 88 paille : sème et moissonne du blé ». */
  sources: string[];
  /** Ce que la caravane donne tout fait, sur ce qu'il en faut ; `lignes` ne compte alors que le reste. */
  pieces?: Compteur[];
  /** « Trop grande pour être prête avant l'hiver… » : à dire dès le tracé. */
  hiver?: string;
  /** Le plancher de la caravane ne suffit pas : ce qui est choisi, ou ce qu'il faut changer. `maisonId` : la maison déjà tracée. */
  sol?: ProblemeSol & { maisonId?: string };
  /** Pourquoi on ne saurait pas le faire aujourd'hui, en une phrase. */
  raison?: string;
}

const MINI = 1e-6;
type Quantites = Readonly<Partial<Record<IdRessource, number>>>;
export function comparer(etat: EtatJeu, materiaux: Quantites): LigneDevis[] {
  const la = disponible(etat);
  return (Object.entries(materiaux) as [IdRessource, number][]).filter(([, q]) => q > MINI).map(([ressource, q]) => {
    const [voulu, ai] = [Math.ceil(q - MINI), Math.floor((la[ressource] ?? 0) + MINI)];
    return { ressource, voulu, la: ai, manque: Math.max(0, voulu - ai) };
  }).sort((a, b) => b.voulu - a.voulu);
}
/** Une demi-mesure se dit telle qu'elle sera prise. */
export const auDixieme = (l: LigneDevis[], m: Quantites): LigneDevis[] => l.map((x) => ({ ...x, voulu: Math.max(0.1, Math.round(m[x.ressource]! * 10) / 10) }));
export const dureeSeul = (jours: number): string => {
  const n = Math.ceil(jours - MINI);
  return n > 1 ? `environ ${nombre(n)} jours de travail` : 'moins d’un jour';
};
/** Les deux plus gros manques, et comment y remédier. */
const sourcesDe = (etat: EtatJeu, lignes: readonly LigneDevis[]): string[] =>
  lignes.filter((l) => l.manque && ouTrouver(etat, l.ressource)).sort((a, b) => b.manque - a.manque).slice(0, 2).map((l) => `${nombre(l.manque)} ${RESSOURCES[l.ressource].nom.toLowerCase()} : ${ouTrouver(etat, l.ressource)}`);
const absents = (l: readonly LigneDevis[]): IdRessource[] => l.filter((x) => x.manque).map((x) => x.ressource);
const dresser = (etat: EtatJeu, nom: string, lignes: LigneDevis[], jours: number | null, pourquoi?: string): Devis => {
  const raison = selonLePays(etat, absents(lignes), pourquoi);
  return { nom, lignes, duree: jours === null ? '' : dureeSeul(jours), sources: sourcesDe(etat, lignes), ...(raison && { raison }) };
};
/** Une recette absente n'empêche pas de poser : l'objet n'a alors pas de devis. */
export const essayer = <T>(f: () => T): T | null => {
  try {
    return f();
  } catch {
    return null;
  }
};

/**
 * Le devis exact de la simulation (`devisChantier`), y compris pour ce qui n'est pas encore commandé : on lui présente un chantier neuf.
 * Ce qui est livré ou bâti est déduit ; d'une maison finie que l'on change, il ne reste que le supplément.
 */
function chiffrer(etat: EtatJeu, genre: 'maison' | 'meuble' | 'exterieur', id: string): { lignes: LigneDevis[]; jours: number } | null {
  const { simulation: sim } = etat;
  if (!sim) return null;
  const deja = sim.chantiers.some((c) => c.id === id);
  // Au prix d'aujourd'hui : l'ancien (`ANCIENS_PRIX`) n'est que pour ce qui était déjà posé.
  const neuf: Chantier = { id, genre, tarif: 2, etape: genre === 'maison' ? 'piquets' : 'ouvrage', fait: 0, total: 0, apporte: {}, priorite: 2, x: 0, y: 0, soin: 0, heures: 0 };
  const d = essayer(() => devisChantier(deja ? etat : { ...etat, simulation: { ...sim, chantiers: [...sim.chantiers, neuf] } }, id));
  if (!d) return null;
  // Pas encore en chantier mais déjà bâtie : on ne parle que du supplément.
  const change = !deja && d.materiaux.some((l) => l.reste < l.voulu - MINI);
  const lignes = d.materiaux.filter((l) => (change ? l.reste : l.voulu) > MINI).map((l): LigneDevis => {
    const [voulu, apporte] = [Math.ceil((change ? l.reste : l.voulu) - MINI), change ? 0 : Math.floor(l.voulu - l.reste + MINI)];
    return { ressource: l.ressource, voulu, la: Math.floor(l.enReserve + MINI), ...(apporte > 0 && { apporte }), manque: Math.max(0, Math.ceil(l.manque - MINI)) };
  });
  return { lignes: lignes.sort((a, b) => b.voulu - a.voulu), jours: d.jours };
}

export function devisObjet(etat: EtatJeu, genre: 'meuble' | 'exterieur', type: string, id?: string): Devis | null {
  // Le lit de la caravane est tout monté : rien à fournir, on le met où l'on veut.
  if (genre === 'meuble' && (id ? litDuDepart(etat, id) : pieceToutePrete(etat, genre, type))) return { nom: 'Lit de ta caravane', lignes: [], duree: 'déjà monté', sources: [] };
  const essai = { id: 'devis', type, modele: 0, graine: 0, x: 0, y: 0, angle: 0 };
  const c = id ? chiffrer(etat, genre, id) : chiffrer(genre === 'meuble' ? { ...etat, meubles: [...etat.meubles, { ...essai, maisonId: null }] } : { ...etat, exterieurs: [...etat.exterieurs, essai] }, genre, 'devis');
  const nom = (genre === 'meuble' ? MEUBLES[type]?.nom : ficheExterieur(type)?.nom) ?? 'Objet';
  const { raison } = faisable(etat, { genre, type });
  const e = genre === 'meuble' && raison ? entreeMeuble(type) : undefined;
  return c && c.lignes.length ? dresser(etat, nom, c.lignes, c.jours, e && raison ? nommerPlutot(etat, e, raison) : raison && raisonClaire(etat, raison)) : null;
}
/** Pourquoi on ne saurait pas bâtir ce plan aujourd'hui. */
const obstacle = (etat: EtatJeu, plan: PlanAChiffrer, pieces: readonly Compteur[] = []): string | undefined => essayer(() => devisMaison(plan).postes.filter((p) => !fourni(pieces, p.poste)).map((p) => faisable(etat, { genre: p.poste, type: p.materiau })).find((f) => !f.possible)?.raison) ?? undefined;
/** Une maison de cet état, ou d'un aperçu. */
export function devisDeMaison(etat: EtatJeu, m: EtatJeu['maisons'][number], nom = 'Cette maison'): Devis | null {
  const c = chiffrer(etat, 'maison', m.id);
  const pieces = compterPieces(etat, m, m.id);
  if (!c) return null;
  // Une maison déjà habitée que l'on agrandit reste couverte pendant les travaux.
  const hiver = etat.simulation?.batis?.some((b) => b.id === m.id) && estCouverte(etat, m) ? undefined : avantHiver(etat, m)?.phrase;
  const sol = problemeSol(etat, m);
  // Un sol impossible se change : c'est ce qu'on dit, et non de choisir une autre maison.
  return { ...dresser(etat, nom, c.lignes, c.jours, sol?.bloque ? undefined : obstacle(etat, m, pieces)), ...(sol && { sol }), ...(hiver && { hiver }), ...(pieces.length && { pieces }) };
}
/** Un niveau d'une maison, qu'il soit en chantier ou seulement voulu : ses murs, ses sols, son toit, et ce qui y monte. */
export function devisDuNiveau(etat: EtatJeu, maisonId: string, n: number): Devis | null {
  const c = chiffrer(etat, 'maison', nomDuNiveauBati(maisonId, n));
  return c && dresser(etat, NOMS_NIVEAU[n] ?? '', c.lignes, c.jours);
}
/** Une maison déjà tracée : ses boutons agissent sur elle. */
function surPlace(etat: EtatJeu, m: EtatJeu['maisons'][number]): Devis | null {
  const d = devisDeMaison(etat, m);
  return d?.sol ? { ...d, sol: { ...d.sol, maisonId: m.id } } : d;
}
/** Le même plan, dans le même état : la carte, le point et le bas du tiroir le chiffrent une seule fois. */
const chiffres = new WeakMap<EtatJeu, WeakMap<PlanTout['maison'], Devis | null>>();
/** Un plan qui n'est posé nulle part. */
export function devisDePlan(etat: EtatJeu, plan: PlanTout['maison'], nom: string): Devis | null {
  const deja = chiffres.get(etat) ?? new WeakMap<PlanTout['maison'], Devis | null>();
  chiffres.set(etat, deja);
  let d = deja.get(plan);
  if (d === undefined) {
    const m = { id: 'devis', graine: 0, x: 0, y: 0, angle: 0, ...plan };
    deja.set(plan, (d = devisDeMaison({ ...etat, maisons: [...etat.maisons, m] }, m, nom)));
  }
  return d && { ...d, nom };
}

/** Un plan sans modèle de porte ou de fenêtre prend ceux du joueur : sinon il recevrait des croisillons, qui demandent du verre. */
const complets = new WeakMap<PlanTout, { cle: string; plan: PlanTout }>();
export function planComplet(s: Session, plan: PlanTout): PlanTout {
  if (!s.vit) return plan;
  const cle = `${s.styles.porte}/${s.styles.fenetre}/${caravane(s.partie.etat)?.reste.plancher}/${faisable(s.partie.etat, { genre: 'sol', type: 'bois' }).possible}`;
  const deja = complets.get(plan);
  if (deja?.cle === cle) return deja.plan;
  const maison = planPossible(s.partie.etat, plan.maison);
  const neuf = maison === plan.maison && maison.ouvertures.every((o) => o.style || o.libre) ? plan : { ...plan, maison: { ...maison, ouvertures: maison.ouvertures.map((o) => (o.style || o.libre ? o : { ...o, style: s.styles[o.type] })) } };
  complets.set(plan, { cle, plan: neuf });
  return neuf;
}

/**
 * Pendant le tracé, avant que rien ne soit fermé : les murs déjà posés, puis, dès que trois coins font une forme, la maison que l'on
 * aurait en revenant au départ. Le devis grandit ainsi avec les murs.
 */
export function devisDuTrace(s: Session): Devis | null {
  const { etat } = s.partie;
  if (s.hauteur) return null;
  const { chaine, visee } = s.trace;
  const points = [...chaine.points, ...(visee?.r.ok && chaine.points.length ? [visee.trait.point] : [])].filter((p, i, l) => !i || Math.hypot(p.x - l[i - 1]!.x, p.y - l[i - 1]!.y) > 0.05);
  if (points.length < 2) return null;
  const mur = s.materiaux.mur ?? 'bois';
  // Parti d'une maison déjà là, il la rejoindra : on ne devine pas la forme, on compte les murs.
  const accroche = mursSous(etat, points[0]!, { tolerance: 0.1 }).some((m) => etat.maisons.some((x) => x.id === m.maisonId));
  const [a, b] = [points[0]!, points[points.length - 1]!];
  const contour = Math.hypot(a.x - b.x, a.y - b.y) < 0.05 ? points.slice(0, -1) : points;
  const surface = Math.abs(aire(contour));
  if (accroche || contour.length < 3 || surface < 1) {
    const metres = points.reduce((n, p, i) => (i ? n + Math.hypot(p.x - points[i - 1]!.x, p.y - points[i - 1]!.y) : 0), 0);
    const r = essayer(() => recettePoste('mur', mur));
    const pieces = compterMurs(etat, mur, metres);
    // Ce que la caravane donne ne coûte rien : on ne compte que ce qui dépasse.
    const payes = Math.max(0, metres - (pieces.length ? caravane(etat)!.reste.murs : 0));
    return r && { ...dresser(etat, 'Ces murs', payes > 0.05 ? comparer(etat, Object.fromEntries((Object.entries(r.materiaux) as [IdRessource, number][]).map(([x, q]) => [x, q * payes]))) : [], null), ...(pieces.length && { pieces }) };
  }
  const plan: PlanTout['maison'] = {
    pieces: [{ id: 'piece', contour: aire(contour) < 0 ? [...contour].reverse() : contour, sol: s.solTrace ?? 'terre_battue', mur }], toit: s.materiaux.toit ?? 'chaume',
    ouvertures: [{ id: 'porte', type: 'porte', pieceId: 'piece', cote: 0, position: 0.5, largeur: 0.9, style: s.styles.porte }],
  };
  const d = devisDePlan(etat, planPossible(etat, plan, !s.materiaux.sol), `Fermée ici, ${nombre(Math.round(surface))}\u00a0m²`);
  // On trace encore : une seule ligne de conseil, pour garder la carte en vue.
  return d && { ...d, sources: d.hiver ? [] : d.sources.slice(0, 1) };
}

/** Là-haut : le niveau entier de la maison que l'on change, toit refait compris ; null tant que ses murs ne ferment rien. */
function devisDeLEtage(s: Session): Devis | null {
  const { partie } = s;
  const { niveau: n } = partie;
  const e = partie.entier(s.guides.apercu ?? partie.etat);
  const m = e.ok ? e.etat.maisons.find((x) => { const vieux = maisonDe(partie.monde, x.id); return etageDe(x, n) && vieux !== x && JSON.stringify(vieux && etageDe(vieux, n)) !== JSON.stringify(etageDe(x, n)); }) : undefined;
  const d = e.ok && m && !estCommence(m, n) ? devisDuNiveau(e.etat, m.id, n) : null;
  return d && { ...d, nom: n === GRENIER ? 'Ce grenier' : n < 0 ? 'Ce sous-sol' : 'Cet étage' };
}
/** Le devis de ce que le joueur a en main, de ce qu'il trace, de la maison qu'il vient de fermer, ou du chantier choisi. Null hors d'une partie où l'on bâtit pour de bon. */
export function devisDuMoment(s: Session): Devis | null {
  const { main } = s;
  if (!s.vit || (s.visite && !main) || s.outil === 'terrain') return null;
  const { etat } = s.partie;
  const { apercu } = s.guides;
  if (main?.genre === 'meuble' && main.reserve !== undefined) return null;
  if (main?.genre === 'meuble' || main?.genre === 'exterieur') return devisObjet(etat, main.genre, main.type);
  if (main?.genre === 'plan') return devisDePlan(etat, planComplet(s, main.plan).maison, main.plan.nom);
  if (main?.genre === 'ouverture') {
    if (main.libre) return null;
    const style = main.style ?? s.styles[main.type];
    const prete = pieceToutePrete(etat, main.type, style);
    if (prete) return { nom: OUVERTURES[style]?.nom ?? '', lignes: [], duree: `déjà prête, dans ta caravane (${direReste(prete.piece, prete.reste)})`, sources: [] };
    const r = essayer(() => recettePoste(main.type, style));
    return r && dresser(etat, OUVERTURES[style]?.nom ?? '', auDixieme(comparer(etat, r.materiaux), r.materiaux), null, ((x) => x && raisonClaire(etat, x))(faisable(etat, { genre: main.type, type: style }).raison));
  }
  if (main?.genre === 'mur' && s.partie.niveau) return devisDeLEtage(s);
  if (main?.genre === 'mur') {
    const neuve = apercu?.maisons.find((m) => !etat.maisons.includes(m));
    if (neuve) {
      const m = solPossible(apercu!, neuve, !s.materiaux.sol);
      return devisDeMaison(m === neuve ? apercu! : { ...apercu!, maisons: apercu!.maisons.map((x) => (x === neuve ? m : x)) }, m);
    }
    const fermee = s.trace.coins || s.trace.visee?.depuis ? null : etat.maisons.find((m) => m.id === s.trace.fermee);
    return fermee && chantierDe(etat, fermee.id) ? surPlace(etat, fermee) : devisDuTrace(s);
  }
  if (main) return null;
  const c = s.selection.cible;
  if (c && 'maisonId' in c) {
    const m = chantierDe(etat, c.maisonId) && maisonDe(etat, c.maisonId);
    return m ? surPlace(etat, m) : null;
  }
  const id = c?.genre === 'meuble' ? c.meubleId : c?.genre === 'exterieur' ? c.exterieurId : null;
  const o = id && chantierDe(etat, id) && (etat.meubles.find((x) => x.id === id) ?? etat.exterieurs.find((x) => x.id === id));
  return o ? devisObjet(etat, c!.genre === 'meuble' ? 'meuble' : 'exterieur', o.type, o.id) : null;
}
/** La première maison que la simulation conseille à un débutant, prête à poser : petite, en bois et en paille, avec une porte. */
export function premiereMaison(etat: EtatJeu): { plan: PlanTout; phrase: string } | null {
  if (!besoinsActifs(etat)) return null;
  const m = maisonConseillee(etat);
  const enPieces = maisonEnPieces(etat);
  const contour = [{ x: 0, y: 0 }, { x: m.l, y: 0 }, { x: m.l, y: m.h }, { x: 0, y: m.h }];
  return {
    phrase: m.phrase,
    plan: { id: 'premiere_maison', nom: enPieces ? 'Ma maison en pièces' : 'Ma première maison', niveau: 1, meubles: [], maison: { toit: m.toit, pieces: [{ id: 'salle', contour, sol: m.sol, mur: m.mur }], ouvertures: [{ id: 'entree', type: 'porte', pieceId: 'salle', cote: 2, position: 0.5, largeur: 0.95, style: m.porte }, ...[1, 3].slice(0, m.fenetres).map((cote) => ({ id: `fenetre-${cote}`, type: 'fenetre' as const, pieceId: 'salle', cote, position: 0.5, largeur: 0.8, style: m.fenetre }))] } },
  };
}

/** Un plan tout fait, sur sa carte : prix court, et ce qui manquera. */
export function cartePlan(s: Session, plan: PlanTout): { cout: string; texte: string; ton: 'bon' | 'manque' } | null {
  const d = s.vit ? devisDePlan(s.partie.etat, planComplet(s, plan).maison, plan.nom) : null;
  if (!d) return null;
  const cout = `${d.lignes.slice(0, 3).map((l) => `${nombre(l.voulu)} ${RESSOURCES[l.ressource].nom.toLowerCase()}`).join(', ')} · ${d.duree}`;
  if (d.sol?.bloque) return { cout, texte: 'Change le sol une fois posée', ton: 'manque' };
  if (d.raison) return { cout, texte: enCourt(d.raison), ton: 'manque' };
  const manque = [...d.lignes].sort((a, b) => b.manque - a.manque)[0];
  return manque?.manque ? { cout, texte: `Il manque ${nombre(manque.manque)} ${RESSOURCES[manque.ressource].nom.toLowerCase()}`, ton: 'manque' } : { cout, texte: 'Possible', ton: 'bon' };
}

// ───────────────────────────── Sur les cartes des tiroirs ─────────────────────────────

const ouvrageDe = (e: EntreeCatalogue): Ouvrage | OuvrageAuMetre | null => {
  // Clôtures et haies sont gratuites ; la vigne, qui donne du raisin, se paie au mètre.
  if (e.taille?.forme === 'trace') return e.id === 'rang_vigne' ? { genre: 'trace', type: e.id } : null;
  switch (e.source) {
    case 'meuble': return { genre: 'meuble', type: e.id };
    case 'exterieur': case 'mobilier': return { genre: 'exterieur', type: e.id };
    case 'mur': case 'toit': case 'sol': return { genre: e.source, type: e.id };
    case 'ouverture': return { genre: typeDuStyle(e.id) ?? 'porte', type: e.id };
    default: return null;
  }
};
const parMetre: Readonly<Record<string, string>> = { mur: ' le mètre', trace: ' le mètre', toit: ' le m²', sol: ' le m²' };
const estAuMetre = (o: Ouvrage | OuvrageAuMetre): o is OuvrageAuMetre => o.genre === 'trace';
function materiauxDe(o: Ouvrage | OuvrageAuMetre): Quantites | null {
  if (estAuMetre(o)) return essayer(() => coutExterieur(o.type, 1).materiaux);
  return essayer(() => (o.genre === 'meuble' ? coutMeuble(o.type).materiaux : o.genre === 'exterieur' ? coutExterieur(o.type).materiaux : recettePoste(o.genre, o.type).materiaux));
}
/** Ce que coûte une fiche, en deux ressources au plus : « 12 paille, 3 bois », court pour tenir sous l'image. */
export function coutCourt(e: EntreeCatalogue, etat?: EtatJeu): string {
  const o = ouvrageDe(e);
  if (o && etat && pieceToutePrete(etat, o.genre, o.type)) return parMetre[o.genre] ? 'Déjà prêt' : o.genre === 'meuble' ? 'Déjà monté' : 'Déjà prête';
  const m = o && materiauxDe(o);
  if (!m) return 'Gratuit';
  const tout = (Object.entries(m) as [IdRessource, number][]).sort((a, b) => b[1] - a[1]);
  return `${tout.slice(0, 2).map(([r, q]) => `${nombre(q)} ${RESSOURCES[r].nom.toLowerCase()}`).join(', ')}${tout.length > 2 ? '…' : ''}${parMetre[o.genre] ?? ''}`;
}
export interface EtatCarte {
  texte: string;
  ton: 'bon' | 'manque';
  /** La phrase entière, quand on ne saurait pas le faire. */
  raison?: string;
}
/** Peut-on s'y mettre aujourd'hui ? Rien n'est interdit : le chantier attendrait. */
export function etatCarte(etat: EtatJeu, e: EntreeCatalogue): EtatCarte {
  const o = ouvrageDe(e);
  if (!o) return { texte: 'Tout de suite', ton: 'bon' };
  // Ce que la caravane apporte tout fait ne se fabrique pas.
  const prete = pieceToutePrete(etat, o.genre, o.type);
  if (prete) return { texte: `Dans ta caravane : ${direReste(prete.piece, prete.reste)}`, ton: 'bon' };
  const f = faisable(etat, o);
  const m = materiauxDe(o);
  const tout = m ? comparer(etat, m).filter((l) => l.manque) : [];
  const raison = selonLePays(etat, absents(tout), f.raison);
  if (raison) return { texte: enCourt(raison), ton: 'manque', raison: raisonClaire(etat, raison) };
  const manque = parMetre[o.genre] && o.genre !== 'trace' ? [] : tout;
  return manque.length ? { texte: `Il manque ${quantiteEnClair(manque[0]!.ressource, manque[0]!.manque)}`, ton: 'manque' } : { texte: 'Possible', ton: 'bon' };
}
