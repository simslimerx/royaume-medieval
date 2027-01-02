import { expect, it } from 'vitest';
import { devisObjet } from '../../src/jeu/interface/devis';
import { avecReserves, creerExemple } from '../../src/jeu/interface/meubler/exemple';
import { activerFours } from '../../src/simulation';

it('le devis dit d’où viennent les briques quand les fours sont allumés, et se tait sinon', () => {
  const eteint = avecReserves(creerExemple('installe'), {});
  const r = activerFours(eteint);
  if (!r.ok) throw new Error(r.raison);
  const sources = (e: typeof eteint): string => devisObjet(e, 'meuble', 'four_pain')!.sources.join(' ; ');
  expect(sources(r.etat)).toMatch(/briques : .*meule à briques/);
  expect(sources(eteint)).not.toMatch(/briques/);
  // Ce que l'on ramasse se dit toujours.
  expect(devisObjet(eteint, 'meuble', 'souche')!.sources.join()).toMatch(/^\d+ bois : /);
});
