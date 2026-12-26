import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import type { EtatJeu } from '../../src/jeu/contrat';
import * as M from '../../src/modele';
import * as S from '../../src/simulation';
import * as alerte from '../../src/simulation/alertes';
import { avec, brancher, nouvelle, ok, rect } from './joueur';
import { tracerPiece } from '../modele/outils';

brancher();
/** Tout ce que l'écran demande, sur cet état et sur ce qu'il contient. */
export function toutLire(e: EtatJeu): void {
  const s = e.simulation;
  for (const f of [S.alertes, S.gens, S.chantiers, S.champs, S.feux, S.stocks, S.tachesMarquees, S.marquesAuSol, S.ouvrageDuJoueur, S.inventaire, S.disponible, S.joursDeNourriture, S.manqueEnTout, S.pillages, S.lireCommerce, S.lettres, S.traces, S.solsDehors, S.bientotDemolis, S.filons, S.roche, S.reserveDeMeubles, S.vivres, S.maisonConseillee, S.couchages, S.attrait, S.pieces, S.aDuFeu, S.besoinsActifs, S.recolteActive]) (f as (e: EtatJeu) => unknown)(e);
  const ids = [...e.maisons, ...(e.enceintes ?? []), ...e.meubles, ...e.exterieurs, ...e.traces, ...(s?.chantiers ?? []), { id: 'inconnu-1' }].map((x) => x.id);
  for (const id of ids) for (const f of [S.chantierDe, S.etapeMaison, S.devisChantier, S.troncons, S.babillard, S.feuilles, S.prixDuMeuble, S.stockDeLObjet, S.peutDeplacerMaison, S.ouvragesDe]) (f as (e: EtatJeu, id: string) => unknown)(e, id);
  for (const h of e.maisons) S.avantHiver(e, h);
  for (const x of e.exterieurs) S.actionsSur(e, { exterieurId: x.id });
  for (const x of s?.marques ?? []) S.actionsSur(e, { marqueId: x.id });
  const d = M.carteDe(e)?.depart ?? { x: 0, y: 0 };
  for (const p of [{ x: d.x + 20, y: d.y + 20 }, { x: -3, y: 5 }, { x: 1e6, y: 1e6 }]) { S.actionsSur(e, { point: p }); S.actionsRoche(e, p); S.casesProtegees(e, p); S.trierChamp(e, rect(p.x, p.y, 3, 3), 'legumes'); }
  S.actionsSur(e, { sauvageId: 's:0:0:0' });
  S.nourritureApres(e, { bois: 1 }, { pain: 1 });
}
const auJour = (e: EtatJeu, jour: number): EtatJeu => ({ ...e, horloge: { ...e.horloge, jour } });
const relue = (e: EtatJeu): EtatJeu => ok(S.placerJoueur(ok(M.deserialiser(M.serialiser(e)) as { ok: true; etat: EtatJeu }).etat)).etat;
/** Plus rien en réserve : tout manque. */
const depouille = (e: EtatJeu): EtatJeu => ({ ...e, simulation: { ...e.simulation!, stocks: e.simulation!.stocks.map((s) => ({ ...s, contenu: { pain: 5 } })) } });
const cabane = (e: EtatJeu, d: { x: number; y: number }): EtatJeu => {
  const r = ok(tracerPiece(e, { x: d.x + 24, y: d.y + 14 }, { x: d.x + 27, y: d.y + 17 }, { mur: 'bois', toit: 'chaume', sol: 'terre_battue' })).etat;
  return ok(M.poserOuvertureAuPoint(r, 'porte', { x: d.x + 25.5, y: d.y + 17 }, 1)).etat;
};

beforeAll(() => S.lecturesSeveres(true));
afterAll(() => S.lecturesSeveres(false));

describe('lire ne plante jamais', () => {
  it.each([19, 25, 33, 38, 44, 47, 67])('une maison, puis un foyer, posés temps arrêté à l’approche de l’hiver, matériaux manquants (jour %i)', (jour) => {
    const { e: e0, d } = avec();
    const e = depouille(auJour(e0, jour));
    const h = cabane(e, d);
    toutLire(h);
    expect(S.alertes(h).some((a) => a.id === 'toit')).toBe(true);
    expect(S.devisChantier(h, h.maisons[0]!.id)!.jours).toBeGreaterThan(1);
    // La partie enregistrée ainsi se rouvre.
    const r = relue(h);
    toutLire(r);
    toutLire(S.avancer(r, 0.02));
    // La maison couverte, le foyer.
    const couverte = { ...h, simulation: { ...h.simulation!, batis: [{ id: h.maisons[0]!.id, pieces: [], x: 0, y: 0, postes: { 'murs/mur/bois': 12, 'toit/toit/chaume': 9 } }] } };
    const f = ok(M.poserMeuble(couverte, { type: 'foyer', point: { x: d.x + 25, y: d.y + 15 } })).etat;
    toutLire(f);
    expect(S.alertes(f).some((a) => a.id === 'feu')).toBe(true);
    toutLire(relue(f));
  });
  it.each([1, 2, 3, 4, 5, 6])('au hasard, après chaque geste, temps arrêté ou non, près de l’hiver (%i)', (graine) => {
    let n = graine * 7919;
    const de = (k: number): number => { n = (n * 48271) % 2147483647; return n % k; };
    let e = nouvelle(graine);
    const d = M.carteDe(e)!.depart;
    e = depouille(auJour(e, 16 + de(30)));
    if (graine % 2) for (const f of [S.activerOuvrages, S.activerMobilier, S.activerMontagne, S.activerVisiteurs]) e = ok(f(e)).etat;
    const essayer = (r: { ok: boolean; etat?: EtatJeu }): void => { if (r.ok) e = r.etat!; };
    const pt = () => ({ x: d.x + 4 + de(60) / 2, y: d.y + 4 + de(60) / 2 });
    const meubles = ['foyer', 'paillasse', 'coffre', 'panier', 'tapis'];
    const objets = ['hutte_branches', 'babillard', 'epouvantail', 'bucher', 'chene', 'puits'];
    for (let i = 0; i < 60; i++) {
      const [a, b] = [pt(), pt()];
      const h = e.maisons[de(e.maisons.length || 1)];
      switch (de(16)) {
        case 0: essayer(tracerPiece(e, a, { x: a.x + 2 + de(4), y: a.y + 2 + de(4) }, { mur: ['bois', 'pierre'][de(2)]!, toit: 'chaume' })); break;
        case 1: if (h) essayer(M.poserOuvertureAuPoint(e, 'porte', { x: h.x + de(4), y: h.y + de(4) }, 3)); break;
        case 2: case 3: { const c = h ? M.centreMaison(h) : a; essayer(M.poserMeuble(e, { type: meubles[de(meubles.length)]!, point: de(3) ? c : a })); break; }
        case 4: essayer(M.poserExterieur(e, { type: objets[de(objets.length)]!, point: a })); break;
        case 5: essayer(S.creerChamp(e, rect(Math.floor(a.x), Math.floor(a.y), 3 + de(6), 3 + de(6)), de(2) ? 'ble' : 'legumes')); break;
        case 6: if (h) essayer(M.supprimerMaison(e, h.id)); break;
        case 7: if (e.meubles.length) essayer(M.supprimerMeuble(e, e.meubles[de(e.meubles.length)]!.id)); break;
        case 8: if (e.exterieurs.length) essayer(M.supprimerExterieur(e, e.exterieurs[de(e.exterieurs.length)]!.id)); break;
        case 9: { const p = e.simulation!.parcelles[0]; if (p) essayer(S.supprimerChamp(e, p.id)); break; }
        case 10: { const c = S.chantiers(e)[0]; if (c) { essayer(S.prioriser(e, c.id, (1 + de(3)) as 1)); essayer(S.ordonner(e, S.ID_JOUEUR, { genre: 'chantier', chantierId: c.id })); } break; }
        case 11: essayer(S.ordonner(e, S.ID_JOUEUR, { genre: 'glaner', ressource: (['bois', 'paille', 'pierre', 'legumes', 'fruits'] as const)[de(5)]!, point: a })); break;
        case 12: essayer(M.creerTraceObjet(e, { type: 'palissade', points: [a, b] })); break;
        case 13: e = relue(e); break;
        case 14: essayer(M.poserMur(e, a, { x: b.x, y: a.y })); break;
        default: e = S.avancer(e, [0.02, 1, 5, 18][de(4)]!);
      }
      toutLire(e);
    }
  }, 60_000);
  it('et si une lecture se trompait quand même, l’écran continue', () => {
    const { e } = avec();
    const dire = vi.spyOn(console, 'error').mockImplementation(() => {});
    S.lecturesSeveres(false);
    try {
      // Un état illisible de bout en bout.
      const casse = { ...e, simulation: { ...e.simulation!, personnes: null, parcelles: null, chantiers: null } } as unknown as EtatJeu;
      expect(() => alerte.alertes(casse)).toThrow();
      expect(() => toutLire({ ...casse, exterieurs: [], meubles: [], traces: [] })).toThrow(); // ce qui n'est pas une lecture d'écran
      expect(S.alertes(casse)).toEqual([]);
      expect(S.gens(casse)).toEqual([]);
      expect(S.lireCommerce(casse)).toBeNull();
      expect(dire).toHaveBeenCalled();
    } finally {
      S.lecturesSeveres(true);
      dire.mockRestore();
    }
  });
});
