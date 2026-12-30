import type { Saison } from '../carte/contrat';
import type { IdRessource } from '../donnees/ressources';
import type { EtatJeu } from '../jeu/contrat';
import { quantiteEnClair } from '../economie';
import { resteAMurir, attenteSemis, peutSemer, recolteDe } from './champs';
import type { IdCulture, Parcelle, Personne } from './contrat';
import { CUISINE_VIDE } from './cuisine-etat';
import { ASSEZ_DE_LA_MEME, type Difficulte, METIER_CULTURE, NOMS_SAISONS, ORDRE_CULTURES, TOUTES_CULTURES, VIVRES_ASSURES } from './donnees/cultures';
import { CHAMP } from './donnees/travaux';
import { faitSec, prochainePeriode } from './eau';
import { compterGarde } from './garde-manger';
import type { Monde } from './monde';
import { provisions } from './provisions';
import { rationsDe } from './stocks';
import type { ResultatTache } from './taches';
import { commander } from './taches';
import { estVivace } from './vigne';

/** Choisir ce que l'on sème. Seul, on est toujours mené vers le plus facile et le plus sûr. */

/**
 * RÉGLAGE. À partir de là, on sème onze cultures, les repas ont des paliers et des atouts, quelqu'un peut être cuisinier, et il y a des
 * périodes sèches. L'état lui-même si c'est déjà fait. À appeler une fois, après `commencer`.
 */
export const activerCultures = (etat: EtatJeu): ResultatTache =>
  etat.simulation?.cuisine ? { ok: true, etat } : commander(etat, (m) => {
    if (m.sim.seulement) return { raison: 'Ce n’est pas encore utile : pour le moment, personne n’a faim.' };
    m.sim.cuisine = CUISINE_VIDE(m.sim.pas);
    compterGarde(m);
    return undefined;
  });
/**
 * Déclare un meuble ou un objet commun (« pour tous »), ou le reprend. Sans effet pour l'instant : au chapitre 4, les familles s'en serviront et
 * s'en occuperont d'elles-mêmes.
 */
export const declarerCommun = (etat: EtatJeu, objetId: string, oui = true): ResultatTache =>
  commander(etat, (m) => {
    const c = m.sim.cuisine;
    if (!c) return { raison: 'Ce n’est pas encore utile ici.' };
    if (oui && !m.etat.meubles.some((x) => x.id === objetId) && !m.etat.exterieurs.some((x) => x.id === objetId)) return { raison: 'Cet objet n’est plus là.' };
    const autres = (c.communs ?? []).filter((x) => x !== objetId);
    m.sim.cuisine = { ...c, communs: oui ? [...autres, objetId] : autres };
    return undefined;
  });
export const estCommun = (etat: EtatJeu, objetId: string): boolean => !!etat.simulation?.cuisine?.communs?.includes(objetId);
export const culturesActives = (etat: EtatJeu): boolean => !!etat.simulation?.cuisine;

const siens = (m: Pick<Monde, 'sim'>): Personne[] => m.sim.personnes.filter((p) => p.statut !== 'libre');
export const estSeul = (m: Pick<Monde, 'sim'>): boolean => siens(m).length <= 1;

/** Pourquoi on ne peut pas encore semer cette culture ; null : on peut. Éteint, seuls le blé et les légumes existent. */
export function fauteCulture(m: Pick<Monde, 'sim'>, id: IdCulture): string | null {
  if (id === 'ble' || id === 'legumes') return null;
  if (!m.sim.cuisine || !Object.hasOwn(TOUTES_CULTURES, id)) return 'Cette culture ne se sème pas encore ici.';
  const metier = METIER_CULTURE[id as keyof typeof METIER_CULTURE];
  return metier && !siens(m).some((p) => p.metiers[metier] !== undefined) ? 'Il faut un tisserand pour travailler le lin : sème-le quand tu en auras un.' : null;
}

const FACILES = (Object.keys(TOUTES_CULTURES) as IdCulture[]).filter((c) => TOUTES_CULTURES[c].vivriere).sort((a, b) => TOUTES_CULTURES[a].rang! - TOUTES_CULTURES[b].rang!);
/** De quoi manger au plus vite : la plus simple des cultures qu'on peut encore semer, sans compter l'ouvrage déjà en cours. Réglage éteint : les légumes. */
export const cultureVivriere = (m: Pick<Monde, 'sim' | 'jour'>): IdCulture => (m.sim.cuisine ? (FACILES.find((c) => peutSemer(c, m.jour)) ?? 'raves') : 'legumes');

export interface Conseil {
  culture: IdCulture;
  phrase: string;
}
const majuscule = (s: string): string => s.charAt(0).toUpperCase() + s.slice(1);
const nomDe = (c: IdCulture): string => TOUTES_CULTURES[c].mots.du;
export function conseiller(m: Monde): Conseil {
  if (!m.sim.cuisine) return { culture: 'legumes', phrase: 'Des légumes : ils poussent en dix jours et se mangent même crus.' };
  const base = cultureVivriere(m);
  if (!peutSemer(base, m.jour)) {
    const d = Math.min(...FACILES.map((c) => attenteSemis(c, m.jour)));
    return { culture: base, phrase: `${majuscule(nomDe(base))}, mais pas tout de suite : on pourra semer dans ${d} jour${d > 1 ? 's' : ''}.` };
  }
  const surface = (c: IdCulture): number => m.sim.parcelles.filter((p) => p.culture === c).reduce((s, p) => s + p.surface, 0);
  const possibles = FACILES.filter((c) => c !== 'legumes' && peutSemer(c, m.jour, CHAMP.heuresParJour));
  // Il fait sec, ou presque : ce qui supporte la soif.
  const seche = prochainePeriode(m);
  if (faitSec(m) || (seche && seche.debut - m.jour < 4)) {
    const sobre = [...possibles].sort((a, b) => TOUTES_CULTURES[a].soif - TOUTES_CULTURES[b].soif)[0];
    if (sobre) return { culture: sobre, phrase: `${majuscule(nomDe(sobre))} : c’est ce qui supporte le mieux le temps sec.` };
  }
  const v = provisions(m);
  if (!estSeul(m) && v.jours + v.enTerre >= VIVRES_ASSURES) {
    const cereale = (['seigle', 'ble'] as const).filter((c) => peutSemer(c, m.jour, CHAMP.heuresParJour)).sort((a, b) => surface(a) - surface(b))[0];
    if (cereale) return { culture: cereale, phrase: `${majuscule(nomDe(cereale))} : tes légumes sont assurés et vous êtes plusieurs, il est temps de faire du pain.` };
  }
  // Le plus simple d'abord ; une fois qu'il y en a assez, un autre légume facile, pour varier la soupe.
  const voulu = CHAMP.parPersonne * Math.max(1, siens(m).length) * ASSEZ_DE_LA_MEME;
  const premier = possibles[0] ?? base;
  const autre = surface(premier) >= voulu ? [...possibles].sort((a, b) => surface(a) - surface(b))[0] : undefined;
  return autre && autre !== premier
    ? { culture: autre, phrase: `${majuscule(nomDe(autre))} : tu as déjà assez ${TOUTES_CULTURES[premier].mots.de}, et c’est presque aussi facile.` }
    : { culture: premier, phrase: premier === 'raves' ? 'Des raves : mûres en huit jours, elles craignent peu le froid et nourrissent même crues.' : `${majuscule(nomDe(premier))} : c’est le plus simple à semer en ce moment.` };
}

/** La dernière culture choisie, à mettre en valeur ; à défaut, la plus facile du moment. Le joueur choisit à chaque champ. */
export const derniereDe = (m: Monde): IdCulture => m.sim.cuisine?.derniere ?? conseiller(m).culture;

export interface PerteChange {
  /** À demander avant de changer : quelque chose serait perdu. */
  question: boolean;
  /** Mûr : on le récolte d'abord. */
  recolte: readonly (readonly [IdRessource, number])[];
  /** Pas mûr : ce qu'on ne récoltera jamais. */
  perdu: readonly (readonly [IdRessource, number])[];
  phrase: string;
}
/** Ce que l'on perdrait en changeant la culture de ce champ maintenant ; null s'il n'existe pas. */
export function perteDe(m: Monde, parcelleId: string): PerteChange | null {
  const p = m.sim.parcelles.find((x) => x.id === parcelleId);
  if (!p) return null;
  const { mots } = TOUTES_CULTURES[p.culture];
  const donne = recolteDe(p);
  const nom = majuscule(mots.ton);
  if (p.phase === 'mure') return { question: false, recolte: donne, perdu: [], phrase: `${nom} se ${mots.pasMur.startsWith('ils') || mots.pasMur.startsWith('elles') ? 'récoltent' : 'récolte'} d’abord : rien n’est perdu.` };
  if (p.phase !== 'pousse') return { question: false, recolte: [], perdu: [], phrase: 'Rien ne pousse encore ici : rien n’est perdu.' };
  if (estVivace(p.culture)) return { question: true, recolte: [], perdu: donne, phrase: `Arracher ${mots.ton} : les ceps seraient perdus, et une autre ne donnerait qu’à son deuxième automne.` };
  const principal = donne.find(([r]) => r !== 'graines_plants' && r !== 'paille') ?? donne[0]!;
  return { question: true, recolte: [], perdu: donne, phrase: `${nom} ${mots.pasMur.split(' ').slice(1).join(' ').replace('seront', 'sont').replace('sera', 'est').replace('ne est', 'n’est')} : tu perdrais environ ${quantiteEnClair(principal[0], Math.max(1, Math.round(principal[1])))}, et le travail déjà fait.` };
}

/** Une culture, telle que l'écran la montre. */
export interface VueCulture {
  id: IdCulture;
  nom: string;
  difficulte: Difficulte;
  /** À quoi elle sert et pourquoi elle est facile ou non, en une phrase. */
  phrase: string;
  /** Le jeu la propose d'office. */
  conseillee: boolean;
  /** C'est la dernière que le joueur a choisie : à mettre en valeur. */
  derniere?: true;
  /** « Semis au printemps ou en été, mûr en 8 jours ». */
  quand: string;
  semis: readonly Saison[];
  jours: number;
  /** Ce que donne un mètre carré de bonne terre, et jours de nourriture d'une personne, cuits, pour 10 m². */
  donne: readonly (readonly [IdRessource, number])[];
  nourrit: number;
  /** Mètres carrés déjà en terre ou tracés. */
  surface: number;
  /** Peut-on la semer aujourd'hui et la récolter avant le gel ? Sinon, dans combien de jours. */
  maintenant: boolean;
  attente: number;
  /** Présent : elle reste visible, mais marquée « plus tard, à plusieurs », avec la raison. */
  plusTard?: string;
  /** Présent : on ne peut pas du tout la semer. */
  refus?: string;
}
const enSaisons = (l: readonly Saison[]): string => l.map((s) => (s === 'printemps' ? 'au printemps' : `en ${NOMS_SAISONS[s]}`)).join(' ou ');
export function listerCultures(m: Monde): VueCulture[] {
  const { culture } = conseiller(m);
  const seul = estSeul(m);
  return ORDRE_CULTURES.filter((id) => m.sim.cuisine || id === 'ble' || id === 'legumes').map((id): VueCulture => {
    const f = TOUTES_CULTURES[id];
    const refus = fauteCulture(m, id);
    return {
      id, nom: f.nom, difficulte: f.difficulte, phrase: f.phrase, conseillee: id === culture, ...(id === m.sim.cuisine?.derniere && { derniere: true as const }), quand: f.vivace ? `Se plante ${enSaisons(f.semis)}, donne chaque automne dès la deuxième année` : `Semis ${enSaisons(f.semis)}, mûr en ${f.jours} jours`, semis: f.semis, jours: f.vivace ? Math.ceil(resteAMurir({ culture: id, croissance: 0, jeune: true }, m.jour)) : f.jours,
      donne: Object.entries(f.recolte) as [IdRessource, number][], nourrit: Math.round(rationsDe(f.recolte, true) * 100) / 10, surface: m.sim.parcelles.filter((p) => p.culture === id).reduce((s, p) => s + p.surface, 0),
      maintenant: !refus && peutSemer(id, m.jour), attente: attenteSemis(id, m.jour),
      ...(m.sim.cuisine && ((seul && f.difficulte !== 'facile') || refus) && { plusTard: refus ?? f.phrase }), ...(refus && { refus }),
    };
  });
}
/** Ce qu'on dirait d'un champ qu'on touche : « Raves, à arroser ». Pour `lecture.champs`. */
export const nomDuChamp = (p: Pick<Parcelle, 'culture'>): string => TOUTES_CULTURES[p.culture].nom;
