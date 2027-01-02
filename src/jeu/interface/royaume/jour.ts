import { MOBILIER } from '../../../donnees/mobilier';
import { RESERVES_ARTICLE } from '../../../simulation/donnees/ressources';
import type { Manque } from './donnees';
import type { EcranRoyaume } from './rubriques';
import type { Dit } from './standard';

/** Ce que « Aujourd'hui » dit des alertes : une ligne par sorte de problème, un titre court, et le geste qui le règle. Sans élément de page. Une phrase que l'on ne reconnaît pas se montre telle quelle. */

/** `loger` : Construire, Dormir ; `abris`, `ranger` : un rangement de plus, dehors ou dedans ; `ramasser` : des baies, en Agir. Le reste suit l'alerte, comme avant. */
export type Geste = 'loger' | 'abris' | 'ranger' | 'ramasser' | 'alerte';
export interface LigneDuJour {
  /** L'alerte, ou la première de celles qu'elle réunit. */
  alerte: Manque;
  titre?: string;
  sous?: Dit;
  phrase?: Dit;
  geste: Geste;
  /** Une ligne qui en réunit plusieurs : la page où elles sont toutes. Absente : le bouton montre la première. */
  vers?: EcranRoyaume;
  /** Ce que l'on conseille de poser : « bucher ». */
  type?: string;
  /** Le mot du bouton. */
  bouton: string;
}
const plat = (t: string): string => t.replace(/[\u00a0\u202f]/g, ' ');
const majuscule = (t: string): string => t.charAt(0).toUpperCase() + t.slice(1);
const jours = (n: number): string => `${n} jour${n > 1 ? 's' : ''}`;
const enListe = (l: readonly string[]): string => (l.length < 2 ? l.join('') : `${l.slice(0, -1).join(', ')} et ${l.at(-1)}`);
const uniques = (l: readonly string[]): string[] => [...new Set(l)];
/** Ceux que l'on pose dehors, « un bûcher », tels que le jeu les conseille ; les autres sont des meubles. */
export const DEHORS: ReadonlySet<string> = new Set(Object.entries(RESERVES_ARTICLE).filter(([id]) => Object.hasOwn(MOBILIER, id)).map(([, nom]) => nom));
/** « un bûcher » : ce que l'on pose. */
const TYPES = new Map(Object.entries(RESERVES_ARTICLE).map(([id, nom]) => [nom, id]));
export const typeConseille = (nom: string): string | undefined => TYPES.get(nom);

const DORT = /^(.+) dort dehors et travaille mal.* dans (\d+) jours?/;
const PLACE = /^(Plus de place|Pas de réserve) pour (?:les |la |le |l’)(.+) : pose (?:encore )?(.+)\.$/;
const HIVER = /^(.+?) : il faut (\d+) jours? de nourriture .*?Tu en as (\d+)(?: et tes champs en donneront (\d+))?\. (.+)\.$/;
const RESTE = /^(Il (?:reste|n’y a plus).+?) : (.+)\.$/;

/** Plusieurs alertes de la même sorte ne font qu'une ligne : « 14 personnes ont faim ». Seule, chacune garde sa phrase. */
interface Sorte {
  /** Reconnue à sa phrase, son premier groupe étant le nom de qui elle parle ; ou au début de son identifiant. */
  dit: RegExp | string;
  /** `noms` : ce qu'a pris le premier groupe de `dit`, un par alerte. */
  titre(n: number, noms: readonly string[]): string;
  /** Sous le titre ; à défaut, les noms. `jours` : le délai le plus court de leurs phrases, ou ''. */
  sous?: string | ((jours: string, l: readonly Manque[]) => string);
  vers?: EcranRoyaume;
}
const gens = (dit: RegExp, font: string): Sorte => ({ dit, titre: (n) => `${n} personnes ${font}`, vers: 'Gens' });
const plainte = (dit: RegExp, font: string): Sorte => ({ dit, titre: (n) => `${n} ouvriers ${font}`, sous: (j) => `Le premier partira dans ${j}`, vers: 'Gens' });
const betes = (dit: string, titre: (n: number) => string, sous?: string): Sorte => ({ dit, titre, ...(sous && { sous }), vers: 'Bêtes' });
/** Ce qui s'use et se répare (`alertesNature`) : ce qui manque pour le faire, sinon le geste. */
const reparer = (dit: RegExp, titre: Sorte['titre'], geste: string): Sorte => ({ dit, titre, sous: (_, l) => { const manque = l.flatMap((m) => /: (il manque .+?) pour cette réparation/.exec(plat(m.phrase))?.[1] ?? [])[0]; return manque ? `${majuscule(manque)} pour ${l.length > 1 ? 'les réparer' : 'le réparer'}` : geste; } });
/** « 2 toits de chaume vieillissent » ; de plusieurs sortes, « 3 toits vieillissent ». */
const toits = (dit: RegExp, font: string): Sorte => reparer(dit, (n, noms) => `${n} toits${uniques(noms).length > 1 ? '' : ` ${noms[0]}`} ${font}`, 'Quelques heures suffisent pour chacun');
const SORTES: readonly Sorte[] = [
  toits(/^Le toit (.+?) vieillit :/, 'vieillissent'), toits(/^Le toit (.+?) est troué /, 'sont troués'), toits(/^Le toit (.+?) a brûlé par endroits/, 'ont brûlé par endroits'), toits(/^Le toit (.+?) a perdu quelques /, 'ont souffert de la tempête'),
  reparer(/^(Cette clôture) penche/, (n) => `${n} clôtures penchent`, 'Redresse-les'), reparer(/^(Un bout) de clôture est couché/, (n) => `${n} bouts de clôture sont couchés`, 'Redresse-les'), reparer(/^(Un épouvantail) est couché/, (n) => `${n} épouvantails sont couchés`, 'Redresse-les'),
  { dit: /^Le toit des (.+) fuit :/, titre: (n) => `Le toit de ${n} familles fuit`, vers: 'Familles' },
  { dit: 'famille_panne', titre: (n) => `${n} lieux communs sont en panne`, sous: 'Remets-les en état', vers: 'Logements' },
  { dit: 'arret', titre: (n) => `${n} chantiers n’avancent plus`, sous: 'Tu as pourtant de quoi' },
  { dit: 'four_seul', titre: (n) => `Personne ne surveille ${n} fournées`, sous: 'Envoie quelqu’un, ou une part sera perdue' },
  { dit: 'four_pret', titre: (n) => `${n} fournées sont prêtes`, sous: 'Il reste à les sortir' },
  gens(/^(.+?) n’a pas entendu ton ordre/, 'n’ont pas entendu ton ordre'), gens(/^(.+?) (?:te lasses|se lasse) de manger/, 'se lassent de manger la même chose'),
  gens(/^(.+?) dors?t? encore par terre\./, 'dorment par terre, leur lit est posé'), gens(/^(.+?) dors?t? par terre :/, 'dorment par terre'), gens(/^(.+?) dors?t? dehors et (?:te|se) reposes?/, 'dorment dehors et se reposent mal'),
  gens(/^(.+?), .+, cherche du travail/, 'cherchent du travail'), { dit: /^Tu es paysan libre : les (.+) te porteront un loyer/, titre: (n) => `${n} familles te porteront un loyer`, sous: (j) => `Dans ${j}`, vers: 'Familles' }, { dit: /^Les (.+) t’ont apporté leur /, titre: (n) => `${n} familles t’ont payé`, vers: 'Familles' },
  { dit: /^(?:Les|La maison des) (.+?)(?: ont .+)? : leur maison s’améliore\.$/, titre: (_, noms) => (uniques(noms).length > 1 ? `${uniques(noms).length} familles améliorent leur maison` : `Les ${noms[0]} améliorent leur maison`), vers: 'Familles' },
  { dit: /^Les (.+?) ont donné une fête/, titre: (n) => `${n} familles ont donné une fête`, vers: 'Familles' },
  { dit: 'famille_batie', titre: (n) => `${n} familles ont fini leur maison`, sous: 'Vois tes nouveaux voisins', vers: 'Familles' },
  { dit: 'foin_haut', titre: (n) => `${n} prés sont hauts`, sous: 'Fauche-les avant l’hiver' },
  plainte(/^(.+) n’est pas payée? et travaille mal/, 'ne sont pas payés'), plainte(/^(.+) a faim et travaille mal/, 'ont faim'), plainte(/^(.+) a trop froid et travaille mal/, 'ont trop froid'), plainte(/^(.+) est à bout de forces et travaille mal/, 'sont à bout de forces'),
  gens(/^(.+?) as? faim, trop loin/, 'ont faim, loin de tes vivres'), gens(/^(.+?) as? faim et travailles? moins vite/, 'ont faim'), gens(/^(.+?) as? froid :/, 'ont froid'), gens(/^(.+?) as? soif\b/, 'ont soif'), gens(/^(.+?) manques? de sommeil/, 'manquent de sommeil'),
  // Des gens ; « Le rouet est enfermé » garde sa phrase, un par atelier (`atteindre.ts`).
  gens(/^(?!L[ea] |L’|Ce )(.+?) est? enfermée? :/, 'sont enfermées'), gens(/^(.+?) est? à bout de forces et travailles? très/, 'sont à bout de forces'), gens(/^(.+?) (?:t|s)’affaibli(?:s|t)\b/, 's’affaiblissent'), gens(/^(.+?) est? affaiblie? et/, 'sont affaiblies'),
  { dit: 'ordre', titre: (n) => `${n} personnes n’ont pas pu obéir`, sous: 'Vois ce qui les arrête', vers: 'Gens' },
  { dit: /^Moissonne (.+) avant le gel/, titre: (n) => `Moissonne ${n} champs avant le gel`, sous: (j) => `Il arrive dans ${j}` },
  { dit: 'gel', titre: (n) => `${n} champs ne seront pas mûrs avant le gel` },
  { dit: 'champ', titre: (n) => `${n} récoltes mûres vont se perdre`, sous: (j) => `La première dans ${j}` },
  { dit: 'oiseaux', titre: (n) => `Les oiseaux mangent ${n} champs`, sous: 'Pose des épouvantails' },
  { dit: 'gelee', titre: (n) => `Il va geler : couvre ${n} champs`, sous: 'Avec de la paille, ou ils perdront un peu' },
  { dit: 'foin_pluie', titre: (n) => `La pluie vient : rentre le foin de ${n} prés`, sous: 'Sinon un tiers sera perdu' },
  { dit: 'famille_part', titre: (n) => `${n} familles vont partir`, sous: (j) => `La première dans ${j}`, vers: 'Familles' },
  { dit: 'famille_aide', titre: (n) => `${n} familles n’ont presque plus rien`, sous: 'Il leur manque du pain', vers: 'Familles' },
  { dit: 'famille_partie', titre: (n) => `${n} familles sont parties`, sous: 'Vois leurs maisons', vers: 'Familles' },
  { dit: 'outil', titre: (n) => `${n} outils manquent ou vont casser`, sous: 'Taille-les en bois en attendant', vers: 'Équipement' },
  betes('betes_malades', (n) => `Des bêtes malades dans ${n} enclos`), betes('betes_faim', (n) => `Des bêtes ont faim dans ${n} enclos`), betes('betes_faibles', (n) => `Des bêtes affaiblies dans ${n} enclos`),
  betes('renard', (n) => `Un renard rôde autour de ${n} enclos`, 'Il faut un poulailler, ou un chien'), betes('enclos_ouvert', (n) => `La clôture de ${n} enclos est ouverte`), betes('enclos_sans_portail', (n) => `${n} enclos n’ont plus de portail`),
  betes('laine', (n) => `De la laine à tondre dans ${n} enclos`), betes('lait', (n) => `Du lait à traire dans ${n} enclos`), betes('oeufs', (n) => `Des œufs à ramasser dans ${n} enclos`), betes('betes_froid', (n) => `Des bêtes dorment au froid dans ${n} enclos`), betes('betes_etable', (n) => `Des bêtes sans étable dans ${n} enclos`, 'Avant l’hiver'), betes('betes_hiver', (n) => `${n} enclos n’ont pas de quoi passer l’hiver`),
];
const parle = (s: Sorte, m: Manque): boolean => (typeof s.dit === 'string' ? m.id.split(':')[0] === s.dit : s.dit.test(plat(m.phrase)));
function reunir(s: Sorte, l: readonly Manque[]): LigneDuJour {
  const delais = l.flatMap((m) => /dans (\d+) jours?/.exec(plat(m.phrase))?.[1] ?? []).map(Number);
  const noms = typeof s.dit === 'string' ? [] : l.map((m) => (s.dit as RegExp).exec(plat(m.phrase))![1]!).map((x) => (x === 'Tu' ? 'toi' : x));
  const vus = uniques(noms);
  const court = typeof s.sous === 'string' ? s.sous : s.sous ? (delais.length || s.sous.length > 1 ? s.sous(delais.length ? jours(Math.min(...delais)) : '', l) : '') : majuscule(enListe(vus.length > 3 ? [...vus.slice(0, 2), `${vus.length - 2} autres`] : vus));
  const entier = l.map((m) => m.phrase).join(' ');
  const titre = s.titre(l.length, noms);
  // Un seul nom, déjà dans le titre : on ne le répète pas dessous.
  return { alerte: l[0]!, titre, ...(court && !titre.includes(court) && { sous: { court, entier } }), geste: 'alerte', ...(s.vers && { vers: s.vers }), bouton: 'Voir' };
}

/** Les alertes de la même sorte que celle-ci, elle comprise : une ligne à la place de la première, rien pour les suivantes ; null : elle est seule. */
function avecSesPareilles(m: Manque, toutes: readonly Manque[]): LigneDuJour[] | null {
  const sorte = SORTES.find((s) => parle(s, m));
  const memes = sorte ? toutes.filter((x) => SORTES.find((s) => parle(s, x)) === sorte) : [];
  return !sorte || memes.length < 2 ? null : memes[0] === m ? [reunir(sorte, memes)] : [];
}

/** « À faire » : ce qui presse. */
export function aFaireDuJour(manques: readonly Manque[], pleins: (quoi: readonly string[]) => readonly string[] = () => []): LigneDuJour[] {
  const lus = manques.map((m) => {
    const place = PLACE.exec(plat(m.phrase));
    // Un meuble et un rangement du dehors ne se prennent pas au même endroit : deux lignes.
    return { m, dort: DORT.exec(plat(m.phrase)), place, ou: place && DEHORS.has(place[3]!) ? 'abris' as const : 'ranger' as const };
  });
  const dehors = lus.filter((x) => x.dort);
  const faits = new Set<string>();
  return lus.flatMap(({ m, dort, place, ou }): LigneDuJour[] => {
    const phrase = plat(m.phrase);
    if (dort) {
      if (faits.has('dehors')) return [];
      faits.add('dehors');
      const delai = Math.min(...dehors.map((x) => Number(x.dort![2])));
      return [{ alerte: m, titre: dehors.length > 1 ? `${dehors.length} ouvriers dorment dehors` : `${dort[1]} dort dehors`, sous: { court: `Un lit ou une hutte avant ${jours(delai)}`, entier: dehors.map((x) => x.m.phrase).join(' ') }, geste: 'loger', bouton: 'Loger' }];
    }
    // « Robin attend. Plus de bois à scier, et personne n'en coupe. » : qui, puis pourquoi.
    const bloque = /^(.+? attend)\. (.+)\.$/.exec(phrase);
    if (bloque) return [{ alerte: m, titre: bloque[1]!, sous: { court: bloque[2]!.replace(' à scier, et ', ', '), entier: m.phrase }, geste: 'alerte', bouton: 'Voir' }];
    if (m.id.startsWith('four_prive')) return [{ alerte: m, titre: 'Un atelier attend', sous: { court: 'Sa matière est hors de la zone commune', entier: m.phrase }, geste: 'alerte', bouton: 'Voir' }];
    if (m.id === 'lits') {
      // Quelqu'un dort dehors : la même ligne le dit déjà.
      if (dehors.length) return [];
      const combien = /^(Il manque \d+ lits?) : /.exec(phrase);
      return [combien ? { alerte: m, titre: combien[1]!, sous: 'Pose un lit sous un toit', geste: 'loger', bouton: 'Loger' } : { alerte: m, phrase: m.phrase, geste: 'alerte', bouton: 'Voir' }];
    }
    if (place) {
      const [, sorte] = place;
      if (faits.has(`${sorte}/${ou}`)) return [];
      faits.add(`${sorte}/${ou}`);
      const pareils = lus.flatMap((x) => (x.place?.[1] === sorte && x.ou === ou ? [x.place!] : []));
      const poser = uniques(pareils.map((x) => x[3]!));
      const quoi = uniques(pareils.map((x) => x[2]!));
      const la = pleins(quoi);
      const type = typeConseille(poser[0]!);
      return [{ alerte: m, titre: `${sorte} : ${enListe(quoi)}`, sous: la.length ? { court: `Plein : ${enListe(la)}`, entier: `Plein : ${enListe(la)}. Pose ${enListe(poser)}.` } : `Pose ${enListe(poser)}`, geste: ou, ...(type !== undefined && { type }), bouton: 'Poser' }];
    }
    const pareilles = avecSesPareilles(m, manques);
    if (pareilles) return pareilles;
    const baies = /baies/.test(phrase);
    const hiver = m.id === 'provisions' ? HIVER.exec(phrase) : null;
    if (hiver) {
      const manque = Math.max(1, Number(hiver[2]) - Number(hiver[3]) - Number(hiver[4] ?? 0));
      const court = `Il manque ${jours(manque)} de nourriture`;
      return [{ alerte: m, titre: hiver[1]!, sous: { court: baies ? court : `${court}. ${hiver[5]}`, entier: m.phrase }, geste: baies ? 'ramasser' : 'alerte', bouton: baies ? 'Ramasser' : 'Voir' }];
    }
    const reste = m.id === 'nourriture' ? RESTE.exec(phrase) : null;
    if (reste) return [{ alerte: m, titre: reste[1]!, sous: majuscule(reste[2]!), geste: baies ? 'ramasser' : 'alerte', bouton: baies ? 'Ramasser' : 'Voir' }];
    return [{ alerte: m, phrase: m.phrase, geste: 'alerte', bouton: m.id === 'fete' ? 'Fêter' : 'Voir' }];
  });
}

const REMEDES: Readonly<Record<string, string>> = { 'tes toits vieillissent': 'répare tes toits', 'tes outils s’usent': 'entretiens tes outils', 'tes clôtures vieillissent': 'redresse tes clôtures' };
/** Sorte d'alerte → sa phrase en court. Rien trouvé : la phrase entière. */
const COURTES: Readonly<Record<string, (t: string) => string | undefined>> = {
  lettre: () => 'Une lettre t’attend',
  terre_sans_zone: () => 'Une réserve est hors zone',
  messager: () => 'Un messager te cherche',
  tenue: (t) => /^(Les gens regardent maintenant ton habit\. Le tien est offert) : /.exec(t)?.[1],
  marchand: (t) => /^(Le marchand est là jusqu’à \d+ h) : /.exec(t)?.[1],
  couleurs: () => 'Choisis tes couleurs',
  famille_bras: (t) => { const x = /^Les (.+) ont trop d’ouvrage\. « Nous prêterais-tu (.+) (\d+) jours \? Nous te donnerions (\d+) pièces/.exec(t); return x ? `Les ${x[1]} veulent ${x[2]} ${x[3]} jours, pour ${x[4]} pièces` : undefined; },
  nommer: (t) => { const x = /^Tu as (une? (?:fils|fille)) !/.exec(t); return x ? `Tu as ${x[1]} : son prénom ?` : undefined; },
  metier: (t) => { const x = /^(.+) a (\d+ ans)\. /.exec(t); return x ? `${x[1]}, ${x[2]} : son métier ?` : undefined; },
  sous_le_seuil(t) {
    const cause = /^Ta fortune baisse : (.+?)\. /.exec(t)?.[1];
    const faire = cause && Object.entries(REMEDES).find(([mot]) => cause.includes(mot))?.[1];
    return cause && `Ta fortune baisse : ${faire ?? cause}`;
  },
};
const MOTS: Readonly<Record<string, string>> = { lettre: 'Lire', rang: 'Lire', marchand: 'Y aller', couleurs: 'Choisir', nommer: 'Choisir', metier: 'Choisir', famille_bras: 'Répondre', fete: 'Fêter' };
/** « On t'attend » : le reste, sans « Il n'y a rien à faire », que « Toi » dit déjà. */
export const onTAttend = (aSavoir: readonly Manque[]): LigneDuJour[] => aSavoir.filter((m) => m.id !== 'oisif').flatMap((m): LigneDuJour[] => {
  const pareilles = avecSesPareilles(m, aSavoir);
  if (pareilles) return pareilles;
  const [sorte] = m.id.split(':');
  const court = COURTES[sorte!]?.(plat(m.phrase));
  if (sorte === 'tenue') return [{ alerte: m, phrase: court ? { court, entier: m.phrase } : m.phrase, geste: 'alerte', vers: 'Équipement', bouton: 'Voir' }];
  return [{ alerte: m, phrase: court ? { court, entier: m.phrase } : m.phrase, geste: 'alerte', bouton: MOTS[sorte!] ?? 'Voir' }];
});
