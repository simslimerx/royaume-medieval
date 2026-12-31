import { beforeAll, describe, expect, it } from 'vitest';
import { climatPour, generateur } from '../../src/carte';
import { type Productions, productions } from '../../src/jeu/banc/productions';
import { ficheDe } from '../../src/jeu/interface/fiches';
import { lireAtelier } from '../../src/jeu/interface/atelier';
import { brancherCarte } from '../../src/modele';

/** Une partie où tout est bâti : chaque atelier du chapitre 6 dit ce qu'il sait faire, et le rang de vigne ce qu'il demande. */
let p: Productions;
beforeAll(() => { brancherCarte(generateur, climatPour); p = productions(); }, 120000);
const lignes = (type: string): string => {
  const { exterieurs, meubles } = p.e;
  return lireAtelier(p.e, [...exterieurs, ...meubles].find((o) => o.type === type)!.id)!.sections.flatMap((s) => s.choses.map((c) => c.nom)).join(', ');
};
describe('les fenêtres des ateliers du chapitre 6', () => {
  it.each([['petite_serre', /serre/i], ['pressoir', /Vin/], ['four_verrier', /Verre à vitres.*Bouteilles/], ['table_couture', /Habit de haute noblesse/], ['pupitre_copiste', /Livre/], ['etabli_orfevre', /Anneau d’argent/]] as const)('%s', (type, dit) => {
    expect(lignes(type)).toMatch(dit);
  });
  it('le rang de vigne se taille l’hiver', () => {
    const t = p.e.traces.find((x) => x.type === 'rang_vigne')!;
    expect(JSON.stringify(ficheDe(p.e, { chose: { genre: 'trace', traceId: t.id } }, { ici: p.rang[0] }))).toMatch(/Tailler ce rang/);
  });
});
