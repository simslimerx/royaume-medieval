import { beforeAll, expect, it } from 'vitest';
import { consigneSol } from '../../src/jeu/interface/outils/brosse';
import { agrandirTerrain, boiteTerrain, casesDuPinceau, nouvellePartieCarte } from '../../src/modele';
import { brancher } from '../modele/fausse-carte';
import { telephone } from './outils';

beforeAll(brancher);

/** Sur la carte factice, une rivière de 8 m coule 4 m à droite du départ. `enFace` : l'autre rive est à soi. */
const riverain = (enFace: boolean) => {
  let etat = nouvellePartieCarte({ taille: 'petite', graine: 3 });
  const b = boiteTerrain(etat);
  const r = agrandirTerrain(etat, casesDuPinceau(etat, [{ x: b.x1, y: b.y0 + 20 }, { x: b.x1 + 3, y: b.y0 + 20 }], 6));
  if (r.ok) etat = r.etat;
  if (enFace) {
    const { possede } = etat.carte!;
    const lignes = possede.lignes.map((l, y) => (y > b.y0 + 10 && y < b.y0 + 30 ? [...l, b.x1 + 12, b.x1 + 24] : l));
    etat = { ...etat, carte: { ...etat.carte!, possede: { ...possede, lignes } } };
  }
  const t = telephone(etat);
  t.s.prendreSol('paves');
  t.s.brosse.largeur = 2;
  t.s.camera.recadrer({ x0: b.x1 - 16, y0: b.y0 + 5, x1: b.x1 + 26, y1: b.y0 + 35 }, { anime: false });
  return { t, b, y: b.y0 + 20 };
};

it('sans rive à soi en face, le sol s’arrête à l’eau et on dit pourquoi', () => {
  const { t, b, y } = riverain(false);
  t.glisser([[b.x1 - 10, y], [b.x1 + 8, y]]);
  expect(t.s.message?.texte).toMatch(/rive|eau/);
  expect(t.s.partie.etat.ponts).toBeUndefined();
  expect(t.s.partie.etat.dallages).toHaveLength(1);
});

it('au pinceau, d’une rive à l’autre : le pont est annoncé, bâti, puis gommé', () => {
  const { t, b, y } = riverain(true);
  t.glisser([[b.x1 - 10, y], [b.x1 + 18, y]], () => {
    t.s.avancer(0.05);
    expect(consigneSol(t.s.brosse)).toMatch(/un pont$/);
  });
  expect([t.s.message?.texte, t.s.partie.etat.ponts?.length, t.pas()]).toEqual(['Un pont est bâti ici.', 1, 1]);
  t.s.choisirTravailSol('gommer');
  t.toucher(b.x1 + 8, y);
  expect(t.s.partie.etat.ponts).toBeUndefined();
  t.s.annuler();
  expect(t.s.partie.etat.ponts).toHaveLength(1);
});

it('de point en point aussi, et Annuler défait le trait', () => {
  const { t, b, y } = riverain(true);
  t.toucher(b.x1 - 8, y);
  t.toucher(b.x1 + 17, y);
  expect([t.s.message?.texte, t.s.partie.etat.ponts?.length]).toEqual(['Un pont est bâti ici.', 1]);
  t.s.annuler();
  expect([t.s.partie.etat.ponts, t.s.partie.etat.dallages, t.s.trace.coins]).toEqual([undefined, undefined, 1]);
});

it('un trait qui bâtit un pont puis finit sur l’eau annonce le pont, pas la règle des deux rives', () => {
  const { t, b, y } = riverain(true);
  // D'une rive à l'autre, puis retour au-dessus de la rivière.
  t.glisser([[b.x1 - 8, y], [b.x1 + 15, y], [b.x1 + 15, y + 4], [b.x1 + 8, y + 4]]);
  expect([t.s.message?.texte, t.s.partie.etat.ponts?.length]).toEqual(['Un pont est bâti ici.', 1]);
});

it('Terrain, Pont : d’une rive à l’autre, il se montre, « Bâtir » le commande, Annuler l’enlève', () => {
  const { t, b, y } = riverain(true);
  t.s.prendrePont('bois');
  const { a, d } = { a: b.x1 - 3, d: b.x1 + 15 };
  t.glisser([[a, y], [d, y]]);
  expect([t.s.pont!.bon, t.s.partie.etat.ponts]).toEqual([true, undefined]);
  expect(t.s.pont!.longueur).toBeGreaterThan(7);
  t.s.pont!.largeurSuivante();
  expect(t.s.pont!.bon).toBe(true);
  t.s.batirIci();
  expect([t.s.partie.etat.ponts?.length, t.s.tiroir, t.s.construire.section, t.pas()]).toEqual([1, 'construire', 'terrain', 1]);
  expect(t.s.partie.etat.ponts![0]).toMatchObject({ largeur: 3 });
  t.s.annuler();
  expect(t.s.partie.etat.ponts).toBeUndefined();
});

it('un pont qui ne passe sur rien est refusé avant « Bâtir »', () => {
  const { t, b, y } = riverain(true);
  t.s.prendrePont('paves');
  t.toucher(b.x1 - 12, y);
  t.toucher(b.x1 - 6, y);
  expect(t.s.pont!.bon).toBe(false);
  t.s.batirIci();
  expect(t.s.partie.etat.ponts).toBeUndefined();
});

it('un pont bâti après un tracé laissé en plan : le tracé s’en va, le pont se défait et se refait dix fois', () => {
  const { t, b, y } = riverain(true);
  t.murs([[b.x1 - 12, y - 8], [b.x1 - 8, y - 8]]);
  expect(t.s.partie.enTrace).toBe(true);
  t.s.prendrePont('bois');
  t.glisser([[b.x1 - 3, y], [b.x1 + 15, y]]);
  t.s.batirIci();
  for (let i = 0; i < 10; i++) {
    expect([t.s.partie.enTrace, t.s.partie.etat.ponts?.length, t.s.partie.etat.enceintes?.length ?? 0]).toEqual([false, 1, 0]);
    t.s.annuler();
    expect([t.s.partie.etat.ponts?.length ?? 0, t.s.partie.etat.enceintes?.length ?? 0]).toEqual([0, 0]);
    t.s.refaire();
  }
});
