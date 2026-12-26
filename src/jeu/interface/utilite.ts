import { MEUBLES } from '../../donnees/meubles';
import { RESSOURCES } from '../../donnees/ressources';

/** À quoi servent les meubles d'une même famille, quand leur fiche ne le dit pas. */
const USAGES: Readonly<Record<string, string>> = {
  lit: 'On y dort mieux que par terre.', table: 'On y mange et on y travaille.', siege: 'On s’y assoit.', cuisson: 'Son feu chauffe et cuit le repas.', rangement: 'On y range ses affaires.', tresor: 'Garde ce que l’on a de précieux.',
  preparation: 'On y prépare à manger.', bureau: 'On y écrit et on y tient ses comptes.', bain: 'On s’y lave.', lumiere: 'Éclaire la pièce la nuit.', decor: 'Embellit la maison.',
};
/** « Garde six bûches au sec… » : ce que ce meuble apporte ; vide si l'on n'en sait rien. */
export function utiliteDe(type: string): string {
  const f = MEUBLES[type];
  if (!f) return '';
  const c = f.capacite;
  const garde = c && 'ressources' in c ? `Garde jusqu’à ${c.quantite} mesures${c.ressources.length <= 3 ? ` : ${c.ressources.map((r) => RESSOURCES[r].nom.toLowerCase()).join(', ')}` : ''}.` : '';
  return f.utilite ?? (garde || USAGES[f.categorie] || '');
}
