import { ficheExterieur } from '../../donnees/exterieur';
import { ficheMobilier } from '../../donnees/mobilier';
import { ABRIS } from '../../simulation/donnees/chantiers';
import { CAPACITES_MAISONS, MEUBLES } from '../../donnees/meubles';
import { MAISONS_BRANCHEES } from './ajouts';
import { RESSOURCES } from '../../donnees/ressources';

/** À quoi servent les meubles d'une même famille, quand leur fiche ne le dit pas. */
const USAGES: Readonly<Record<string, string>> = {
  lit: 'On y dort mieux que par terre.', table: 'On y mange, assis en famille.', siege: 'On s’y assoit pour manger et se reposer.', cuisson: 'Son feu chauffe et cuit le repas.', rangement: 'Range le linge et les petites affaires de la maison.', tresor: 'Garde tes pièces hors d’atteinte d’un prêteur.',
  preparation: 'On y prépare à manger.', bureau: 'On y apprend plus vite, et les enfants y étudient.', bain: 'On s’y lave : on en sort de bonne humeur, et l’on attrape moins de rhumes.', lumiere: 'Éclaire la pièce la nuit.', decor: 'Embellit la maison.', reserve: 'Garde tes réserves à l’abri.',
};
/** Dehors, presque rien n'a de phrase dans sa fiche : on la tire de sa famille, ou de son nom. */
const DEHORS: readonly [RegExp, string][] = [
  [/chevalet_sciage/, 'On y scie des planches : trois dans deux bûches, quatre avec un menuisier. À poser près du bûcher : on y porte les bûches à pied.'],
  [/cuve_tanneur/, 'Tanne quatre peaux en cuir, en quatre jours. À poser près d’un puits ou d’une rive, à 12 m des maisons.'],
  [/four_banal/, 'Cuit vingt miches avec deux sacs de farine et deux bûches. Dans une zone commune, il sert à toutes les familles.'], [/four_potier/, 'Cuit seize pots avec huit paniers d’argile et quatre bûches. À poser à 4 m des maisons.'],
  [/rang_vigne/, 'Donne un panier de raisin par mètre, chaque automne. Il lui faut d’abord un hiver entier en terre. Pour presser, il faut 16 paniers : plante au moins 18 mètres de vigne, 19 si tu vendanges seul. Une vigne ne se déplace pas.'],
  [/pressoir/, 'Presse seize paniers de raisin en huit tonnelets de vin, avec un vigneron ; quatre jours de cuve. Pour presser, il faut 16 paniers : plante au moins 18 mètres de vigne, 19 si tu vendanges seul. Il lui faut un tonneau où ranger le vin. À côté de la cuve, sur ordre, on y met aussi le vin en bouteilles.'],
  [/banc_polisseur/, 'Polit deux blocs de marbre brut en quatre dalles.'], [/moulin_eau/, 'Moud seize gerbes en quatre sacs de farine, en un jour, presque sans personne. Sa roue doit être dans l’eau.'], [/moulin_vent/, 'Moud seize gerbes en quatre sacs de farine, en un jour, presque sans personne. Aucun arbre à moins de 15 m.'],
  [/puits|fontaine|abreuvoir/, 'Donne de l’eau à boire, et pour arroser les champs.'], [/ruche|rucher/, 'Donne de la cire et du miel à la fin de chaque été, s’il y a des fleurs à moins de 30 m.'], [/serre/, 'Abrite les plantes du froid.'], [/epouvantail/, 'Éloigne les oiseaux des champs.'], [/banc/, 'On s’y assoit.'],
  [/pierre_souvenir/, 'En souvenir de quelqu’un de ta famille : la toucher ouvre sa page.'], [/babillard/, 'On y affiche les travaux à faire.'], [/fumoir/, 'Fume le poisson et la viande, pour les garder longtemps.'], [/potager/, 'Des légumes à portée de la maison.'], [/etal|marche/, 'On y vend et on y achète.'], [/pont/, 'Passe au-dessus de l’eau.'],
];
const FAMILLES_DEHORS: Readonly<Record<string, string>> = { arbre: 'Tout petit quand on le plante, il grossit chaque année : adulte dans quatre ans. Il laisse tomber quelques branches, et donne d’autant plus de bois qu’il est grand.', vegetation: 'De la verdure.', fleurs: 'Embellit le jardin.', lumiere: 'Éclaire la nuit.', mobilier: '' };
const CLOTURE = /cloture|haie|mur|palissade|barriere|grille/;
const enclot = (id: string): string => (CLOTURE.test(id) ? 'Ferme un jardin, un champ ou un enclos.' : '');
const noticeDe = (id: string): string | undefined => { const f = ficheMobilier(id); return f && 'notice' in f ? f.notice : undefined; };
export function utiliteDehors(id: string): string {
  const dit = DEHORS.find(([r]) => r.test(id))?.[1] ?? (Object.hasOwn(ABRIS, id) ? undefined : noticeDe(id));
  const abri = Object.hasOwn(ABRIS, id) ? 'On y dort à l’abri, avant d’avoir une maison.' : '';
  const f = ficheMobilier(id);
  const c = f && 'capacite' in f ? f.capacite : undefined;
  // Un dépôt à cases garde de tout : sa notice le dit mieux qu'une liste entière.
  const garde = c && 'ressources' in c && !c.cases ? `Met à l’abri : ${c.ressources.map((r) => RESSOURCES[r].nom.toLowerCase()).join(', ')}.` : '';
  const e = ficheExterieur(id);
  return [dit, abri, garde, enclot(id), e ? FAMILLES_DEHORS[e.categorie] : ''].filter(Boolean).join(' ');
}
/** « Garde six bûches au sec… » : ce que ce meuble apporte ; vide si l'on n'en sait rien. */
export function utiliteDe(type: string): string {
  const f = MEUBLES[type];
  if (!f) return '';
  const c = (MAISONS_BRANCHEES && 'quantite' in (f.capacite ?? {}) && CAPACITES_MAISONS[type]) || f.capacite;
  const garde = c && 'ressources' in c ? `Garde jusqu’à ${c.quantite} mesures${c.ressources.length <= 3 ? ` : ${c.ressources.map((r) => RESSOURCES[r].nom.toLowerCase()).join(', ')}` : ''}.` : '';
  return f.utilite ?? (garde || USAGES[f.categorie] || '');
}
/** À quoi cela sert, en une phrase ou deux, sans rien dire de ce que l'on y range : le panneau « i » le montre à part. */
export function usageDe(type: string, dehors = false): string {
  if (!dehors) return MEUBLES[type]?.utilite ?? USAGES[MEUBLES[type]?.categorie ?? ''] ?? '';
  const f = ficheMobilier(type);
  const categorie = ficheExterieur(type)?.categorie ?? '';
  return noticeDe(type) || DEHORS.find(([r]) => r.test(type))?.[1] || enclot(type) || (f && 'texteLibre' in f ? 'Se lit en passant : tu y écris ce que tu veux.' : f && 'capacite' in f ? USAGES['reserve'] : FAMILLES_DEHORS[categorie]) || 'Embellit le village.';
}
