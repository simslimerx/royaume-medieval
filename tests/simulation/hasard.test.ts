import { describe, expect, it } from 'vitest';

import type { EtatJeu } from '../../src/jeu/contrat';
import * as M from '../../src/modele';
import { oublierLesDisparus } from '../../src/simulation/entames';
import * as S from '../../src/simulation';
import { type Alea, creerAlea } from '../../src/rendu/alea';
import { geler, tirerCote, tracerPiece } from '../modele/outils';
import { bonJoueur, brancher, jouer, nouvelle, ok, pret, proches, rallier } from './joueur';
import { verifierComptes, verifierPas } from './verifier';

brancher();
type Ordre = (e: EtatJeu, a: Alea) => { ok: boolean; etat?: EtatJeu; raison?: string } | null;
const point = (e: EtatJeu, a: Alea) => {
  const b = M.boiteTerrain(e);
  return { x: a.entre(b.x0 - 2, b.x1 + 2), y: a.entre(b.y0 - 2, b.y1 + 2) };
};
const zone = (e: EtatJeu, a: Alea) => {
  const p = point(e, a);
  return M.casesDuPinceau(e, [p, { x: p.x + a.entre(-6, 6), y: p.y + a.entre(-6, 6) }], a.entre(1, 3));
};
const sauvage = (sorte: 'arbre' | 'rocher' | 'buisson', f: (e: EtatJeu, a: Alea, id: string) => ReturnType<Ordre>): Ordre => (e, a) => {
  const s = proches(e, sorte, 12);
  if (!s.length) return null;
  const c = a.choix(s);
  return f(rallier(e, c), a, c.id);
};
const J = S.ID_JOUEUR;
const parmi = <T>(l: (e: EtatJeu) => readonly T[], f: (e: EtatJeu, a: Alea, x: T) => ReturnType<Ordre>): Ordre => (e, a) => (l(e).length ? f(e, a, a.choix(l(e))) : null);
const ORDRES: Record<string, Ordre> = {
  abattre: sauvage('arbre', (e, _a, sauvageId) => S.designer(e, { genre: 'abattre', sauvageId })),
  rocher: sauvage('rocher', (e, _a, sauvageId) => S.designer(e, { genre: 'enlever_rocher', sauvageId })),
  deplacer: sauvage('rocher', (e, a, sauvageId) => S.designer(e, { genre: 'deplacer_rocher', sauvageId, vers: point(e, a) })),
  buisson: sauvage('buisson', (e, _a, sauvageId) => S.designer(e, { genre: 'debroussailler', sauvageId })),
  ordreArbre: sauvage('arbre', (e, a, sauvageId) => S.ordonner(e, J, { genre: 'abattre', sauvageId }, { file: a.chance(0.5) })),
  ordreAller: (e, a) => S.ordonner(e, J, { genre: 'aller', vers: point(e, a) }, { file: a.chance(0.5) }),
  ordreVivre: (e, a) => S.ordonner(e, J, { genre: a.choix(['manger', 'dormir'] as const) }),
  ordrePorter: parmi((e) => e.simulation!.stocks.filter((s) => Object.keys(s.contenu).length), (e, a, s) => S.ordonner(e, J, { genre: 'porter', ressource: a.choix(Object.keys(s.contenu)) as 'bois', de: s.id })),
  consignes: (e, a) => S.donnerConsignes(e, J, a.chance(0.5) ? [] : [{ travaux: ['abattre', 'ranger'], zone: { ...point(e, a), rayon: 20 } }, { travaux: ['becher', 'semer'] }]),
  glaner: (e, a) => S.designer(e, { genre: 'glaner', ressource: a.choix(['graines_plants', 'fruits', 'osier'] as const), point: point(e, a) }),
  champ: (e, a) => S.creerChamp(e, zone(e, a), a.choix(['ble', 'legumes'] as const)),
  finChamp: parmi((e) => e.simulation!.parcelles, (e, _a, p) => S.supprimerChamp(e, p.id)),
  annulerTache: parmi((e) => e.simulation!.taches, (e, _a, t) => S.annulerTache(e, t.id)),
  prioriser: parmi((e) => e.simulation!.taches, (e, a, t) => S.prioriser(e, t.id, a.choix([1, 2, 3] as const))),
  reserve: (e, a) => M.poserExterieur(e, { type: a.choix(['bucher', 'tas_pierres', 'grenier_pilotis', 'meule_foin']), point: point(e, a), angle: a.entre(-3, 3) }),
  planter: (e, a) => M.poserExterieur(e, { type: a.choix(['pommier', 'chene', 'potager']), point: point(e, a) }),
  enleverObjet: parmi((e) => e.exterieurs, (e, _a, x) => M.supprimerExterieur(e, x.id)),
  bougerObjet: parmi((e) => e.exterieurs, (e, a, x) => M.deplacerExterieur(e, x.id, point(e, a))),
  couper: parmi((e) => e.exterieurs.filter((o) => o.type === 'chene'), (e, _a, x) => S.designer(e, { genre: 'abattre', exterieurId: x.id })),
  maison: (e, a) => {
    const p = point(e, a);
    const r = tracerPiece(e, p, { x: p.x + a.entre(2, 6), y: p.y + a.entre(2, 6) }, { angle: a.chance(0.5) ? 0 : a.entre(-1, 1) });
    if (!r.ok || !a.chance(0.8)) return r;
    const h = r.etat.maisons[r.etat.maisons.length - 1]!;
    const q = M.poserOuverture(r.etat, { type: 'porte', maisonId: h.id, pieceId: h.pieces[0]!.id, cote: a.entier(0, 3), ou: a.suivant() });
    return q.ok ? q : r;
  },
  porte: parmi((e) => e.maisons.flatMap((h) => h.ouvertures), (e, a, o) => (a.chance(0.5) ? M.basculerBattant(e, o.id) : M.barrerPorte(e, o.id))),
  demolir: parmi((e) => e.maisons, (e, _a, h) => M.supprimerMaison(e, h.id)),
  meuble: parmi((e) => e.maisons, (e, a, h) => M.poserMeuble(e, { type: a.choix(['paillasse', 'foyer', 'caisse', 'jarre', 'garde_manger', 'coffre']), point: M.centreMaison(h), angle: a.entre(-3, 3) })),
  hutte: (e, a) => M.poserExterieur(e, { type: 'hutte_branches', point: point(e, a) }),
  acheter: (e, a) => S.acheterTerrain(e, zone(e, a)),
  chantier: parmi((e) => e.simulation!.chantiers, (e, _a, c) => S.ordonner(e, J, { genre: 'chantier', chantierId: c.id })),
  finir: (e, a) => (a.chance(0.4) ? { ok: true, etat: pret(e) } : null),
  ameliorer: parmi((e) => e.meubles, (e, _a, m) => S.ameliorer(e, m.id, 'huile')),
  etirer: parmi((e) => e.maisons, (e, a, h) => tirerCote(e, h.id, h.pieces[0]!.id, a.entier(0, 3), a.entre(-2, 3))),
  cloture: (e, a) => M.creerTraceObjet(e, { type: 'cloture_piquets', points: [point(e, a), point(e, a)] }),
  chemin: (e, a) => { const t = [point(e, a), point(e, a)]; return M.peindreSol(e, M.casesPinceauSol(e, t, 3), a.choix(['paves', 'terre_battue']), { trait: t, largeur: 3, portails: true }); },
};

describe('au hasard, à graine fixe', () => {
  it.each([1, 2, 3, 4, 5, 6, 13, 22])('ressources conservées, personne dans un mur ni dans l’eau, relu à l’identique (graine %i)', { timeout: 60000 }, (graine) => {
    const a = creerAlea(graine);
    let e = ok(M.reglerJour(nouvelle(graine), a.entier(0, 40))).etat;
    const faits = new Set<string>();
    for (let i = 0; i < 110; i++) {
      const nom = a.choix(Object.keys(ORDRES));
      const r = ORDRES[nom]!(e, a);
      if (r && !r.ok) expect(r.raison).toMatch(/\.$/);
      if (r?.ok) {
        e = geler(r.etat!);
        faits.add(nom);
      }
      const contexte = `après ${nom}, graine ${graine}, tour ${i}`;
      // Minute par minute un moment, puis quelques heures d'un coup.
      e = S.avancer(e, 1 / 60);
      for (let k = 0; k < 40; k++) {
        const avant = e;
        e = S.avancer(e, 1 / 60);
        verifierPas(avant, e, contexte);
      }
      e = S.avancer(e, a.entre(0.5, 8));
      verifierComptes(e, contexte);
      for (const x of S.alertes(e)) expect(x.phrase).toMatch(/^[«A-ZÀ-Ü].*\.$/);
      if (i % 15 === 0) {
        const lu = M.deserialiser(M.serialiser(e));
        // Le modèle garde l'état des portes d'une maison démolie jusqu'à la relecture : sans effet, on n'en tient pas compte.
        const la = new Set(e.maisons.flatMap((h) => h.ouvertures.map((o) => o.id)));
        // Rouvrir oublie les arbres plantés enlevés par le joueur : plus rien ne peut les ramener (`entames.ts`).
        const sansDisparus = oublierLesDisparus(e);
        const attendu = sansDisparus.portes ? { ...sansDisparus, portes: Object.fromEntries(Object.entries(sansDisparus.portes).filter(([id]) => la.has(id))) } : sansDisparus;
        expect(lu, contexte).toEqual({ ok: true, etat: attendu, reparations: [] });
        if (lu.ok) expect(S.avancer(lu.etat, 7)).toEqual(S.avancer(attendu, 7));
      }
    }
    expect(faits.size).toBeGreaterThan(12);
  });
});

describe('sauvegarde', { timeout: 60000 }, () => {
  it('une partie en cours se relit à l’identique et continue pareil', () => {
    const e = jouer(nouvelle(3), 20, bonJoueur()).etat;
    const lu = M.deserialiser(M.serialiser(e));
    expect(lu).toEqual({ ok: true, etat: e, reparations: [] });
    if (lu.ok) expect(S.avancer(lu.etat, 30)).toEqual(S.avancer(e, 30));
  });
  it('des gens illisibles n’empêchent pas d’ouvrir la partie', () => {
    const brut = JSON.parse(M.serialiser(nouvelle(3)));
    for (const simulation of [5, {}, { personnes: [{ id: 'joueur' }] }, null]) {
      const lu = M.deserialiser(JSON.stringify({ ...brut, simulation }));
      if (!lu.ok) throw new Error(lu.raison);
      expect(lu.etat.simulation).toBeUndefined();
      expect(lu.reparations).toHaveLength(1);
    }
    const abime = { ...brut.simulation, stocks: [{ id: 'sol-1', x: 'a' }, null, { id: 'sol-2', x: 100, y: 100, contenu: { bois: -5, licorne: 2, pain: 3 } }], taches: [{}], parcelles: 'non', bilan: 7 };
    abime.personnes[0].activite = { genre: 'porter', etape: 'aller' };
    abime.personnes[0].ordres = [{ id: 'ordre-9', genre: 'aller' }, { id: 'ordre-9', donnePar: 'joueur', genre: 'porter' }];
    const lu = M.deserialiser(JSON.stringify({ ...brut, simulation: abime }));
    if (!lu.ok) throw new Error(lu.raison);
    expect(lu.etat.simulation!.stocks).toEqual([{ id: 'sol-2', genre: 'sol', x: 100, y: 100, contenu: { pain: 3 } }]);
    expect(() => S.avancer(lu.etat, 48)).not.toThrow();
  });
  it('une partie d’avant les gens se relit sans eux, et peut commencer', () => {
    const lu = M.deserialiser(M.serialiser(M.nouvellePartieCarte({ taille: 'petite', graine: 4 })));
    if (!lu.ok) throw new Error(lu.raison);
    expect(lu.etat).not.toHaveProperty('simulation');
    expect(ok(S.commencer(lu.etat)).etat.simulation!.personnes).toHaveLength(1);
  });
});
