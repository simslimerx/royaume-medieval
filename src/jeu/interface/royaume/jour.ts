import { MOBILIER } from '../../../donnees/mobilier';
import { RESERVES_ARTICLE } from '../../../simulation/donnees/ressources';
import type { Manque } from './donnees';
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
