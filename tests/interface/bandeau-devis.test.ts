import { afterAll, beforeAll, expect, it, vi } from 'vitest';
import type { Peintre } from '../../src/catalogue/peintre';
import { creerBandeauDevis } from '../../src/jeu/interface/bandeauDevis';
import type { Devis } from '../../src/jeu/interface/devis';
import { type FauxElement, faussePage } from './faux-dom';

beforeAll(() => { for (const [k, v] of Object.entries(faussePage())) vi.stubGlobal(k, v); });
afterAll(() => void vi.unstubAllGlobals());

it('le doigt qui ferme la maison ne choisit pas le sol, même si le bouton paraît juste dessous', () => {
  let t = 1000;
  const choisis: string[] = [];
  const b = creerBandeauDevis({ poser: () => {}, oublier: () => {} } as unknown as Peintre, (choix) => void choisis.push(choix), () => t);
  const devis = (maisonId?: string): Devis => ({ nom: 'Maison', lignes: [], duree: '', sources: [], sol: { phrase: 'Sol : 12 m² de plancher.', choix: ['tout'], ...(maisonId && { maisonId }) } as unknown as NonNullable<Devis['sol']> });
  const bouton = (): FauxElement => (b.element as unknown as FauxElement).tous().find((e) => e.balise === 'button')!;
  b.montrer(devis());
  expect(bouton()).toBeUndefined();
  b.montrer(devis('m1'));
  t += 60;
  bouton().click();
  expect(choisis).toEqual([]);
  t += 600;
  bouton().click();
  expect(choisis).toEqual(['tout']);
});
