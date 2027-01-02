import type { EntreeCatalogue } from '../../../catalogue/index';
import { FINITIONS, type IdFinition } from '../../../donnees/finitions';
import { D_ATELIER, MEUBLES } from '../../../donnees/meubles';
import type { IdRessource } from '../../../donnees/ressources';
import { finitionNeuve, nombre, quantiteEnClair, recettePoste } from '../../../economie';
import { HEURES_BATIES_PAR_JOUR } from '../../../simulation/donnees/chantiers';
import { PLANS, type PlanTout, typeDuStyle } from '../../../modele';
import type { EtatJeu } from '../../contrat';
import { ficheExterieur } from '../../../donnees/exterieur';
import { ADULTE_DANS } from '../arbres';
import { pieceToutePrete } from '../caravane';
import { TRAVAUX } from '../chercher';
import { auDixieme, type LigneDevis, cartePlan, comparer, devisDePlan, devisObjet, essayer, planComplet, premiereMaison } from '../devis';
import { type IdCulture, SANS_SABLE, accueilDe, conseilPrix, devisAuMetre, disponible, estVitree, lesZones, paysSansSable } from '../lectures';
import { type Dispo, LIBRE, lireVersion, ouverture, versionsOffertes, vit } from '../meubler/donnees';
import { entreeMeuble, recetteBatir, type Sorte, utiliteBatir } from '../meubler/rubriques';
import type { Session } from '../session';
import { auxNiveaux, niveauDeCle, niveauDeFiche, niveauDuJoueur, planOffert } from '../tiroirs/offre';
import { ficheSemer } from '../vivres';
import { nombreCases } from '../../../modele/masque';
import { nomDeZone } from '../dictee';
import { TEXTES_ZONES } from './textesZones';
import { type EnReserve, RIEN_A_PAYER, gardesDe, seulementEnReserve } from './enReserve';
import { MATIERES, type Quoi } from './sections';
import type { ModeleBalustrade } from '../../../modele/plan';
import { type MainHaut, detailHaut, modelesHauts } from './hauts';

/** Les modèles d'une case : ce que dit chaque ligne, et ce que coûte celle que l'on regarde. Sans DOM. */

export interface Modele {
  cle: string;
  nom: string;
  dispo: Dispo;
  /** De quoi le dessiner et le prendre. */
  entree?: EntreeCatalogue;
  plan?: PlanTout;
  /** Le dessin de la fiche à montrer, quand ce n'est pas le premier. */
  dessin?: number;
  /** Un meuble embelli : la finition à montrer. */
  finition?: IdFinition;
  /** Un plan gardé par le joueur : il peut le jeter. */
  perso?: boolean;
  culture?: IdCulture;
  /** Un étage, une échelle, un escalier, une lucarne : ce que l'on prend en main, et son niveau. */
  haut?: { main: MainHaut; niveau: number };
  /** Une balustrade de balcon, et son niveau. */
  balustrade?: { modele: ModeleBalustrade | 'simple'; niveau: number };
  /** On le montre, sans en proposer un neuf : trop haut, déjà à soi, ou refusé. */
  acquis?: boolean;
  /** Il attend déjà, tout fait : le placer ne coûte rien. */
  garde?: EnReserve;
  /** Ses couleurs et ses dessins ; vide s'il n'y en a qu'un. */
  looks: readonly string[];
  /** Ce que dit son « i » quand ce n'est pas la fiche d'un meuble : une chose par ligne. */
  infos?: readonly (readonly [titre: string, texte: string])[];
}
/** Ce qui se lit sous la liste, pour le modèle choisi. */
export interface Detail {
  /** « 2 jours environ », « Dans ta caravane ». */
  temps: string;
  lignes: readonly LigneDevis[];
  /** En rouge : pourquoi on ne saurait pas le faire aujourd'hui. */
  note?: string;
}

type Quantites = Readonly<Partial<Record<IdRessource, number>>>;
/** Des matériaux, face à ce que l'on a. Au mètre, la part exacte ; pour toute la chose, des morceaux entiers. */
export const enLignes = (etat: EtatJeu, m: Quantites, exact = false): LigneDevis[] => (exact ? auDixieme(comparer(etat, m), m) : comparer(etat, m));
/** « 3 heures », « 2 jours environ » ; `jours` : pour une personne seule. */
export function enTemps(jours: number): string {
  if (!(jours > 0)) return '';
  const h = Math.max(1, Math.round(jours * HEURES_BATIES_PAR_JOUR));
  if (jours < 1) return `${h} heure${h > 1 ? 's' : ''} environ`;
  const n = Math.ceil(jours - 1e-6);
  return `${nombre(n)} jour${n > 1 ? 's' : ''} environ`;
}
const PAR: Readonly<Record<string, string>> = { mur: 'le mètre', sol: 'le m²', toit: 'le m²', trace: 'le mètre' };
const DANS_LA_CARAVANE = 'Dans ta caravane';
/** « Dans ta caravane : 1 » : la liste ne le dit plus, le bas le dit en entier. */
const enCaravane = (texte: string): string => (texte.startsWith(DANS_LA_CARAVANE) ? texte : DANS_LA_CARAVANE);

/** Ce que coûte cette matière pour `q` mètres (un, si l'on ne dit rien) ; `fini` : le prix de toute la chose, et non au mètre. */
export function prixMatiere(etat: EtatJeu, e: EntreeCatalogue, q = 1, fini = false): Detail {
  if (!vit(etat)) return { temps: 'Gratuit ici', lignes: [] };
  const genre = e.source === 'ouverture' ? (typeDuStyle(e.id) ?? 'porte') : e.source;
  const { raison, texte } = lireVersion(etat, e).dispo;
  if (pieceToutePrete(etat, genre, e.id)) return { temps: enCaravane(texte), lignes: [] };
  const r = essayer(() => recettePoste(genre as 'mur', e.id));
  const par = fini ? '' : PAR[e.source] ?? '';
  // Seul le verre garde la chaleur : cela se lit avant de choisir une fenêtre.
  const vitre = genre === 'fenetre' ? (estVitree(e.id) ? 'Vitrée : garde la chaleur' : 'Sans vitre') : '';
  // Une demi-mesure de teinture se dit telle qu'elle sera prise.
  const exact = (!fini && !!par) || (e.source === 'ouverture' && !!r && Object.values(r.materiaux).some((n) => n! % 1 !== 0));
  return { temps: vitre || (par && `Prix pour ${par.replace(/^le /, 'un ')}`), lignes: r ? enLignes(etat, Object.fromEntries(Object.entries(r.materiaux).map(([x, n]) => [x, n! * q])) as Quantites, exact) : [], ...(raison && { note: vitre ? `${vitre.split(' :')[0]}. ${raison}` : raison }) };
}
/** Un sol peint dehors, une clôture, un pont : selon la simulation, tout à zéro tant que ces ouvrages sont gratuits. */
export function prixAuMetre(etat: EtatJeu, o: Parameters<typeof devisAuMetre>[1], q: number, exact = false): Detail {
  return prixEnsemble(etat, [[o, q]], exact);
}
/** Plusieurs ouvrages commandés d'un coup, arrondis une seule fois. */
export function prixEnsemble(etat: EtatJeu, l: readonly (readonly [Parameters<typeof devisAuMetre>[1], number])[], exact = false): Detail {
  const devis = l.map(([o, q]) => devisAuMetre(etat, o, q));
  const m: { -readonly [K in keyof Quantites]: Quantites[K] } = {};
  for (const x of devis.flatMap((d) => d.materiaux)) m[x.ressource] = (m[x.ressource] ?? 0) + x.voulu;
  return { temps: devis.some((d) => d.materiaux.length || d.heures) ? enTemps(devis.reduce((n, d) => n + d.jours, 0)) : 'Gratuit', lignes: enLignes(etat, m, exact) };
}

const deFiche = (etat: EtatJeu, e: EntreeCatalogue): Modele => {
  const v = lireVersion(etat, e);
  const matiere = e.source === 'mur' || e.source === 'sol' || e.source === 'toit' || e.source === 'ouverture' ? e.source : null;
  return {
    cle: `${e.source}/${e.id}`, nom: e.nom, entree: e, dispo: v.dispo, ...(v.acquis && { acquis: true }), looks: matiere || e.modeles.length < 2 ? [] : e.modeles,
    ...(matiere && { infos: [['À quoi cela sert', utiliteBatir(matiere, e.id)], ...(vit(etat) ? [['Pour le faire', recetteBatir(matiere, e.id)], ['En ce moment', v.dispo.raison ?? v.dispo.texte]] as const : [])] }),
  };
};
const deReserve = (x: EnReserve): Modele => { const n = x.combien > 1 ? `${x.combien} en réserve` : 'En réserve'; return { cle: `reserve/${x.id}`, nom: x.nom, entree: entreeMeuble(x.type)!, dessin: x.modele, ...(finitionNeuve(x.type) !== x.range.finition && { finition: x.range.finition }), looks: [], garde: x, dispo: { mot: n, texte: n, ton: 'bon' } }; };
/** Ceux de la réserve d'abord. Celui que l'on ne sait pas refaire d'ici ne se montre qu'une fois : en réserve, ou en gris. */
export function modelesDeSorte(etat: EtatJeu, s: Sorte): Modele[] {
  const gardes = s.dehors || s.batir ? [] : gardesDe(etat, s.types);
  const neufs = versionsOffertes(etat, s).map((e) => deFiche(etat, e));
  return gardes.length ? [...gardes.map(deReserve), ...neufs.filter((m) => !m.acquis || !gardes.some((x) => x.type === m.entree!.id && seulementEnReserve(etat, x.type)))] : neufs;
}

/** Tant que les sols ne sont pas un ouvrage, on peint sans rien dépenser. */
export const solGratuit = (etat: EtatJeu): boolean => !etat.simulation?.ouvrages;

/** Deux ponts, selon le sol qu'ils portent ; un autre sol se peint d'une rive à l'autre, comme toujours. */
const PONTS: readonly (readonly [string, string, string])[] = [['bois', 'Pont de bois', 'Un tablier de planches sur des pieux.'], ['paves', 'Pont de pierre', 'Des pavés sur des arches de pierre.']];
const TRAVAIL_DIT = (t: string): readonly [string, string][] => { const x = TRAVAUX.find(([id]) => id === t); return x ? [['À quoi cela sert', x[2]]] : []; };
const simple = (cle: string, nom: string, infos: readonly (readonly [string, string])[]): Modele => ({ cle, nom, dispo: LIBRE, looks: [], infos });

function culturesDe(s: Session): Modele[] {
  const { etat } = s.partie;
  const f = ficheSemer(etat);
  if (!f) return [simple('culture/legumes', 'Légumes', []), simple('culture/ble', 'Blé', [])].map((m) => ({ ...m, culture: m.cle.split('/')[1] as IdCulture }));
  return f.lignes.map((l): Modele => {
    const pre = l.id === 'semer-pre';
    const dit = f.infos?.find((i) => i.texte.startsWith(`${l.nom}.`))?.texte ?? l.detail;
    const mot = l.court ?? 'Possible';
    return {
      cle: pre ? 'travail/pre' : `culture/${l.culture!}`, nom: l.nom, ...(l.culture && { culture: l.culture }), looks: [], ...(l.sorte === 'refusee' && { acquis: true }),
      dispo: { mot, texte: l.sorte === 'refusee' ? l.detail : (l.sous ?? l.petit ?? l.detail), ton: l.sorte === 'refusee' || l.pale ? 'manque' : 'bon', ...(l.sorte === 'refusee' && { raison: l.detail }) }, infos: [['Ce que cela donne', dit]],
    };
  });
}
function plansDe(s: Session): Modele[] {
  const { etat } = s.partie;
  const enPlan = (plan: PlanTout, perso: boolean): Modele => {
    const c = cartePlan(s, plan);
    const n = plan.maison.pieces.length;
    return { cle: `plan/${plan.id}`, nom: plan.nom, plan, ...(perso && { perso: true }), looks: [], dispo: c ? { mot: c.texte.replace(/^Il manque /, 'Manque '), texte: c.texte, ton: c.ton } : LIBRE, infos: [['Ce que c’est', `${perso ? 'Un plan que tu as gardé' : 'Une maison toute faite'}, ${n} pièce${n > 1 ? 's' : ''}, à poser d’un coup.`], ...(c ? [['Pour la bâtir', c.cout] as const] : [])] };
  };
  const premiere = premiereMaison(etat)?.plan;
  return [...(premiere ? [enPlan(premiere, false)] : []), ...s.partie.plans.map((p) => enPlan(p, true)), ...PLANS.filter((p) => planOffert(etat, p.id)).map((p) => enPlan(p, false))];
}
/** Toutes les lignes d'une case. */
export function modelesDe(s: Session, q: Quoi): Modele[] {
  const { etat } = s.partie;
  switch (q.genre) {
    case 'maison': return plansDe(s);
    case 'haut': return modelesHauts(s, q.quoi);
    case 'champ': return culturesDe(s);
    case 'mon-terrain': return [simple('travail/agrandir', 'Agrandir', TRAVAIL_DIT('agrandir')), simple('travail/rendre', 'Rendre', TRAVAIL_DIT('rendre'))];
    case 'commun': return [simple(etat.simulation?.terres ? 'zone/commun' : 'commun', 'Zone commune', etat.simulation?.terres ? TEXTES_ZONES.commune.lignes : [['À quoi cela sert', 'Le puits, le four, le moulin et le fumoir qui s’y trouvent servent à toutes les familles.']])];
    case 'perso': return [simple('perso/nouvelle', 'Nouvelle zone', TEXTES_ZONES.personnelle.lignes), ...(lesZones(etat) ?? []).filter((z) => z.sorte === 'personnelle').map((z) => simple(`perso/${z.id}`, `${nomDeZone(etat, z)}, ${nombreCases(z.masque)}\u00a0m²`, TEXTES_ZONES.personnelle.lignes))];
    case 'a-prendre': return [simple(`${q.zone}/nouvelle`, 'Nouvelle zone', TEXTES_ZONES[q.zone].lignes), ...(lesZones(etat) ?? []).filter((z) => z.sorte === q.zone).map((z): Modele => {
      const [accueil, prix] = [z.famille === undefined ? accueilDe(etat, z) : null, z.prix ?? conseilPrix(etat, q.zone, z.masque).conseille];
      return {
        ...simple(`${q.zone}/${z.id}`, `${nomDeZone(etat, z)}, ${nombreCases(z.masque)}\u00a0m²`, [[q.zone === 'louer' ? 'Le loyer' : 'Le prix', `${nombre(prix)} pièces${q.zone === 'louer' ? ' par an' : ''}.`], ...TEXTES_ZONES[q.zone].lignes]),
        dispo: { mot: z.famille !== undefined ? 'Prise' : accueil && 'raison' in accueil ? 'À revoir' : 'Libre', texte: `${nombre(prix)} pièces${q.zone === 'louer' ? ' par an' : ''}`, ton: accueil && 'raison' in accueil ? 'manque' : 'bon', ...(accueil && 'raison' in accueil && { raison: accueil.raison }) },
        ...(z.famille !== undefined && { acquis: true }),
      };
    })];
    case 'pont': return PONTS.map(([sol, nom, dit]) => { const m = modelesDeSorte(etat, MATIERES.sol).find((x) => x.entree!.id === sol); return m && { ...m, nom, ...(!m.acquis && solGratuit(etat) && { dispo: LIBRE }), infos: [['À quoi cela sert', `${dit} Il passe au-dessus de l’eau, de 30 m au plus. Les deux rives doivent être à toi.`] as const] }; }).filter((m): m is NonNullable<typeof m> => !!m);
    case 'travail': return [simple(`travail/${q.travail}`, { debroussailler: 'Défricher', creuser: 'Creuser', remblayer: 'Combler', galerie: 'Mine', carriere: 'Carrière', salle: 'Demeure creusée', agrandir: '', rendre: '', champ: '', pre: '' }[q.travail], TRAVAIL_DIT(q.travail))];
    // Peindre un sol ne coûte rien, quoi que l'on ait en réserve.
    case 'sol': return modelesDeSorte(etat, q.sorte).map((m) => (m.acquis || !solGratuit(etat) ? m : { ...m, dispo: LIBRE }));
    default: return modelesDeSorte(etat, q.sorte);
  }
}
/** Combien de modèles : le petit nombre au coin de la case. */
export const compterModeles = (s: Session, q: Quoi): number => (q.genre === 'sorte' || q.genre === 'mur' || q.genre === 'sol' || q.genre === 'toit' || q.genre === 'ouverture' ? modelesDeSorte(s.partie.etat, q.sorte).length : modelesDe(s, q).length);

/** Le modèle sur lequel s'ouvre la liste : ce qu'apporte la caravane, sinon une version de son niveau que l'on sait faire. */
export function viseDe(etat: EtatJeu, l: readonly Modele[]): Modele | undefined {
  const caravane = l.find((m) => m.dispo.texte.startsWith(DANS_LA_CARAVANE));
  if (caravane) return caravane;
  const garde = l.find((m) => m.garde);
  if (garde) return garde;
  const bons = l.filter((m) => !m.acquis);
  const fiches = bons.filter((m) => m.entree);
  const n = niveauDuJoueur(etat);
  if (n !== null && fiches.length > 1) {
    const vers = fiches.map((m) => ({ type: m.entree!.id, entree: m.entree!, dispo: m.dispo, caravane: false }));
    const vu = fiches[ouverture(vers, n, (v) => niveauDeFiche(v.entree))];
    if (vu?.dispo.ton === 'bon') return vu;
  }
  return bons.filter((m) => m.dispo.ton === 'bon').at(l[0]?.entree ? -1 : 0) ?? bons.find((m) => !m.dispo.raison) ?? bons[0] ?? l[0];
}
/** Le prix, au bas de la liste. */
export function detailDe(s: Session, q: Quoi, m: Modele): Detail {
  const { etat } = s.partie;
  if (m.haut) return detailHaut(s, m);
  if (q.genre === 'pont') return ((d) => ({ ...d, temps: d.temps === 'Gratuit' ? 'Gratuit' : 'Prix pour un mètre, sur 2 m de large' }))(prixAuMetre(etat, { genre: 'pont', type: m.entree!.id, largeur: 2 }, 1, true));
  if (m.plan) {
    const d = s.vit ? devisDePlan(etat, planComplet(s, m.plan).maison, m.plan.nom) : null;
    if (!d) return { temps: 'Gratuit ici', lignes: [] };
    return { temps: d.lignes.length || !d.pieces?.length ? d.duree.replace(/^environ (.*) de travail$/, '$1 environ') : DANS_LA_CARAVANE, lignes: d.lignes, ...((d.raison ?? (d.sol?.bloque ? d.sol.phrase : '')) && { note: d.raison ?? d.sol!.phrase }) };
  }
  if (q.genre === 'champ') return ((sans) => ({ temps: m.dispo.texte, lignes: [], ...((m.acquis || sans) && { note: m.acquis ? m.dispo.texte : `${m.dispo.texte}. Il te manque des graines` }) }))(!!m.culture && s.vit && !((disponible(etat).graines_plants ?? 0) >= 1));
  if (q.genre === 'a-prendre') return { temps: m.cle.endsWith('/nouvelle') ? (q.zone === 'louer' ? 'Gratuit, puis tu fixes le loyer' : 'Gratuit, puis tu fixes le prix') : m.dispo.texte, lignes: [], ...(m.dispo.raison && { note: m.dispo.raison }) };
  if (!m.entree) return { temps: q.genre === 'perso' || m.cle === 'zone/commun' ? 'Gratuit' : q.genre === 'mon-terrain' && m.cle === 'travail/agrandir' && s.vit ? 'Des pièces, selon la surface' : 'Selon la surface', lignes: [] };
  if (m.garde) return { temps: RIEN_A_PAYER, lignes: [] };
  const { entree: e } = m;
  if (q.genre !== 'sorte') return q.genre === 'sol' && solGratuit(etat) ? { temps: 'Gratuit, et peint aussitôt', lignes: [] } : prixMatiere(etat, e);
  if (!vit(etat)) return { temps: 'Gratuit ici', lignes: [] };
  const sec = e.id === 'four_verrier' && paysSansSable(etat) ? SANS_SABLE : '';
  const dit = [m.dispo.raison, sec].filter(Boolean).join(' ');
  const note = dit && { note: dit };
  // Il se fait à son atelier : sa fenêtre dit ce qu'il faut, et en combien de temps.
  if (e.source === 'meuble' && D_ATELIER.has(e.id)) return { temps: m.dispo.texte, lignes: [], ...note };
  if (e.taille?.forme === 'trace') return ((d) => ({ ...d, temps: d.temps === 'Gratuit' ? 'Gratuit' : 'Prix pour un mètre', ...note }))(prixAuMetre(etat, { genre: 'trace', type: e.id }, 1, true));
  const d = devisObjet(etat, e.source === 'meuble' ? 'meuble' : 'exterieur', e.id);
  if (!d) return { temps: 'Gratuit', lignes: [], ...note };
  const temps = d.lignes.length ? d.duree.replace(/^environ (.*) de travail$/, '$1 environ').replace(/^moins/, 'Moins') : enCaravane(m.dispo.texte);
  return { temps: ficheExterieur(e.id)?.categorie === 'arbre' && e.source === 'exterieur' ? `${temps}. ${ADULTE_DANS}` : temps, lignes: d.lignes, ...note };
}
/** Au bout d'une ligne : son niveau, et a-t-on de quoi ? */
export interface Signe {
  /** « Niv. 3 » ; sans niveau, le mot de toujours ; vide pour un plan gardé par le joueur. */
  mot: string;
  /** Vert : tout est là. Jaune : il en manque une partie. Rouge : il manque une matière entière, un métier, une découverte. Absent : c'est déjà là. */
  point?: 'tout' | 'partie' | 'rien';
  /** Pour la voix. */
  dit: string;
}
/** Le niveau de cette ligne, sur l'échelle de la partie : celle de la richesse, sinon celle des fiches, comme au catalogue. */
export function niveauDuModele(etat: EtatJeu, m: Modele): number | null {
  if (m.perso) return null;
  const riche = auxNiveaux(etat);
  if (m.haut || m.balustrade) return riche ? (m.haut ?? m.balustrade)!.niveau : null;
  if (m.entree && m.cle.startsWith('finition/')) {
    const vers = m.cle.slice(9) as IdFinition;
    const f = MEUBLES[m.entree.id];
    return !riche ? FINITIONS[vers].niveau : niveauDeCle(f?.amelioration === 'garniture' ? `garniture/${f.categorie}/${vers}` : m.cle);
  }
  if (m.entree) return riche ? niveauDeFiche(m.entree) : (m.entree.niveau ?? null);
  return !riche ? null : niveauDeCle(m.plan ? `structure/${m.plan.id}` : m.cle);
}
/** `d` : ce que dira le bas du tiroir. Le point compte les mêmes lignes : l'un ne contredit jamais l'autre. */
export function signeDe(etat: EtatJeu, m: Modele, d: Detail): Signe {
  if (m.dispo.la) return { mot: m.dispo.mot, dit: m.dispo.texte };
  // Déjà fait : son niveau ne compte plus, et c'est ce mot qui le distingue d'un neuf, au même nom juste dessous.
  if (m.garde) return { mot: m.dispo.mot, point: 'tout', dit: `${m.dispo.texte}, rien à payer` };
  const n = niveauDuModele(etat, m);
  const manquent = d.lignes.filter((l) => l.manque);
  const dire = (point: NonNullable<Signe['point']>, quoi: string): Signe => ({ mot: n !== null ? `Niv.\u00a0${n}` : m.plan ? '' : m.dispo.mot, point, dit: `${n !== null ? `niveau ${n}, ` : ''}${quoi}` });
  if (d.note) return dire('rien', d.note);
  // Un champ : ni devis ni matière, seulement ce que l'on en dit.
  if (m.culture && m.dispo.ton === 'manque') return dire('partie', m.dispo.texte);
  if (!manquent.length) return dire('tout', m.dispo.texte.startsWith(DANS_LA_CARAVANE) ? m.dispo.texte : 'tu as tout');
  const liste = manquent.map((l) => quantiteEnClair(l.ressource, l.manque)).join(', ');
  return manquent.some((l) => l.la <= 0) ? dire('rien', `il manque ${liste}`) : dire('partie', `tu en as une partie, il manque encore ${liste}`);
}
/**
 * Les vignettes d'un modèle, de gauche à droite ; null : « Varié », un autre dessin à chaque pose. La plus à gauche est toujours celle que
 * l'on a en ouvrant : un meuble commence par son dessin de base, et « Varié » vient en dernier ; dehors, arbres et rochers commencent par
 * « Varié ». `change` : une seule chose, déjà là, ne varie pas. Le prix ne dépend jamais du dessin.
 */
export function vignettesDe(m: Modele, change = false): (number | null)[] {
  const l = m.looks.length ? m.looks.map((_, i) => i) : [0];
  return m.looks.length < 2 || change || m.haut ? l : m.entree?.source === 'meuble' ? [...l, null] : [null, ...l];
}
/** Ce que fait le bouton rouge. */
export function motDe(q: Quoi, m?: Modele): 'Placer' | 'Peindre' | 'Tracer' {
  if (q.genre === 'perso' || q.genre === 'a-prendre' || m?.cle === 'zone/commun') return 'Peindre';
  if (q.genre === 'mur' || q.genre === 'pont' || q.genre === 'commun' || m?.entree?.taille?.forme === 'trace') return 'Tracer';
  return q.genre === 'champ' || q.genre === 'mon-terrain' || q.genre === 'travail' || q.genre === 'sol' ? 'Peindre' : 'Placer';
}
