import { coutRessource } from '../economie';
import type { IdRessource } from '../donnees/ressources';
import { contientCase } from '../modele/masque';
import { laissePour } from './cote';
import { NOURRITURE } from './donnees/ressources';
import type { AuCommun } from './familles-etat';
import { type Monde, noter, quantite } from './monde';
import { prendre } from './stocks';
import { lesZones } from './terres';

/**
 * UNE FAMILLE QUI N'A PLUS RIEN mange au commun, en dernier recours : dans les réserves d'une zone commune, et nulle part ailleurs (décision
 * du créateur). `manque` : ce qui lui manque pour aujourd'hui, au prix des choses. On ne prend que des unités entières ; le reste ira à demain.
 */
export function mangerAuCommun(m: Monde, manque: number): number {
  const communes = lesZones({ carte: m.etat.carte, simulation: m.sim })?.filter((z) => z.sorte === 'commune');
  if (!communes?.length || !(manque > 1e-6)) return 0;
  let pris = 0;
  // Ce qui se garde le moins d'abord, comme quand on donne.
  for (const r of Object.keys(NOURRITURE) as IdRessource[]) {
    const prix = coutRessource(r);
    for (const { id } of [...m.sim.stocks]) {
      if (pris >= manque - 1e-6) return pris;
      const s = m.sim.stocks.find((x) => x.id === id);
      if (s?.genre !== 'reserve' || !communes.some((z) => contientCase(z.masque, Math.floor(s.x), Math.floor(s.y)))) continue;
      const q = Math.min(Math.ceil((manque - pris) / prix - 1e-6), Math.floor(Math.min(quantite(s.contenu, r), laissePour(m, r)) + 1e-6));
      if (q <= 0) continue;
      prendre(m, s, r, q);
      noter(m, 'vendu', r, q);
      pris += q * prix;
    }
  }
  return pris;
}
/** Ce qu'une famille a pris au commun depuis qu'elle est là. `repas` : trois par jour et par personne, comme tout le monde. */
export const compterAuCommun = (avant: AuCommun | undefined, repas: number, valeur: number): AuCommun => ({ repas: (avant?.repas ?? 0) + repas, valeur: (avant?.valeur ?? 0) + valeur });
