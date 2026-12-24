import { JOURS_ANNEE, JOURS_SAISON } from '../carte/contrat';
import { MEUBLES } from '../donnees/meubles';
import type { EtatJeu } from '../jeu/contrat';
import type { Vec } from '../rendu/contrat';
import type { Personne } from './contrat';
import { SANTE } from './donnees/besoins';
import { CHAMP } from './donnees/travaux';
import { RAPPEL_REFUS } from './donnees/vocations';
import { aUnePorte } from './grille';
import { maisonOu } from './gens';
import { estCouverte, estFait } from './bati';
import { OUTILS } from './donnees/chantiers';
import { lettres } from './visites';
import { aDuFeu, aDuTravail, bloques, joursDeNourriture, lire, quantiteDe } from './lecture';
import { MINUTES_JOUR } from './monde';
import { joursAvantGel, perduAuGel, peutSemer, pillages, resteAMurir } from './champs';
import { nomCulture, nombreOutils } from './travaux';
import { ID_JOUEUR } from './donnees/depart';
import { enAttente } from './ordres';

/** Prévenir tôt, dire la cause, dire quoi faire (cahier des charges, section 12). Des phrases prêtes à afficher. */

export type NiveauAlerte = 'info' | 'attention' | 'grave';
export interface Alerte {
  /** Stable d'une image à l'autre tant que la cause dure. */
  id: string;
  niveau: NiveauAlerte;
  phrase: string;
  /** Endroit à montrer. */
  ou?: Vec;
  personneId?: string;
}

/** On parle de l'hiver tant de jours d'avance. */
const AVANT_HIVER = 20;
/** Jours de nourriture sous lesquels on prévient, puis on s'alarme. */
const NOURRITURE = { attention: 6, grave: 2 };
/** Jours d'hiver, puis de printemps avant les premières récoltes. */
const SOUDURE = JOURS_SAISON.hiver + 14;
/** Bûches à avoir pour passer l'hiver au chaud. */
const BOIS_HIVER = 20;
const DEBUT_HIVER = JOURS_ANNEE - JOURS_SAISON.hiver;

const jours = (n: number): string => `${n} jour${n > 1 ? 's' : ''}`;
/** « Tu as faim » pour le joueur, « Aubin a faim » pour un autre. */
const dire = (p: Personne, tu: string, il: string): string => (p.id === ID_JOUEUR ? `Tu ${tu}` : `${p.nom} ${il}`);

/** Tout ce que le joueur doit savoir, du plus grave au plus léger. À demander une fois par seconde, pas à chaque image. */
export function alertes(etat: EtatJeu): Alerte[] {
  const m = lire(etat);
  if (!m) return [];
  const res: Alerte[] = [];
  const dit = (id: string, niveau: NiveauAlerte, phrase: string, plus: Pick<Alerte, 'ou' | 'personneId'> = {}): void => void res.push({ id, niveau, phrase, ...plus });

  // Sans besoins (premiers morceaux du chapitre 3), on compte la nourriture mais personne n'a faim ni froid : rien à craindre de l'hiver.
  const vit = !m.sim.seulement;
  if (m.sim.seulement === 'deplacements') return res;

  // Manger. Le conseil dépend de ce qui est possible aujourd'hui.
  const conseil = (): string => {
    if (m.sim.parcelles.some((p) => p.phase === 'mure')) return 'récolte ce qui est mûr';
    const legumes = m.sim.parcelles.filter((p) => p.culture === 'legumes' && p.phase === 'pousse' && !perduAuGel(p, m.jour));
    const cueillir = { printemps: 'ramasse des racines dans les prés et les bois', ete: 'ramasse des fruits dans les bois', automne: 'ramasse des fruits et des racines dans les bois', hiver: '' }[m.climat.saison];
    const hiver = m.climat.saison === 'hiver';
    if (legumes.length) return `tes légumes seront mûrs dans ${jours(Math.min(...legumes.map((p) => resteAMurir(p, m.jour))))}${hiver ? '' : ` ; d’ici là, ${cueillir}`}`;
    if (peutSemer('legumes', m.jour)) return 'sème des légumes, ils poussent en dix jours';
    return hiver ? 'plus rien ne pousse avant le printemps, repose-toi près du feu' : cueillir;
  };
  const reste = joursDeNourriture(etat);
  const n = Math.floor(reste);
  if (!vit) void 0;
  else if (reste < 0.05) dit('nourriture', 'grave', `Il n’y a plus rien à manger : ${conseil()}.`);
  else if (n < NOURRITURE.grave) dit('nourriture', 'grave', `Il reste ${n < 1 ? 'moins d’un jour' : jours(n)} de nourriture : ${conseil()}.`);
  else if (n < NOURRITURE.attention) dit('nourriture', 'attention', `Il reste ${jours(n)} de nourriture : ${conseil()}.`);

  if (vit && !aDuFeu(etat) && ['ble', 'riz', 'farine', 'viande', 'poisson'].some((r) => quantiteDe(etat, r as 'ble') > 1)) dit('cuire', 'attention', 'Tu as de quoi cuisiner, mais pas de feu : pose un foyer. Le blé et la viande ne se mangent pas crus.');
  if (lettres(etat).some((l) => !l.lue)) dit('lettre', 'info', 'Une lettre t’attend : lis-la.');
  const repit = Math.ceil(((m.sim.grace ?? 0) - m.sim.pas) / MINUTES_JOUR);
  if (repit > 0) dit('repit', 'info', `Tu as encore ${jours(repit)} pour t’installer : d’ici là, ni la faim ni le froid ne t’affaiblissent.`);
  const o = m.sim.outillage;
  const seul = nombreOutils(m) === 1;
  if (seul && (o.fortune ? o.usureFortune > OUTILS.fortune.duree * OUTILS.alerte : o.usureFer > OUTILS.fer.duree * OUTILS.alerte)) dit('outil', 'attention', 'Ton dernier outil va bientôt casser : garde deux bûches pour en tailler un en bois.');

  // L'hiver.
  const dansLAnnee = m.jour % JOURS_ANNEE;
  const avant = Math.ceil(DEBUT_HIVER - dansLAnnee);
  const enHiver = m.climat.saison === 'hiver';
  if (vit && (enHiver || avant <= AVANT_HIVER)) {
    const quand = enHiver ? 'C’est l’hiver' : `L’hiver arrive dans ${jours(avant)}`;
    const niveau: NiveauAlerte = enHiver || avant <= 6 ? 'grave' : 'attention';
    const maisons = m.etat.maisons.filter((h) => aUnePorte(h) && estCouverte(m.etat, h));
    const dans = (test: (type: string) => boolean): boolean => m.etat.meubles.some((f) => test(f.type) && estFait(m.etat, f.id) && maisons.some((h) => h.id === f.maisonId));
    if (!maisons.length) dit('toit', niveau, m.etat.maisons.some((h) => !estCouverte(m.etat, h)) ? `${quand} et ta maison n’a pas encore de toit : mets-la en priorité, pour qu’on la finisse d’abord.` : `${quand} et tu n’as pas de toit : trace une petite maison avec une porte, et mets-la en priorité.`);
    else if (!dans((t) => MEUBLES[t]!.categorie === 'cuisson')) dit('feu', niveau, m.sim.chantiers.some((c) => c.genre === 'meuble' && MEUBLES[c.type ?? '']?.categorie === 'cuisson') ? `${quand} et ton feu n’est pas encore fait : mets-le en priorité.` : `${quand} et ta maison n’a pas de feu : pose un foyer.`);
    else if (quantiteDe(etat, 'bois') < BOIS_HIVER / (enHiver ? 4 : 1)) dit('bois', enHiver ? 'grave' : 'attention', `${quand} : garde au moins ${BOIS_HIVER} bûches pour le feu, tu en as ${Math.floor(quantiteDe(etat, 'bois'))}.`);
    const voulu = enHiver ? SOUDURE - (dansLAnnee - DEBUT_HIVER) : avant + SOUDURE;
    if (reste < voulu && n >= NOURRITURE.attention) dit('provisions', !enHiver && avant > 6 ? 'attention' : n < voulu / 2 ? 'grave' : 'attention', `${quand} : il faut ${jours(Math.ceil(voulu))} de nourriture pour tenir jusqu’aux récoltes, tu en as ${n}.`);
  }

  // Les gens.
  for (const p of m.sim.personnes) {
    if (p.statut === 'libre') continue;
    const plus = { personneId: p.id, ou: { x: p.x, y: p.y } };
    const b = p.besoins;
    if (p.refus && m.sim.pas - p.refus.pas < RAPPEL_REFUS * 60) dit(`ordre:${p.id}`, 'attention', p.refus.phrase, plus);
    if (enAttente(p)) dit(`voix:${p.id}`, 'info', `${p.nom} n’a pas entendu ton ordre : approche-toi, ou il le recevra à son retour.`, plus);
    const maison = maisonOu(m, p);
    if (maison && !aUnePorte(maison)) dit(`enferme:${p.id}`, 'grave', dire(p, 'es enfermé : perce une porte dans cette maison.', 'est enfermé : perce une porte dans cette maison.'), plus);
    const cause = b.faim >= SANTE.bout ? 'la faim' : b.froid >= SANTE.bout ? 'le froid' : b.sommeil >= SANTE.bout ? 'le manque de sommeil' : null;
    if (p.sante <= 0.02) dit(`sante:${p.id}`, 'grave', dire(p, 'es à bout de forces et travailles très lentement.', 'est à bout de forces et travaille très lentement.') + (cause ? ` La cause : ${cause}.` : ''), plus);
    else if (cause) dit(`sante:${p.id}`, 'grave', dire(p, `t’affaiblis. La cause : ${cause}.`, `s’affaiblit. La cause : ${cause}.`), plus);
    if (b.faim >= 0.5 && b.faim < SANTE.bout) dit(`faim:${p.id}`, 'attention', dire(p, 'as faim et travailles moins vite.', 'a faim et travaille moins vite.'), plus);
    if (b.froid >= 0.5 && b.froid < SANTE.bout) dit(`froid:${p.id}`, 'attention', dire(p, 'as froid : il faut un toit et un feu.', 'a froid : il faut un toit et un feu.'), plus);
    if (p.moral < 0.42) dit(`moral:${p.id}`, 'info', dire(p, 'te lasses de manger toujours la même chose : varie et cuisine.', 'se lasse de manger toujours la même chose : varie et cuisine.'), plus);
    if (p.activite.genre === 'dormir' && p.activite.etape === 'faire' && !p.activite.meubleId) {
      dit(`lit:${p.id}`, 'info', maison ? dire(p, 'dors par terre : un lit te reposerait mieux.', 'dort par terre : un lit le reposerait mieux.') : dire(p, 'dors dehors et te reposes mal : il te faut un toit et un lit.', 'dort dehors et se repose mal : il lui faut un toit et un lit.'), plus);
    } else if (b.sommeil >= 0.85) dit(`sommeil:${p.id}`, 'attention', dire(p, 'manques de sommeil et travailles moins vite.', 'manque de sommeil et travaille moins vite.'), plus);
  }

  // Les champs qui vont se perdre.
  const gel = joursAvantGel(m.jour);
  const pilles = new Map(pillages(etat).map((x) => [x.parcelleId, x]));
  for (const p of m.sim.parcelles) {
    const ou = { ou: { x: p.x, y: p.y } };
    const ble = p.culture === 'ble';
    const pousse = p.phase === 'pousse';
    if (!pousse && p.phase !== 'mure') continue;
    const attente = CHAMP.attente - (m.sim.pas - p.depuis) / MINUTES_JOUR;
    if (pousse && perduAuGel(p, m.jour)) dit(`gel:${p.id}`, 'attention', ble ? 'Ton blé ne sera pas mûr avant le gel : il sera perdu.' : 'Tes légumes ne seront pas mûrs avant le gel : ils seront perdus.', ou);
    else if (gel <= CHAMP.avertirGel && !pousse) dit(`gel:${p.id}`, gel <= 3 ? 'grave' : 'attention', `Moissonne ${ble ? 'ton blé' : 'tes légumes'} avant le gel : il arrive dans ${jours(Math.max(1, Math.floor(gel)))}.`, ou);
    else if (!pousse && attente < 5) dit(`champ:${p.id}`, 'attention', `${nomCulture(p.culture)} : la récolte est mûre et sera perdue dans ${jours(Math.max(1, Math.ceil(attente)))}.`, ou);
    if ((pilles.get(p.id)?.part ?? 0) > 0.3) dit(`oiseaux:${p.id}`, 'attention', pousse ? 'Les oiseaux mangent ton semis : pose un épouvantail.' : `Les oiseaux mangent ${ble ? 'ton blé mûr' : 'tes légumes mûrs'} : moissonne vite, ou pose un épouvantail.`, ou);
  }

  // Le travail arrêté : une phrase par raison.
  const dites = new Set<string>();
  for (const { travail: t, raison } of bloques(m)) {
    if (dites.has(raison)) continue;
    dites.add(raison);
    dit(`travail:${t.cle}`, t.genre === 'garnir_feu' ? 'grave' : t.genre === 'semer' || t.genre === 'glaner' ? 'info' : 'attention', raison, { ou: { x: t.x, y: t.y } });
  }
  if (!aDuTravail(m) && !m.sim.personnes.some((p) => p.activite.halte || p.activite.genre === 'se_deplacer')) dit('oisif', 'info', 'Il n’y a rien à faire : désigne des arbres à couper, un champ à semer ou des graines à ramasser.');

  const rang = { grave: 0, attention: 1, info: 2 };
  return res.sort((a, b) => rang[a.niveau] - rang[b.niveau]);
}
