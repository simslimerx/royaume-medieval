import { beforeAll, describe, expect, it } from 'vitest';
import { climatPour, generateur } from '../../src/carte';
import type { EtatJeu } from '../../src/jeu/contrat';
import { ficheDe } from '../../src/jeu/interface/fiches';
import { allumer } from '../../src/jeu/interface/morceaux';
import { lireRoyaume } from '../../src/jeu/interface/royaume/donnees';
import { sansCaravane } from '../../src/jeu/interface/royaume/exemple';
import { brancherCarte, carteDe, nouvellePartieCarte } from '../../src/modele';
import { ID_JOUEUR, commencer } from '../../src/simulation';
import { telephone } from './outils';

let eteint: EtatJeu;
let base: EtatJeu;
let o: { x: number; y: number };
beforeAll(() => {
  brancherCarte(generateur, climatPour);
  const r = commencer(nouvellePartieCarte({ taille: 'petite', graine: 7 }));
  if (!r.ok) throw new Error(r.raison);
  eteint = sansCaravane(r.etat);
  base = allumer(eteint, true);
  o = { x: carteDe(base)!.depart.x + 24, y: carteDe(base)!.depart.y + 24 };
});
const sim = (e: EtatJeu, x: object): EtatJeu => ({ ...e, simulation: { ...e.simulation!, ...x } }) as EtatJeu;
const pays = (e: EtatJeu): ReturnType<typeof telephone> => {
  const t = telephone(e);
  Object.assign(t.s.camera.vue, { cx: o.x, cy: o.y, echelle: 24 });
  t.s.changerOutil('agir');
  return t;
};

it('avant d’être allumés, ces morceaux ne montrent rien ; allumer deux fois ne change plus rien', () => {
  const v = lireRoyaume(eteint)!;
  expect([v.outils, v.peche, v.garde]).toEqual([null, null, null]);
  expect(ficheDe(eteint, { trousse: ID_JOUEUR })).toBeNull();
  expect(allumer(base, true)).toBe(base);
});
it('un collet touché passe avant ce qui l’entoure, et dit sa prise', () => {
  const e = sim(base, { peche: { ...base.simulation!.peche!, collets: [{ id: 'collet-1', x: o.x, y: o.y, depuis: 0, usure: 0, prise: { espece: 'lievre', pas: base.simulation!.pas } }] } });
  expect(pays(e).s.recolte.sous({ x: o.x + 0.5, y: o.y }, 12)).toEqual({ point: { x: o.x, y: o.y } });
  const f = ficheDe(e, { point: o })!;
  expect([f.titre, f.lignes[0]!.nom, f.lignes[0]!.sous]).toEqual(['Collet', 'Relever le collet', expect.stringMatching(/^Un lièvre, /)]);
});
describe('les outils', () => {
  it('la trousse montre les cinq ; toucher un outil ouvre le sien, Revenir y ramène', () => {
    const t = pays(base);
    t.s.recolte.ouvrirMenu({ trousse: ID_JOUEUR });
    const { roulette: r } = t.s;
    expect(r.tous.filter((c) => c.ou === 'ligne').map((c) => c.id)).toEqual(expect.arrayContaining(['outil-hache', 'outil-pelle', 'outil-faux', 'outil-pioche', 'outil-marteau']));
    r.lancer('outil-hache');
    expect(r.titre).toBe('Hache');
    expect(r.crans.find((c) => c.id === 'forger-fer')).toMatchObject({ sorte: 'proposee', sous: 'Forgeron à venir' });
    r.lancer('+retour');
    expect(r.titre).toBe('Ma trousse');
  });
  it('commander du fer sans forgeron : la commande passe, et l’on sait qu’il viendra', () => {
    const t = pays(base);
    t.s.recolte.ouvrirMenu({ outil: 'hache' });
    t.s.roulette.lancer('forger-fer');
    expect(t.s.partie.etat.simulation!.outils!.commandes).toMatchObject([{ outil: 'hache', qualite: 'fer' }]);
    expect(t.s.message?.texte).toMatch(/^C’est commandé : un forgeron viendra|un forgeron se présentera/);
  });
  it('cassé : l’annonce porte le bouton, qui passe la commande', () => {
    const s = base.simulation!;
    let ote = false;
    const e = sim(base, { outils: { ...s.outils!, casse: { outil: 'hache', qualite: 'bois', pas: s.pas }, liste: s.outils!.liste.filter((x) => x.outil !== 'hache') }, stocks: s.stocks.map((x) => { if (ote || !((x.contenu.outils ?? 0) >= 1)) return x; ote = true; return { ...x, contenu: { ...x.contenu, bois: 10, outils: x.contenu.outils! - 1 } }; }) });
    const t = pays(e);
    for (let i = 0; i < 6; i++) t.s.recolte.suivre(0.6);
    expect(t.s.recolte.offre).toMatchObject({ cle: 'outil:hache', bouton: 'Tailler un outil de bois' });
    t.s.recolte.repondreOffre(true);
    expect(t.s.partie.etat.simulation!.outils!.commandes).toHaveLength(1);
    expect(t.s.recolte.offre).toBeNull();
  });
});
