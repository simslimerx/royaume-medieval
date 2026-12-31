import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { climatPour, generateur } from '../../src/carte';
import type { EtatJeu } from '../../src/jeu/contrat';
import * as M from '../../src/modele';
import type { Vec } from '../../src/rendu/contrat';
import * as S from '../../src/simulation';
import { preparer } from '../../src/simulation/designation';
import { coince, coutEn, grilleDe } from '../../src/simulation/grille';
import { fermer, noter, ouvrir } from '../../src/simulation/monde';
import { poserASol } from '../../src/simulation/stocks';
import { brancher, jours, ok, phrases, proches, rallier, vivresDAvant } from './joueur';
import { verifierComptes } from './verifier';

brancher();
const J = S.ID_JOUEUR;
const lui = (e: EtatJeu) => e.simulation!.personnes[0]!;
const midi = (e: EtatJeu): EtatJeu => ({ ...e, horloge: { ...e.horloge, jour: 14, heure: 9, vitesse: 1 } });
const marcheur = (graine = 1, taille: 'petite' | 'moyenne' = 'petite'): EtatJeu => midi(ok(S.placerJoueur(M.nouvellePartieCarte({ taille, graine }))).etat);
const neuve = (graine = 1): EtatJeu => ok(S.commencerRecolte(marcheur(graine))).etat;
const jusqua = (e: EtatJeu, fini: (e: EtatJeu) => boolean, max = 72 * 60): EtatJeu => {
  for (let i = 0; i < max; i++) {
    if (fini(e)) return e;
    e = S.avancer(e, 1 / 60);
  }
  throw new Error(`jamais fini : ${S.gens(e)[0]!.phrase} ; ${phrases(e).join(' ')}`);
};
const cible = (e: EtatJeu, sorte: 'arbre' | 'rocher' | 'buisson') => proches(e, sorte, 1)[0]!;

describe('d’un palier à l’autre', () => {
  it('le marcheur reçoit son baluchon une seule fois, là où on le voit', () => {
    let e = marcheur();
    const p0 = lui(e);
    e = S.avancer(ok(S.allerA(e, { x: p0.x + 9, y: p0.y + 6 })).etat, 0.0433);
    const vu = S.gens(e)[0]!;
    const r = ok(S.commencerRecolte(e)).etat;
    expect(r.simulation!.seulement).toBe('recolte');
    expect(S.gens(r)[0]).toMatchObject({ x: vu.x, y: vu.y });
    expect(S.quantiteDe(r, 'bois')).toBe(43);
    expect(S.pieces(r)).toBe(30);
    expect(ok(S.commencerRecolte(r)).etat).toBe(r);
    expect(ok(S.placerJoueur(r)).etat).toBe(r);
    verifierComptes(r);
    expect(S.commencerRecolte(M.etatInitial())).toMatchObject({ ok: false });
  });
  it('puis tout : il garde ses réserves, ses champs et ses souches, sans second baluchon', () => {
    let e = neuve();
    const d = M.carteDe(e)!.depart;
    e = ok(S.creerChamp(e, Array.from({ length: 36 }, (_, i) => ({ x: d.x + 14 + (i % 6), y: d.y + 24 + Math.floor(i / 6) })), 'legumes')).etat;
    e = jours(e, 1);
    const f = ok(S.commencer(e)).etat;
    expect(f.simulation!.seulement).toBeUndefined();
    expect(S.inventaire(f)).toEqual(S.inventaire(e));
    expect(f.simulation!.parcelles).toEqual(e.simulation!.parcelles);
    expect(f.simulation!.bilan).toEqual(e.simulation!.bilan);
    expect(S.chantiers(f)).toEqual([]);
    expect(ok(S.commencer(f)).etat).toBe(f);
    expect(lui(jours(f, 1)).besoins.faim).toBeGreaterThan(0);
    verifierComptes(jours(f, 3));
  });
  it('sans besoins ni chantiers : ni faim, ni alerte d’hiver, et ce qu’on bâtit est fini', () => {
    let e = neuve();
    const d = M.carteDe(e)!.depart;
    for (const [x, y] of [[8, 8], [26, 8], [8, 26], [26, 26]]) {
      const r = M.poserPlan(e, M.PLANS[0]!, { x: d.x + x!, y: d.y + y! });
      if (r.ok) e = r.etat;
    }
    expect(e.maisons.length).toBeGreaterThan(0);
    e = jours(e, 28);
    expect(M.climatDe(e).saison).toBe('hiver');
    expect(lui(e)).toMatchObject({ sante: 1, besoins: { faim: 0, sommeil: 0, froid: 0, repos: 0 } });
    expect(S.chantiers(e)).toEqual([]);
    expect(e.simulation!.lettres).toEqual([]);
    expect(e.simulation!.personnes).toHaveLength(1);
    expect(S.alertes(e).map((a) => a.id).filter((id) => /^(nourriture|toit|feu|bois|provisions|cuire|faim|froid|sante|lit)/.test(id))).toEqual([]);
    expect(phrases(e).filter((x) => /feu/.test(x))).toEqual([]);
    expect(S.besoinsActifs(e)).toBe(false);
    for (const genre of ['manger', 'dormir'] as const) expect(S.ordonner(e, J, { genre })).toMatchObject({ ok: false });
    verifierComptes(e);
  });
});

describe('la petite carte', () => {
  it('un arbre : couper chez soi, ramasser partout, et la raison quand on ne peut pas', () => {
    let e = neuve();
    const s = proches(e, 'arbre', 60).find((x) => !M.estAMoi(e, x.x, x.y))!;
    const [couper, ramasser] = S.actionsSur(e, { sauvageId: s.id });
    expect(couper).toMatchObject({ id: 'couper', nom: 'Couper', possible: false, raison: 'Ce n’est pas sur ton terrain : agrandis-le d’abord jusqu’ici.' });
    expect(ramasser).toMatchObject({ id: 'ramasser', possible: true, donne: [['bois', 4]] });
    e = rallier(e, s);
    const c = S.actionsSur(e, { sauvageId: s.id })[0]!;
    expect(c.possible).toBe(true);
    expect(c.donne[0]![0]).toBe('bois');
    expect(c.heures).toBeGreaterThan(1);
    e = ok(S.ordonner(e, J, c.demande)).etat;
    const d = S.actionsSur(e, { sauvageId: s.id })[0]!;
    expect(d.tacheId).toBeDefined();
    e = ok(S.annulerTache(e, d.tacheId!)).etat;
    e = S.avancer(e, 0.1);
    expect(lui(e).ordres).toEqual([]);
    expect(S.actionsSur(e, { sauvageId: s.id })[0]!.tacheId).toBeUndefined();
    expect(S.actionsSur(marcheur(), { sauvageId: s.id })).toEqual([]);
    expect(S.actionsSur(e, { sauvageId: 'rien' })).toEqual([]);
  });
  it('rocher et buisson : la saison compte', () => {
    const e = neuve();
    expect(S.actionsSur(e, { sauvageId: cible(e, 'rocher').id }).map((a) => a.id)).toEqual(['casser', 'ramasser']);
    const b = cible(e, 'buisson');
    const en = (jour: number) => S.actionsSur({ ...e, horloge: { ...e.horloge, jour } }, { sauvageId: b.id }).find((a) => a.id === 'ramasser')!;
    expect(en(15).possible).toBe(true);
    expect(en(2)).toMatchObject({ possible: false, raison: 'Ce n’est pas la saison pour ramasser les fruits.' });
  });
  it('sans outil ni bois pour en tailler un, on le dit', () => {
    let e = neuve();
    const s = cible(e, 'arbre');
    e = rallier(ok(S.depenser(e, { outils: 3 })).etat, s);
    expect(S.actionsSur(e, { sauvageId: s.id })[0]).toMatchObject({ possible: false, raison: 'Il faut un outil, et tu n’en as plus : avec deux bûches, on en taille un en bois.' });
  });
});

describe('abattre, rapporter, ranger', () => {
  /** Une réserve posée là ; les gens et le décor sont ceux d'un vrai pays, terrain nu. */
  const pre = (): { e: EtatJeu; p: (x: number, y: number) => Vec } => {
    M.brancherCarte({ ...generateur, sauvagesDuBloc: (c, x, y) => generateur.sauvagesDuBloc(c, x, y).filter((s) => s.x < c.depart.x || s.x > c.depart.x + 40 || s.y < c.depart.y || s.y > c.depart.y + 40) }, climatPour);
    const e = neuve();
    const { depart } = M.carteDe(e)!;
    return { e, p: (x, y) => ({ x: depart.x + x, y: depart.y + y }) };
  };
  beforeAll(() => () => brancher());
  afterAll(brancher);
  const boucle = (l: number[][]): number[][] => l.map((a, i) => [...a, ...l[(i + 1) % l.length]!]);
  const murs = (e: EtatJeu, p: (x: number, y: number) => Vec, l: number[][], genre?: 'poteaux' | 'muret'): EtatJeu => l.reduce((x, [a, b, c, d]) => ok(M.poserMur(x, p(a!, b!), p(c!, d!), { ...(genre && { genre }) })).etat, e);
  const arbreAMoi = (e: EtatJeu): { e: EtatJeu; s: { id: string; x: number; y: number } } => {
    const s = cible(e, 'arbre');
    return { e: rallier(e, s), s };
  };

  it('au bûcher : l’arbre tombe, disparaît, laisse sa souche ; le bois va à la réserve', () => {
    const { e: e0, p } = pre();
    const { e: e1, s } = arbreAMoi(e0);
    let e = ok(M.poserExterieur(e1, { type: 'bucher', point: p(14, 10) })).etat;
    const a = S.actionsSur(e, { sauvageId: s.id })[0]!;
    const gain = a.donne[0]![1];
    const avant = S.quantiteDe(e, 'bois');
    e = ok(S.ordonner(e, J, a.demande)).etat;
    const poses = new Set<string>();
    const vus: S.Abattage[] = [];
    let k = -1;
    let precedent = S.gens(e)[0]!;
    e = jusqua(e, (x) => {
      const g = S.gens(x)[0]!;
      poses.add(g.dessin.pose!);
      expect(Math.hypot(g.x - precedent.x, g.y - precedent.y)).toBeLessThan(1.1);
      precedent = g;
      const o = S.ouvrageDuJoueur(x);
      if (o?.genre === 'abattre') {
        expect(o.avancement!).toBeGreaterThanOrEqual(k);
        k = o.avancement!;
        const t = S.tachesMarquees(x).find((y) => y.tache.sauvageId === s.id)?.abattage;
        if (t) vus.push(t);
      }
      return !M.sauvageDe(x, s.id);
    });
    expect(poses).toContain('bucheronner');
    expect(vus[0]).toMatchObject({ debout: true, ebranche: 0, debite: 0 });
    expect(vus[vus.length - 1]).toMatchObject({ debout: false, entaille: 1, ebranche: 1 });
    expect(S.marquesAuSol(e)).toMatchObject([{ genre: 'souche', x: s.x, y: s.y }]);
    expect(S.stocks(e).find((x) => x.genre === 'sol' && !x.baluchon)!.contenu.bois).toBeCloseTo(gain);
    expect(S.quantiteDe(e, 'bois')).toBeCloseTo(avant + gain);
    // Les bûches, puis celles du baluchon : tout ce qui tient au bûcher y va.
    const reserve = (x: EtatJeu) => S.stockDeLObjet(x, x.exterieurs.find((y) => y.type === 'bucher')!.id)!;
    e = jusqua(e, (x) => {
      const g = S.gens(x)[0]!;
      if (g.pose === 'marche' && g.porte.bois) poses.add(g.dessin.pose!);
      return reserve(x).contenu.bois === 40;
    });
    expect(poses).toContain('porter');
    expect(S.quantiteDe(e, 'bois')).toBeCloseTo(avant + gain);
    verifierComptes(e);
    // La souche s'arrache.
    const m = S.soucheSous(e, s, 0.3)!;
    const [arracher] = S.actionsSur(e, { marqueId: m });
    e = jusqua(ok(S.ordonner(e, J, arracher!.demande)).etat, (x) => S.soucheSous(x, s, 0.3) === null);
    verifierComptes(e);
    const r = M.deserialiser(M.serialiser(e));
    expect(r.ok && r.reparations).toEqual([]);
    expect(r.ok && r.etat.simulation).toEqual(e.simulation);
  });

  it('réserve dedans, par la porte ; sous une halle ; dans un enclos à portail ; au-delà d’un chemin pavé', () => {
    const { e: e0, p } = pre();
    const caisse = (e: EtatJeu, q: Vec): EtatJeu => ok(M.poserMeuble(e, { type: 'caisse', point: q })).etat;
    const maison = ok(M.poserOuvertureAuPoint(murs(e0, p, boucle([[6, 6], [12, 6], [12, 12], [6, 12]])), 'porte', p(9, 12), 0.6)).etat;
    const halle = murs(e0, p, boucle([[6, 6], [12, 6], [12, 12], [6, 12]]), 'poteaux');
    let enclos = ok(M.creerTraceObjet(e0, { type: 'cloture_piquets', points: [p(4, 4), p(14, 4), p(14, 14), p(4, 14), p(4, 4)], ferme: true })).etat;
    enclos = ok(M.poserPortail(enclos, { traceId: enclos.traces[0]!.id, ou: p(9, 14) })).etat;
    const pave = ok(M.peindreSol(e0, Array.from({ length: 80 * 6 }, (_, i) => ({ x: Math.floor(p(0, 0).x * 2) + (i % 80), y: Math.floor(p(0, 14).y * 2) + Math.floor(i / 80) })), 'paves')).etat;
    for (const [nom, base] of Object.entries({ maison, halle, enclos, pave })) {
      let e = caisse(base, p(9, 8));
      const id = e.meubles[e.meubles.length - 1]!.id;
      expect(M.lieuSous(e, p(9, 8)), nom).toBe(nom === 'maison' ? 'dedans' : nom === 'halle' ? 'halle' : 'dehors');
      const accepte = S.stockDeLObjet(e, id)!;
      expect(accepte.capacite, nom).toBeGreaterThan(0);
      const { ressource, sauvage } = { ressource: 'fruits' as const, sauvage: cible(e, 'buisson') };
      // Ce que la caisse garde : des fruits, ramassés à un vrai buisson.
      const a = S.actionsSur(e, { sauvageId: sauvage.id }).find((x) => x.id === 'ramasser')!;
      expect(a.possible, `${nom} ${a.raison}`).toBe(true);
      e = ok(S.ordonner(e, J, a.demande)).etat;
      e = jusqua(e, (x) => (S.stockDeLObjet(x, id)!.contenu[ressource] ?? 0) > 0);
      verifierComptes(e);
      // Enlever la caisse : rien ne se perd, tout tombe à terre.
      const q = S.quantiteDe(e, ressource);
      const sans = S.avancer(ok(M.supprimerMeuble(e, id)).etat, 1 / 60);
      expect(S.quantiteDe(sans, ressource), nom).toBeCloseTo(q);
      verifierComptes(sans);
    }
  });

  it('abattre rapporte au moins deux fois plus par heure que ramasser des branches, sauvage ou planté', () => {
    const { e: e0, p } = pre();
    const { e: e1, s } = arbreAMoi(e0);
    const e = ok(M.poserExterieur(e1, { type: 'chene', point: p(14, 10) })).etat;
    for (const cible of [{ sauvageId: s.id }, { exterieurId: e.exterieurs.at(-1)!.id }]) {
      const l = S.actionsSur(e, cible);
      const parHeure = (id: string): number => { const a = l.find((x) => x.id === id)!; return a.donne[0]![1] / a.heures; };
      expect(parHeure('couper')).toBeGreaterThan(2 * parHeure('ramasser'));
    }
    // Un chêne planté : le triple des 9 bûches d'avant, en une fois et demie les 12 heures d'avant.
    const n = preparer(e, { genre: 'abattre', exterieurId: e.exterieurs.at(-1)!.id });
    expect(n).toMatchObject({ produit: { bois: 27 } });
    expect('heures' in n && n.heures).toBeCloseTo(18);
  });

  it('un arbre désigné ou entamé avant ce changement garde ses chiffres : la carte annonce ce qu’il donne, et rien ne se perd', () => {
    const { e: e0 } = pre();
    const { e: e1, s } = arbreAMoi(e0);
    let e = ok(S.ordonner(e1, J, { genre: 'abattre', sauvageId: s.id })).etat;
    const sim = e.simulation!;
    e = { ...e, simulation: { ...sim, taches: sim.taches.map((t) => ({ ...t, heures: 12, fait: 11, produit: { bois: 9 } })) } };
    const r = M.deserialiser(M.serialiser(e));
    if (!r.ok) throw new Error(r.raison);
    e = r.etat;
    expect(e.simulation!.taches).toMatchObject([{ heures: 12, fait: 11, produit: { bois: 9 } }]);
    const a = S.actionsSur(e, { sauvageId: s.id })[0]!;
    expect(a).toMatchObject({ donne: [['bois', 9]], avancement: 11 / 12 });
    expect(a.heures).toBeGreaterThan(0);
    expect(a.heures).toBeLessThan(3);
    // Le redemander ne le recommence pas.
    e = ok(S.ordonner(e, J, a.demande)).etat;
    expect(e.simulation!.taches).toMatchObject([{ heures: 12, fait: 11, produit: { bois: 9 } }]);
    // Dès la reprise, les deux tiers qu'il aurait déjà donnés ; à la fin, neuf en tout.
    const avant = S.quantiteDe(e, 'bois');
    e = jusqua(e, (x) => S.quantiteDe(x, 'bois') > avant);
    expect(S.quantiteDe(e, 'bois')).toBe(avant + 6);
    e = jusqua(e, (x) => !M.sauvageDe(x, s.id));
    expect(S.quantiteDe(e, 'bois')).toBe(avant + 9);
    verifierComptes(e);
  });

  it('sans réserve, le bois reste à terre et le jeu dit quoi poser', () => {
    const { e: e0 } = pre();
    const { e: e1, s } = arbreAMoi(e0);
    const e = S.avancer(jusqua(ok(S.ordonner(e1, J, { genre: 'abattre', sauvageId: s.id })).etat, (x) => !M.sauvageDe(x, s.id)), 1);
    expect(phrases(e)).toContain('Pas de réserve pour le bois : pose un bûcher.');
  });

  it('ce qu’on ramasse et ce qu’on moissonne est là à mesure : interrompu, on garde ce qui est fait', () => {
    const { e: e0, p } = pre();
    let e = ok(S.ordonner(e0, J, S.actionsSur(e0, { sauvageId: cible(e0, 'arbre').id }).find((a) => a.id === 'ramasser')!.demande)).etat;
    e = jusqua(e, (x) => (S.ouvrageDuJoueur(x)?.avancement ?? 0) > 0.55);
    expect(S.quantiteDe(e, 'bois')).toBeCloseTo(45);
    e = S.avancer(ok(S.annulerTache(e, S.ouvrageDuJoueur(e)!.tacheId!)).etat, 0.1);
    expect(S.quantiteDe(e, 'bois')).toBeCloseTo(45);
    verifierComptes(e);
    // Un champ mûr, à moitié récolté.
    const o = p(16, 24);
    e = ok(S.creerChamp(e, Array.from({ length: 36 }, (_, i) => ({ x: Math.floor(o.x) + (i % 6), y: Math.floor(o.y) + Math.floor(i / 6) })), 'legumes')).etat;
    e = { ...e, simulation: { ...e.simulation!, parcelles: e.simulation!.parcelles.map((q) => ({ ...q, phase: 'mure' as const, croissance: 1, depuis: e.simulation!.pas })) } };
    const [attendu, avant] = [S.champs(e)[0]!.recolte[0]![1], S.quantiteDe(e, 'legumes')];
    e = jusqua(e, (x) => (S.champs(x)[0]!.travail?.avancement ?? 0) > 0.5);
    const pris = S.quantiteDe(e, 'legumes') - avant;
    expect(pris).toBeGreaterThan(attendu * 0.45);
    // Les oiseaux en mangent un peu pendant qu'on moissonne.
    const entier = (q: number): void => { expect(q).toBeLessThanOrEqual(attendu + 1e-6); expect(q).toBeGreaterThan(attendu * 0.97); };
    entier(pris + S.champs(e)[0]!.recolte[0]![1]);
    e = jusqua(e, (x) => S.champs(x)[0]!.phase === 'friche');
    entier(S.quantiteDe(e, 'legumes') - avant);
    verifierComptes(e);
  });

  it('un endroit se vide, le dit, et se regarnit ; l’arbre voisin n’en souffre pas', () => {
    const { e: e0 } = pre();
    const [s, voisin] = proches(e0, 'arbre', 2);
    const brindilles = (x: EtatJeu, id = s!.id) => S.actionsSur(x, { sauvageId: id }).find((a) => a.id === 'ramasser')!;
    let e = ok(S.ordonner(e0, J, brindilles(e0).demande)).etat;
    expect(brindilles(e).tacheId).toBeDefined();
    // Interrompu après deux branches : il en reste deux.
    e = jusqua(e, (x) => S.quantiteDe(x, 'bois') >= 45);
    e = S.avancer(ok(S.annulerTache(e, brindilles(e).tacheId!)).etat, 0.1);
    expect(brindilles(e)).toMatchObject({ possible: true, donne: [['bois', 2]] });
    e = jusqua(ok(S.ordonner(e, J, brindilles(e).demande)).etat, (x) => S.quantiteDe(x, 'bois') >= 47);
    expect(brindilles(e)).toMatchObject({ possible: false, revient: 4, raison: 'On a déjà tout ramassé ici : reviens dans 4 jours.' });
    expect(S.ordonner(e, J, brindilles(e).demande)).toMatchObject({ ok: false });
    expect(brindilles(e, voisin!.id).possible).toBe(true);
    // Couper l'arbre reste possible, et la partie relue s'en souvient.
    expect(S.actionsSur(rallier(e, s!), { sauvageId: s!.id })[0]!.possible).toBe(true);
    const r = M.deserialiser(M.serialiser(e));
    expect(r.ok && r.etat.simulation).toEqual(e.simulation);
    expect(brindilles(jours(e, 3.5))).toMatchObject({ revient: 1, raison: 'On a déjà tout ramassé ici : reviens dans 1 jour.' });
    const f = jours(e, 6);
    expect(brindilles(f)).toMatchObject({ possible: true, donne: [['bois', 4]] });
    expect(f.simulation!.ramasses).toEqual([]);
    verifierComptes(f);
  });

  it('ce qu’on voit au sol suit ce qu’on ramasse, puis revient ; et suit la saison', () => {
    const { e: e0 } = pre();
    const [s, voisin] = proches(e0, 'arbre', 2);
    const part = (x: EtatJeu, q = s!) => S.aRamasserAuPied(x, q)!.part;
    expect(S.aRamasserAuPied(e0, s!)).toEqual({ ressource: 'bois', part: 1, quantite: 4 });
    let e = ok(S.ordonner(e0, J, S.actionsSur(e0, { sauvageId: s!.id }).find((a) => a.id === 'ramasser')!.demande)).etat;
    const vues = new Set<number>();
    e = jusqua(e, (x) => {
      const avant = e.simulation!.ramasses;
      vues.add(part(x));
      e = x;
      if (part(x) !== [...vues][vues.size - 2] && vues.size > 1) expect(x.simulation!.ramasses).toBeDefined();
      return part(x) === 0 && avant !== undefined;
    });
    expect([...vues]).toEqual([1, 0.75, 0.5, 0.25, 0]);
    expect(part(e, voisin!)).toBe(1);
    // Il revient, et la liste change de référence à ce moment-là.
    const epuise = e.simulation!.ramasses;
    e = jusqua(e, (x) => part(x) === 1, 60 * 24 * 5);
    e = S.avancer(e, 1);
    expect(e.simulation!.ramasses).not.toBe(epuise);
    const en = (jour: number): EtatJeu => ({ ...e, horloge: { ...e.horloge, jour } });
    const [r, b] = [cible(e, 'rocher'), cible(e, 'buisson')];
    expect([2, 15, 30, 42].map((j) => [part(en(j)), part(en(j), r), part(en(j), b)])).toEqual([[1, 1, 0], [1, 1, 1], [1, 1, 1], [1, 0, 0]]);
    const herbe = { ...b, type: 'fougere' };
    expect(S.aRamasserAuPied(e, herbe)).toBeNull();
    expect(S.aRamasserAuPied(marcheur(), s!)).toBeNull();
  });

  it('un tas plein : la charge suivante commence un tas à côté ; on les vide l’un après l’autre, les bras pleins', () => {
    // Sans les bûches de plus du départ : quarante font des brassées entières.
    const { e: neuf, p } = pre();
    const e0 = vivresDAvant(neuf);
    const coin = p(20.5, 20.5);
    const verser = (e: EtatJeu, lots: number, r: 'bois' | 'pierre' = 'bois', q = 4): EtatJeu => {
      const m = ouvrir(e);
      for (let i = 0; i < lots; i++) {
        noter(m, 'recolte', r, q);
        poserASol(m, r, q, coin.x, coin.y);
      }
      return fermer(m);
    };
    const tas = (e: EtatJeu) => S.stocks(e).filter((s) => s.genre === 'sol' && !s.baluchon);
    expect(tas(verser(e0, S.CHARGES_PAR_TAS))).toMatchObject([{ contenu: { bois: 48 } }]);
    // Un mur à l'ouest, un chemin pavé à l'est : le nouveau tas va ailleurs.
    const pave = ok(M.peindreSol(ok(M.poserMur(e0, p(19.5, 15), p(19.5, 26))).etat, Array.from({ length: 6 * 24 }, (_, i) => ({ x: Math.floor(p(22, 0).x * 2) + (i % 6), y: Math.floor(p(0, 15).y * 2) + Math.floor(i / 6) })), 'paves')).etat;
    let e = verser(pave, 30);
    expect(tas(e).map((s) => s.contenu.bois)).toEqual([48, 48, 24]);
    for (const [i, s] of tas(e).entries()) {
      expect(coince(grilleDe(e), s)).toBe(false);
      expect(s.x).toBeGreaterThan(p(19.5, 0).x);
      if (i) expect(M.coutMarche(e, s)).toBeNull();
      for (const t of tas(e).slice(0, i)) expect(Math.hypot(s.x - t.x, s.y - t.y)).toBeGreaterThanOrEqual(2 - 1e-6);
    }
    // Des pierres entières, même quand le compte ne tombe pas juste.
    expect(tas(verser(e0, 15, 'pierre', 3)).map((s) => s.contenu.pierre)).toEqual([38, 7]);
    verifierComptes(e);
    for (const y of [10, 13, 16]) e = ok(M.poserExterieur(e, { type: 'bucher', point: p(30, y) })).etat;
    const range = (x: EtatJeu): number => S.stocks(x).filter((s) => s.genre === 'reserve').reduce((n, s) => n + (s.contenu.bois ?? 0), 0);
    let entames = 0;
    let avant = 0;
    e = jusqua(e, (x) => {
      // Jamais deux tas à demi vidés à la fois, sinon le dernier, qui ne fut jamais plein.
      entames = Math.max(entames, tas(x).filter((s) => (s.contenu.bois ?? 0) < 48).length);
      const n = range(x);
      if (n > avant && n < 116) expect(n - avant).toBe(4);
      avant = n;
      return n >= 116;
    }, 72 * 60 * 3);
    expect(entames).toBeLessThanOrEqual(2);
    verifierComptes(e);
  });

  it('un rocher : le tas de pierres est atteignable, et la pierre y arrive', () => {
    const { e: e0, p } = pre();
    const s = cible(e0, 'rocher');
    let e = ok(M.poserExterieur(rallier(e0, s), { type: 'tas_pierres', point: p(20, 8) })).etat;
    const [casser, ramasser] = S.actionsSur(e, { sauvageId: s.id });
    expect(coutEn(grilleDe(e), (ramasser!.demande as { point: Vec }).point)).toBeGreaterThan(0);
    e = ok(S.ordonner(e, J, ramasser!.demande)).etat;
    e = ok(S.ordonner(e, J, casser!.demande, { file: true })).etat;
    expect(S.ouvrageDuJoueur(e)).toMatchObject({ genre: 'glaner', suite: 1 });
    const id = e.exterieurs.find((x) => x.type === 'tas_pierres')!.id;
    e = jusqua(e, (x) => !M.sauvageDe(x, s.id) && (S.stockDeLObjet(x, id)!.contenu.pierre ?? 0) >= 3);
    verifierComptes(e);
  });

  it('toucher le sol en plein travail : il y va, s’arrête une seconde, puis reprend l’arbre', () => {
    const { e: e0, p } = pre();
    const { e: e1, s } = arbreAMoi(e0);
    let e = ok(S.ordonner(e1, J, { genre: 'abattre', sauvageId: s.id })).etat;
    e = jusqua(e, (x) => (S.ouvrageDuJoueur(x)?.avancement ?? 0) > 0.1);
    const fait = S.ouvrageDuJoueur(e)!.avancement!;
    const ou = { x: s.x + (p(20, 20).x > s.x ? 5 : -5), y: s.y };
    const r = ok(S.allerA(e, ou));
    e = jusqua(r.etat, (x) => !!lui(x).activite.halte);
    expect(lui(e).ordres).toHaveLength(1);
    const la = { x: lui(e).x, y: lui(e).y };
    e = S.avancer(e, 1 / 60);
    expect(lui(e)).toMatchObject(la);
    e = S.avancer(e, 4 / 60);
    expect(lui(e).activite).toMatchObject({ genre: 'travailler', cle: lui(e).ordres[0]!.cle });
    e = jusqua(e, (x) => (S.ouvrageDuJoueur(x)?.avancement ?? 0) > fait + 0.05 && lui(x).activite.etape === 'faire');
    // Un nouvel ordre n'attend pas la fin de la halte.
    e = jusqua(ok(S.allerA(e, ou)).etat, (x) => !!lui(x).activite.halte);
    e = S.avancer(ok(S.ordonner(e, J, { genre: 'abattre', sauvageId: s.id })).etat, 2 / 60);
    expect(lui(e).activite.halte).toBeUndefined();
  });

  it('jamais de saut à l’écran quand on change d’ordre en marche', () => {
    const { e: e0, p } = pre();
    const { e: e1, s } = arbreAMoi(e0);
    let e = e1;
    let vu = S.gens(e)[0]!;
    const voir = (): void => {
      const g = S.gens(e)[0]!;
      expect(Math.hypot(g.x - vu.x, g.y - vu.y)).toBeLessThan(0.13);
      vu = g;
    };
    for (let i = 0; i < 600; i++) {
      if (i % 37 === 0) e = ok(S.ordonner(e, J, i % 2 ? { genre: 'abattre', sauvageId: s.id } : { genre: 'aller', vers: p(10 + (i % 20), 30) })).etat;
      if (i % 37 === 11) e = ok(S.allerA(e, p(30, 10 + (i % 20)))).etat;
      if (i % 111 === 60) e = ok(S.annulerOrdres(e, J)).etat;
      voir();
      e = S.avancerPartie(e, 1 / 60);
      voir();
    }
  });

  it('même départ, mêmes ordres, même suite ; et le découpage du temps ne change rien', () => {
    const { e: e0 } = pre();
    const { e: e1, s } = arbreAMoi(e0);
    const e = ok(S.ordonner(e1, J, { genre: 'abattre', sauvageId: s.id })).etat;
    const un = S.avancer(e, 24);
    let deux = e;
    for (let i = 0; i < 48; i++) deux = S.avancer(deux, 0.5);
    expect(deux.simulation).toEqual(un.simulation);
  });
});
