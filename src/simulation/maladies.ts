import { JOURS_ANNEE } from '../carte/contrat';
import { MEUBLES } from '../donnees/meubles';
import { graineTexte, hacher } from '../rendu/alea';
import { selonLAge } from './ages';
import { estFait } from './bati';
import type { Personne } from './contrat';
import { MALADIES } from './donnees/lignee';
import { EFFETS } from './donnees/metiers';
import type { Mal } from './lignee-etat';
import { conteneursDe } from './stocks';
import { forceDe } from './metiers';
import { santeDeLHabit } from './habits';
import { protegeDuFroid } from './roles';
import { type Monde, mettre, quantite, vue } from './monde';

/**
 * Les maladies douces (chapitre 5, partie B, lot B8) : un rhume, plus rarement une petite fièvre, après une demi-journée passée à geler. On travaille un quart
 * de moins, trois à cinq jours, et l'on guérit toujours. Seulement chez qui a fondé sa famille ; `lignee.ts` appelle `tenirLesMalades` une fois par heure.
 */

/** L'hiver en cours, compté depuis le début ; l'année commence au printemps. */
const hiverDe = (m: Monde): number => Math.floor(((m.etat.horloge.jour ?? 1) - 1) / JOURS_ANNEE);
const sansMal = (p: Personne): Personne => { const { mal: _m, ...vie } = p.vie!; return { ...p, vie }; };

/** Ce qui aide à guérir, et de combien de fois plus vite. */
export function soinsDe(m: Pick<Monde, 'sim'> & { etat: Monde['etat'] }, p: Pick<Personne, 'lit'>): { feu: boolean; herbes: boolean; soigneur: boolean; vite: number } {
  const { etat } = m;
  const maisonId = etat.meubles.find((x) => x.id === p.lit)?.maisonId;
  const feu = maisonId !== undefined && [...conteneursDe(etat).values()].some((k) => k.genre === 'foyer' && k.maisonId === maisonId && quantite(m.sim.stocks.find((s) => s.id === k.id)?.contenu ?? {}, 'bois') > 0);
  const force = (x: 'herboriste' | 'soigneur'): number => 1 + (EFFETS.guerison[x] - 1) * forceDe(m as Monde, x);
  const herbes = etat.meubles.some((x) => x.type === 'sechoir_herbes' && MEUBLES[x.type] && estFait(etat, x.id));
  return { feu, herbes, soigneur: force('soigneur') > 1.5, vite: (feu ? MALADIES.feu : 1) * (herbes ? MALADIES.herbes : 1) * force('herboriste') * force('soigneur') };
}

export function tenirLesMalades(m: Monde): void {
  const hiver = m.climat.saison === 'hiver';
  const gens = m.sim.personnes;
  const malades = (): number => m.sim.personnes.filter((p) => p.vie?.mal).length;
  for (let i = 0; i < gens.length; i++) {
    const p = m.sim.personnes[i]!;
    if (p.statut === 'libre') continue;
    if (p.vie?.mal) {
      const reste = p.vie.mal.reste - soinsDe({ sim: m.sim, etat: vue(m) }, p).vite / 24;
      if (reste > 0) mettre(m.sim.personnes, i, { ...p, vie: { ...p.vie, mal: { ...p.vie.mal, reste } } });
      else { const g = sansMal(p); mettre(m.sim.personnes, i, { ...g, vie: selonLAge(g.vie!, m.sim.pas) }); }
      continue;
    }
    if (!hiver) {
      if (p.vie?.gele !== undefined) { const { gele: _g, ...vie } = p.vie; mettre(m.sim.personnes, i, { ...p, vie }); }
      continue;
    }
    if (p.besoins.froid < MALADIES.froid || p.vie?.hiver === hiverDe(m)) continue;
    const gele = (p.vie?.gele ?? 0) + 1;
    const tient = MALADIES.heures * protegeDuFroid(m, p.id) * santeDeLHabit(m, p.id);
    if (gele < tient || malades() >= Math.max(1, Math.floor(m.sim.personnes.filter((x) => x.statut !== 'libre').length / MALADIES.pour))) { mettre(m.sim.personnes, i, { ...p, vie: { ...p.vie, gele: Math.min(gele, tient) } }); continue; }
    const tirage = hacher(m.etat.carte!.graine, graineTexte(p.id), hiverDe(m), 6401);
    const sorte: Mal['sorte'] = tirage < MALADIES.fievre ? 'fievre' : 'rhume';
    const { gele: _g, ...vie } = p.vie ?? {};
    mettre(m.sim.personnes, i, { ...p, vie: selonLAge({ ...vie, hiver: hiverDe(m), mal: { sorte, depuis: m.sim.pas, reste: MALADIES.jours[0] + (MALADIES.jours[1] - MALADIES.jours[0]) * hacher(m.etat.carte!.graine, graineTexte(p.id), hiverDe(m), 6402) } }, m.sim.pas) });
  }
}
/** « Un rhume, encore 2 jours. Un feu… » ; null : il va bien. */
export function direLeMal(m: Pick<Monde, 'sim'> & { etat: Monde['etat'] }, p: Personne): { phrase: string; conseil: string } | null {
  const mal = p.vie?.mal;
  if (!mal) return null;
  const s = soinsDe(m, p);
  const jours = Math.max(1, Math.ceil(mal.reste / s.vite));
  const manque = !s.feu ? 'un feu garni près de son lit' : !s.herbes ? 'un séchoir à herbes' : !s.soigneur ? 'un soigneur' : null;
  return { phrase: `${mal.sorte === 'fievre' ? 'Une petite fièvre' : 'Un rhume'}, encore ${jours} jour${jours > 1 ? 's' : ''}`, conseil: manque ? `Pour guérir plus vite : ${manque}.` : 'Tout est fait pour guérir vite.' };
}
