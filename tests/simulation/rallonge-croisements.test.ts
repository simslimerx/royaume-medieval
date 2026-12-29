import { describe, expect, it, vi } from 'vitest';
import { auJour, avecSim, batiTout, donner } from '../../src/jeu/banc/ferme';
import { chasseDe, equiper, legroupe, paysDeChasse } from '../../src/jeu/banc/chasse';
import { decaler, unVillage } from '../../src/jeu/banc/village';
import { domaine, sansSouci, vider } from '../../src/jeu/banc/entrepots';
import type { EtatJeu } from '../../src/jeu/contrat';
import { ficheDe } from '../../src/jeu/interface/fiches';
import { compterPieces } from '../../src/jeu/interface/caravane';
import { peupler } from '../../src/jeu/interface/morceaux';
import * as M from '../../src/modele';
import * as S from '../../src/simulation';
import { attenteDePose } from '../../src/simulation/chantiers';
import { maisonOu } from '../../src/simulation/gens';
import { cielDu } from '../../src/simulation/meteo-ciel';
import { sousUnToit } from '../../src/simulation/meteo';
import { ouvrir } from '../../src/simulation/monde';
import { tirerCote, tracerPiece } from '../modele/outils';
import { avec, brancher, ok, pret } from './joueur';
import { verifierComptes } from './verifier';

/** Agrandir une maison et scier des planches, avec les familles, la météo, les casiers, les aires et la chasse. */
brancher();
vi.setConfig({ testTimeout: 300_000 });
const riche = (e: EtatJeu, c: Record<string, number>): EtatJeu => {
  const s = e.simulation!;
  const somme = (a: object, b: object): Record<string, number> => Object.entries(b).reduce((r, [k, q]) => ({ ...r, [k]: (r[k] ?? 0) + q }), { ...a } as Record<string, number>);
  return { ...e, simulation: { ...s, stocks: [{ ...s.stocks[0]!, contenu: somme(s.stocks[0]!.contenu, c) }, ...s.stocks.slice(1)], bilan: { ...s.bilan, depart: somme(s.bilan.depart, c) } } };
};
/** Une maison finie de cinq mètres sur quatre, et sa rallonge de trois mètres au nord, à peine commencée. */
function rallonge(): { finie: EtatJeu; e: EtatJeu; dedans: { x: number; y: number }; neuve: { x: number; y: number }; o: { x: number; y: number } } {
  const { e: e0, d } = avec();
  const [x, y] = [d.x + 12, d.y + 14];
  let e = ok(tracerPiece(ok(S.activerOuvrages(e0)).etat, { x, y }, { x: x + 5, y: y + 4 })).etat;
  e = riche(pret(ok(M.poserOuvertureAuPoint(e, 'porte', { x: x + 2.5, y: y + 4 }, 1)).etat), { bois: 700, pierre: 300, planches: 200, clous: 100, pain: 120, paille: 700 });
  const plus = ok(tracerPiece(e, { x, y: y - 3 }, { x: x + 5, y })).etat;
  return { finie: e, e: S.avancer(plus, 0.1), dedans: { x: x + 2.5, y: y + 2 }, neuve: { x: x + 2.5, y: y - 1.5 }, o: { x, y } };
}
const finir = (e: EtatJeu, max = 60): EtatJeu => { for (let i = 0; i < max * 4 && e.simulation!.chantiers.length; i++) e = S.avancer(e, 6); expect(e.simulation!.chantiers).toEqual([]); return e; };

describe('une rallonge en chantier', () => {
  it('reçoit la pluie ; l’ancienne partie, non ; finie, les deux sont au sec', () => {
    const { e, dedans, neuve } = rallonge();
    expect([dedans, neuve].map((p) => sousUnToit(ouvrir(e), p))).toEqual([true, false]);
    expect([dedans, neuve].map((p) => sousUnToit(ouvrir(finir(e)), p))).toEqual([true, true]);
  });
  it('sous l’orage, on s’abrite dans l’ancienne partie, jamais dans la neuve', () => {
    const { e, neuve } = rallonge();
    let jour = 96;
    while (cielDu(e.carte!.graine, jour).temps !== 'orage') jour++;
    const c = cielDu(e.carte!.graine, jour);
    let r = auJour(avecSim(e, { meteo: { depuis: 0 } }), jour, c.debut + 1);
    r = avecSim(r, { personnes: r.simulation!.personnes.map((p) => ({ ...p, x: neuve.x, y: neuve.y, chemin: [], besoins: { ...p.besoins, faim: 0, sommeil: 0, froid: 0 } })) });
    const lieux = new Set<string>();
    for (let k = 0; k < 90; k++) { r = S.avancer(r, 1 / 60); const p = r.simulation!.personnes[0]!; if (p.activite.genre === 's_abriter' && p.activite.etape === 'faire') lieux.add(maisonOu(ouvrir(r), p)?.id ?? 'dehors'); }
    expect([...lieux]).toEqual([e.maisons[0]!.id]);
  });
  it('un trophée au mur que l’on tire se voit sur l’ancien mur pendant les travaux, puis sur le neuf ; jamais dehors', () => {
    const { finie, o } = rallonge();
    // Un trophée au mur du nord, du côté de la salle.
    const avant = batiTout(ok(M.poserMeuble(finie, { type: 'trophee_chasse', point: { x: o.x + 1.2, y: o.y + 0.3 }, angle: 0 })).etat);
    const vu = (e: EtatJeu) => { const q = S.pourDessin(e); const m = q.meubles.find((x) => x.type === 'trophee_chasse')!; return { ...M.poseMonde(q, m), dedans: !!M.pieceSous(q, M.poseMonde(q, m)), decroche: M.objetsDecroches(q).has(m.id) }; };
    const la = vu(avant);
    expect(la).toMatchObject({ dedans: true, decroche: false });
    const h = avant.maisons[0]!;
    for (const [recul, y] of [[-3, o.y - 3], [1, o.y + 1]] as const) {
      const tire = ok(tirerCote(avant, h.id, h.pieces[0]!.id, 0, -recul)).etat;
      let e = S.avancer(tire, 0.1);
      expect(e.simulation!.chantiers.some((c) => c.genre === 'maison') || recul > 0).toBe(true);
      const pendant = vu(e);
      if (recul < 0) {
        expect(pendant).toMatchObject({ dedans: true, decroche: false });
        expect(Math.hypot(pendant.x - la.x, pendant.y - la.y)).toBeLessThan(0.05);
        // L'aperçu du geste montre la maison telle qu'on la veut ; le même état rend le même objet.
        expect(S.pourDessin(e)).toBe(S.pourDessin(e));
      }
      e = finir(e);
      expect(vu(e)).toMatchObject({ dedans: true, decroche: false });
      expect(Math.abs(vu(e).y - y)).toBeLessThan(0.5);
    }
  });
  it('le devis d’un mur que l’on tire ne demande à la caravane que ce qui s’ajoute', () => {
    const n = peupler(M.nouvellePartieCarte({ taille: 'petite', graine: 7 }));
    const { x, y } = n.simulation!.personnes[0]!;
    const o = { x: Math.round(x) - 15, y: Math.round(y) + 4 };
    let e = ok(tracerPiece(n, o, { x: o.x + 7, y: o.y + 6 })).etat;
    e = batiTout(ok(M.poserOuvertureAuPoint(e, 'porte', { x: o.x + 5, y: o.y + 6 }, 1)).etat);
    const h = e.maisons[0]!;
    expect(e.simulation!.caravane!.lot.mur).toBe(16);
    const dits = (q: EtatJeu) => compterPieces(q, q.maisons[0]!, h.id).map((c) => c.texte.replaceAll('\u00a0', ' '));
    expect(dits(e)).toEqual([]);
    const tire = ok(tirerCote(e, h.id, h.pieces[0]!.id, 0, 3)).etat;
    // Le toit déborde des murs : trois mètres de plus en font un peu plus de 21 m².
    expect(dits(tire)).toEqual(['6 sur 16 m', expect.stringMatching(/^2\d(,\d)? sur 14 m²$/)]);
    expect(dits(S.avancer(tire, 1))).toEqual(dits(tire));
  });
  it('un casier posé dans la partie neuve attend qu’elle soit finie, puis se fait', () => {
    const { e, neuve, o } = rallonge();
    // Une porte entre les deux : sans elle, personne n'y entrerait.
    const r = ok(M.poserMeuble(ok(M.poserOuvertureAuPoint(e, 'porte', { x: o.x + 2.5, y: o.y }, 1)).etat, { type: 'casier_bois', point: neuve, angle: 0 })).etat;
    const id = r.meubles.at(-1)!.id;
    const peu = S.avancer(r, 1);
    expect(S.estFait(peu, id)).toBe(false);
    // Il se fabrique ailleurs en attendant ; c'est pour le mettre en place qu'il attend.
    expect(attenteDePose(peu, { ...peu.simulation!.chantiers.find((c) => c.id === id)!, etape: 'pose' })).toBe('Ce meuble attend que la rallonge soit finie.');
    const f = finir(r);
    expect(S.estFait(f, id)).toBe(true);
    expect(S.reserveDe(f, id)).not.toBeNull();
    verifierComptes(f);
  });
  it('démolir l’ancien mur du dehors, devenu mitoyen, pendant les travaux : la maison reste habitable et le chantier finit', () => {
    const { e, dedans, o } = rallonge();
    const h = e.maisons[0]!;
    const mur = M.mursSous(e, { x: o.x + 2.5, y: o.y }, { tolerance: 0.3 }).find((x) => x.maisonId === h.id) as { murId: string } | undefined;
    expect(mur).toBeDefined();
    let r = ok(M.supprimerMur(e, h.id, mur!.murId)).etat;
    expect(r.maisons).toHaveLength(1);
    expect(r.maisons[0]!.pieces).toHaveLength(1);
    r = S.avancer(r, 1);
    expect(sousUnToit(ouvrir(r), dedans)).toBe(true);
    expect(maisonOu(ouvrir(r), { ...r.simulation!.personnes[0]!, ...dedans })?.id).toBe(h.id);
    r = finir(r);
    expect(S.pourDessin(r)).toBe(r);
    verifierComptes(r);
  });
});

describe('avec les familles', () => {
  it('une famille logée dans ta maison y vit et y dort pendant que tu l’agrandis ; une maison rachetée en plein chantier se finit', () => {
    const { e } = rallonge();
    const h = e.maisons[0]!;
    // Saisie, puis rachetée, les travaux en cours.
    const saisie = avecSim(e, { pieces: 9000, familles: { familles: [], venues: 0, prochaine: 9e6, laissees: [{ id: 'laissee-saisie-1', numero: 1, de: 'prêteurs', depuis: e.simulation!.pas, maison: h, meubles: [], exterieurs: [], traces: [], terre: { facon: 'maison', maisonId: h.id, vendue: true, prix: 40, depuis: 0 } }] } as unknown as S.EtatFamilles });
    let r = S.avancer(saisie, 24);
    r = ok(S.racheterMaison(r, 'laissee-saisie-1')).etat;
    expect(r.simulation!.familles!.laissees ?? []).toHaveLength(0);
    r = finir(r, 90);
    expect(r.maisons[0]!.pieces).toHaveLength(2);
  });
  it('leur pièce de plus, un an après, laisse leur maison entière et habitée', () => {
    let e = decaler(unVillage(2), 46);
    e = avecSim(e, { familles: { ...e.simulation!.familles!, familles: e.simulation!.familles!.familles.map((f) => ({ ...f, bourse: 900, caractere: 'depensier' as const })) } });
    for (let j = 0; j < 100; j++) {
      e = S.avancer(e, 24);
      for (const f of e.simulation!.familles!.familles) {
        if (f.etape !== 'installee' || !f.maison) continue;
        const nuit = S.gens({ ...e, horloge: { ...e.horloge, heure: 2 } }).filter((g) => g.famille === f.id);
        for (const g of nuit) expect(g.lieu, `${g.nom}, jour ${j}`).toBe('dedans');
      }
    }
    expect(Math.max(...e.simulation!.familles!.familles.map((f) => f.maison?.pieces.length ?? 0))).toBeGreaterThan(1);
  });
});

describe('scier des planches', () => {
  const D = domaine();
  const p = (x: number, y: number) => ({ x: D.o.x + x, y: D.o.y + y });
  it('depuis une aire de dépôt où sont des bûches ; les planches y reviennent toutes seules', () => {
    let e = donner(sansSouci(vider({ ...D.e, horloge: { ...D.e.horloge, heure: 8, vitesse: 1 } })), 'outils', 5, p(28, 24));
    e = ok(M.poserExterieur(e, { type: 'aire_depot', point: p(34, 16) })).etat;
    const id = e.exterieurs.at(-1)!.id;
    e = S.avancer(batiTout(e), 1 / 60);
    e = avecSim(e, { stocks: e.simulation!.stocks.map((s) => (s.objetId === id ? { ...s, contenu: { bois: 20 } } : s)), personnes: e.simulation!.personnes.map((q) => ({ ...q, autonome: true, ...p(30, 18), chemin: [] })) });
    const ligne = ficheDe(e, { exterieurId: id })?.lignes.find((l) => l.id === 'scier');
    expect(ligne?.vers).toEqual({ scier: `k:${id}` });
    e = ok(S.ordonner(e, S.ID_JOUEUR, { genre: 'scier', quantite: 6, de: `k:${id}` })).etat;
    const aire = () => e.simulation!.stocks.find((s) => s.objetId === id)!.contenu.planches ?? 0;
    for (let h = 0; h < 30 && aire() < 6; h++) e = S.avancer(e, 1);
    expect(aire()).toBeGreaterThanOrEqual(6);
  });
  it('l’orage l’interrompt, et l’ordre reprend ensuite ; une partie de chasse à la suite se fait après', () => {
    const q = paysDeChasse({ jour: 20 });
    let jour = 96;
    while (cielDu(q.e.carte!.graine, jour).temps !== 'orage' || jour % 48 < 12 || jour % 48 >= 36) jour++;
    const c = cielDu(q.e.carte!.graine, jour);
    let e = auJour(avecSim(equiper(donner(q.e, 'bois', 60, { x: q.logis.x + 14, y: q.logis.y }), 'fronde'), { meteo: { depuis: 0 } }), jour, c.debut - 0.5);
    e = avecSim(e, { personnes: e.simulation!.personnes.map((x) => ({ ...x, x: q.logis.x + 13, y: q.logis.y, chemin: [], besoins: { ...x.besoins, faim: 0, sommeil: 0 } })) });
    const tas = e.simulation!.stocks.find((s) => s.genre === 'sol' && (s.contenu.bois ?? 0) > 0 && Math.abs(s.x - q.logis.x - 14) < 3)!;
    e = ok(S.ordonner(e, S.ID_JOUEUR, { genre: 'scier', quantite: 12, de: tas.id })).etat;
    const g = legroupe(e, 'oiseau')!;
    e = ok(S.ordonner(e, S.ID_JOUEUR, { genre: 'chasser', groupe: g.id, moyen: 'fronde' }, { file: true })).etat;
    const vus = new Set<string>();
    const avant = S.quantiteDe(e, 'planches');
    for (let k = 0; k < 60 * 30 && chasseDe(e).essais === 0; k += 5) { e = S.avancer(e, 5 / 60); vus.add(e.simulation!.personnes[0]!.activite.genre); }
    expect(vus).toContain('s_abriter');
    expect(S.quantiteDe(e, 'planches') + (e.simulation!.personnes[0]!.porte.planches ?? 0) - avant).toBeGreaterThanOrEqual(12);
  });
});
