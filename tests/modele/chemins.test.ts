import { describe, expect, it } from 'vitest';
import { SOLS } from '../../src/donnees/materiaux';
import type { EtatJeu, PontPose, TracePose } from '../../src/jeu/contrat';
import * as M from '../../src/modele';
import { distance } from '../../src/modele/geometrie';
import { nombreCases } from '../../src/modele/masque';
import { traversees, vieuxPontPres } from '../../src/modele/tabliers';
import { type Alea, creerAlea } from '../../src/rendu/alea';
import { SOLS as SOLS_CARTE } from '../../src/carte/contrat';
import { RIVIERE, climat, generateur } from './fausse-carte';
import { geler, ok, p, refus, tracerPiece, verifierInvariants } from './outils';

// La carte factice, mais sa rivière s'arrête à 42 m : on peut avoir les deux rives d'un seul tenant.
M.brancherCarte({
  ...generateur,
  genererCarte(graine, taille) {
    const c = generateur.genererCarte(graine, taille);
    for (let y = c.depart.y + 42; y < c.cote; y++) for (let x = 0; x < RIVIERE.l; x++) [c.sols[y * c.cote + c.depart.x + RIVIERE.x + x], c.eaux[y * c.cote + c.depart.x + RIVIERE.x + x]] = [SOLS_CARTE.indexOf('plaine'), 0];
    // Et un vieux pont l'enjambe, un peu de travers.
    return { ...c, lieux: [...c.lieux, { id: 'l:9', type: 'vieux_pont', modele: 0, x: c.depart.x + 48, y: c.depart.y + 36, angle: 0.2, rayon: 7 }] };
  },
}, climat);

const vide = (): EtatJeu => geler(M.etatInitial());
const base = geler(M.nouvellePartieCarte({ taille: 'petite', graine: 3 }));
const { depart } = M.carteDe(base)!;
const d = (x: number, y: number) => p(depart.x + x, depart.y + y);
const carreaux = (x0: number, y0: number, x1: number, y1: number): M.Case[] => Array.from({ length: (x1 - x0) * (y1 - y0) }, (_, i) => ({ x: depart.x + x0 + (i % (x1 - x0)), y: depart.y + y0 + Math.floor(i / (x1 - x0)) }));
/** Du terrain sur les deux rives, de 44 à 52, rejoint par le bas où la rivière s'arrête. */
const rives = geler([carreaux(40, 0, 44, 40), carreaux(30, 40, 70, 48), carreaux(52, 0, 70, 40)].reduce((e, c) => ok(M.agrandirTerrain(e, c)).etat, base as EtatJeu));
const juste = (e: EtatJeu, contexte = ''): void => expect(M.deserialiser(M.serialiser(e)), contexte).toEqual({ ok: true, etat: e, reparations: [] });
const trait = (e: EtatJeu, sol: string, largeur: number, ...points: ReturnType<typeof p>[]): M.ResultatDetaille => M.peindreSol(e, M.casesPinceauSol(e, points, largeur), sol, { trait: points, largeur });
const enChaine = (e: EtatJeu, outil: M.OutilChaine, ...points: ReturnType<typeof p>[]) =>
  points.slice(1).reduce((r, q) => { const s = M.avancerChaine(r.etat, r.chaine, q); if (!s.ok) throw new Error(s.raison); return s; }, M.avancerChaine(e, M.nouvelleChaine(outil), points[0]!) as Extract<M.ResultatChaine, { ok: true }>);
const chemin = (e: EtatJeu, a: ReturnType<typeof p>, b: ReturnType<typeof p>, sol = 'gravier', largeur = 2) => {
  const un = M.avancerChaine(e, M.nouvelleChaine({ genre: 'sol', sol, largeur }), a);
  if (!un.ok) throw new Error(un.raison);
  return M.avancerChaine(un.etat, un.chaine, b);
};
const cloture = (e: EtatJeu, type: string, ...points: ReturnType<typeof p>[]): EtatJeu => {
  const n = e.compteur ?? M.tousLesIds(e).length;
  const t: TracePose = { id: `trace-${n + 1}`, type, modele: 0, graine: 1, trace: points, ferme: false };
  return geler({ ...e, traces: [...e.traces, t], compteur: n + 1 });
};
const portails = (e: EtatJeu) => e.traces.flatMap((t) => t.portails ?? []);

describe('le chemin de point en point', () => {
  it('peint droit, un état par trait, et recule', () => {
    const e = vide();
    const un = M.avancerChaine(e, M.nouvelleChaine({ genre: 'sol', sol: 'gravier', largeur: 3 }), p(3, 5));
    expect(un).toMatchObject({ ok: true, etat: e, finie: false });
    if (!un.ok) return;
    const deux = M.avancerChaine(un.etat, un.chaine, p(12, 5));
    if (!deux.ok) throw new Error(deux.raison);
    expect([M.solPeintEn(deux.etat, p(8, 6.2)), M.solPeintEn(deux.etat, p(8, 6.8))]).toEqual(['gravier', null]);
    expect(deux.chaine.points).toHaveLength(2);
    expect(M.reculerChaine(deux.chaine)!.points).toHaveLength(1);
    expect(M.avancerChaine(deux.etat, deux.chaine, p(12.1, 5)).ok).toBe(false);
    juste(deux.etat);
  });
  it('se referme sur son premier point', () => {
    const r = enChaine(vide(), { genre: 'sol', sol: 'paves', largeur: 1 }, p(3, 3), p(9, 3), p(9, 9), p(3, 3));
    expect(r.finie).toBe(true);
  });
  it('passe derrière une maison sans peindre dedans, et y entre si on s’y arrête', () => {
    const e = geler(ok(tracerPiece(vide(), p(6, 3), p(12, 9), { sol: 'bois' })).etat);
    const dehors = chemin(e, p(2, 6), p(18, 6));
    if (!dehors.ok) throw new Error(dehors.raison);
    expect(['3', '9', '16'].map((x) => M.solPeintEn(dehors.etat, p(Number(x), 6)))).toEqual(['gravier', null, 'gravier']);
    const dedans = chemin(e, p(2, 6), p(9, 6));
    if (!dedans.ok) throw new Error(dedans.raison);
    expect([M.solPeintEn(dedans.etat, p(3, 6)), M.solPeintEn(dedans.etat, p(8, 6)), M.solPeintEn(dedans.etat, p(11, 6))]).toEqual(['gravier', 'gravier', null]);
    juste(dedans.etat);
  });
  it('traverse un lieu à découvrir', () => {
    const grand = ok(M.agrandirTerrain(base, carreaux(5, 38, 35, 70))).etat;
    const r = ok(trait(grand, 'terre_battue', 2, d(20, 48), d(20, 62)));
    expect(M.solPeintEn(r.etat, d(20, 55))).toBe('terre_battue');
  });
});

describe('les ponts', () => {
  const pont = geler(ok(trait(rives, 'paves', 3, d(38, 20), d(58, 20))).etat);
  it('naît d’une rive à l’autre, sans rien peindre sur l’eau', () => {
    const r = ok(trait(rives, 'paves', 3, d(38, 20), d(58, 20)));
    expect(r.avis).toBe('Un pont est bâti ici.');
    const [q] = r.etat.ponts as [PontPose];
    expect(q).toMatchObject({ largeur: 3, sol: 'paves' });
    expect(distance(q.a, q.b)).toBeGreaterThanOrEqual(RIVIERE.l);
    expect(distance(q.a, q.b)).toBeLessThan(RIVIERE.l + 0.6);
    expect([M.solPeintEn(r.etat, d(48, 20)), M.coutMarche(r.etat, d(48, 20)), M.coutMarche(r.etat, d(48, 25))]).toEqual(['paves', 0.6, null]);
    juste(r.etat);
  });
  it('un doigt qui tremble, ou la chaîne, le bâtissent aussi', () => {
    expect(ok(trait(rives, 'gravier', 0.5, d(40, 20), d(46, 20.6), d(49, 19.4), d(56, 20.2))).etat.ponts).toMatchObject([{ largeur: 1, sol: 'gravier' }]);
    const r = chemin(rives, d(40, 22), d(57, 22), 'bois', 2);
    expect(r.ok && r.etat.ponts).toMatchObject([{ largeur: 2, sol: 'bois' }]);
  });
  it('sans le chemin du doigt, pas de pont', () => {
    expect(ok(M.peindreSol(rives, M.casesPinceauSol(rives, [d(38, 20), d(58, 20)], 3), 'paves')).etat.ponts).toBeUndefined();
  });
  it('explique pourquoi il n’y en a pas, et peint jusqu’à la rive', () => {
    const r = ok(trait(rives, 'paves', 2, d(38, 20), d(48, 20)));
    expect([r.avis, r.etat.ponts, M.solPeintEn(r.etat, d(40, 20))]).toEqual([M.RAISONS_PONT.rive, undefined, 'paves']);
    const long = ok(trait(rives, 'paves', 2, d(43, 6), d(46, 7), d(49, 38), d(54, 38)));
    expect([long.avis, long.etat.ponts]).toEqual([M.RAISONS_PONT.long, undefined]);
  });
  it('revenir sur la même rive ne bâtit rien', () => {
    expect(ok(trait(rives, 'paves', 1, d(42, 10), d(46, 12), d(46, 18), d(42, 20))).etat.ponts).toBeUndefined();
  });
  it('couper un coin de la rive n’en fait pas un', () => {
    // La rivière s'arrête à 42 m : on passe en biais par son coin.
    expect(ok(trait(rives, 'paves', 1, d(43, 41.2), d(45.5, 43.7))).etat.ponts).toBeUndefined();
  });
  it('change de sol quand on le repeint, et garde sa place', () => {
    const r = ok(trait(pont, 'bois', 2, d(38, 20.3), d(58, 20.3))).etat;
    expect(r.ponts).toEqual([{ ...pont.ponts![0], sol: 'bois', largeur: 2 }]);
    expect(ok(trait(r, 'bois', 2, d(38, 20.3), d(58, 20.3))).etat).toBe(r);
    expect(ok(trait(pont, 'paves', 3, d(38, 30), d(58, 30))).etat.ponts).toHaveLength(2);
  });
  it('part à la gomme, sans sol au bout, ou avec sa rive', () => {
    expect(ok(M.gommerSol(pont, M.casesPinceauSol(pont, [d(48, 20)], 1))).etat.ponts).toBeUndefined();
    const sansTete = ok(M.gommerSol(pont, M.casesPinceauSol(pont, [d(53, 17), d(53, 23)], 4))).etat;
    expect([sansTete.ponts, M.solPeintEn(sansTete, d(40, 20))]).toEqual([undefined, 'paves']);
    const rendu = ok(M.rendreTerrain(pont, carreaux(52, 0, 70, 40))).etat;
    expect(rendu.ponts).toBeUndefined();
    juste(rendu);
  });
  it('au vieux pont, le chemin le rejoint : rien à bâtir, et l’on y marche', () => {
    const r = ok(trait(rives, 'gravier', 2, d(38, 33.5), d(58, 33.5)));
    expect([r.avis, r.etat.ponts]).toEqual(['Ton chemin passe par le vieux pont.', undefined]);
    const [v] = M.pontsPraticables(r.etat);
    expect([M.solPeintEn(r.etat, v!.a), M.solPeintEn(r.etat, v!.b), M.coutMarche(r.etat, d(48, 36))]).toEqual(['gravier', 'gravier', 0.6]);
    juste(r.etat);
  });
  it('se paie au prix du sol sur sa surface', () => {
    const cases = M.casesPinceauSol(rives, [d(38, 20), d(58, 20)], 3);
    const devis = M.devisSol(rives, cases, 'paves', { trait: [d(38, 20), d(58, 20)], largeur: 3 });
    const [q] = devis.ponts!;
    expect(devis.surface).toBeCloseTo(devis.acceptees.length / 4 + distance(q!.a, q!.b) * 3, 6);
    expect(devis.cout.total).toBeCloseTo(M.devisDallages(pont).total.total, 4);
  });
  it('s’annule et se refait avec le sol', () => {
    let h = M.pousser(M.creerHistorique(rives), pont);
    h = M.annuler(h);
    expect(h.present.ponts).toBeUndefined();
    expect(M.refaire(h).present.ponts).toEqual(pont.ponts);
  });
  it('un pont abîmé dans une sauvegarde est retiré', () => {
    const b = JSON.parse(M.serialiser(pont)) as { ponts: Record<string, unknown>[] };
    for (const mal of [{ sol: 'nuage' }, { a: null }, { largeur: 'x' }, { b: d(400, 20) }]) {
      const r = M.deserialiser(JSON.stringify({ ...b, ponts: [{ ...b.ponts[0], ...mal }] }));
      expect(r).toMatchObject({ ok: true, reparations: ['Un pont abîmé a été retiré.'] });
      if (r.ok) juste(r.etat);
    }
  });
});

describe('marcher', () => {
  it('chaque sol a son coût, moins que l’herbe', () => {
    for (const s of Object.values(SOLS)) expect(s.marche >= 0.6 && s.marche <= 0.8, s.id).toBe(true);
    expect(M.coutMarche(vide(), p(3, 3))).toBeNull();
  });
  it('une pièce n’en donne pas', () => {
    const e = ok(tracerPiece(vide(), p(6, 3), p(12, 9), { sol: 'bois' })).etat;
    expect(M.coutMarche(e, p(9, 6))).toBeNull();
  });
});

describe('les portails', () => {
  const pre = cloture(vide(), 'cloture_piquets', p(4, 10), p(16, 10));
  const pose = M.poserPortail(pre, { traceId: pre.traces[0]!.id, ou: p(10, 10.3) });
  const avec = geler(ok(pose).etat);
  const id = pose.portailId!;

  it.each(['cloture_piquets', 'haie', 'muret_pierre'])('%s : se pose tout seul quand un chemin de point en point la traverse', (type) => {
    const e = cloture(vide(), type, p(4, 10), p(16, 10));
    const r = chemin(e, p(9, 4), p(9, 16));
    if (!r.ok) throw new Error(r.raison);
    expect(r.avis).toBe('Un portail est posé dans la clôture.');
    expect(portails(r.etat)).toMatchObject([{ largeur: 2, modele: 0 }]);
    expect(portails(r.etat)[0]!.ou).toBeCloseTo(5);
    // Un second passage au même endroit n'en ajoute pas.
    const encore = chemin(r.etat, p(9, 4), p(9, 16), 'paves');
    expect(encore.ok && portails(encore.etat)).toHaveLength(1);
    juste(r.etat);
    expect(portails(ok(trait(e, 'gravier', 2, p(9, 4), p(9, 16))).etat)[0]!.largeur).toBeCloseTo(1.9);
  });
  it('est ouvert au départ, puis se ferme, se barre et se rouvre comme une porte', () => {
    const lu = (e: EtatJeu) => { const b = M.battantDe(e, id)!; return [b.ouverte, b.barree]; };
    expect([lu(avec), M.battantDe(avec, id)!.genre, avec.portes]).toEqual([[true, false], 'portail', undefined]);
    const ferme = ok(M.basculerBattant(avec, id)).etat;
    expect(lu(ferme)).toEqual([false, false]);
    const barre = ok(M.barrerPorte(ferme, id)).etat;
    expect(lu(barre)).toEqual([false, true]);
    juste(barre);
    expect(refus(M.ouvrirBattant(barre, id)).raison).toBe('Ce portail est barré : débarre-le d’abord.');
    expect([M.peutPasser(barre, id, { id: 'passant' }), M.peutPasser(barre, id, { id: M.PROPRIETAIRE_JOUEUR }), M.peutPasser(ferme, id, { id: 'passant' })]).toEqual([false, true, true]);
    const rouvert = ok(M.ouvrirBattant(ok(M.debarrerPorte(barre, id)).etat, id)).etat;
    expect([lu(rouvert), rouvert.portes]).toEqual([[true, false], {}]);
    expect(M.ouvrirPour(ferme, id, { id: 'x' })).toBe(ferme);
    expect(M.refermerApres(avec, id)).toBe(avec);
  });
  it('suit son habitude', () => {
    const nuit = ok(M.reglerHabitudePortail(ok(M.fermerBattant(avec, id)).etat, id, 'nuit')).etat;
    expect([12, 23].map((heure) => M.battantDe(nuit, id, { heure })!.barree)).toEqual([false, true]);
    expect(M.etatsPortails(nuit, 23)).toEqual({ [id]: { ouverture: 0, barree: true } });
    juste(nuit);
    expect(refus(M.reglerHabitudePortail(avec, id, 'x' as never)).raison).toMatch(/\.$/);
  });
  it('glisse, change, se copie avec sa clôture et part avec elle', () => {
    const loin = ok(M.glisserPortail(avec, id, p(40, 10))).etat;
    expect(portails(loin)[0]!.ou).toBeLessThan(12);
    expect(portails(ok(M.changerPortail(avec, id, { largeur: 3, modele: 1 })).etat)).toMatchObject([{ largeur: 3, modele: 1 }]);
    const deux = ok(M.dupliquerTrace(avec, avec.traces[0]!.id)).etat;
    expect(new Set(portails(deux).map((q) => q.id)).size).toBe(2);
    juste(deux);
    expect(portails(ok(M.deplacerTrace(avec, avec.traces[0]!.id, p(1, 1))).etat)).toEqual(portails(avec));
    const barre = ok(M.barrerPorte(avec, id)).etat;
    expect(ok(M.supprimerTrace(barre, avec.traces[0]!.id)).etat.portes).toEqual({});
    expect(ok(M.supprimerPortail(barre, id)).etat).toMatchObject({ traces: [{ id: avec.traces[0]!.id }], portes: {} });
    expect(M.portailSous(avec, p(10, 10.1), 0.3)).toEqual({ portailId: id, traceId: avec.traces[0]!.id });
  });
  it('coupe la clôture en morceaux à dessiner', () => {
    const m = M.morceauxCloture(avec.traces[0]!);
    expect(m).toHaveLength(2);
    expect([m[0]![1]!.x, m[1]![0]!.x].map((x) => Math.round(x * 10) / 10)).toEqual([9.2, 10.8]);
    expect(M.morceauxCloture(pre.traces[0]!)).toEqual([pre.traces[0]!.trace]);
  });
  it('refuse un mauvais endroit', () => {
    expect(refus(M.poserPortail(pre, { traceId: 'x', ou: 1 })).raison).toBe(M.RAISONS_PORTAIL.cloture);
    const court = cloture(vide(), 'haie', p(4, 10), p(4.6, 10));
    expect(refus(M.poserPortail(court, { traceId: court.traces[0]!.id, ou: 0.3 })).raison).toBe(M.RAISONS_PORTAIL.place);
  });
  describe('une clôture posée après le chemin', () => {
    const peint = (largeur: number, a = p(10, 2), b = p(10, 18)): EtatJeu => geler(chemin2(vide(), a, b, largeur));
    const chemin2 = (e: EtatJeu, a: ReturnType<typeof p>, b: ReturnType<typeof p>, l: number) => { const r = chemin(e, a, b, 'terre_battue', l); if (!r.ok) throw new Error(r.raison); return r.etat; };
    const poser = (e: EtatJeu, type: string, ...points: ReturnType<typeof p>[]) => ok(M.creerTraceObjet(e, { type, points }));
    it.each(['cloture_piquets', 'haie', 'muret_pierre'])('%s : reçoit un portail, en un seul pas', (type) => {
      for (const l of M.PINCEAUX_SOL) {
        const e = peint(l);
        const r = poser(e, type, p(3, 9), p(17, 9.4));
        expect([r.avis, portails(r.etat).length], `${l}`).toEqual(['Un portail est posé dans la clôture.', 1]);
        const { a, b } = M.portailsPlaces(r.etat.traces[0]!)[0]!;
        expect(Math.abs((a.x + b.x) / 2 - 10)).toBeLessThan(0.4);
        expect(Math.abs(distance(a, b) - Math.max(0.8, l))).toBeLessThan(0.7);
        const h = M.pousser(M.creerHistorique(e), r.etat);
        expect(h.passe).toHaveLength(1);
        expect(M.annuler(h).present.traces).toEqual([]);
        juste(r.etat);
      }
    });
    it('de biais, en chaîne, et sans remettre celui qu’on a ôté', () => {
      expect(portails(poser(peint(2, p(4, 3), p(16, 16)), 'haie', p(3, 9), p(17, 9)).etat)).toHaveLength(1);
      const e = peint(2);
      const un = enChaine(e, { genre: 'trace', type: 'haie' }, p(4, 6), p(15, 6));
      expect(un.avis).toBe('Un portail est posé dans la clôture.');
      const sans = ok(M.supprimerPortail(un.etat, portails(un.etat)[0]!.id)).etat;
      const deux = M.avancerChaine(sans, un.chaine, p(15, 12));
      if (!deux.ok) throw new Error(deux.raison);
      expect(portails(deux.etat)).toHaveLength(0);
      const trois = M.avancerChaine(deux.etat, deux.chaine, p(4, 12));
      expect(trois.ok && portails(trois.etat)).toHaveLength(1);
      if (trois.ok) juste(trois.etat);
    });
    it('rien au bord d’une cour, au milieu d’une cour, ni si elle finit sur le chemin', () => {
      const cour = geler(ok(M.peindreSol(vide(), Array.from({ length: 400 }, (_, i) => ({ x: 10 + (i % 20), y: 10 + Math.floor(i / 20) })), 'paves')).etat);
      for (const pts of [[p(3, 5), p(17, 5)], [p(3, 5.3), p(17, 4.8)], [p(5.2, 5.2), p(14.8, 5.2), p(14.8, 14.8), p(5.2, 14.8), p(5.2, 5.2)], [p(3, 10), p(17, 10)]]) {
        const r = poser(cour, 'cloture_piquets', ...pts);
        expect([r.avis, portails(r.etat)]).toEqual([undefined, []]);
      }
      expect(portails(poser(peint(3), 'haie', p(3, 9), p(10, 9)).etat)).toEqual([]);
    });
    it('aussi quand on la copie ou la déplace dessus', () => {
      const e = poser(peint(2), 'haie', p(12, 4), p(18, 4)).etat;
      const r = ok(M.deplacerTrace(e, e.traces[0]!.id, p(-5, 0)));
      expect([r.avis, portails(r.etat).length]).toEqual(['Un portail est posé dans la clôture.', 1]);
      expect(portails(ok(M.dupliquerTrace(e, e.traces[0]!.id, p(-5, 2))).etat)).toHaveLength(1);
      juste(r.etat);
    });
  });
  describe('à main levée', () => {
    const haie = cloture(vide(), 'haie', p(2, 10), p(18, 10));
    it('traverser en ouvre un, avec son avis et dans le même pas ; longer, toucher ou s’arrêter dessus, non', () => {
      for (const l of M.PINCEAUX_SOL) {
        const r = ok(trait(haie, 'gravier', l, p(9, 4), p(9.4, 8), p(8.8, 11), p(9, 16)));
        expect([r.avis, portails(r.etat).length], `${l}`).toEqual(['Un portail est posé dans la clôture.', 1]);
        juste(r.etat);
        expect(portails(ok(trait(r.etat, 'gravier', l, p(9, 4), p(9, 16))).etat)).toHaveLength(1);
      }
      for (const pts of [[p(4, 9.8), p(6, 10.2), p(8, 9.7), p(9, 10.3)], [p(9, 4), p(9, 10.3)], [p(9, 4), p(9, 10.4), p(10, 10.4), p(10, 4)]]) expect(portails(ok(trait(haie, 'gravier', 2, ...pts)).etat)).toEqual([]);
      expect(portails(ok(trait(haie, 'gravier', 4, p(4, 3), p(16, 17))).etat)).toHaveLength(1);
      const devis = M.devisSol(haie, M.casesPinceauSol(haie, [p(9, 4), p(9, 16)], 2), 'paves', { trait: [p(9, 4), p(9, 16)], largeur: 2 });
      expect(devis.portails).toBe(1);
    });
  });
  it('un chemin repeint à côté d’un portail l’élargit, jusqu’à 4 m', () => {
    const haie = cloture(vide(), 'haie', p(2, 10), p(18, 10));
    const e = ok(trait(haie, 'gravier', 1, p(9, 4), p(9, 16))).etat;
    const bornes = (x: EtatJeu) => portails(x).map((q) => [q.ou - q.largeur / 2 + 2, q.ou + q.largeur / 2 + 2]);
    for (const r of [ok(trait(e, 'paves', 1, p(9.5, 4), p(9.5, 16))), chemin(e, p(9.4, 4), p(9.4, 16), 'paves', 1)]) {
      if (!r.ok) throw new Error(r.raison);
      const [[a, b]] = bornes(r.etat) as [[number, number]];
      expect([a <= 8.8, b >= 9.75, portails(r.etat).length, portails(r.etat)[0]!.id]).toEqual([true, true, 1, portails(e)[0]!.id]);
      juste(r.etat);
    }
    const large = ok(trait(e, 'paves', 4, p(10.4, 4), p(10.4, 16))).etat;
    expect(bornes(large).every(([a, b]) => b! - a! <= 4.001)).toBe(true);
    juste(large);
  });
  describe('un muret de l’outil Mur', () => {
    const passages = (e: EtatJeu) => M.batis(e).flatMap((m) => m.ouvertures).filter((o) => o.libre);
    const MURET: M.OutilChaine = { genre: 'mur', options: { genre: 'muret' } };
    it.each([1, 2, 3, 4])('en travers d’un chemin de %i m : il laisse un passage', (l) => {
      const e = ok(trait(vide(), 'gravier', l, p(9, 3), p(9, 17))).etat;
      const r = enChaine(e, MURET, p(3, 10), p(16, 10));
      expect(r.avis).toBe('Un passage est ouvert dans le muret, pour le chemin.');
      const [o] = passages(r.etat);
      const m = M.batis(r.etat)[0]!;
      const { a, b } = M.bordsOuverture(r.etat, m.id, o!.id)!;
      expect((a.x + b.x) / 2).toBeCloseTo(9, 0);
      expect(Math.abs(distance(a, b) - Math.min(3, l))).toBeLessThan(0.3);
      juste(r.etat);
      expect(passages(enChaine(e, { genre: 'mur' }, p(3, 10), p(16, 10)).etat)).toEqual([]);
      const change = M.changerGenreMur(enChaine(e, { genre: 'mur' }, p(3, 10), p(16, 10)).etat, m.id, m.murs![0]!.id, 'muret');
      expect(change.ok && passages(change.etat)).toHaveLength(1);
    });
    it('un chemin peint ou tracé à travers lui y ouvre un passage, une seule fois', () => {
      const e = geler(enChaine(vide(), MURET, p(3, 10), p(16, 10)).etat);
      const doigt = ok(trait(e, 'gravier', 2, p(9, 4), p(9, 16)));
      const droit = chemin(e, p(9, 4), p(9, 16));
      if (!droit.ok) throw new Error(droit.raison);
      for (const r of [doigt, droit]) {
        expect([r.avis, passages(r.etat).length]).toEqual(['Un passage est ouvert dans le muret, pour le chemin.', 1]);
        juste(r.etat);
        expect(passages(ok(trait(r.etat, 'paves', 2, p(9, 4), p(9, 16))).etat)).toHaveLength(1);
      }
      expect(passages(ok(trait(e, 'gravier', 2, p(4, 11), p(14, 11))).etat)).toEqual([]);
    });
    it('un enclos au bord d’une cour reste fermé', () => {
      const cour = ok(M.peindreSol(vide(), Array.from({ length: 400 }, (_, i) => ({ x: 10 + (i % 20), y: 10 + Math.floor(i / 20) })), 'paves')).etat;
      expect(passages(enChaine(cour, MURET, p(5, 5), p(15, 5), p(15, 15), p(5, 15), p(5, 5)).etat)).toEqual([]);
    });
  });
  it('annuler ne referme pas un portail', () => {
    const h = M.pousser(M.pousser(M.creerHistorique(avec), ok(M.fermerBattant(avec, id)).etat), ok(M.peindreSol(ok(M.fermerBattant(avec, id)).etat, [{ x: 2, y: 2 }], 'bois')).etat);
    expect(M.battantDe(M.annuler(h).present, id)!.ouverte).toBe(false);
  });
});

describe('les anciennes parties', () => {
  const ROUTES = { route_terre: ['terre_battue', 3], route_gravier: ['gravier', 3.5], route_pavee: ['paves', 4] } as const;
  /** Une partie d'avant, version 3, avec ces routes. */
  const relire = (e: EtatJeu): EtatJeu => {
    const r = M.deserialiser(M.serialiser(e).replace('"version":4', '"version":3'));
    if (!r.ok) throw new Error(r.raison);
    expect(r.reparations).toEqual([]);
    return geler(r.etat);
  };
  const route = cloture;

  it.each(Object.entries(ROUTES))('%s devient un sol, avec son pont', (type, [sol, largeur]) => {
    const e = relire(route(rives, type, d(36, 20), d(60, 20)));
    expect([e.traces, e.dallages!.map((x) => x.sol), M.solPeintEn(e, d(40, 20))]).toEqual([[], [sol], sol]);
    expect(e.ponts).toMatchObject([{ sol, largeur }]);
    juste(e);
  });
  it('la route l’emporte sur le sol peint, la dernière sur les autres, et les clôtures s’ouvrent', () => {
    let e = geler(ok(M.peindreSol(vide(), M.casesPinceauSol(vide(), [p(4, 8), p(16, 8)], 4), 'bois')).etat);
    e = cloture(e, 'haie', p(3, 12), p(17, 12));
    e = route(route(e, 'route_terre', p(10, 2), p(10, 18)), 'route_pavee', p(2, 5), p(18, 5));
    const r = relire(e);
    expect([M.solPeintEn(r, p(10, 8)), M.solPeintEn(r, p(10, 5)), M.solPeintEn(r, p(5, 8))]).toEqual(['terre_battue', 'paves', 'bois']);
    expect(portails(r)).toMatchObject([{ largeur: 3 }]);
    juste(r);
  });
  it('garde sa largeur au plus près, posée sur la grille ou non', () => {
    for (const [type, [sol, largeur]] of Object.entries(ROUTES)) for (const y of [8, 8.1, 8.25, 8.4]) {
      const e = relire(route(vide(), type, p(2, y), p(18, y)));
      const rangs = e.dallages!.find((x) => x.sol === sol)!.cases.lignes.filter((l) => l[0]! <= 20 && l[1]! > 20).length;
      expect(Math.abs(rangs / 2 - largeur), `${type} ${y}`).toBeLessThan(0.5);
      if (y === 8 || y === 8.25) expect(rangs / 2, `${type} ${y}`).toBe(largeur);
    }
  });
  it('au vieux pont, la route s’y raccorde au lieu d’en bâtir un autre', () => {
    const e = relire(route(rives, 'route_terre', d(38, 33), d(58, 38)));
    expect(e.ponts).toBeUndefined();
    for (const v of M.pontsPraticables(e)) for (const t of [v.a, v.b]) expect(M.solPeintEn(e, t)).toBe('terre_battue');
    juste(e);
  });
  it('on ne trace plus de route', () => {
    expect(refus(M.creerTraceObjet(vide(), { type: 'route_terre', points: [p(2, 2), p(12, 2)] })).raison).toMatch(/outil Sol/);
  });

  it.each([1, 2, 3, 4, 5, 6, 7, 8])('des routes au hasard gardent leurs ponts et leurs passages (graine %i)', { timeout: 60000 }, (graine) => {
    const a = creerAlea(graine);
    let e: EtatJeu = rives;
    for (let k = 0; k < 14; k++) {
      const q = d(a.entre(2, 64), a.entre(2, 44));
      const points = [q, p(q.x + a.entre(-22, 22), q.y + a.entre(-12, 12)), p(q.x + a.entre(-30, 30), q.y + a.entre(-12, 12))];
      const type = a.choix(['route_terre', 'route_gravier', 'route_pavee', 'haie', 'cloture_piquets']);
      if (type.startsWith('route')) e = route(e, type, ...points);
      else { const r = M.creerTraceObjet(e, { type, points }); if (r.ok) e = geler(r.etat); }
    }
    const c = relire(e);
    const contexte = `graine ${graine}`;
    expect(c.traces.some((t) => t.type.startsWith('route'))).toBe(false);
    verifierInvariants(c, contexte);
    juste(c, contexte);
    for (const t of e.traces) if (t.type.startsWith('route')) for (const x of traversees(e, t.trace).ponts) {
      if (vieuxPontPres(e, x.a, 8) || vieuxPontPres(e, x.b, 8)) continue;
      expect(c.ponts?.some((y) => Math.min(distance(y.a, x.a) + distance(y.b, x.b), distance(y.a, x.b) + distance(y.b, x.a)) < 6), `pont ${t.id} ${contexte}`).toBe(true);
    }
    for (const x of c.ponts ?? []) for (let k = 0; k <= 20; k++) expect(vieuxPontPres(c, p(x.a.x + ((x.b.x - x.a.x) * k) / 20, x.a.y + ((x.b.y - x.a.y) * k) / 20), 1), `pont sur le vieux pont ${contexte}`).toBe(false);
  });
});

describe('au hasard', () => {
  type Commande = (e: EtatJeu, a: Alea) => M.ResultatDetaille | null;
  const point = (a: Alea) => d(a.entre(0, 66), a.entre(2, 46));
  const COMMANDES: Record<string, Commande> = {
    chemin: (e, a) => { const r = chemin(e, point(a), point(a), a.choix(['paves', 'bois', 'gravier']), a.choix([...M.PINCEAUX_SOL])); return r; },
    pont: (e, a) => { const y = a.entre(6, 38); return chemin(e, d(a.entre(34, 43), y), d(a.entre(53, 64), y + a.entre(-3, 3)), a.choix(['paves', 'bois']), a.choix([...M.PINCEAUX_SOL])); },
    doigt: (e, a) => trait(e, a.choix(['paves', 'bois']), 2, point(a), point(a), point(a)),
    gomme: (e, a) => M.gommerSol(e, M.casesPinceauSol(e, [point(a), point(a)], 2)),
    maison: (e, a) => { const q = point(a); return tracerPiece(e, q, p(q.x + a.entre(3, 7), q.y + a.entre(3, 7))); },
    cloture: (e, a) => M.creerTraceObjet(e, { type: a.choix(['haie', 'cloture_piquets', 'muret_pierre']), points: [point(a), point(a)] }),
    enclos: (e, a) => {
      let r: M.ResultatChaine = M.avancerChaine(e, M.nouvelleChaine({ genre: 'trace', type: a.choix(['haie', 'cloture_piquets']) }), d(a.entre(2, 40), a.entre(4, 38)));
      for (let k = 0; k < 3 && r.ok; k++) { const s: M.ResultatChaine = M.avancerChaine(r.etat, r.chaine, d(a.entre(2, 40), a.entre(4, 38))); if (!s.ok) break; r = s; }
      return r;
    },
    muret: (e, a) => M.poserMur(e, d(a.entre(2, 40), a.entre(4, 38)), d(a.entre(2, 40), a.entre(4, 38)), { genre: 'muret' }),
    doigt2: (e, a) => trait(e, 'gravier', a.choix([1, 2, 4]), d(a.entre(2, 40), a.entre(4, 38)), d(a.entre(2, 40), a.entre(4, 38))),
    portail: (e, a) => (e.traces.length ? M.poserPortail(e, { traceId: a.choix(e.traces).id, ou: point(a), largeur: a.entre(0.5, 5) }) : null),
    glisser: (e, a) => (portails(e).length ? M.glisserPortail(e, a.choix(portails(e)).id, point(a)) : null),
    battant: (e, a) => (portails(e).length ? a.choix([M.basculerBattant, M.barrerPorte, M.debarrerPorte])(e, a.choix(portails(e)).id) : null),
    habitude: (e, a) => (portails(e).length ? M.reglerHabitudePortail(e, a.choix(portails(e)).id, a.choix(['ouvert', 'nuit', 'ferme'])) : null),
    enlever: (e, a) => (portails(e).length ? M.supprimerPortail(e, a.choix(portails(e)).id) : null),
    bouger: (e, a) => (e.traces.length ? M.deplacerTrace(e, a.choix(e.traces).id, p(a.entre(-5, 5), a.entre(-5, 5))) : null),
    copier: (e, a) => (e.traces.length ? (e.traces.length < 8 && a.chance(0.6) ? M.dupliquerTrace : M.supprimerTrace)(e, a.choix(e.traces).id) : null),
    rendre: (e, a) => { const q = point(a); return M.rendreTerrain(e, M.casesDuPinceau(e, [q], a.entre(1, 4))); },
  };
  it.each([1, 2, 3, 4, 5, 6])('chemins, ponts, clôtures et portails (graine %i)', { timeout: 60000 }, (graine) => {
    const a = creerAlea(graine);
    let e: EtatJeu = rives;
    let ponts = 0;
    for (let i = 0; i < 90; i++) {
      const nom = a.choix(Object.keys(COMMANDES));
      const r = COMMANDES[nom]!(e, a);
      if (!r) continue;
      if (!r.ok) { expect(r.raison).toMatch(/\.$/); continue; }
      e = geler(r.etat);
      const contexte = `${nom}, graine ${graine}, pas ${i}`;
      ponts += e.ponts?.length ?? 0;
      for (const x of e.dallages ?? []) expect(nombreCases(x.cases), contexte).toBeGreaterThan(0);
      if ('ponts' in e) expect(e.ponts!.length, contexte).toBeGreaterThan(0);
      verifierInvariants(e, contexte);
      juste(e, contexte);
    }
    expect(ponts).toBeGreaterThan(0);
  });
});
