import { beforeAll, describe, expect, it, vi } from 'vitest';
import { COTE_CARTE, climatPour, generateur, genererCarte, guesDe, type Carte, type TailleCarte } from '../../src/carte';
import * as gues from '../../src/carte/gues';
import * as grandesFormes from '../../src/carte/pays';
import { CameraJeu } from '../../src/jeu/interface/camera';
import { Partie, carteDeCopie, lireCopie } from '../../src/jeu/interface/magasin';
import { coteDessin, largeurMontree } from '../../src/jeu/interface/pastille';
import { brancherCarte, deserialiser, nouvellePartieCarte, prixCase, serialiser } from '../../src/modele';

vi.setConfig({ testTimeout: 60_000, hookTimeout: 60_000 });

let carte: Carte;
beforeAll(() => {
  carte = genererCarte(42, 'immense');
  brancherCarte({ ...generateur, genererCarte: (g, t) => (g === 42 && t === 'immense' ? carte : genererCarte(g, t)) }, climatPour);
});
const TAILLES = Object.keys(COTE_CARTE) as TailleCarte[];

describe('le très grand pays, 2000 m', () => {
  it('se sauve et se relit sans réparation', () => {
    const e = nouvellePartieCarte({ taille: 'immense', graine: 42 });
    expect([e.terrain.largeur, e.terrain.hauteur]).toEqual([2000, 2000]);
    const lu = deserialiser(serialiser(e));
    expect(lu).toMatchObject({ ok: true, reparations: [] });
    expect(lu.ok && lu.etat).toEqual(e);
  });

  it('se copie et se recolle ; la carte à fabriquer se lit d’avance dans le texte', () => {
    const e = nouvellePartieCarte({ taille: 'immense', graine: 42 });
    const p = new Partie(e);
    p.nom = 'Grandes Terres';
    const texte = p.instantane();
    expect(carteDeCopie(texte)).toEqual({ graine: 42, taille: 'immense' });
    expect(carteDeCopie(serialiser(e))).toEqual({ graine: 42, taille: 'immense' });
    for (const q of ['', 'rien', '{}', 'null', '{"partie":"{}"}', texte.replace('immense', 'gigantesque')]) expect(carteDeCopie(q)).toBeNull();
    expect(lireCopie(texte)).toMatchObject({ nom: 'Grandes Terres', etat: { carte: { taille: 'immense', graine: 42 } } });
  });

  it('loin de chez soi, une terre a toujours un prix', () => {
    const e = nouvellePartieCarte({ taille: 'immense', graine: 42 });
    let vues = 0;
    for (let y = 10; y < 2000; y += 90) for (let x = 10; x < 2000; x += 90) {
      const p = prixCase(e, x, y);
      expect(Number.isFinite(p)).toBe(true);
      expect(p > 0).toBe(generateur.constructible(carte, x, y));
      if (p > 0) vues++;
    }
    expect(vues).toBeGreaterThan(200);
  });
});

it('les gués arrivés avec la carte dispensent la page de redessiner le pays', () => {
  const recue = structuredClone(carte);
  const espion = vi.spyOn(grandesFormes, 'dessinerPays');
  gues.retenirGues(recue, structuredClone(guesDe(carte)));
  expect(guesDe(recue)).toEqual(guesDe(carte));
  expect(guesDe(recue).length).toBeGreaterThan(5);
  expect(espion).not.toHaveBeenCalled();
});

it('en reculant à fond, chaque pays tient en entier, même sur un petit téléphone', () => {
  for (const t of TAILLES) for (const [l, h, m] of [[360, 640, { haut: 52, bas: 68, gauche: 0, droite: 0 }], [390, 844, { haut: 52, bas: 68, gauche: 0, droite: 0 }], [640, 360, { haut: 52, bas: 0, gauche: 0, droite: 74 }]] as const) {
    const cote = COTE_CARTE[t];
    const c = new CameraJeu({ largeur: cote, hauteur: cote });
    c.tailler(l, h, m);
    c.zoomer({ x: l / 2, y: h / 2 }, 1e-6);
    const [a, b, z] = [c.versEcran({ x: 0, y: 0 }), c.versEcran({ x: cote, y: cote }), c.zone];
    expect(Math.min(a.x - z.x0, a.y - z.y0, z.x1 - b.x, z.y1 - b.y), `${t} ${l}x${h}`).toBeGreaterThan(-0.01);
  }
});

it('la petite carte ronde ne change pas pour les tailles d’avant, et reste aussi fine à 2000 m', () => {
  expect(TAILLES.map((t) => [coteDessin(COTE_CARTE[t]), largeurMontree(COTE_CARTE[t])])).toEqual([[256, 130], [256, 200], [256, 400], [512, 400]]);
});
