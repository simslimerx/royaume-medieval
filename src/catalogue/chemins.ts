import { type MateriauSol, SOLS } from '../donnees/materiaux';
import { EXTERIEUR, type DefExterieur } from '../donnees/exterieur';
import { MOBILIER, type DefMobilier } from '../donnees/mobilier';
import { LARGEUR_PORTAIL, MODELES_PORTAIL, PONT_MAX, acceptePortail } from '../modele';
import { type Catalogue, type EntreeCatalogue, ajouterAuGroupe } from './index';

/**
 * Les chemins : des sols peints dehors, les ponts qu'ils bâtissent et les portails qu'ils ouvrent. Ponts et portails n'ont pas de
 * fiche dans les données ; la page les range avec les sols et les clôtures.
 */

export type Allure = 'vite' | 'assez vite' | 'comme dans l’herbe';
export const ALLURES: readonly Allure[] = ['vite', 'assez vite', 'comme dans l’herbe'];
/** `marche` : ce que coûte un pas, l'herbe valant 1. */
export const allureDe = (m: Pick<MateriauSol, 'marche'>): Allure => (m.marche <= 0.65 ? 'vite' : m.marche < 0.95 ? 'assez vite' : 'comme dans l’herbe');
/** Ce qu'une fiche de sol dit de la marche ; rien pour le reste. */
export const allureSol = (e: EntreeCatalogue): Allure | undefined => (e.source === 'sol' ? allureDe(SOLS[e.id]!) : undefined);

export const PHRASE_SOLS = 'Dans la maison, pièce par pièce. Dehors, un sol sert de chemin, de rue ou de cour : il n’y a pas de route à part.';

/** Un modèle de pont par façon de le bâtir : c'est le sol peint qui décide. */
export const PONTS = [
  { nom: 'Terre battue sur un pont de bois', sol: 'terre_battue' },
  { nom: 'Plancher sur un pont de bois', sol: 'bois' },
  { nom: 'Pavés sur un pont de pierre', sol: 'paves' },
] as const;

/** Nom du portail de chaque clôture et de ses dessins, dans l'ordre de `modele` (`rendu/exterieur/portails.ts`), pour son premier modèle. */
const NOMS: Readonly<Record<string, readonly [nom: string, ...dessins: string[]]>> = {
  cloture_piquets: ['Portail de clôture', 'À perches', 'À lattes', 'En planches'],
  muret_pierre: ['Portail de muret', 'À lattes', 'À barreaux', 'En fer forgé'],
  haie: ['Portail de haie', 'À lattes', 'À barreaux, sous une arche', 'En fer forgé, sous une arche'],
  palissade: ['Portail de palissade', 'En pieux', 'En planches', 'À perches'],
  cloture_tressee: ['Portail d’osier', 'En claie', 'À lattes', 'À perches'],
  grille_fer: ['Portail de grille', 'En fer forgé', 'À barreaux', 'En planches'],
};
/** Une clôture ajoutée aux données a son portail sans attendre : ses dessins sont alors numérotés. */
const dessinsDe = (type: string): string[] => Array.from({ length: MODELES_PORTAIL }, (_, i) => NOMS[type]?.[i + 1] ?? `Dessin ${i + 1}`);

const entree = (id: string, nom: string, modeles: string[], reste: Partial<EntreeCatalogue> = {}): EntreeCatalogue =>
  ({ cle: `structure-${id}`, ancre: `structure-${id.replace(/_/g, '-')}`, id, source: 'structure', nom, modeles, eclaireLaNuit: false, contreMur: false, ...reste });

const PONT = entree('pont', 'Pont', PONTS.map((p) => p.nom));
const PORTAIL = 'portail_';
const PORTAILS = Object.entries<DefExterieur | DefMobilier>({ ...EXTERIEUR, ...MOBILIER }).filter(([id]) => acceptePortail(id)).sort(([, a], [, b]) => a.niveau - b.niveau)
  .map(([id, f]) => entree(PORTAIL + id, NOMS[id]?.[0] ?? `Portail : ${f.nom[0]!.toLowerCase()}${f.nom.slice(1)}`, dessinsDe(id), { taille: { forme: 'ouverture', largeur: LARGEUR_PORTAIL.defaut } }));

export const estPont = (e: EntreeCatalogue): boolean => e.cle === PONT.cle;
/** La clôture qui porte ce portail. */
export const cloturePortail = (e: EntreeCatalogue): string | undefined => (e.source === 'structure' && e.id.startsWith(PORTAIL) ? e.id.slice(PORTAIL.length) : undefined);

export function texteChemin(e: EntreeCatalogue): string | undefined {
  if (estPont(e)) return `Il se bâtit tout seul quand tu peins un sol d’une rive à l’autre, jusqu’à ${PONT_MAX} m. Les deux rives doivent être à toi. C’est le sol choisi qui décide du pont : bois ou pierre. Il coûte le prix de ce sol, sur toute sa surface.`;
  if (cloturePortail(e)) return 'Il s’ouvre et se ferme comme une porte. Il se pose tout seul quand un sol tracé de point en point traverse la clôture. Tu peux le laisser ouvert, le fermer la nuit ou le garder fermé.';
  return undefined;
}

export const ajouterChemins = (c: Catalogue): Catalogue =>
  ajouterAuGroupe(ajouterAuGroupe(c, 'sols', { premier: 'Tous les sols', titre: 'Pont', entrees: [PONT] }), 'clotures', { premier: 'Clôtures', titre: 'Portails', entrees: PORTAILS });
