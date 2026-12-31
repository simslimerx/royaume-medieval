import { describe, expect, it, vi } from 'vitest';
import type { EtatJeu } from '../../src/jeu/contrat';
import { batiTout } from '../../src/jeu/banc/ferme';
import { domaine, familles, uneLettre } from '../../src/jeu/banc/domaine';
import { auDebutDe, auRang, unVillage, village } from '../../src/jeu/banc/village';
import { coutRessource } from '../../src/economie';
import * as M from '../../src/modele';
import { creerAlea } from '../../src/rendu/alea';
import * as S from '../../src/simulation';
import { ANNONCE } from '../../src/simulation/donnees/familles';
import { VILLAGE_NEUF } from '../../src/simulation/familles-etat';
import { comparer, comparerArgent, comparerGreniers, ecarts, installees, tenter, verifierLeVillage } from './comptes';
import { avecSim, donner, engager } from './ferme';
import { brancher, ok } from './joueur';

/**
 * ESSAI PERMANENT, suite de `conservation-familles.test.ts`, mêmes comptes après chaque geste et chaque heure ou presque : l'annonce payée au babillard, le boutiquier,
 * la farine laissée au moulin, la dot venue par lettre, la bête saisie.
 */
brancher();
vi.setConfig({ testTimeout: 180_000 });
const D = domaine();
const pieces = (e: EtatJeu): number => e.simulation!.pieces;
const avecPieces = (e: EtatJeu, n: number): EtatJeu => avecSim(e, { pieces: n });
const avancer = (e: EtatJeu, heures: number, ou: string): EtatJeu => { const b = S.avancer(e, heures); verifierLeVillage(e, b, ou, null); return b; };
const faire = (e: EtatJeu, r: { ok: boolean }, ou: string, geste = 'geste'): EtatJeu => { const b = tenter(e, ok(r as { ok: true })); verifierLeVillage(e, b, ou, geste); return b; };
function jusqua(e: EtatJeu, vrai: (e: EtatJeu) => boolean, jours: number, ou: string, pas = 6): EtatJeu {
  for (let h = 0; h < jours * 24 && !vrai(e); h += pas) e = avancer(e, pas, ou);
  expect(vrai(e), ou).toBe(true);
  return e;
}
/** Personne d'autre ne vient frapper à la porte. */
const seuls = (e: EtatJeu): EtatJeu => avecSim(e, { familles: { ...e.simulation!.familles!, prochaine: Number.MAX_SAFE_INTEGER } });
function poser(e: EtatJeu, type: string, x: number, y: number): EtatJeu {
  for (let r = 0; r < 26; r += 0.5) for (let k = 0; k < 24; k++) { const t = (k * Math.PI) / 12; const q = M.poserExterieur(e, { type, point: { x: x + r * Math.cos(t), y: y + r * Math.sin(t) } }); if (q.ok) return batiTout(q.etat); }
  throw new Error(`pas de place pour ${type}`);
}

describe('l’annonce au babillard', () => {
  const affiche = (): EtatJeu => avecPieces(poser(auRang(seuls(auDebutDe(unVillage(1), 'ordinaire')), 3, 12), 'babillard', D.o.x + 14, D.o.y + 10), 900);
  it('payée une fois ; la famille appelée vient, et les frais de route sont dépensés', () => {
    const e = affiche();
    let x = faire(e, S.appelerFamille(e, 'potier'), 'annonce');
    const prix = pieces(e) - pieces(x);
    expect(prix).toBeGreaterThan(0);
    expect(S.appelerFamille(x, 'potier').ok).toBe(false);
    x = jusqua(x, (y) => familles(y).some((f) => f.etape === 'arrive' || f.etape === 'attend'), ANNONCE.reponse[1] + 2, 'réponse', 3);
    expect(familles(x).at(-1)!.metier).toBe('potier');
    expect(x.simulation!.familles!.appel).toBeUndefined();
    // Personne ne rend rien ensuite, qu'on les accueille ou non.
    x = jusqua(x, (y) => familles(y).some((f) => f.etape === 'attend'), 4, 'arrivée', 3);
    x = faire(x, S.refuserFamille(x, familles(x).find((f) => f.etape === 'attend')!.id), 'refus');
    const reste = pieces(x);
    for (let j = 0; j < ANNONCE.rendu; j++) x = avancer(x, 24, `après le refus, jour ${j}`);
    // Seul le loyer a bougé la bourse : `verifierLeVillage` l'a vu passer.
    expect(pieces(x)).toBeGreaterThanOrEqual(reste);
  });
  it('sans réponse, les frais reviennent, une seule fois', () => {
    const e = affiche();
    let x = faire(e, S.appelerFamille(e, 'tisserand'), 'annonce');
    const prix = pieces(e) - pieces(x);
    // Le babillard ôté ne la fait pas oublier ; plus un chemin ne mène au village.
    x = avecSim(x, { familles: { ...x.simulation!.familles!, prochaine: Number.MAX_SAFE_INTEGER } });
    let rendus = 0;
    for (let h = 0; h < (ANNONCE.rendu + 3) * 24; h += 6) {
      const y = avancer(x, 6, `sans réponse, heure ${h}`);
      if (x.simulation!.familles!.appel && !y.simulation!.familles!.appel) rendus++;
      x = y;
    }
    expect(rendus).toBe(1);
    expect(prix).toBeGreaterThan(0);
  });
});

describe('le boutiquier', () => {
  /** Six familles ; la dernière tient boutique. */
  const boutique = (): EtatJeu => { const e = seuls(auDebutDe(unVillage(6), 'ordinaire')); const der = familles(e).at(-1)!.id; return avecPieces(avecSim(e, { familles: { ...e.simulation!.familles!, familles: familles(e).map((f) => (f.id === der ? { ...f, metier: 'boutiquier' as const } : f)) } }), 900); };
  it.each([1, 2])('ce que l’on y achète, et ce que les familles y achètent : chaque pièce a un nom (graine %i)', (graine) => {
    const a = creerAlea(3000 + graine);
    let x = boutique();
    let achats = 0;
    const avant = village(x).livre;
    for (let jour = 1; jour <= 48; jour++) {
      const l = S.lireAuVillage(x)?.offres.filter((o) => o.famille === 'boutique' && o.quantite > 0) ?? [];
      if (l.length && a.chance(0.4)) {
        const o = a.choix(l);
        const n = a.entier(1, Math.min(4, o.quantite));
        const r = S.acheterAuVillage(x, 'boutique', o.ressource, n);
        if (r.ok) {
          const y = ok(r).etat;
          // Venu du dehors : il n'est à aucun grenier, et la marge seule entre dans la bourse du boutiquier.
          comparerArgent(x, y, `boutique, jour ${jour}`);
          comparerGreniers(x, y, `boutique, jour ${jour}`);
          comparer(ecarts(x), y, `boutique, jour ${jour}`);
          expect(S.quantiteDe(y, o.ressource) - S.quantiteDe(x, o.ressource)).toBeCloseTo(n, 6);
          expect(pieces(x) - pieces(y)).toBeGreaterThanOrEqual(n * coutRessource(o.ressource) - 1);
          x = y;
          achats++;
        }
      }
      if (pieces(x) < 200) x = avecPieces(x, 900);
      x = avancer(x, 24, `boutique, graine ${graine}, jour ${jour}`);
    }
    expect(achats).toBeGreaterThan(3);
    // Les familles aussi y sont allées.
    expect(village(x).livre.piecesParties).toBeGreaterThan(avant.piecesParties);
  });
});

describe('la farine laissée au moulin', () => {
  it('un an : ce que les familles inscrivent chaque jour arrive par sacs entiers, à la fraction près', () => {
    let e = auRang(seuls(auDebutDe(unVillage(6), 'ordinaire')), 3, 12);
    e = donner(poser(e, 'moulin_vent', D.pre.x + 14, D.pre.y + 14), 'pain', 300, { x: D.o.x + 9, y: D.o.y + 9 });
    e = engager(e, 'meunier', { x: D.o.x + 10, y: D.o.y + 8 });
    const farine = e.simulation!.bilan.achete.farine ?? 0;
    for (let jour = 1; jour <= 48; jour++) e = avancer(e, 24, `moulin, jour ${jour}`);
    const recus = (e.simulation!.bilan.achete.farine ?? 0) - farine;
    expect(recus).toBeGreaterThanOrEqual(1);
    expect(recus).toBe(Math.floor(recus));
    expect(village(e).mouture!).toBeLessThan(1);
  });
});

describe('la dot venue par lettre', () => {
  it('elle vient du dehors, une fois, et le livre du village le dit', () => {
    let e = uneLettre();
    e = donner(avecSim(e, { familles: { ...e.simulation!.familles!, village: e.simulation!.familles!.village ?? VILLAGE_NEUF } }), 'pain', 300, { x: D.o.x + 9, y: D.o.y + 9 });
    const { dot, nom } = S.lireLignee(e)!.lettre!;
    let x = faire(e, S.repondreAuParti(e, true), 'réponse à la lettre');
    x = jusqua(x, (y) => y.simulation!.lignee!.invite?.etape === 'la', 5, 'visite', 1);
    const { membre } = x.simulation!.lignee!.invite!;
    x = avecSim(x, { lignee: { ...x.simulation!.lignee!, cours: { [membre.id]: { barre: 95, maj: x.simulation!.pas } } } });
    x = faire(x, S.demanderEnMariage(x, membre.id), 'demande');
    const avant = village(x).livre.piecesVenues;
    x = jusqua(x, (y) => y.simulation!.personnes.some((p) => p.parente?.conjoint === S.ID_JOUEUR), 12, 'noces', 1);
    expect(village(x).livre.piecesVenues - avant).toBe(dot);
    expect(x.simulation!.lignee!.livre.at(-1)).toMatchObject({ quoi: 'mariage', n: dot });
    expect(x.simulation!.personnes.find((p) => p.parente?.conjoint === S.ID_JOUEUR)!.nom).toBe(nom);
    for (let h = 0; h < 48; h += 6) x = avancer(x, 6, 'après les noces');
  });
});

describe('une bête saisie', () => {
  /** L'âne en garantie, et l'on ne rend rien : le jour venu, il part, quoi qu'il fasse à cet instant. */
  const endette = (): { e: EtatJeu; ane: string } => {
    let e = seuls(auRang(auDebutDe(unVillage(1), 'ordinaire'), 3, 12));
    e = ok(S.activerRoles(ok(S.activerMobilier(e)).etat)).etat;
    e = donner(e, 'fourrage', 120, { x: D.o.x + 14, y: D.o.y + 9 });
    const gage = S.lirePrets(e)!.gages.find((g) => g.genre === 'bete')!;
    const ane = e.simulation!.attelage!.betes[0]!.id;
    e = avecPieces(e, 100);
    e = faire(e, S.emprunter(e, 'suzerain', Math.floor(gage.valeur * 0.8), [gage.cle]), 'emprunt');
    e = jusqua(e, (x) => !!x.simulation!.prets!.liste.length, 5, 'lettre');
    while ((S.lirePrets(e)!.prets[0]?.jours ?? 0) > 1) e = avancer(avecPieces(e, 5), 12, 'endetté');
    e = jusqua(donner(e, 'pain', 60, { x: D.o.x + 9, y: D.o.y + 11 }), (x) => Math.floor(x.horloge.heure) === 9, 1, 'le matin', 1);
    const repose = (p: S.Personne): S.Personne => ({ ...p, x: D.o.x + 10, y: D.o.y + 9, chemin: [], activite: { genre: 'oisif', etape: 'faire' }, sante: 1, ordres: [], besoins: { ...p.besoins, faim: 0, froid: 0, sommeil: 0, repos: 0, ...(p.besoins.soif !== undefined && { soif: 0 }) } });
    return { e: avecSim(e, { personnes: e.simulation!.personnes.map((p) => (p.id === S.ID_JOUEUR ? repose(p) : p)) }), ane };
  };
  /** Une heure passe, tout est compté. */
  const uneHeure = (a: EtatJeu, ou: string): EtatJeu => { const b = S.avancer(a, 1); comparerArgent(a, b, ou); comparerGreniers(a, b, ou); comparer(ecarts(a), b, ou); return b; };
  /** Le prêt tombe maintenant. */
  const echu = (e: EtatJeu): EtatJeu => avecSim(avecPieces(e, 5), { prets: { ...e.simulation!.prets!, liste: e.simulation!.prets!.liste.map((p) => ({ ...p, fin: e.simulation!.pas })) } });
  it.each(['au piquet', 'attelée à la charrette, chargée', 'confiée à un ouvrier avec la charrette', 'montée, au galop'] as const)('%s : elle part une fois, sa charge et la charrette restent, et plus personne ne l’attend', (quand) => {
    const { e: e0, ane } = endette();
    const j = e0.simulation!.personnes.find((p) => p.id === S.ID_JOUEUR)!;
    let e = avecSim(donner(e0, 'pierre', 60, { x: j.x + 6, y: j.y + 2 }), { pieces: 5, attelage: { ...e0.simulation!.attelage!, charrettes: [{ id: 'charrette-essai', x: j.x + 3, y: j.y + 1, angle: 0 }] } });
    const ou = `saisie, ${quand}`;
    if (quand === 'attelée à la charrette, chargée') {
      const tas = e.simulation!.stocks.find((s) => s.contenu.pierre === 60)!;
      e = ok(S.ordonner(e, S.ID_JOUEUR, { genre: 'charger', point: tas }, { file: false })).etat;
      e = ok(S.ordonner(e, S.ID_JOUEUR, { genre: 'conduire', point: { x: j.x - 25, y: j.y + 12 } }, { file: true })).etat;
      const tire = (x: EtatJeu): boolean => { const p = x.simulation!.personnes.find((q) => q.id === S.ID_JOUEUR)!; return p.mene?.bete === ane && (p.porte.pierre ?? 0) > 4; };
      for (let k = 0; k < 400 && !tire(e); k++) e = S.avancer(e, 1 / 20);
      expect(tire(e)).toBe(true);
    } else if (quand === 'montée, au galop') {
      e = avecSim(e, { attelage: { ...e.simulation!.attelage!, betes: e.simulation!.attelage!.betes.map((b) => (b.id === ane ? { ...b, espece: 'cheval' as const, etat: 1, x: j.x + 2, y: j.y + 1 } : b)) } });
      const enSelle = (x: EtatJeu): boolean => { const p = x.simulation!.personnes.find((q) => q.id === S.ID_JOUEUR)!; return p.mene?.avec === 'selle' && !p.mene.geste && p.chemin.length > 0; };
      // Partout où il peut aller loin : il ne monte que si le trajet le vaut.
      for (let k = 0; k < 32 && !enSelle(e); k++) {
        const loin = 60 + 30 * Math.floor(k / 8);
        const r = S.allerA(e, { x: j.x + Math.cos((k * Math.PI) / 4) * loin, y: j.y + Math.sin((k * Math.PI) / 4) * loin });
        let x = r.ok ? (r as { etat: EtatJeu }).etat : e;
        for (let n = 0; n < 60 && !enSelle(x); n++) x = S.avancer(x, 1 / 20);
        if (enSelle(x)) e = x;
      }
      expect(enSelle(e)).toBe(true);
    } else if (quand !== 'au piquet') {
      e = engager(e, 'transporteur', { x: j.x + 2, y: j.y + 2 });
      for (const quoi of [{ bete: ane }, { charrette: 'charrette-essai' }]) e = ok(S.confier(e, 'ouvrier-transporteur', quoi)).etat;
    }
    e = echu(e);
    for (let h = 0; h < 30 && S.lirePrets(e)!.prets.length; h++) e = uneHeure(avecPieces(e, 5), ou);
    expect(S.lirePrets(e)!.prets).toEqual([]);
    expect(e.simulation!.attelage!.betes.some((b) => b.id === ane)).toBe(false);
    expect(e.simulation!.attelage!.charrettes.map((c) => c.id)).toEqual(['charrette-essai']);
    // Plus personne ne la tient, ne la monte ni ne l'attend. La charrette confiée avec elle ne pourrait plus servir à personne.
    for (const p of e.simulation!.personnes) expect([p.mene?.bete, p.monture, p.cheval, p.confie?.bete]).not.toContain(ane);
    expect(S.detenteur(e.simulation!, 'charrette-essai')).toBeUndefined();
    // Et personne ne reste avec un chargement de charrette dans les bras.
    for (const p of e.simulation!.personnes) expect(p.porte.pierre ?? 0).toBeLessThanOrEqual(4);
    for (let h = 0; h < 24; h++) e = uneHeure(e, `après la saisie, ${quand}`);
  });
});
