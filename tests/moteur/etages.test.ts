import { describe, expect, it } from 'vitest';
import type { EtatJeu } from '../../src/jeu/contrat';
import { Fouille, MONTAGNE } from '../../src/jeu/moteur/fouilles';
import { SANS_SAISON, cleFouilles } from '../../src/jeu/moteur/fouilles-dessin';
import { Pavage } from '../../src/jeu/moteur/pavage';
import { Recolte } from '../../src/jeu/moteur/recolte';
import { poseExterieur, poseMeuble } from '../../src/jeu/moteur/sujets';
import { ETAPES } from '../../src/jeu/moteur/etapes';
import { ouvrageDe } from '../../src/jeu/moteur/vie';
import * as M from '../../src/modele';
import * as S from '../../src/simulation';
import { blocDe } from '../../src/simulation/roche';
import { brancher, ok } from '../simulation/joueur';
import { allume, auPied, galerie, joueur, mine, miner, profonde, relue, retouche } from '../simulation/mine-outils';

brancher();
const au = (n: number) => ({ lieu: MONTAGNE, n });
const regarder = (e: EtatJeu, n?: number, f = new Fouille()): Fouille => { f.suivre(e, [], undefined, n === undefined ? undefined : au(n), 1e6); return f; };

describe('réglage éteint', () => {
  it('demander un étage ne change rien, ni la vue ni une clé de tuile', () => {
    const l = auPied();
    const e = miner(l.e, { creusees: galerie(l, 1, 6) });
    const [a, b] = [regarder(e), regarder(e, -3)];
    expect(b.etage).toBeNull();
    expect({ ...b.vue, no: 0 }).toEqual({ ...a.vue, no: 0 });
    expect(b.allumee).toBe(false);
    expect(b.voisines()).toEqual([]);
  });
});

describe('un étage choisi', () => {
  const l = profonde();
  const carte = M.carteDe(l.e)!;
  const { x, y } = l.case_(6);
  const ici = { x0: x - 1, y0: y - 1, x1: x + 1, y1: y + 1 };
  it('chacun a l’étage que disent les règles', () => {
    const [p] = l.e.simulation!.personnes;
    const e = retouche(l.e, { personnes: [p!, ...[-1, -2, -3].map((n) => ({ ...p!, id: `q${n}`, x: l.case_(6).x + 0.5, y: l.case_(6).y + 0.5, ...(n < -1 && { etage: n }) }))] });
    const { ou } = S.lireEtages(e)!;
    const f = regarder(e, -2);
    for (const q of e.simulation!.personnes) expect(f.etageDe(q)).toBe(ou[q.id]);
    expect(e.simulation!.personnes.filter((q) => !f.cache(q)).map((q) => q.id)).toEqual(['q-2']);
    const dehors = regarder(e, 0);
    expect(e.simulation!.personnes.filter((q) => !dehors.cache(q)).map((q) => q.id)).toEqual([p!.id]);
    // Personne n'a choisi d'étage : le fond ne se voit jamais, même montagne ouverte.
    const f2 = new Fouille();
    f2.suivre(e, [MONTAGNE], undefined, undefined, 1e6);
    expect(e.simulation!.personnes.filter((q) => !f2.cache(q)).map((q) => q.id)).toEqual([p!.id, 'q-1']);
  });
  it('la même vue tant que rien ne change ; une clé par étage, et la même en toute saison sous la roche', () => {
    const f = regarder(l.e, -2);
    const v = f.vue;
    expect(f.suivre(l.e, [], undefined, au(-2), 2e6)).toBe(false);
    expect(f.vue).toBe(v);
    expect(f.voisines().map((q) => q.etage?.n)).toEqual([-3, -1]);
    const cles = [0, -1, -2, -3].map((n) => cleFouilles(carte, f.vuePour(n), ici, false));
    expect(new Set(cles).size).toBe(4);
    expect(cles[2]!.startsWith(SANS_SAISON)).toBe(true);
    expect(cleFouilles(carte, f.vuePour(-2), ici, true)).toBe(cleFouilles(carte, f.vuePour(0), ici, true));
    const p = new Pavage(carte.cote, 'essai', { lire: () => undefined, voir: () => undefined, vouloir: () => {} }, carte);
    p.poserFouilles(f.vue);
    const n = 128;
    const c = 256 / n;
    const la = l.case_(9);
    const [i, j] = [Math.floor((la.x + 0.5) / c), Math.floor((la.y + 0.5) / c)];
    expect(p.cle('sol', n, i, j, ETAPES[0]!.cle)).toBe(p.cle('sol', n, i, j, ETAPES[9]!.cle));
  });
  it('loin de la montagne : rien de neuf au premier étage, le même voile à tous ceux du fond', () => {
    const f = regarder(l.e, -2);
    const p = joueur(l.e);
    let loin = { x: 5, y: 5 };
    for (let k = 5; k < carte.cote; k++) if (Math.hypot(k - p.x, k - p.y) > 20 && [-5, 0, 5].every((a) => [-5, 0, 5].every((b) => carte.sols[(k + a) * carte.cote + k + b] === 0))) loin = { x: k, y: k };
    const r = { x0: loin.x, y0: loin.y, x1: loin.x + 1, y1: loin.y + 1 };
    const cle = (n: number): string => cleFouilles(carte, f.vuePour(n), r, false);
    expect(cle(-1)).toBe('');
    expect(cle(-2)).not.toBe('');
    expect(cle(-2)).toBe(cle(-5));
  });
  it('puits, échelles, étage du dessus, lampes', () => {
    const f = regarder(l.e, -3);
    const et = f.vue!.etage!;
    expect(new Set(et.puits.map((q) => q.sens))).toEqual(new Set(['descend', 'arrive']));
    expect(et.dessus!.n).toBe(-2);
    expect(et.dessus!.puits.every((q) => q.sens === 'descend')).toBe(true);
    expect(et.lampes.length).toBeGreaterThan(0);
    expect(f.vuePour(-1).etage!.dessus).toBeNull();
  });
  it('les filons s’éclaircissent par huitièmes, sans refaire la vue entre deux', () => {
    const c = l.case_(6);
    const avec = (reste: number): EtatJeu => miner(l.e, { filons: [{ bloc: blocDe(c), etage: -2, ressource: 'minerai_cuivre', reste }] });
    const f = regarder(avec(120), -2);
    const v = f.vue;
    expect(v!.etage!.filons).toHaveLength(1);
    f.suivre(avec(119), [], undefined, au(-2), 2e6);
    expect(f.vue).toBe(v);
    f.suivre(avec(50), [], undefined, au(-2), 3e6);
    expect(f.vue).not.toBe(v);
    expect(f.vue!.etage!.filons[0]!.reste).toBeLessThan(0.5);
  });
  it('en chantier : la case attaquée avance par sa propre part ; un puits se devine dessous', () => {
    let e = allume(miner(auPied().e, { creusees: galerie(l, 1, 6) }));
    e = ok(S.creuserPuits(e, l.case_(5))).etat;
    const id = mine(e).projets[0]!.id;
    e = retouche(e, { chantiers: e.simulation!.chantiers.map((q) => (q.id === id ? { ...q, fait: 3 } : q)) });
    const [p] = regarder(e, -1).vue!.etage!.puits;
    expect(p).toMatchObject({ sens: 'descend' });
    expect(p!.part).toBeGreaterThan(0);
    expect(p!.part).toBeLessThan(1);
  });
});

describe('une entrée qui s’effondre', () => {
  it('la poussière retombe, l’herbe la reprend, puis plus rien', () => {
    const l = auPied();
    const e = allume(miner(l.e, { creusees: galerie(l, 1, 6) }));
    const avec = (o: object, jours = 0): EtatJeu => { const q = miner(e, o); return { ...q, horloge: { ...q.horloge, jour: (q.horloge.jour ?? 0) + jours } }; };
    const f = new Fouille();
    const c = l.case_(1);
    f.suivre(avec({ effondrement: { ...c, fait: 4 } }), [], undefined, undefined, 1000);
    expect(f.eboulis).toHaveLength(0);
    const tombee = { creusees: [], filons: [], revision: 1 };
    expect(f.suivre(avec(tombee), [], undefined, undefined, 2000)).toBe(true);
    expect(f.eboulis[0]).toMatchObject({ poussiere: 1, reprise: 0, largeur: 1 });
    f.suivre(avec(tombee), [], undefined, undefined, 5000);
    expect(f.eboulis[0]!.poussiere).toBeLessThan(0.6);
    f.suivre(avec(tombee, 8), [], undefined, undefined, 9000);
    expect(f.eboulis[0]).toMatchObject({ poussiere: 0, reprise: 0.5 });
    f.suivre(avec(tombee, 17), [], undefined, undefined, 10000);
    expect(f.eboulis).toHaveLength(0);
  });
  it('partie rouverte : l’éboulis est toujours là, à sa place et de son âge, sans poussière ; jamais en double', () => {
    const l = auPied();
    const e = allume(miner(l.e, { creusees: galerie(l, 1, 6) }));
    const seuil = S.seuilDeMine(e, l.case_(1));
    const jour = (e.horloge.jour ?? 0) + e.horloge.heure / 24;
    const tombee = (jours: number): EtatJeu => { const q = relue(miner(e, { creusees: [], filons: [], revision: 1, eboulis: [{ ...seuil, jour }] })); return { ...q, horloge: { ...q.horloge, jour: (q.horloge.jour ?? 0) + jours } }; };
    expect(mine(tombee(0)).eboulis).toEqual([{ ...seuil, jour }]);
    const f = new Fouille();
    f.suivre(tombee(8), [], undefined, undefined, 1000);
    expect(f.eboulis).toHaveLength(1);
    expect(f.eboulis[0]).toMatchObject({ x: seuil.x, y: seuil.y, angle: seuil.angle, largeur: 1, poussiere: 0, reprise: 0.5 });
    f.suivre(tombee(17), [], undefined, undefined, 2000);
    expect(f.eboulis).toHaveLength(0);
    // Vue tomber : la sienne et celle de l'état n'en font qu'une, avec sa poussière.
    const g = new Fouille();
    g.suivre(miner(e, { effondrement: { ...l.case_(1), fait: 4 } }), [], undefined, undefined, 1000);
    g.suivre(tombee(0), [], undefined, undefined, 2000);
    expect(g.eboulis.map((q) => q.poussiere)).toEqual([1]);
  });
  it('on y renonce : rien ne tombe', () => {
    const l = auPied();
    const e = allume(miner(l.e, { creusees: galerie(l, 1, 6) }));
    const f = new Fouille();
    f.suivre(miner(e, { effondrement: { ...l.case_(1), fait: 2 } }), [], undefined, undefined, 1000);
    f.suivre(e, [], undefined, undefined, 2000);
    expect(f.eboulis).toHaveLength(0);
  });
});

describe('ateliers et rangements', () => {
  const f = (type: string, etape: string, avancement: number, dedans = 12) => ouvrageDe({ type, etat: etape, fournee: { etape, avancement, matieres: [{ dedans, voulu: 12 }], sort: { ressource: 'fer' } } });
  it('ce que l’on voit d’un atelier', () => {
    expect(ouvrageDe({ type: 'bas_fourneau', etat: 'vide' })).toEqual({ atelier: 'vide' });
    expect(f('meule_charbon', 'charger', 0.5, 6)).toMatchObject({ atelier: 'charger' });
    expect(f('meule_charbon', 'charger', 0.9)).toEqual({ atelier: 'couverte' });
    expect(f('bas_fourneau', 'cuire', 0.5)).toEqual({ atelier: 'cuire', contenu: 'fer' });
    expect(f('bas_fourneau', 'cuire', 0.95).atelier).toBe('coulee');
    expect(f('meule_briques', 'cuire', 0.95).atelier).toBe('cuire');
    expect(f('four_fondeur', 'prete', 0)).toEqual({ atelier: 'prete', avance: 1, contenu: 'fer' });
  });
  it('son état entre dans la clé de l’image, sans compter comme un geste', () => {
    const e = { id: 'a', type: 'bas_fourneau', modele: 0, graine: 1, x: 0, y: 0, angle: 0 };
    const nue = poseExterieur(e);
    const cuit = poseExterieur(e, 12, false, undefined, undefined, false, { atelier: 'cuire', contenu: 'fer' });
    expect(cuit.cle).not.toBe(nue.cle);
    expect(cuit.fixe).toBe(nue.cle);
    expect(nue.sujet).not.toHaveProperty('ouvrage');
  });
  it('les quatre rangements montrent ce qu’ils gardent, sorte par sorte', () => {
    const { e } = auPied();
    const s = e.simulation!;
    const ici = { x: 10, y: 10 };
    const avec = (fer: number): EtatJeu => ({
      ...e, exterieurs: [{ id: 'parc', type: 'parc_minerai', modele: 0, graine: 1, angle: 0, ...ici }], meubles: [{ id: 'rat', type: 'ratelier_barres', maisonId: null, modele: 0, graine: 1, angle: 0, ...ici }],
      simulation: { ...s, faits: [{ id: 'parc', genre: 'exterieur', type: 'parc_minerai', ...ici, qualite: 1 }, { id: 'rat', genre: 'meuble', type: 'ratelier_barres', ...ici, qualite: 1 }] as never, stocks: [{ id: 'k:parc', genre: 'reserve', objetId: 'parc', ...ici, contenu: { minerai_fer: fer } }, { id: 'k:rat', genre: 'reserve', objetId: 'rat', ...ici, contenu: { fer: 10 } }] },
    });
    const r = new Recolte();
    r.suivre(avec(30), 0);
    expect(r.sortes.get('parc')).toEqual({ minerai_fer: 30 });
    expect(r.gardes.get('rat')).toMatchObject({ stock: { fer: 10 } });
    // Un panier de plus : la même image.
    r.suivre(avec(31), 1000);
    expect(r.sortes.get('parc')).toEqual({ minerai_fer: 30 });
    const p = { meuble: { id: 'rat', type: 'ratelier_barres', maisonId: null, ...ici, angle: 0, modele: 0, graine: 1 }, maison: null, pieceId: null, ...ici, angle: 0 };
    expect(poseMeuble(p, undefined, r.gardes.get('rat')).cle).toMatch(/\|sfer10/);
  });
});
