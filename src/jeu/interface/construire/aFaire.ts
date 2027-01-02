import { MEUBLES } from '../../../donnees/meubles';
import type { EtatJeu } from '../../contrat';
import { lireRoyaume } from '../royaume/donnees';
import { DEHORS, aFaireDuJour, typeConseille } from '../royaume/jour';
import type { Destination } from '../royaume/outils';
import type { Dit } from '../royaume/standard';
import type { Session } from '../session';
import { enReserve } from './enReserve';
import { casesHautes } from './hauts';
import { type Case, caseDuModele } from './sections';
import { tracerZone } from './zones';

/** « À faire », en haut du tiroir : ce qui presse et que l'on règle en bâtissant. Les phrases sont celles d'Aujourd'hui. Sans DOM. */
export interface Presse {
  cle: string;
  titre: string;
  sous?: Dit;
  case: Case;
  /** Le modèle conseillé. */
  vise?: string;
}
const meuble = (id: string) => ({ source: 'meuble' as const, id });
const dehors = (id: string) => ({ source: 'mobilier' as const, id });
const majuscule = (t: string): string => t.charAt(0).toUpperCase() + t.slice(1);

export function lireAFaire(s: Session): Presse[] {
  const { etat } = s.partie;
  if (!s.vit) return [];
  const l: Presse[] = [];
  const ajouter = (cle: string, titre: string, sous: Dit | undefined, e: { source: 'meuble' | 'mobilier'; id: string }): void => {
    const c = caseDuModele(etat, e);
    if (c && !l.some((x) => x.case.id === c.id)) l.push({ cle, titre, ...(sous !== undefined && { sous }), case: c, vise: `${e.source}/${e.id}` });
  };
  const { aPoser } = s.recolte;
  if (aPoser) ajouter('feu', 'Un foyer', 'Il te faut un feu avant l’hiver', meuble(aPoser.type));
  const manques = lireRoyaume(etat)?.manques ?? [];
  // Rien ne monte plus au grenier : la tuile Escalier, tout de suite.
  const escalier = manques.some((m) => m.id === 'grenier') && casesHautes(etat).find((c) => c.id === 'h-escalier');
  if (escalier) l.push({ cle: 'grenier', titre: 'Un escalier', sous: 'Rien ne monte plus au grenier', case: escalier });
  for (const x of aFaireDuJour(manques)) {
    if (x.geste === 'loger') ajouter(`loger/${x.alerte.id}`, 'Un lit de plus', x.titre, sansToit(etat) ? dehors('hutte_branches') : meuble('lit_planches'));
    else if (x.geste === 'abris' || x.geste === 'ranger') {
      const nom = /: pose (?:encore )?(.+)\.$/.exec(x.alerte.phrase.replace(/[\u00a0\u202f]/g, ' '))?.[1];
      const type = nom && typeConseille(nom);
      if (type) ajouter(`${x.geste}/${type}`, `${majuscule(nom)} de plus`, x.titre, DEHORS.has(nom) ? dehors(type) : meuble(type));
    } else if (x.alerte.id.startsWith('oiseaux')) ajouter('oiseaux', 'Un épouvantail', x.titre ?? 'Les oiseaux mangent un champ', dehors('epouvantail'));
  }
  return l;
}
/** Où mène un bouton de Royaume : la section, et la case de ce qu'il conseille. */
export function menerVers(s: Session, ou: Exclude<Destination, 'agir'>, type?: string): void {
  if (ou === 'commun') return tracerZone(s);
  if (ou === 'reserve') return versLaReserve(s);
  const { etat } = s.partie;
  const id = type ?? (ou === 'dormir' ? (sansToit(etat) ? 'hutte_branches' : 'lit_planches') : undefined);
  const e = ou === 'batir' ? { source: 'mur' as const, id: s.materiaux.mur ?? 'bois' } : id === undefined ? null : Object.hasOwn(MEUBLES, id) ? meuble(id) : dehors(id);
  const c = e && caseDuModele(etat, e);
  if (c) s.ouvrirCase(c, `${e!.source}/${e!.id}`);
  else s.ouvrirConstruire(ou === 'batir' ? 'maison' : ou === 'abris' ? 'ranger' : ou);
}
/** « Voir », dans la page Réserves : la liste du meuble s'il n'y en a que d'une sorte, sinon la section du premier, où les pastilles se voient. */
function versLaReserve(s: Session): void {
  const { etat } = s.partie;
  const cases = enReserve(etat).flatMap((x) => { const c = caseDuModele(etat, { source: 'meuble', id: x.type }); return c ? [{ c, x }] : []; });
  const [un] = cases;
  if (!un) return s.ouvrirConstruire('decorer');
  if (cases.every(({ c }) => c.id === un.c.id)) s.ouvrirCase(un.c, `reserve/${un.x.id}`);
  else s.ouvrirConstruire(un.c.section);
}
/** Aucune maison où mettre un lit : c'est une hutte qu'il faut. */
const sansToit = (etat: EtatJeu): boolean => !etat.maisons.length;
