import { beforeAll, describe, expect, it } from 'vitest';
import { climatPour, generateur } from '../../src/carte';
import type { EtatJeu } from '../../src/jeu/contrat';
import { batiTout } from '../../src/jeu/banc/ferme';
import { domaine, familles, jusqua, quandIlsAttendent } from '../../src/jeu/banc/domaine';
import * as M from '../../src/modele';
import { contient, versMonde } from '../../src/modele/geometrie';
import * as S from '../../src/simulation';
import { FAMILLES_PAR_NIVEAU } from '../../src/simulation/donnees/familles';
import { chezEux, signature } from '../../src/simulation/familles-plans';
import { batiDe } from '../../src/simulation/grille';
import { couchages } from '../../src/simulation/embauche';
import { ok, refus } from './joueur';

/** Les familles, lots A0 à A2 : elles se présentent, on les installe, elles bâtissent et vivent leur journée. */
beforeAll(() => { M.brancherCarte(generateur, climatPour); S.lecturesSeveres(true); });
const D = () => domaine();
const attendent = (() => { let e: EtatJeu | null = null; return () => (e ??= quandIlsAttendent(D().e)); })();
const premiere = (e: EtatJeu): S.Famille => familles(e)[0]!;
const parcelleDe = (e: EtatJeu, dx = 3, dy = 3) => { const { pre } = D(); return { x: pre.x + dx, y: pre.y + dy, l: 12, h: Math.ceil(premiere(e).surface / 12) }; };
const installee = (() => { let e: EtatJeu | null = null; return () => (e ??= jusqua(ok(S.installerFamille(attendent(), 'famille-1', 'loue', parcelleDe(attendent()))).etat, (x) => premiere(x).etape === 'installee')); })();
const sansFamilles = (e: EtatJeu): unknown => { const { familles: _f, ...s } = e.simulation!; return { ...e, simulation: s }; };
const relu = (e: EtatJeu): EtatJeu => { const r = M.deserialiser(M.serialiser(e)); if (!r.ok) throw new Error(r.raison); expect(r.reparations).toEqual([]); return r.etat; };

describe('A0, le socle', () => {
  it('s’allume dans un pays sans rien y changer, et une seule fois', () => {
    const { e } = D();
    expect(e.simulation!.familles).toEqual({ familles: [], venues: 0 });
    expect(ok(S.activerFamilles(e)).etat).toBe(e);
    expect(S.avecFamilles(e)).toBe(e);
    expect(S.lireFamilles({ ...e, simulation: { ...e.simulation!, familles: undefined as never } })).toBeNull();
  });
  it('des familles viennent, attendent et repartent : tout le reste du pays est, à l’octet près, celui où personne n’est venu', () => {
    const { familles: _f, ...sim } = D().e.simulation!;
    let [avec, sans]: EtatJeu[] = [D().e, { ...D().e, simulation: sim }];
    for (let j = 0; j < 14; j++) {
      [avec, sans] = [S.avancer(avec!, 24), S.avancer(sans!, 24)];
      expect(JSON.stringify(sansFamilles(avec)), `jour ${j + 1}`).toBe(JSON.stringify(sans));
    }
    expect(avec!.simulation!.familles!.venues).toBe(1);
  }, 120_000);
  it('se relit tel quel, et une famille abîmée ne casse rien', () => {
    const e = installee();
    expect(relu(e).simulation!.familles).toEqual(JSON.parse(JSON.stringify(e.simulation!.familles)));
    const b = JSON.parse(M.serialiser(e)) as { simulation: { familles: { familles: Record<string, unknown>[] } } };
    const [f] = b.simulation.familles.familles;
    b.simulation.familles.familles = [{ id: 'famille-9' }, 3 as never, { ...f, maison: { id: 'x' } }, { ...f, id: 'famille-2', numero: 2, membres: [{}] }];
    const r = M.deserialiser(JSON.stringify(b));
    if (!r.ok) throw new Error(r.raison);
    // Sa maison est illisible : elle se présente de nouveau, au lieu de disparaître.
    expect(familles(r.etat).map((x) => [x.id, x.etape])).toEqual([['famille-1', 'attend']]);
    expect(() => S.avancer(r.etat, 48)).not.toThrow();
  });
  it('une maison laissée a déjà sa place dans la sauvegarde (lot A3)', () => {
    const e = installee();
    const f = premiere(e);
    const laissee: S.MaisonLaissee = { id: 'laissee-1', de: f.nom, terre: f.terre!, maison: f.maison!, meubles: f.meubles!, exterieurs: f.exterieurs!, traces: f.traces!, depuis: 12 };
    const avec = { ...e, simulation: { ...e.simulation!, familles: { ...e.simulation!.familles!, laissees: [laissee] } } };
    expect(relu(avec).simulation!.familles!.laissees).toEqual(JSON.parse(JSON.stringify([laissee])));
  });
});

describe('A1, une famille se présente', () => {
  it('le nombre permis suit le niveau : aucune avant le troisième, une seule jusqu’au sixième', () => {
    expect([1, 2, 3, 5, 6, 7, 11, 14, 15, 30].map(S.famillesPermises)).toEqual([0, 0, 1, 1, 2, 3, 8, 8, 12, 35]);
    expect(FAMILLES_PAR_NIVEAU.map(([n]) => n)).toEqual([...FAMILLES_PAR_NIVEAU.map(([n]) => n)].sort((a, b) => a - b));
  });
  it('vient entre trois et huit jours après, le matin, une seule à la fois ; toujours la même', () => {
    const e = attendent();
    const f = premiere(e);
    const jours = (f.trajet!.depuis - e.simulation!.familles!.annonce!) / 1440;
    expect(jours).toBeGreaterThanOrEqual(3);
    expect(jours).toBeLessThan(9);
    expect(familles(e)).toHaveLength(1);
    expect(premiere(quandIlsAttendent(D().e))).toEqual(f);
    expect(f.membres.length).toBeGreaterThanOrEqual(2);
    expect(f.membres.length).toBeLessThanOrEqual(6);
    expect(S.alertes(e).find((a) => a.id === 'famille:famille-1')).toMatchObject({ familleId: 'famille-1', phrase: expect.stringMatching(/cherchent une terre/) });
    const v = S.lireFamilles(e)!.demande!;
    expect(v).toMatchObject({ etape: 'attend', reste: 3 });
    expect(v.loyer).toBeGreaterThan(60);
  });
  it('n’est pas dans la liste des gens, et ne se commande pas', () => {
    const e = attendent();
    const { id } = premiere(e).membres[0]!;
    expect(e.simulation!.personnes.some((p) => p.id === id)).toBe(false);
    expect(S.gens(e).filter((g) => g.famille)).toHaveLength(premiere(e).membres.length);
    expect(S.ordonner(e, id, { genre: 'manger' }).ok).toBe(false);
  });
  it('refusée, elle s’en va par où elle est venue ; sans réponse, au bout de trois jours ; rien d’autre ne bouge dans le pays', () => {
    const e = attendent();
    const r = ok(S.refuserFamille(e, 'famille-1'));
    expect(r.avis).toMatch(/sans rancune/);
    expect(premiere(r.etat).etape).toBe('repart');
    const partie = jusqua(r.etat, (x) => !familles(x).length, 48);
    const seule = jusqua(e, (x) => premiere(x).etape === 'repart', 24 * 4);
    expect((seule.simulation!.pas - premiere(e).depuis) / 1440).toBeCloseTo(3, 0);
    // Le même temps, avec et sans refus : tout le reste est identique.
    let [a, b] = [r.etat, e];
    while (a.simulation!.pas < partie.simulation!.pas) [a, b] = [S.avancer(a, 1), S.avancer(b, 1)];
    expect(sansFamilles(a)).toEqual(sansFamilles(b));
    expect(refus(S.refuserFamille(partie, 'famille-1'))).toMatch(/plus là/);
  });
  it('un tracé refusé dit pourquoi : trop petit, trop étroit, trop grand, pas à toi, sur une maison, sur un arbre, sur l’eau, sur un champ', () => {
    const e = attendent();
    const { o, pre } = D();
    const tri = (q: EtatJeu, x: number, y: number, l: number, h: number): string | undefined => S.trierParcelle(q, 'famille-1', { x, y, l, h })!.raison;
    const { x, y } = pre;
    expect(tri(e, x + 3, y + 3, 12, 13)).toBeUndefined();
    expect(tri(e, x + 3, y + 3, 5, 5)).toMatch(/trop petit/);
    expect(tri(e, x + 4, y + 15, 24, 5)).toMatch(/trop étroit/);
    expect(tri(e, x + 3, y + 1, 30, 20)).toMatch(/trop grand/);
    expect(tri(e, x - 14, y + 3, 12, 13)).toMatch(/pas à toi/);
    expect(tri(e, o.x + 1, o.y + 1, 12, 13)).toMatch(/maison ou d’un mur/);
    const champ = ok(S.creerChamp(e, Array.from({ length: 48 }, (_, i) => ({ x: x + 5 + (i % 8), y: y + 5 + Math.floor(i / 8) })), 'legumes')).etat;
    expect(tri(champ, x + 3, y + 3, 12, 13)).toMatch(/champ/);
    // Un arbre, puis de l'eau : là où il y en a, sur une terre que l'on vient d'acheter.
    const c = M.carteDe(e)!;
    const acheter = (cx: number, cy: number): EtatJeu => ({ ...e, carte: { ...e.carte!, possede: { ...e.carte!.possede, lignes: e.carte!.possede.lignes.map((l, i) => (i >= cy - 9 && i <= cy + 9 ? [0, c.cote] : l)) } } });
    const arbre = M.blocsVisibles(e, { x0: o.x - 60, y0: o.y - 60, x1: o.x + 60, y1: o.y + 60 }).flatMap(({ bx, by }) => M.sauvagesDuBloc(e, bx, by)).filter((s) => s.sorte === 'arbre' && s.x > 14 && s.y > 14 && s.x < c.cote - 14 && s.y < c.cote - 14)
      .find((s) => /arbre/.test(S.trierParcelle(acheter(s.x, s.y), 'famille-1', { x: Math.floor(s.x) - 6, y: Math.floor(s.y) - 6, l: 12, h: 13 })!.raison ?? ''));
    expect(arbre).toBeDefined();
    let eau: string | undefined;
    for (let k = 0; k < c.cote * c.cote && !eau; k += 97) if (c.eaux[k]) { const [ex, ey] = [k % c.cote, Math.floor(k / c.cote)]; if (ex > 10 && ey > 10 && ex < c.cote - 10 && ey < c.cote - 10) { const q = tri(acheter(ex, ey), ex - 6, ey - 6, 12, 13); if (/eau ici/.test(q ?? '')) eau = q; } }
    expect(eau).toBe('Il y a de l’eau ici : ils ne peuvent pas y bâtir.');
    // Refusé pour de bon, et rien n'a changé.
    expect(refus(S.installerFamille(e, 'famille-1', 'loue', { x: x + 3, y: y + 3, l: 5, h: 5 }))).toMatch(/trop petit/);
  });
  it('louée : la terre reste à toi ; vendue : ils paient une fois, et ton avoir ne saute pas', () => {
    const e = attendent();
    const loue = ok(S.installerFamille(e, 'famille-1', 'loue', parcelleDe(e))).etat;
    expect(loue.simulation!.pieces).toBe(e.simulation!.pieces);
    expect(loue.carte!.possede).toBe(e.carte!.possede);
    expect(premiere(loue)).toMatchObject({ etape: 'emmenage', terre: { facon: 'loue' } });
    const t = S.trierParcelle(e, 'famille-1', parcelleDe(e))!;
    expect(t.prix / t.surface).toBeGreaterThan(3);
    expect(t.prix / t.surface).toBeLessThan(5);
    if (premiere(e).bourse < t.prix) expect(refus(S.installerFamille(e, 'famille-1', 'vendue', parcelleDe(e)))).toMatch(/Ils n’ont que/);
    const riches = { ...e, simulation: { ...e.simulation!, familles: { ...e.simulation!.familles!, familles: familles(e).map((f) => ({ ...f, bourse: 1000 })) } } };
    const vendu = ok(S.installerFamille(riches, 'famille-1', 'vendue', parcelleDe(e))).etat;
    expect(vendu.simulation!.pieces - e.simulation!.pieces).toBe(t.prix);
    expect(premiere(vendu).bourse).toBe(1000 - t.prix);
    const [avant, apres] = [S.avoirDe(riches), S.avoirDe(vendu)];
    expect(apres.familles.terres).toBeLessThan(avant.familles.terres);
    expect(Math.abs(apres.total - avant.total)).toBeLessThan(avant.total * 0.03);
  });
  it('logée chez toi : elle y vit dès son arrivée, et ses lits ne sont plus pour tes ouvriers', () => {
    const e = attendent();
    const { vide, maison } = D();
    expect(refus(S.logerFamille(e, 'famille-1', maison))).toMatch(/tu dors/);
    expect(S.maisonsVides(e).map((m) => m.maisonId)).toEqual([vide]);
    const r = ok(S.logerFamille(e, 'famille-1', vide)).etat;
    expect(couchages(r)).toBe(couchages(e) - 2);
    expect(S.avoirDe(r).total).toBeCloseTo(S.avoirDe(e).total, 6);
    const la = jusqua(r, (x) => premiere(x).etape === 'installee', 24);
    const nuit = jusqua(la, (x) => x.horloge.heure > 22.4 && x.horloge.heure < 23.8, 48);
    const siens = S.gens(nuit).filter((g) => g.famille);
    expect(siens.every((g) => g.pose === 'dort' && g.maisonId === vide)).toBe(true);
    expect(siens.filter((g) => g.meubleId).length).toBe(2);
    // On ne la démolit pas sous eux.
    const demolie = M.supprimerMaison(nuit, vide);
    expect(demolie.ok && S.empieteChezEux(nuit, demolie.etat)).toMatch(/vivent dans cette maison/);
    // Elle disparaît malgré tout : ils reprennent la route, sans planter.
    if (demolie.ok) expect(premiere(S.avancer(demolie.etat, 2)).etape).toBe('repart');
  });
  it('une annonce au babillard fait venir le métier choisi, frais de route payés', () => {
    const e = attendent();
    expect(refus(S.appelerFamille(e, 'forgeron'))).toMatch(/babillard/);
    const { o } = D();
    let q = batiTout(ok(M.poserExterieur(D().e, { type: 'babillard', point: { x: o.x + 20, y: o.y + 3 } })).etat);
    q = S.avancer(q, 2);
    const r = ok(S.appelerFamille(q, 'boulanger'));
    expect(q.simulation!.pieces - r.etat.simulation!.pieces).toBe(140);
    expect(refus(S.appelerFamille(r.etat, 'potier'))).toMatch(/déjà clouée/);
    const la = quandIlsAttendent(relu(r.etat));
    expect(premiere(la)).toMatchObject({ metier: 'boulanger', surface: 120 });
    expect(premiere(la).bourse).toBeGreaterThanOrEqual(300);
    expect((premiere(la).trajet!.depuis - q.simulation!.pas) / 1440).toBeLessThan(9.5);
  });
});

describe('A2, elle s’installe', () => {
  it('bâtit elle-même en dix étapes, est couverte entre le huitième et le douzième jour, sans une bûche à toi', () => {
    let e = ok(S.installerFamille(attendent(), 'famille-1', 'loue', parcelleDe(attendent()))).etat;
    const vues = new Set<number>();
    let couverte = 0;
    e = jusqua(e, (x) => premiere(x).etape === 'bati', 24);
    const debut = premiere(e).depuis;
    for (let h = 0; h < 24 * 20 && premiere(e).etape !== 'installee'; h++) {
      e = S.avancer(e, 1);
      const f = premiere(e);
      const c = S.lireFamilles(e)!.familles[0]!.chantier;
      if (c) vues.add(c.numero);
      if (!couverte && f.chantier!.fait >= f.chantier!.couverte) couverte = (e.simulation!.pas - debut) / 1440;
    }
    expect([...vues]).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9, 10]);
    expect(couverte).toBeGreaterThan(7.5);
    expect(couverte).toBeLessThan(12.5);
    expect(premiere(e).etape).toBe('installee');
    // Ses matériaux viennent de sa charrette : aucun chantier, aucun tas, aucun compte du joueur n'en parle.
    expect(JSON.stringify(e.simulation!.chantiers) + JSON.stringify(e.simulation!.batis) + JSON.stringify(e.simulation!.faits)).not.toMatch(/famille-/);
    expect(JSON.stringify([e.maisons, e.meubles, e.exterieurs, e.traces])).not.toMatch(/famille-/);
  });
  it('tout tient dans la parcelle, quelle que soit sa forme et la rue ; deux voisins n’ont jamais la même maison', () => {
    const { nom, membres, metier } = premiere(attendent());
    const autres: NonNullable<S.Famille['maison']>[] = [];
    for (let i = 0; i < 80; i++) {
      const p = { x: 100 + i, y: 50, l: 7 + (i % 13), h: 7 + ((i * 5) % 11) };
      const f = { id: `famille-${i + 1}`, numero: i + 1, nom, metier, bourse: (i * 37) % 300, membres: Array.from({ length: 2 + (i % 5) }, (_, k) => ({ ...membres[k % membres.length]!, id: `famille-${i + 1}/${k + 1}` })) };
      const c = chezEux(f, p, (i % 4) as 0 | 1 | 2 | 3, autres);
      const dans = (q: { x: number; y: number }, m = 0): boolean => q.x >= p.x + m - 1e-6 && q.x <= p.x + p.l - m + 1e-6 && q.y >= p.y + m - 1e-6 && q.y <= p.y + p.h - m + 1e-6;
      for (const q of c.maison.pieces.flatMap((x) => x.contour)) expect(dans(versMonde(c.maison, q), 0.5), `maison ${i}`).toBe(true);
      expect(c.maison.murs?.length).toBeGreaterThan(3);
      expect(c.maison.ouvertures).toHaveLength(3);
      for (const t of c.traces![0]!.trace) expect(dans(t)).toBe(true);
      const dedans = (q: { x: number; y: number }): boolean => c.maison.pieces.some((x) => contient(x.contour, q));
      for (const m of c.meubles!) expect(dedans(m), `${m.type} de ${i}`).toBe(true);
      for (const x of c.exterieurs!) { expect(dans(x, 0.1), `${x.type} de ${i}`).toBe(true); expect(c.maison.pieces.some((q) => contient(q.contour.map((k) => versMonde(c.maison, k)), x))).toBe(false); }
      expect(autres.map(signature)).not.toContain(signature(c.maison));
      autres.push(c.maison);
    }
  });
  it('fermer le jeu en plein chantier et revenir : la suite est exactement la même', () => {
    let a = ok(S.installerFamille(attendent(), 'famille-1', 'loue', parcelleDe(attendent()))).etat;
    a = jusqua(a, (x) => (premiere(x).chantier?.fait ?? 0) > 40 && x.horloge.heure > 14.2, 24 * 9, 0.25);
    let b = relu(a);
    expect(S.gens(b).filter((g) => g.famille).map((g) => [g.x, g.y, g.phrase])).toEqual(S.gens(a).filter((g) => g.famille).map((g) => [g.x, g.y, g.phrase]));
    for (let k = 0; k < 4; k++) [a, b] = [S.avancer(a, 24), S.avancer(b, 24)];
    expect(JSON.parse(M.serialiser(b))).toEqual(JSON.parse(M.serialiser(a)));
  });
  it('regarder ne change rien : la même semaine, vue à chaque minute ou jamais, donne le même pays', () => {
    let [a, b] = [installee(), installee()];
    for (let k = 0; k < 24 * 3; k++) {
      a = S.avancer(a, 1);
      for (let i = 0; i < 4; i++) { b = S.avancer(b, 0.25); S.gens(b); S.portesTenues(b); S.lireFamilles(b); }
    }
    expect(JSON.parse(M.serialiser(b))).toEqual(JSON.parse(M.serialiser(a)));
  });
  it('vit une semaine sans jamais sauter d’un endroit à l’autre ni traverser un mur, dort la nuit, et se repose un jour sur sept', () => {
    let e = installee();
    const f = premiere(e);
    const murs = f.maison!.pieces.map((q) => q.contour.map((p) => versMonde(f.maison!, p)));
    const dedans = (g: { x: number; y: number }): boolean => murs.some((k) => contient(k, g));
    const milieu = batiDe(f.maison!).portes[0]!.centre;
    let avant = S.gens(e).filter((g) => g.famille);
    const phrases = new Set<string>();
    let promenades = 0;
    for (let k = 0; k < 7 * 24 * 12; k++) {
      e = S.avancer(e, 1 / 12);
      const la = S.gens(e).filter((g) => g.famille);
      la.forEach((g, i) => {
        const v = avant[i]!;
        // Cinq minutes : deux mètres et demi au pas, un peu plus pour qui court en rond.
        expect(Math.hypot(g.x - v.x, g.y - v.y), `${g.nom} à ${e.horloge.heure.toFixed(2)} h : ${v.phrase}, puis ${g.phrase}`).toBeLessThan(g.phrase === 'Joue' || v.phrase === 'Joue' ? 4.2 : 2.7);
        // On ne passe de dehors à dedans que par la porte.
        if (dedans(g) !== dedans(v)) expect(Math.min(Math.hypot(g.x - milieu.x, g.y - milieu.y), Math.hypot(v.x - milieu.x, v.y - milieu.y))).toBeLessThan(2.8);
        phrases.add(g.phrase);
      });
      if (e.horloge.heure > 0.5 && e.horloge.heure < 4.5) expect(la.every((g) => g.pose === 'dort' && g.maisonId === f.maison!.id)).toBe(true);
      if (la[0]!.phrase === 'Se promène' && avant[0]!.phrase !== 'Se promène') promenades++;
      avant = la;
    }
    expect(phrases.size).toBeGreaterThan(9);
    expect(promenades).toBe(1);
  }, 120_000);
  it('chez elle, on ne bâtit rien, et ses murs arrêtent les pas', () => {
    const e = installee();
    const p = premiere(e).terre!.parcelle!;
    const la = { x: p.x + 5.5, y: p.y + 6.5 };
    const banc = M.poserExterieur(e, { type: 'banc_jardin', point: la });
    expect(banc.ok && S.empieteChezEux(e, banc.etat)).toMatch(/C’est la terre des .* tu ne peux pas y bâtir/);
    const ailleurs = M.poserExterieur(e, { type: 'banc_jardin', point: { x: p.x + p.l + 4.5, y: p.y + 4.5 } });
    expect(ailleurs.ok && S.empieteChezEux(e, ailleurs.etat)).toBeNull();
    const cases = Array.from({ length: 16 }, (_, i) => ({ x: p.x + 2 + (i % 4), y: p.y + 2 + Math.floor(i / 4) }));
    expect(refus(S.creerChamp(e, cases, 'legumes'))).toMatch(/terre d’une famille/);
    const rendu = M.rendreTerrain(e, [{ x: p.x + 2, y: p.y + 2 }]);
    if (rendu.ok) expect(S.empieteChezEux(e, rendu.etat)).toMatch(/tu ne peux pas la rendre/);
    // Pour le dessin, leur maison est là ; pour les règles, non.
    expect(S.avecFamilles(e).maisons).toHaveLength(e.maisons.length + 1);
    expect(S.avecFamilles(e)).toBe(S.avecFamilles(e));
    expect(S.gens(S.avecFamilles(e))).toBe(S.gens(e));
  });
  it('change de nom si on le veut, pancarte comprise', () => {
    const e = ok(S.nommerFamille(installee(), 'famille-1', '  les  Durand ')).etat;
    expect(premiere(e).nom).toBe('Durand');
    expect(premiere(e).exterieurs![0]!.texte).toBe('Les Durand');
    expect(refus(S.nommerFamille(e, 'famille-1', '   '))).toBe('Il faut un nom.');
  });
});
