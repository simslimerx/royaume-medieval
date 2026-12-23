import { beforeAll, expect, it } from 'vitest';
import { agrandirTerrain, boiteTerrain, casesDuPinceau, nouvellePartieCarte } from '../../src/modele';
import { brancher } from '../modele/fausse-carte';
import { telephone } from './outils';

beforeAll(brancher);

/** Sur la carte factice, une rivière de 8 m coule 4 m à droite du départ. */
const riverain = () => {
  let etat = nouvellePartieCarte({ taille: 'petite', graine: 3 });
  const b = boiteTerrain(etat);
  // On gagne d'abord la rive de son côté.
  const r = agrandirTerrain(etat, casesDuPinceau(etat, [{ x: b.x1, y: b.y0 + 20 }, { x: b.x1 + 3, y: b.y0 + 20 }], 6));
  if (r.ok) etat = r.etat;
  return { etat, b };
};

it('une route qui sort de chez soi le dit ; sans rive possédée en face, pas de pont', () => {
  const { etat, b } = riverain();
  const t = telephone(etat);
  t.s.changerOutil('jardin');
  t.s.prendre({ genre: 'trace', type: 'route_terre', modele: 0 });
  t.s.camera.recadrer({ x0: b.x1 - 16, y0: b.y0 + 5, x1: b.x1 + 20, y1: b.y0 + 35 }, { anime: false });
  let dit = '';
  t.glisser([[b.x1 - 10, b.y0 + 20], [b.x1 + 15, b.y0 + 20]], () => { dit = t.s.message?.texte ?? ''; });
  expect(dit).toMatch(/terrain|pont/i);
  expect(t.s.partie.etat.traces).toHaveLength(0);
});

it('entre deux rives à soi, le pont est annoncé et la route tracée', () => {
  const { etat, b } = riverain();
  // Les deux rives : l'autre est donnée directement, comme après un long détour du terrain.
  const { possede } = etat.carte!;
  const lignes = possede.lignes.map((l, y) => (y > b.y0 + 10 && y < b.y0 + 30 ? [...l, b.x1 + 12, b.x1 + 24] : l));
  const t = telephone({ ...etat, carte: { ...etat.carte!, possede: { ...possede, lignes } } });
  t.s.changerOutil('jardin');
  t.s.prendre({ genre: 'trace', type: 'route_terre', modele: 0 });
  t.s.camera.recadrer({ x0: b.x1 - 16, y0: b.y0 + 5, x1: b.x1 + 26, y1: b.y0 + 35 }, { anime: false });
  let dit = '';
  t.glisser([[b.x1 - 10, b.y0 + 20], [b.x1 + 18, b.y0 + 20]], () => { dit = t.s.message?.texte ?? ''; });
  expect(dit).toBe('Un pont sera bâti ici.');
  expect(t.s.partie.etat.traces[0]!.ponts).toHaveLength(1);
});
