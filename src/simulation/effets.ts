import { type EffetMeuble, MEUBLES } from '../donnees/meubles';
import { familleDe } from '../donnees/richesses-meubles';
import type { EtatJeu, MeublePose } from '../jeu/contrat';
import { poseMonde } from '../modele';
import type { Vec } from '../rendu/contrat';
import { estFait } from './bati';
import { logementDe } from './roche';

/** Les petits avantages des meubles (`effets` de leur fiche). Un meuble n'agit que bâti, et dans la maison où il est. */

export type GenreEffet = EffetMeuble['genre'];
interface Source extends EffetMeuble { id: string; type: string; x: number; y: number; logement: string | null }
let connus: { meubles: unknown; faits: unknown; maisons: unknown; creusees: unknown; liste: readonly Source[] } | null = null;
function sources(etat: EtatJeu): readonly Source[] {
  const [faits, creusees] = [etat.simulation?.faits, etat.simulation?.montagne?.creusees];
  if (connus && connus.meubles === etat.meubles && connus.faits === faits && connus.maisons === etat.maisons && connus.creusees === creusees) return connus.liste;
  const liste = etat.meubles.flatMap((f: MeublePose): Source[] => {
    const l = MEUBLES[f.type]?.effets;
    if (!l || !estFait(etat, f.id)) return [];
    const { x, y } = poseMonde(etat, f);
    return l.map((e) => ({ ...e, id: f.id, type: f.type, x, y, logement: logementDe(etat, f) }));
  });
  connus = { meubles: etat.meubles, faits, maisons: etat.maisons, creusees, liste };
  return liste;
}
/** Les meubles qui agissent ici : à portée, sans mur de maison entre les deux ; sans portée, tous ceux de la maison. */
export function meublesActifs(etat: EtatJeu, genre: GenreEffet, ici: Vec, logement: string | null): readonly Source[] {
  const l = sources(etat);
  return l.length ? l.filter((s) => s.genre === genre && s.logement === logement && (s.rayon === undefined ? logement !== null : Math.hypot(s.x - ici.x, s.y - ici.y) <= s.rayon)) : l;
}
/** L'avantage total ici. Deux meubles pareils ne comptent qu'une fois ; deux différents s'ajoutent (évier et couteaux). */
export function effetIci(etat: EtatJeu, genre: GenreEffet, ici: Vec, logement: string | null): number {
  const par = new Map<string, number>();
  for (const s of meublesActifs(etat, genre, ici, logement)) par.set(s.type, s.valeur);
  return [...par.values()].reduce((n, v) => n + v, 0);
}
/** Le prestige de tout le domaine : les nefs de table, les belles cheminées. Chaque sorte compte une fois ; d'un meuble en quatre richesses, la plus riche. */
export const prestigeDesMeubles = (etat: EtatJeu): number => [...sources(etat).filter((s) => s.genre === 'prestige').reduce((par, s) => par.set(familleDe(s.type), Math.max(s.valeur, par.get(familleDe(s.type)) ?? 0)), new Map<string, number>()).values()].reduce((n, v) => n + v, 0);
/** Ce que ce meuble-là donne à qui s'en sert (la chaleur d'une cheminée). */
export const effetDuMeuble = (type: string | undefined, genre: GenreEffet): number => MEUBLES[type ?? '']?.effets?.find((e) => e.genre === genre)?.valeur ?? 0;
