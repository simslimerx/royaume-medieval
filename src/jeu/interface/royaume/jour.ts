import { MOBILIER } from '../../../donnees/mobilier';
import { RESERVES_ARTICLE } from '../../../simulation/donnees/ressources';
import type { Manque } from './donnees';
import type { EcranRoyaume } from './rubriques';
import type { Dit } from './standard';

/** Ce que « Aujourd'hui » dit des alertes : une ligne par sorte de problème, un titre court, et le geste qui le règle. Sans élément de page. Une phrase que l'on ne reconnaît pas se montre telle quelle. */

/** `loger` : Meubler, Dormir ; `abris`, `ranger` : un rangement de plus, dehors ou dedans ; `ramasser` : des baies, en Agir. Le reste suit l'alerte, comme avant. */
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

const DORT = /^(.+) dort dehors et travaille mal.* dans (\d+) jours?/;
const PLACE = /^(Plus de place|Pas de réserve) pour (?:les |la |le |l’)(.+) : pose (?:encore )?(.+)\.$/;
const HIVER = /^(.+?) : il faut (\d+) jours? de nourriture .*?Tu en as (\d+)(?: et tes champs en donneront (\d+))?\. (.+)\.$/;
const RESTE = /^(Il (?:reste|n’y a plus).+?) : (.+)\.$/;

/** Plusieurs alertes de la même sorte ne font qu'une ligne : « 14 personnes ont faim ». Seule, chacune garde sa phrase. */
interface Sorte {
  /** Reconnue à sa phrase, son premier groupe étant le nom de qui elle parle ; ou au début de son identifiant. */
  dit: RegExp | string;
  titre(n: number): string;
  /** Sous le titre ; à défaut, les noms. `jours` : le délai le plus court de leurs phrases. */
  sous?: string | ((jours: string) => string);
  vers?: EcranRoyaume;
}
const gens = (dit: RegExp, font: string): Sorte => ({ dit, titre: (n) => `${n} personnes ${font}`, vers: 'Gens' });
const plainte = (dit: RegExp, font: string): Sorte => ({ dit, titre: (n) => `${n} ouvriers ${font}`, sous: (j) => `Le premier partira dans ${j}`, vers: 'Gens' });
const betes = (dit: string, titre: (n: number) => string, sous?: string): Sorte => ({ dit, titre, ...(sous && { sous }), vers: 'Bêtes' });
const SORTES: readonly Sorte[] = [
  plainte(/^(.+) n’est pas payée? et travaille mal/, 'ne sont pas payés'), plainte(/^(.+) a faim et travaille mal/, 'ont faim'), plainte(/^(.+) a trop froid et travaille mal/, 'ont trop froid'), plainte(/^(.+) est à bout de forces et travaille mal/, 'sont à bout de forces'),
  gens(/^(.+?) as? faim, trop loin/, 'ont faim, loin de tes vivres'), gens(/^(.+?) as? faim et travailles? moins vite/, 'ont faim'), gens(/^(.+?) as? froid :/, 'ont froid'), gens(/^(.+?) as? soif\b/, 'ont soif'), gens(/^(.+?) manques? de sommeil/, 'manquent de sommeil'),
  gens(/^(.+?) est? enfermée? :/, 'sont enfermées'), gens(/^(.+?) est? à bout de forces et travailles? très/, 'sont à bout de forces'), gens(/^(.+?) (?:t|s)’affaibli(?:s|t)\b/, 's’affaiblissent'), gens(/^(.+?) est? affaiblie? et/, 'sont affaiblies'),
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
  { dit: 'outil', titre: (n) => `${n} outils manquent ou vont casser`, sous: 'Taille-les en bois en attendant', vers: 'Outils' },
  betes('betes_malades', (n) => `Des bêtes malades dans ${n} enclos`), betes('betes_faim', (n) => `Des bêtes ont faim dans ${n} enclos`), betes('betes_faibles', (n) => `Des bêtes affaiblies dans ${n} enclos`),
  betes('renard', (n) => `Un renard rôde autour de ${n} enclos`, 'Il faut un poulailler, ou un chien'), betes('enclos_ouvert', (n) => `La clôture de ${n} enclos est ouverte`), betes('enclos_sans_portail', (n) => `${n} enclos n’ont plus de portail`),
];
const parle = (s: Sorte, m: Manque): boolean => (typeof s.dit === 'string' ? m.id.split(':')[0] === s.dit : s.dit.test(plat(m.phrase)));
function reunir(s: Sorte, l: readonly Manque[]): LigneDuJour {
  const delais = l.flatMap((m) => /dans (\d+) jours?/.exec(plat(m.phrase))?.[1] ?? []).map(Number);
  const noms = typeof s.dit === 'string' ? [] : l.map((m) => (s.dit as RegExp).exec(plat(m.phrase))![1]!).map((x) => (x === 'Tu' ? 'toi' : x));
  const court = typeof s.sous === 'string' ? s.sous : s.sous ? (delais.length ? s.sous(jours(Math.min(...delais))) : '') : majuscule(enListe(noms.length > 3 ? [...noms.slice(0, 2), `${noms.length - 2} autres`] : noms));
  const entier = l.map((m) => m.phrase).join(' ');
  return { alerte: l[0]!, titre: s.titre(l.length), ...(court && { sous: { court, entier } }), geste: 'alerte', ...(s.vers && { vers: s.vers }), bouton: 'Voir' };
}

/** « À faire » : ce qui presse. */
export function aFaireDuJour(manques: readonly Manque[]): LigneDuJour[] {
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
      return [{ alerte: m, titre: `${sorte} : ${enListe(uniques(pareils.map((x) => x[2]!)))}`, sous: `Pose ${enListe(poser)}`, geste: ou, bouton: 'Poser' }];
    }
    const sorte = SORTES.find((s) => parle(s, m));
    const memes = sorte ? manques.filter((x) => SORTES.find((s) => parle(s, x)) === sorte) : [];
    if (sorte && memes.length > 1) return memes[0] === m ? [reunir(sorte, memes)] : [];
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
export const onTAttend = (aSavoir: readonly Manque[]): LigneDuJour[] => aSavoir.filter((m) => m.id !== 'oisif').map((m) => {
  const [sorte] = m.id.split(':');
  const court = COURTES[sorte!]?.(plat(m.phrase));
  return { alerte: m, phrase: court ? { court, entier: m.phrase } : m.phrase, geste: 'alerte', bouton: MOTS[sorte!] ?? 'Voir' };
});
