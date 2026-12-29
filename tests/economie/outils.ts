import { EXTERIEUR } from '../../src/donnees/exterieur';
import { type FicheMeuble, MEUBLES } from '../../src/donnees/meubles';
import { MOBILIER } from '../../src/donnees/mobilier';
import { EN_ATTENTE, type Quantites } from '../../src/donnees/recettes';
import { RESSOURCES, type IdRessource } from '../../src/donnees/ressources';

export const ids = (q: Quantites): IdRessource[] => Object.keys(q) as IdRessource[];
export const niveauRequis = (q: Quantites): number => Math.max(1, ...ids(q).map((id) => RESSOURCES[id].niveau));

/** Un casier se compare aux casiers de même taille, pas aux autres décors. 0 : ce n'en est pas un. */
export const aCases = (f: FicheMeuble): number => (f.capacite && 'cases' in f.capacite ? f.capacite.cases ?? 0 : 0);
/** Une fiche présente l'emporte sur ce qu'on attendait d'elle. */
export const meubles: { id: string; niveau: number; famille: string }[] = [
  ...Object.values(MEUBLES).map((f) => ({ id: f.id, niveau: f.niveau, famille: aCases(f) ? `casiers de ${aCases(f)}` : (f.categorie as string) })),
  ...Object.entries(EN_ATTENTE.meubles).filter(([id]) => !Object.hasOwn(MEUBLES, id)).map(([id, r]) => ({ id, niveau: r.niveau, famille: r.famille })),
];

const fichesExterieur: Record<string, { niveau: number; mode: 'pose' | 'trace' }> = { ...EXTERIEUR, ...MOBILIER };
export const exterieurs: { id: string; niveau: number; mode?: 'pose' | 'trace' }[] = [
  ...Object.entries(fichesExterieur).map(([id, f]) => ({ id, niveau: f.niveau, mode: f.mode })),
  ...Object.entries(EN_ATTENTE.exterieur).filter(([id]) => !Object.hasOwn(fichesExterieur, id)).map(([id, r]) => ({ id, niveau: r.niveau })),
];
export const fichesPresentes = { meubles: MEUBLES as Record<string, unknown>, exterieur: fichesExterieur as Record<string, unknown> };
