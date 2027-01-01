import { type ChoixVin, type OffreVin, offresDeVin } from './vin';
import { de } from '../economie/elision';
import { JOURS_ANNEE } from '../carte/contrat';
import { type IdMetier, METIERS } from '../donnees/metiers';
import type { EtatJeu } from '../jeu/contrat';
import type { Vec } from '../rendu/contrat';
import type { Personne as Apparence } from '../rendu/personnages/apparence';
import { annees, naissance, sexeDe } from './ages';
import type { Alerte } from './alertes';
import { direDot } from './bijoux';
import { direEmporte } from './habits';
import type { Personne } from './contrat';
import { apparence, paliers, porteSurLui } from './dessin';
import { ancienDeLaPierre, heritierDe, pretendants, refusPasser } from './succession';
import { ID_JOUEUR } from './donnees/depart';
import { GOUTS } from './donnees/familles';
import { AGES_VIE, COUR, FIN, METIERS_ENFANT, NOCES, NOMS_MAISON, PRENOMS_VIE, SUCCESSION, VILLAGEOIS } from './donnees/lignee';
import { NIVEAUX_RICHESSE, RANGS } from './donnees/richesse';
import { metierPour } from './embauche';
import type { Sexe } from './familles-etat';
import { hacher } from '../rendu/alea';
import { gens, lire } from './lecture';
import {
  Il, NAISSANCE_ANNONCEE, type Promis, barreDe, cadeauPour, il, invitesDeLaNoce, ligneeDe, maitreDe, mereDe, partiDeLAnnee, prenomAuHasard, promisPossibles, refusAdopter, refusDemande, refusPromenade, refusSouhait, refusCouleurs,
} from './lignee';
import { type Ancien, type Ligne, type Couleurs, type LigneVillage, familleFondee } from './lignee-etat';
import { direLeMal } from './maladies';
import { apparenceEnfant } from './maisonnee-vie';
import { MINUTES_JOUR, type Monde, parEtat } from './monde';

/** Ce que l'écran lit de « Ma famille » et de la chronique. Rien ici ne change l'état. */

const jours = (n: number): string => `${n} jour${n > 1 ? 's' : ''}`;
const nomMetier = (id: IdMetier, sexe: Sexe): string => (sexe === 'femme' ? METIERS[id].elle : METIERS[id].lui) ?? METIERS[id].nom;
const ans = (n: number): string => `${n} an${n > 1 ? 's' : ''}`;

export interface VuePromis {
  id: string;
  nom: string;
  sexe: Sexe;
  age: number;
  metier: string;
  /** « Travaille chez toi », « Fille des Caron », « Venue par lettre ». */
  qui: string;
  aime: string;
  /** 0 à 100, et ce qu'elle veut dire. */
  barre: number;
  humeur: string;
  promener: { possible: boolean; raison?: string };
  offrir: { possible: boolean; dit: string };
  demander: { possible: boolean; raison?: string; /** On peut demander, mais la réponse n'est pas sûre. */ risque: boolean };
  /** On lui a déjà parlé. */
  connu: boolean;
  personne: Apparence;
  ou: Vec;
}
export interface VueEnfant {
  id: string;
  nom: string;
  sexe: Sexe;
  age: number;
  /** « Joue », « Aide à la maison », « Apprend le métier de menuisier avec Alix ». */
  quoi: string;
  doue?: string;
  /** De 12 à 17 ans, sans métier choisi : la question attend. */
  aChoisir: boolean;
  aNommer: boolean;
  apprend?: IdMetier;
  /** Ce qu'il sait déjà de ce métier, 0..1 (1 : un bon artisan). */
  savoir?: number;
  adopte: boolean;
  personne: Apparence;
  ou?: Vec;
}
export interface VueLignee {
  /** « Maison de Brive », ou null tant qu'elle n'a pas de nom. */
  maison: string | null;
  toi: { id: string; nom: string; age: number; sexe: Sexe; personne: Apparence; /** On peut encore dire homme ou femme. */ libre: boolean };
  conjoint: { id: string; nom: string; age: number; sexe: Sexe; metier: string; depuis: number; personne: Apparence; ou?: Vec } | null;
  enfants: readonly VueEnfant[];
  promis: readonly VuePromis[];
  noces: { nom: string; jours: number; choix: readonly number[]; invites: number; reculees: boolean; /** Ce que l'on peut y servir, et ce que le joueur a choisi ; null : il n'y a jamais eu de vin ici. */ vin: { choix: ChoixVin; offres: readonly OffreVin[] } | null } | null;
  lettre: { nom: string; sexe: Sexe; age: number; metier: string; aime: string; dot: number; famille: string; reste: number; texte: readonly string[] } | null;
  invite: { nom: string; phrase: string } | null;
  souhait: { possible: boolean; raison?: string } | null;
  /** Souhaité, pas encore annoncé : on peut changer d'avis. Annoncé : jours avant la naissance. */
  attendu: { annonce: boolean; jours: number } | null;
  adopter: { possible: boolean; raison?: string };
  metiers: readonly { id: IdMetier; nom: string }[];
  /** Ceux qui vivent avec toi sans être tes enfants : l'ancien, ses autres enfants, un veuf. */
  proches: readonly VueEnfant[];
  heritage: VueHeritage;
  /** Tes couleurs ; `raison` : pourquoi l'on ne les choisit pas encore. */
  couleurs: { choix?: Couleurs; raison?: string };
  /** Quelqu'un vient de s'éteindre : on en parle six jours. */
  adieu: VueAncien | null;
  /** Tu viens de prendre la suite. */
  passage: { nom: string; vers: string; deces: boolean; jours: number; pas: number } | null;
}
export interface VueHeritage {
  /** Qui prendrait ta suite aujourd'hui. */
  choisi: { id: string; nom: string; genre: 'enfant' | 'apprenti' | 'neveu' };
  liste: readonly { id: string; nom: string; age: number; genre: 'enfant' | 'apprenti' | 'neveu'; metier: string; dans: number; personne?: Apparence }[];
  /** Pourquoi l'on ne peut pas passer la main maintenant. */
  raison?: string;
  /** Ce que l'on dit de tes années, quand il est temps d'y penser. */
  phrase: string;
  /** Ce que tu sais en maître : il l'apprendra deux fois plus vite. */
  savoirs: readonly string[];
  dot: number;
}
export interface VueAncien { id: string; nom: string; sexe: Sexe; age: number; sort: 'mort' | 'parti' | 'etabli'; metier: string; phrase: string; lignes: readonly string[]; personne: Apparence; aUnePierre: boolean }
/** Combien de nuits d'ici là : « dans 3 jours » se compte au calendrier. */
const joursAvant = (m: Monde, pas: number): number => Math.max(0, Math.floor((pas - m.sim.pas + m.heure * 60) / MINUTES_JOUR + 1e-6));
const deMaison = (nom: string): string => `Maison ${de(nom)}`;
const humeur = (b: number): string => (b >= COUR.sur ? 'Vous vous plaisez beaucoup' : b >= COUR.oser ? 'Vous vous plaisez' : b >= 40 ? 'Vous vous entendez bien' : 'Vous vous connaissez peu');

function vuePromis(m: Monde, etat: EtatJeu, c: Promis): VuePromis | null {
  const g = gens(etat).find((x) => x.id === c.id);
  if (!g) return null;
  const [promene, cadeau, demande, barre] = [refusPromenade(m, etat, c), cadeauPour(m, c), refusDemande(m, c), barreDe(m, c)];
  const e = c.sexe === 'femme' ? 'e' : '';
  return {
    id: c.id, nom: c.famille ? `${c.nom} ${c.famille.nom}` : c.nom, sexe: c.sexe, age: c.age, metier: nomMetier(c.metier, c.sexe), aime: GOUTS[c.aime], barre, humeur: humeur(barre), connu: !!m.sim.lignee?.cours?.[c.id], personne: g.personne, ou: { x: g.x, y: g.y },
    qui: c.genre === 'gens' ? 'Travaille chez toi' : c.genre === 'famille' ? `${c.sexe === 'femme' ? 'Fille' : 'Fils'} des ${c.famille!.nom}` : `Venu${e} par lettre`,
    promener: { possible: !promene, ...(promene && { raison: promene }) }, offrir: 'raison' in cadeau ? { possible: false, dit: cadeau.raison } : { possible: true, dit: cadeau.dit },
    demander: { possible: !demande, ...(demande && { raison: demande }), risque: barre < COUR.sur },
  };
}
export const lirePromis = (recu: EtatJeu, id: string): VuePromis | null => { const m = lire(recu); const c = m && !m.sim.seulement ? promisPossibles(m).find((x) => x.id === id) : undefined; return m && c ? vuePromis(m, recu, c) : null; };
/** Peut-on lui faire la cour ? Sans tout calculer : pour montrer le bouton. */
export const peutPlaire = (recu: EtatJeu, id: string): boolean => { const m = recu.simulation && recu.carte && !recu.simulation.seulement ? lire(recu) : null; return !!m && promisPossibles(m).some((x) => x.id === id); };

function vueEnfant(m: Monde, p: Personne, etat: EtatJeu): VueEnfant {
  const age = annees(p.vie?.ne ?? 0, m.sim.pas);
  const [sexe, v] = [sexeDe(p), p.vie!];
  const maitre = v.apprend && maitreDe(m, p, v.apprend);
  const g = gens(etat).find((x) => x.id === p.id);
  const quoi = age >= AGES_VIE.adulte ? `${metierPour(p.vocation, p).replace(/^./, (t) => t.toUpperCase())}, travaille chez toi` : v.apprend ? `Apprend le métier ${de(nomMetier(v.apprend, sexe))}${maitre ? (maitre.id === ID_JOUEUR ? ' avec toi' : ` avec ${maitre.nom}`) : ', sans maître'}` : age >= AGES_VIE.apprend ? 'Attend que tu lui choisisses un métier' : 'Aide trois heures par jour, et joue';
  return {
    id: p.id, nom: p.nom, sexe, age, quoi, ...(v.doue && { doue: nomMetier(v.doue, sexe) }), aChoisir: age >= AGES_VIE.apprend && age < AGES_VIE.adulte && !v.apprend, aNommer: false, adopte: !!v.adopte, personne: apparence(p, m.sim.pas, false, undefined, porteSurLui(m.sim, p.id)), ...(g && { ou: { x: g.x, y: g.y } }),
    ...(v.apprend && { apprend: v.apprend, savoir: Math.min(1, p.metiers[v.apprend] ?? 0) }),
  };
}
const anciensVus = new Map<string, Apparence>();
function vueAncien(sim: NonNullable<EtatJeu['simulation']>, a: Ancien): VueAncien {
  const age = annees(a.ne, a.fin);
  const cle = `${a.id}/${a.visage}`;
  let personne = anciensVus.get(cle);
  if (!personne) anciensVus.set(cle, (personne = { graine: a.visage, role: 'paysan', sexe: a.sexe, age: paliers(age), civil: true, niveau: 2 }));
  const e = a.sexe === 'femme' ? 'e' : '';
  const n = a.enfants?.length ?? 0;
  return {
    id: a.id, nom: a.nom, sexe: a.sexe, age, sort: a.sort, metier: nomMetier(a.metier, a.sexe), personne, aUnePierre: Object.values(sim.lignee?.pierres ?? {}).includes(a.id),
    phrase: a.sort === 'mort' ? `${a.nom} s’est éteint${e} paisiblement, chez ${a.sexe === 'femme' ? 'elle' : 'lui'}, à ${ans(age)}.` : a.sort === 'parti' ? `${a.nom} s’est marié${e} dans un autre pays.` : `${a.nom} s’est établi${e} sur sa terre.`,
    lignes: [`${nomMetier(a.metier, a.sexe).replace(/^./, (t) => t.toUpperCase())}.`, ...(n ? [`${n > 1 ? `${n} enfants` : 'Un enfant'} : ${a.enfants!.join(', ')}.`] : []), ...(a.maisons ? [`${Il(a.sexe)} laisse ${a.maisons > 1 ? `${a.maisons} maisons debout` : 'une maison debout'}.`] : [])],
  };
}
export const lireAncien = (recu: EtatJeu, id: string): VueAncien | null => { const s = recu.simulation; const a = s?.lignee?.anciens?.find((x) => x.id === id); return s && a ? vueAncien(s, a) : null; };
/** De qui parle cette pierre du souvenir. */
export const lirePierre = (recu: EtatJeu, objetId: string): VueAncien | null => { const s = recu.simulation; const a = s && ancienDeLaPierre(s, objetId); return s && a ? vueAncien(s, a) : null; };
function phraseDHeritage(m: Monde, moi: Personne, h: { id: string; genre: VueHeritage['choisi']['genre'] }): string {
  const a = annees(naissance(moi, m.sim.pas), m.sim.pas);
  const fin = moi.vie?.fin;
  if (fin !== undefined) { const n = Math.max(1, Math.ceil((fin - m.sim.pas) / MINUTES_JOUR)); return `Tes forces baissent. Il te reste ${n > 40 ? 'à peu près une année' : jours(n)}.`; }
  return a >= 60 ? 'Tu te fais vieux : tu te fatigues plus vite. Choisis un héritier, ou passe la main.' : a >= 50 ? `Tu as ${ans(a)}. Pense à choisir un héritier.` : `Rien ne presse. ${m.sim.lignee?.heritier === h.id ? 'C’est ton choix, et tu peux en changer.' : h.genre === 'enfant' ? 'L’aîné est proposé d’avance.' : 'Ton premier enfant adulte passera avant.'}`;
}
function vueHeritage(m: Monde, moi: Personne): VueHeritage {
  const h = heritierDe(m);
  const raison = refusPasser(m);
  const nommer = (x: { nom: string; genre: string }): string => (x.genre === 'neveu' ? 'Un neveu ou une nièce' : x.nom);
  return {
    choisi: { id: h.id, nom: nommer(h), genre: h.genre }, ...(raison && { raison }), phrase: phraseDHeritage(m, moi, h), dot: SUCCESSION.dot,
    liste: pretendants(m).map((p) => ({ id: p.id, nom: nommer(p), age: p.age, genre: p.genre, dans: p.dans, metier: p.personne ? metierPour(p.personne.vocation, p.personne) : '', ...(p.personne && { personne: apparence(p.personne, m.sim.pas, false, undefined, porteSurLui(m.sim, p.personne.id)) }) })),
    savoirs: (Object.entries(moi.metiers) as [IdMetier, number][]).filter(([, x]) => x >= SUCCESSION.maitre).map(([k]) => nomMetier(k, 'homme')),
  };
}
export interface VueArbre {
  /** Rang de celui que l'on regarde, et combien ont mené la maison, toi compris. */
  rang: number;
  sur: number;
  parents: readonly TeteArbre[];
  couple: readonly TeteArbre[];
  enfants: readonly TeteArbre[];
}
export interface TeteArbre { id: string; nom: string; age: number; parti: boolean; personne: Apparence }
/** L'arbre, trois générations à la fois, autour de celui qui a mené la maison en `rang` (1 : le premier ; absent : toi). */
export const lireArbre = (recu: EtatJeu, rang?: number): VueArbre | null => {
  const s = recu.simulation;
  if (!s || !s.personnes.some((p) => p.id === ID_JOUEUR)) return null;
  const meneurs = [...(s.lignee?.generations ?? []), ID_JOUEUR];
  const r = Math.max(1, Math.min(meneurs.length, rang ?? meneurs.length));
  interface Quelquun { tete: TeteArbre; parents: readonly string[]; conjoint?: string | undefined }
  const tous = new Map<string, Quelquun>();
  for (const a of s.lignee?.anciens ?? []) { const v = vueAncien(s, a); tous.set(a.id, { tete: { id: a.id, nom: a.nom, age: v.age, parti: true, personne: v.personne }, parents: a.parents ?? [], conjoint: a.conjoint }); }
  for (const p of s.personnes) if (p.statut !== 'libre') tous.set(p.id, { tete: { id: p.id, nom: p.nom, age: annees(naissance(p, s.pas), s.pas), parti: false, personne: apparence(p, s.pas, false, undefined, porteSurLui(s, p.id)) }, parents: p.parente?.parents ?? [], conjoint: p.parente?.conjoint });
  for (const e of s.lignee?.enfants ?? []) tous.set(e.id, { tete: { id: e.id, nom: e.nom, age: annees(e.ne, s.pas), parti: false, personne: apparenceEnfant(e, s.pas) }, parents: e.parents ?? [] });
  const lui = tous.get(meneurs[r - 1]!);
  if (!lui) return null;
  // Son conjoint, même s'il l'a perdu : l'autre s'en souvient.
  const moitie = lui.conjoint !== undefined ? tous.get(lui.conjoint) : [...tous.values()].find((x) => x.conjoint === lui.tete.id);
  const tetes = (l: readonly (Quelquun | undefined)[]): TeteArbre[] => l.flatMap((x) => x?.tete ?? []);
  return { rang: r, sur: meneurs.length, parents: tetes(lui.parents.map((x) => tous.get(x))), couple: tetes([lui, moitie]), enfants: [...tous.values()].filter((x) => x.parents.includes(lui.tete.id)).map((x) => x.tete).sort((a, b) => b.age - a.age) };
};
export const lireLignee = parEtat((recu: EtatJeu): VueLignee | null => {
  const m = recu.simulation && recu.carte ? lire(recu) : null;
  const moi = m?.sim.personnes.find((p) => p.id === ID_JOUEUR);
  if (!m || !moi || m.sim.seulement) return null;
  const l = ligneeDe(m);
  const { pas } = m.sim;
  const c = m.sim.personnes.find((p) => p.id === moi.parente?.conjoint);
  const vus = gens(recu);
  const lieu = (id: string): { ou?: Vec } => { const g = vus.find((x) => x.id === id); return g ? { ou: { x: g.x, y: g.y } } : {}; };
  const petits = l.enfants.map((e): VueEnfant & { mien: boolean } => {
    const age = annees(e.ne, pas);
    return { id: e.id, nom: e.nom, sexe: e.sexe, age, quoi: age < AGES_VIE.berceau ? 'Au berceau' : 'Joue près de la maison', aChoisir: false, aNommer: !!e.aNommer, adopte: !!e.adopte, personne: apparenceEnfant(e, pas), ...lieu(e.id), mien: !!e.parents?.includes(ID_JOUEUR) };
  });
  const grands = m.sim.personnes.filter((p) => p.parente?.parents?.length && p.id !== ID_JOUEUR).map((p) => ({ ...vueEnfant(m, p, recu), mien: p.parente!.parents!.includes(ID_JOUEUR) }));
  const maisonnee = [...grands, ...petits].sort((a, b) => b.age - a.age);
  // Ceux d'avant toi : l'ancien, sa moitié.
  const aines = m.sim.personnes.filter((p) => p.id !== ID_JOUEUR && p.id !== c?.id && !p.parente?.parents?.length && (l.generations?.includes(p.id) || (p.parente && p.statut === 'solde')))
    .map((p): VueEnfant => ({ id: p.id, nom: p.nom, sexe: sexeDe(p), age: annees(naissance(p, pas), pas), quoi: l.generations?.includes(p.id) ? 'A mené la maison avant toi ; aide encore un peu' : moi.parente?.parents?.includes(p.id) ? (sexeDe(p) === 'femme' ? 'Ta mère' : 'Ton père') : p.vie?.retraite ? 'Se repose, et aide un peu' : 'Vit avec vous', aChoisir: false, aNommer: false, adopte: false, personne: apparence(p, pas, false, undefined, porteSurLui(m.sim, p.id)), ...lieu(p.id) }));
  const adieu = l.adieu && pas - l.adieu.pas < FIN.deuil * MINUTES_JOUR ? l.anciens?.find((a) => a.id === l.adieu!.id) : undefined;
  const p = partiDeLAnnee(m);
  const [souhait, adopte] = [refusSouhait(m), refusAdopter(m)];
  const promis = promisPossibles(m).flatMap((x) => vuePromis(m, recu, x) ?? []).sort((a, b) => Number(b.connu) - Number(a.connu) || b.barre - a.barre);
  const [ne, attend] = [l.naissance, l.naissance && l.naissance.pas - pas];
  return {
    maison: l.nom === undefined ? null : deMaison(l.nom), toi: { id: ID_JOUEUR, nom: moi.nom, age: annees(naissance(moi, pas), pas), sexe: sexeDe(moi), personne: apparence(moi, pas, false, undefined, porteSurLui(m.sim, moi.id)), libre: !c },
    conjoint: c ? { id: c.id, nom: c.nom, age: annees(naissance(c, pas), pas), sexe: sexeDe(c), metier: metierPour(c.vocation, c), depuis: Math.floor((pas - (l.mariage ?? pas)) / MINUTES_JOUR / JOURS_ANNEE), personne: apparence(c, pas, false, undefined, porteSurLui(m.sim, c.id)), ...lieu(c.id) } : null,
    enfants: maisonnee.filter((x) => x.mien), proches: [...aines, ...maisonnee.filter((x) => !x.mien)], heritage: vueHeritage(m, moi), couleurs: { ...(l.couleurs && { choix: l.couleurs }), ...((x) => x && { raison: x })(refusCouleurs(m.sim)) }, adieu: adieu ? vueAncien(m.sim as NonNullable<EtatJeu['simulation']>, adieu) : null,
    passage: l.passage && pas - l.passage.pas < 3 * MINUTES_JOUR ? { nom: l.passage.nom, vers: l.passage.vers, deces: !!l.passage.deces, jours: Math.floor((pas - l.passage.pas) / MINUTES_JOUR), pas: l.passage.pas } : null, promis,
    noces: l.noces ? { nom: promis.find((x) => x.id === l.noces!.avec)?.nom ?? '', jours: joursAvant(m, l.noces.pas), choix: NOCES.choix, invites: invitesDeLaNoce(m), reculees: !!l.noces.reculees, vin: m.sim.vin ? { choix: l.noces.vin ?? 'aucun', offres: offresDeVin(m, invitesDeLaNoce(m)) } : null } : null,
    lettre: p && { nom: p.membre.nom, sexe: p.membre.sexe, age: annees(p.membre.ne, pas), metier: nomMetier(p.membre.metier!, p.membre.sexe), aime: GOUTS[p.aime], dot: p.dot, famille: p.famille, reste: p.reste, texte: texteParti(p.membre.nom, p.membre.sexe, annees(p.membre.ne, pas), nomMetier(p.membre.metier!, p.membre.sexe), GOUTS[p.aime], p.dot, p.famille) },
    invite: l.invite ? { nom: l.invite.membre.nom, phrase: l.invite.etape === 'vient' ? `${l.invite.membre.nom} est en route vers chez toi.` : l.invite.etape === 'la' ? `${l.invite.membre.nom} est chez toi pour quelques jours.` : `${l.invite.membre.nom} rentre dans son pays.` } : null,
    souhait: c && mereDe(m) ? { possible: !souhait, ...(souhait && { raison: souhait }) } : null, attendu: ne && attend !== undefined ? { annonce: attend <= NAISSANCE_ANNONCEE, jours: Math.max(1, Math.ceil(attend / MINUTES_JOUR)) } : null,
    adopter: { possible: !adopte, ...(adopte && { raison: adopte }) }, metiers: METIERS_ENFANT.map((id) => ({ id, nom: METIERS[id].nom.replace(/^./, (t) => t.toUpperCase()) })),
  };
});
const texteParti = (nom: string, sexe: Sexe, age: number, metier: string, aime: string, dot: number, famille: string): string[] => [
  'À toi dont on dit du bien jusque chez nous, salut.',
  `${sexe === 'femme' ? 'Ma fille' : 'Mon fils'} ${nom} a ${ans(age)}. ${Il(sexe)} est ${metier}, et ${il(sexe)} aime ${aime}. Il est temps pour ${sexe === 'femme' ? 'elle' : 'lui'} de fonder une maison.`,
  `Si tu le veux, ${il(sexe)} viendra passer trois jours chez toi. Vous verrez bien si vous vous plaisez. S’il y a des noces, ${il(sexe)} apportera ${dot} pièces.`,
  `Le père ${famille}`,
];
/** « Au hasard » : un prénom, un nom de maison ; un autre à chaque essai. */
export const prenomPropose = (recu: EtatJeu, sexe: Sexe, essai: number): string => { const m = lire(recu); return m ? prenomAuHasard(m, sexe, 100 + essai) : ''; };
export const nomDeMaisonPropose = (recu: EtatJeu, essai: number): string => NOMS_MAISON[(Math.floor(hacher(recu.carte?.graine ?? 1, 6170) * NOMS_MAISON.length) + essai) % NOMS_MAISON.length]!;
/** L'âge d'une personne du joueur, à montrer dans sa fiche ; null : on ne la connaît pas. */
export const ageAffiche = (recu: EtatJeu, id: string): number | null => {
  const s = recu.simulation;
  const p = s?.personnes.find((x) => x.id === id);
  if (p && !p.visite && !p.etal) return annees(naissance(p, s!.pas), s!.pas);
  const e = s?.lignee?.enfants.find((x) => x.id === id) ?? (s?.lignee?.invite?.membre.id === id ? s.lignee.invite.membre : s?.familles?.familles.flatMap((f) => f.membres).find((x) => x.id === id));
  return e ? annees(e.ne, s!.pas) : null;
};

// ───────────── La chronique ─────────────

/** De quoi parle une ligne : son dessin dans la page. */
export type SujetChronique = 'naissance' | 'mariage' | 'rang' | 'maison' | 'personne' | 'deces' | 'autre';
export interface LigneChronique { an: number; jour: number; texte: string; sujet: SujetChronique; /** Gens dont on parle, à toucher. */ qui: readonly string[] }
export interface VueChronique { maison: readonly LigneChronique[]; village: readonly LigneChronique[] }
const nomNiveau = (n: number): string => NIVEAUX_RICHESSE[Math.max(1, Math.min(NIVEAUX_RICHESSE.length, n)) - 1]!.nom;
/** `mene` : celui qui menait la maison ce jour-là, s'il n'est plus toi. `sexe` : de qui l'on parle. */
function dire(l: Ligne, mene: string | null, sexe: Sexe): string {
  const metier = (): string => nomMetier(l.mot && Object.hasOwn(METIERS, l.mot) ? (l.mot as IdMetier) : 'paysan', sexe);
  const nom = l.nom ?? 'Quelqu’un';
  const tu = (toi: string, lui: string): string => (mene === null ? toi : lui.replace('*', mene));
  switch (l.quoi) {
    case 'mariage': return `${tu('Tu épouses', '* épouse')} ${nom}.${l.n ? ` Sa dot : ${l.n} pièces.` : ''}`;
    case 'naissance': return `Naissance ${de(nom)}.`;
    case 'adoption': return `${tu('Tu adoptes', '* adopte')} ${nom}, ${ans(l.n ?? 0)}.`;
    case 'aide': return `${nom} a huit ans, et commence à aider.`;
    case 'apprend': return `${nom} apprend le métier ${de(metier())}.`;
    case 'metier': return `${nom} a dix-huit ans : ${metier()}.`;
    case 'niveau': return tu(`Te voilà ${nomNiveau(l.n ?? 1)}.`, `* devient ${nomNiveau(l.n ?? 1)}.`);
    case 'maison': return `Une grande maison est bâtie : ${l.n} m².`;
    case 'puits': return 'Un puits est creusé.';
    case 'mine': return tu('Tu ouvres la montagne.', '* ouvre la montagne.');
    case 'four': return 'Un four à minerai est bâti.';
    case 'nom': return tu(`Ta maison prend un nom : ${deMaison(nom)}.`, `La maison prend un nom : ${deMaison(nom)}.`);
    case 'fete': return 'Une fête est donnée.';
    case 'passage': return `${nom}${l.n ? ', venu d’ailleurs,' : ''} prend la suite ${de(l.mot ?? 'l’ancien')}.`;
    case 'fin': return `${nom} s’éteint paisiblement, à ${ans(l.n ?? 0)}.`;
    case 'dot': return `${nom} part se marier, ${direDot(l.n ?? 0, l.bijou)}.${direEmporte(l.emporte ?? [], sexe)}`;
    case 'couleurs': return `La maison prend ses couleurs : ${l.mot ?? 'les siennes'}.`;
    case 'parure': return tu(l.n === 1 ? 'Tu mets ton plus beau bijou : c’est porté qu’on le remarque.' : 'Tu mets tes plus beaux bijoux : c’est portés qu’on les remarque.', l.n === 1 ? '* met son plus beau bijou.' : '* met ses plus beaux bijoux.');
    case 'terre': return `${nom} s’établit sur sa terre.`;
  }
}
/** Celui dont parle une ligne : il vit chez toi, il s'en est allé, ou il ne reste que son prénom. */
function sexeDans(s: NonNullable<EtatJeu['simulation']>, l: Ligne): Sexe {
  const id = l.qui?.[0];
  const p = s.personnes.find((x) => x.id === id);
  return p ? sexeDe(p) : s.lignee?.anciens?.find((x) => x.id === id)?.sexe ?? ((PRENOMS_VIE.femme as readonly string[]).includes(l.nom ?? '') ? 'femme' : 'homme');
}
const SUJETS: Readonly<Record<Ligne['quoi'], SujetChronique>> = {
  mariage: 'mariage', dot: 'mariage', naissance: 'naissance', adoption: 'naissance', aide: 'personne', apprend: 'personne', metier: 'personne', passage: 'personne', terre: 'personne', niveau: 'rang',
  maison: 'maison', fin: 'deces', puits: 'autre', mine: 'autre', four: 'autre', nom: 'autre', fete: 'autre', couleurs: 'autre', parure: 'autre',
};
const SUJETS_VILLAGE: Readonly<Record<LigneVillage['quoi'], SujetChronique>> = { naissance: 'naissance', mariage: 'mariage', fin: 'deces', part: 'mariage', reprise: 'maison' };
const SAISONS_DITES = ['ce printemps', 'cet été', 'cet automne', 'cet hiver'] as const;
const NOMBRES = ['', 'Une', 'Deux', 'Trois', 'Quatre', 'Cinq', 'Six', 'Sept', 'Huit', 'Neuf', 'Dix'] as const;
function direVillage(x: LigneVillage): string {
  switch (x.quoi) {
    case 'naissance': return `Naissance ${de(x.nom)}, chez les ${x.famille}.`;
    case 'mariage': return `Noces chez les ${x.famille} : ${x.nom}.`;
    case 'fin': return `${x.nom} s’éteint paisiblement, chez les ${x.famille}.`;
    case 'part': return `${x.nom} quitte les ${x.famille} pour se marier.`;
    case 'reprise': return `${x.nom} reprend la maison des ${x.famille}.`;
  }
}
/** Trois lignes par saison au plus ; au-delà, « Trois naissances ce printemps. » */
function regrouper(l: readonly LigneVillage[], jourDe: (pas: number) => number): { pas: number; texte: string; sujet: SujetChronique }[] {
  const par = new Map<number, LigneVillage[]>();
  for (const x of l) { const k = Math.floor(jourDe(x.pas) / (JOURS_ANNEE / 4)); par.set(k, [...(par.get(k) ?? []), x]); }
  return [...par.entries()].flatMap(([k, siens]) => {
    if (siens.length <= VILLAGEOIS.parSaison) return siens.map((x) => ({ pas: x.pas, texte: direVillage(x), sujet: SUJETS_VILLAGE[x.quoi] }));
    return (['naissance', 'mariage', 'fin', 'part', 'reprise'] as const).flatMap((quoi) => {
      const q = siens.filter((x) => x.quoi === quoi);
      if (q.length < 2) return q.map((x) => ({ pas: x.pas, texte: direVillage(x), sujet: SUJETS_VILLAGE[quoi] }));
      const mots = { naissance: 'naissances', mariage: 'noces', fin: 'fins de vie paisibles', part: 'départs pour se marier', reprise: 'maisons reprises' }[quoi];
      return [{ pas: q[0]!.pas, texte: `${NOMBRES[q.length] ?? q.length} ${mots} ${SAISONS_DITES[k % 4]} : ${q.map((x) => x.nom).join(', ')}.`, sujet: SUJETS_VILLAGE[quoi] }];
    });
  });
}
/**
 * Ce que l'on sait des débuts, retrouvé dans l'état (lettres, contrats, terres) : rien n'est écrit, rien n'est inventé. Puis le livre, tenu depuis le jour
 * où la famille est fondée.
 */
export const lireChronique = parEtat((recu: EtatJeu): VueChronique | null => {
  const s = recu.simulation;
  if (!s || !recu.carte || s.seulement) return null;
  const jourDe = (pas: number): number => Math.max(0, Math.floor((recu.horloge.jour ?? 0) + (recu.horloge.heure * 60 - (s.pas - pas)) / MINUTES_JOUR + 1e-6));
  const l: { pas: number; texte: string; sujet: SujetChronique; qui?: readonly string[] }[] = [];
  const v: typeof l = [];
  const pas0 = s.pas - ((recu.horloge.jour ?? 0) * MINUTES_JOUR + recu.horloge.heure * 60);
  // Qui menait la maison, d'après les passages de main : avant le premier, c'est l'ancien dont on parle.
  const mains = (s.lignee?.livre ?? []).filter((x) => x.quoi === 'passage');
  const mene = (pas: number): string | null => mains.find((x) => x.pas > pas)?.mot ?? null;
  const tu = (pas: number, toi: string, lui: string): string => { const n = mene(pas); return n === null ? toi : lui.replace('*', n); };
  l.push({ pas: pas0, sujet: 'personne', texte: s.caravane ? tu(pas0, 'Tu arrives avec ton âne et ta caravane.', '* arrive avec son âne et sa caravane.') : tu(pas0, 'Tu arrives dans ce pays.', '* arrive dans ce pays.') });
  if (s.installe) l.push({ sujet: 'maison', pas: pas0 + s.installe.jour * MINUTES_JOUR + 720, texte: tu(pas0 + s.installe.jour * MINUTES_JOUR + 720, 'Ton premier toit est posé.', '* pose son premier toit.') });
  for (const x of s.lettres) if (x.recue !== undefined) {
    if (x.genre === 'moisson') l.push({ sujet: 'autre', pas: x.recue, texte: tu(x.recue, 'Ta première moisson est rentrée.', '* rentre sa première moisson.') });
    if (x.genre === 'maison') l.push({ sujet: 'maison', pas: x.recue, texte: tu(x.recue, 'Ta première maison bâtie de tes mains est finie.', '* finit une maison bâtie de ses mains.') });
    if (x.genre === 'rang' && x.rang !== undefined && (s.richesse?.rang ?? 0) >= x.rang && !s.lettres.some((y) => y.genre === 'rang' && y.rang === x.rang && (y.recue ?? 0) > x.recue!)) l.push({ sujet: 'rang', pas: x.recue, texte: tu(x.recue, 'Le seigneur te propose un rang, et tu l’acceptes', 'Le seigneur propose un rang à *') + ` : ${RANGS[x.rang - 1]!.nom.toLowerCase()}.` });
  }
  for (const p of s.personnes) if (p.contrat) l.push({ sujet: 'personne', pas: p.contrat.depuis, texte: `${p.nom} entre à ${mene(p.contrat.depuis) === null ? 'ton service' : 'son service'}.`, qui: [p.id] });
  for (const x of s.lignee?.livre ?? []) l.push({ pas: x.pas, sujet: SUJETS[x.quoi], texte: dire(x, mene(x.pas), sexeDans(s, x)), qui: x.qui ?? [] });
  for (const f of s.familles?.familles ?? []) if (f.terre) v.push({ sujet: 'personne', pas: f.terre.depuis, texte: `Les ${f.arrives ?? f.nom} s’installent : ${METIERS[f.metier].nom}.` });
  for (const x of s.familles?.laissees ?? []) v.push({ sujet: 'maison', pas: x.depuis, texte: `Les ${x.de} s’en vont. Leur maison reste vide.` });
  v.push(...regrouper(s.lignee?.village ?? [], jourDe));
  const ranger = (t: typeof l): LigneChronique[] => t.sort((a, b) => a.pas - b.pas).map((x) => { const j = jourDe(x.pas); return { an: Math.floor(j / JOURS_ANNEE) + 1, jour: (j % JOURS_ANNEE) + 1, texte: x.texte, sujet: x.sujet, qui: x.qui ?? [] }; });
  return { maison: ranger(l), village: ranger(v) };
});

// ───────────── Ce qu'il faut en dire ─────────────

export function alertesLignee(m: Monde): Alerte[] {
  const res: Alerte[] = [];
  const p = partiDeLAnnee(m);
  if (p) res.push({ id: `parti:${p.annee}`, niveau: 'info', phrase: `Une lettre propose de te présenter ${p.membre.nom}. Réponds dans Royaume, Gens, Ma famille.`, maFamille: true });
  const l = m.sim.lignee;
  if (!l?.couleurs && !refusCouleurs(m.sim)) res.push({ id: 'couleurs', niveau: 'info', phrase: 'Te voilà paysan libre : choisis les couleurs de ta maison, dans Ma famille.', maFamille: true });
  if (!l) return res;
  const { pas } = m.sim;
  if (l.invite?.etape === 'la' && pas - l.invite.depuis < MINUTES_JOUR) res.push({ id: `invite:${l.invite.membre.id}`, niveau: 'info', phrase: `${l.invite.membre.nom} est chez toi pour trois jours : promenez-vous, faites connaissance.`, maFamille: true });
  if (l.noces) {
    const n = joursAvant(m, l.noces.pas);
    const invites = invitesDeLaNoce(m);
    res.push(l.noces.reculees ? { id: 'noces', niveau: 'attention', phrase: `Il manque de quoi nourrir tes invités : tes noces attendent ${jours(n)}. Il faut ${invites} rations.`, maFamille: true } : { id: 'noces', niveau: 'info', phrase: `${n <= 1 ? 'Tes noces sont pour bientôt' : `Tes noces sont dans ${jours(n)}`} : garde ${invites} rations pour les invités.`, maFamille: true });
  }
  if (l.fete) res.push({ id: 'fete_noces', niveau: 'info', phrase: 'C’est le jour de tes noces : tout le monde mange et chante devant chez toi.', maFamille: true });
  const n = l.naissance && l.naissance.pas - pas;
  if (n !== undefined && n <= NAISSANCE_ANNONCEE) {
    const mere = mereDe(m);
    res.push({ id: `attendu:${l.naissance!.pas}`, niveau: 'info', phrase: `${mere?.id === ID_JOUEUR ? 'Tu attends' : `${mere?.nom ?? 'Ton conjoint'} attend`} un enfant : il naîtra dans ${jours(Math.max(1, Math.ceil(n / MINUTES_JOUR)))}. Prépare un berceau, et sème un peu plus.`, maFamille: true });
  }
  for (const e of l.enfants) if (e.aNommer) res.push({ id: `nommer:${e.id}`, niveau: 'info', phrase: e.adopte ? `${e.nom} est arrivé${e.sexe === 'femme' ? 'e' : ''} chez toi : souhaite-lui la bienvenue.` : `Tu as ${e.sexe === 'femme' ? 'une fille' : 'un fils'} ! Choisis son prénom.`, maFamille: true });
  for (const q of m.sim.personnes) if (q.parente?.parents?.length && q.id !== ID_JOUEUR && q.vie?.ne !== undefined && !q.vie.apprend) { const age = annees(q.vie.ne, pas); if (age >= AGES_VIE.apprend && age < AGES_VIE.adulte) res.push({ id: `metier:${q.id}`, niveau: 'info', phrase: `${q.nom} a ${ans(age)}. Que va-t-${il(sexeDe(q))} apprendre ?`, maFamille: true }); }
  // Vieillir : on prévient tôt, puis on rappelle, sans insister.
  const moi = m.sim.personnes.find((q) => q.id === ID_JOUEUR);
  if (moi?.vie?.ne !== undefined && familleFondee(l)) {
    const a = annees(moi.vie.ne, pas);
    const jourDeLAn = ((pas - moi.vie.ne) % (JOURS_ANNEE * MINUTES_JOUR)) / MINUTES_JOUR;
    const h = heritierDe(m);
    const suite = h.genre === 'neveu' ? 'Un neveu ou une nièce prendra ta suite, sauf si tu choisis quelqu’un.' : `${h.nom} prendra ta suite.`;
    if (moi.vie.fin !== undefined) {
      const n = Math.max(1, Math.ceil((moi.vie.fin - pas) / MINUTES_JOUR));
      const palier = FIN.annonces.filter((x) => n <= x).at(-1);
      if (palier !== undefined && (palier <= 3 || palier - n < 3)) res.push({ id: `fin:${palier}:${moi.vie.ne}`, niveau: 'attention', phrase: `Tes forces baissent. Il te reste ${n > 40 ? 'à peu près une année' : jours(n)}. ${suite}`, maFamille: true });
    } else if ((a === 50 || a === 60) && jourDeLAn < 4) res.push({ id: `age:${a}:${moi.vie.ne}`, niveau: 'info', phrase: a === 50 ? 'Tu as cinquante ans. Pense à choisir un héritier.' : 'Tu te fais vieux : tu te fatigues plus vite. Choisis un héritier, ou passe la main.', maFamille: true });
  }
  for (const q of m.sim.personnes) { const mal = direLeMal(m, q); if (mal) res.push({ id: `mal:${q.id}`, niveau: 'info', phrase: `${q.id === ID_JOUEUR ? 'Tu as pris froid' : `${q.nom} a pris froid`}. ${mal.conseil}` }); }
  for (const q of m.sim.personnes) if (q.id !== ID_JOUEUR && q.vie?.fin !== undefined && q.vie.fin - pas < 3 * MINUTES_JOUR && (q.parente || l.generations?.includes(q.id))) res.push({ id: `veille:${q.id}`, niveau: 'info', phrase: `${q.nom} est bien fatigué${sexeDe(q) === 'femme' ? 'e' : ''}, et n’en a plus pour longtemps. Va lui parler, si tu veux.`, maFamille: true });
  if (l.adieu && pas - l.adieu.pas < FIN.deuil * MINUTES_JOUR) { const a = l.anciens?.find((x) => x.id === l.adieu!.id); if (a && !(l.passage?.deces && l.passage.de === a.id && pas - l.passage.pas < MINUTES_JOUR)) res.push({ id: `adieu:${a.id}`, niveau: 'info', phrase: `Cette nuit-là, ${a.nom} s’est éteint${a.sexe === 'femme' ? 'e' : ''} paisiblement. La maisonnée est un peu triste.`, maFamille: true }); }
  if ((l.faim ?? 0) > 0) res.push({ id: 'petits_faim', niveau: 'attention', phrase: 'Il n’y a pas eu assez à manger pour tes enfants hier soir : remplis tes réserves.', maFamille: true });
  return res;
}
/** Ce qui attend une réponse du joueur, par identifiant : à ×5, le temps repasse alors à ×1. */
export const questionsLignee = (recu: EtatJeu): readonly string[] => {
  const s = recu.simulation;
  if (!s || !recu.carte || s.seulement) return [];
  const m = lire(recu);
  return m ? alertesLignee(m).filter((a) => /^(parti|invite|nommer|metier|fin|age|adieu):/.test(a.id)).map((a) => a.id) : [];
};
export const aUneFamille = (etat: EtatJeu): boolean => familleFondee(etat.simulation?.lignee);

/** Ce qu'a cette personne, si elle est malade. */
export const lireMal = (etat: EtatJeu, id: string): { phrase: string; conseil: string } | null => { const p = etat.simulation?.personnes.find((x) => x.id === id); return p?.vie?.mal ? direLeMal({ sim: etat.simulation!, etat }, p) : null; };
