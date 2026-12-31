import { describe, expect, it, vi } from 'vitest';
import { guesOuverts, retenirGues } from '../../src/carte/gues';
import { constructible } from '../../src/carte/lecture';
import { avecSim, batiTout, donner, engager } from '../../src/jeu/banc/ferme';
import type { EtatJeu } from '../../src/jeu/contrat';
import { allumer } from '../../src/jeu/interface/morceaux';
import { essaiPont } from '../../src/jeu/interface/outils/pont';
import * as M from '../../src/modele';
import { ajouterPlages, plagesDe } from '../../src/modele/masque';
import type { Vec } from '../../src/rendu/contrat';
import * as S from '../../src/simulation';
import { pontsEnService } from '../../src/simulation/troncons';
import { brancher, nouvelle, ok, rect } from './joueur';

/**
 * Un jeune arbre ou un puits de l'autre côté de l'eau. Sans passage, personne n'y va et l'ordre dit « bâtis un pont » ; dès que le pont de Construire
 * (`essaiPont`, le vrai geste) est là, ou que le gué rouvre, on traverse et l'on arrose.
 */
brancher();
vi.setConfig({ testTimeout: 120_000 });
const EMPLOYE = 'ouvrier';
const PONT = 'Cet arbre est de l’autre côté de l’eau ou de la montagne : bâtis un pont.';
interface Lieu { e: EtatJeu; arbre: string; /** `d` mètres après la rive de départ, `c` de côté. */ en: (d: number, c?: number) => Vec; large: number; jour: number }
const lui = (e: EtatJeu): S.Personne => e.simulation!.personnes.find((p) => p.id === EMPLOYE)!;
const ordre = (l: Lieu, e = l.e): string => { const r = S.ordonner(e, S.ID_JOUEUR, { genre: 'arroser_arbre', exterieurId: l.arbre }); return r.ok ? '' : r.raison; };
const poser = (e: EtatJeu, type: string, point: Vec): { e: EtatJeu; id: string } => { const r = ok(M.poserExterieur(e, { type, point })).etat; return { e: r, id: r.exterieurs.at(-1)!.id }; };
/** Un seul employé, le joueur qui ne fait rien, un pommier assoiffé ; ce jour-là, à sept heures. */
function preparer(e0: EtatJeu, en: Lieu['en'], large: number, puits: number, pommier: number, jour: number): Lieu {
  const p = poser(e0, 'puits', en(puits, -5));
  const a = poser(p.e, 'pommier', en(pommier, 3));
  let e = batiTout(a.e);
  const s = e.simulation!;
  e = { ...avecSim(e, { pas: jour * 1440 + 420, travailSeul: false, faits: s.faits!.map((f) => (f.id === a.id ? { ...f, plante: (jour - 40) * 1440 } : f)), jeunes: [{ id: a.id, mouille: jour * 1440, retard: 0 }], personnes: s.personnes.map((q) => ({ ...q, ...en(-6), chemin: [] })) }), horloge: { ...e.horloge, jour, heure: 7 } };
  return { e: donner(engager(e, 'paysan', en(-6, 2), EMPLOYE), 'pain', 60, en(-9)), arbre: a.id, en, large, jour };
}
/**
 * Deux rives d'une vraie rivière que seuls des gués réunissent. Le terrain des deux côtés est donné d'office : le jeu ne vend que de proche en proche, par la
 * terre ferme. `gues` : faux, le pays n'en a aucun.
 */
function riviere(o: { gues?: boolean; puits?: 'ici' | 'la'; arbre?: 'ici' | 'la'; jour?: number; prix?: boolean } = {}): Lieu {
  let e = allumer(nouvelle(7, 'moyenne'), true);
  const carte = M.carteDe(e)!;
  retenirGues(carte, o.gues ? guesDuPays : []);
  if (o.prix) e = ok(S.activerOuvrages(e)).etat;
  const large = 7;
  const en = (d: number, c = 0): Vec => ({ x: 198.5 - d, y: 213.5 + c });
  const cases = rect(165, 187, 60, 52).filter((c) => constructible(carte, c.x, c.y));
  e = { ...e, carte: { ...e.carte!, possede: ajouterPlages(e.carte!.possede, plagesDe(cases, carte.cote, carte.cote)) } };
  for (const { bx, by } of M.blocsVisibles(e, { x0: 165, y0: 187, x1: 225, y1: 239 })) for (const s of M.sauvagesDuBloc(e, bx, by)) if (s.x > 165 && s.x < 225 && s.y > 187 && s.y < 239) { const r = M.enleverSauvage(e, s.id); if (r.ok) e = r.etat; }
  const cote = (x: 'ici' | 'la'): number => (x === 'ici' ? -9 : large + 9);
  return preparer(e, en, large, cote(o.puits ?? 'la'), cote(o.arbre ?? 'la'), o.jour ?? 100);
}
const guesDuPays = await (async () => { const { guesDe } = await import('../../src/carte/gues'); return guesDe(M.carteDe(nouvelle(7, 'moyenne'))!); })();
/** Heures avant que quelqu'un verse vraiment sur l'arbre (la pluie ne compte pas) ; −1 : jamais. */
function verse(l: Lieu, e: EtatJeu, heures: number): { h: number; e: EtatJeu; minutes: number; traverse: boolean } {
  let [minutes, traverse] = [0, false];
  for (let k = 1; k <= heures * 60; k++) {
    const eau = e.simulation!.jeunes?.find((j) => j.id === l.arbre)?.mouille ?? 0;
    e = S.avancer(e, 1 / 60);
    const la = e.simulation!.personnes.filter((p) => p.activite.cle?.startsWith('w:arbre'));
    minutes += la.length;
    traverse ||= Math.hypot(lui(e).x - l.en(l.large + 9).x, lui(e).y - l.en(l.large + 9).y) < 12;
    if (la.some((p) => p.activite.etape === 'faire') && (e.simulation!.jeunes?.find((j) => j.id === l.arbre)?.mouille ?? 0) > eau) return { h: k / 60, e, minutes, traverse };
  }
  return { h: -1, e, minutes, traverse };
}
/** La terre de l'arbre est sèche depuis ce matin. */
const secher = (l: Lieu, e: EtatJeu): EtatJeu => avecSim(e, { jeunes: e.simulation!.jeunes!.map((j) => (j.id === l.arbre ? { ...j, mouille: Math.floor(M.jourDe(e)) * 1440 } : j)) });
const ponter = (l: Lieu, e = l.e): EtatJeu => ok(essaiPont(e, l.en(-3), l.en(l.large + 3), 'bois', 2)).etat;

describe('l’arbre et l’eau de l’autre côté d’une rivière', () => {
  it('l’arbre et le puits là-bas : refusé, personne ne bouge ; le pont bâti, il traverse et arrose', () => {
    const l = riviere();
    expect(ordre(l)).toBe(PONT);
    const sans = verse(l, l.e, 8);
    expect(sans).toMatchObject({ h: -1, minutes: 0, traverse: false });
    // Le pont vient après des heures d'attente : rien de ce que l'on avait retenu ne l'empêche de servir.
    const pont = ponter(l, sans.e);
    expect(ordre(l, pont)).toBe('');
    for (const x of [ponter(l), secher(l, pont)]) {
      const r = verse(l, x, 24);
      expect(r.h).toBeGreaterThan(0);
      expect(r.traverse).toBe(true);
    }
  });
  it('l’arbre ici, le seul puits là-bas : il traverse pour l’eau ; et l’inverse', () => {
    const passe = (o: Parameters<typeof riviere>[0]): boolean => { const l = riviere(o); return verse(l, ponter(l), 6).h > 0; };
    expect(passe({ arbre: 'ici', puits: 'la' })).toBe(true);
    expect(passe({ arbre: 'la', puits: 'ici' })).toBe(true);
  });
  it('sur ordre, le personnage y va aussi', () => {
    const l = riviere();
    let e = ok(S.ordonner(ponter(l), S.ID_JOUEUR, { genre: 'arroser_arbre', exterieurId: l.arbre })).etat;
    e = avecSim(e, { personnes: e.simulation!.personnes.filter((p) => p.id !== EMPLOYE) });
    let fait = false;
    for (let k = 0; k < 360 && !fait; k++) { e = S.avancer(e, 1 / 60); const p = e.simulation!.personnes[0]!; fait = p.activite.etape === 'faire' && p.activite.cle === `w:arbre/${l.arbre}`; }
    expect(fait).toBe(true);
  });
  it('pas que pour l’eau : la coupe d’un arbre de là-bas attend le pont, puis commence', () => {
    const l = riviere();
    const chene = poser(l.e, 'chene', l.en(l.large + 9, 9));
    const e = ok(S.designer(batiTout(chene.e), { genre: 'abattre', exterieurId: chene.id })).etat;
    const coupe = (x: EtatJeu): number => S.avancer(x, 8).simulation!.taches.find((t) => t.exterieurId === chene.id)!.fait;
    expect(coupe(e)).toBe(0);
    expect(coupe(ponter(l, e))).toBeGreaterThan(1);
  });
  it('le pont enlevé, on ne passe plus', () => {
    const l = riviere();
    const { ponts: _ponts, dallages: _dallages, ...sans } = ponter(l);
    expect(ordre(l, sans as EtatJeu)).toBe(PONT);
  });
  it('quand un pont se paie et se bâtit : posé, il ne sert pas encore ; fini, il sert', () => {
    const l = riviere({ prix: true });
    const pose = ponter(l);
    expect(ordre(l, pose)).toBe(PONT);
    expect(verse(l, pose, 1).h).toBe(-1);
    // Bâti pour de bon, par lui, avec ce qu'il faut sur la rive.
    let e = donner(donner(donner(pose, 'bois', 60, l.en(-8, 2)), 'planches', 60, l.en(-8, 4)), 'clous', 30, l.en(-8, -2));
    e = engager(e, 'charpentier', l.en(-5), 'charpentier');
    e = avecSim(e, { personnes: e.simulation!.personnes.map((p) => (p.contrat ? { ...p, contrat: { ...p.contrat, abrite: 1e9 } } : p)) });
    const mien = e.ponts!.at(-1)!.id;
    let jours = 0;
    for (; jours < 12 && !pontsEnService(e).some((p) => p.id === mien); jours += 1 / 24) e = S.avancer(e, 1);
    expect(jours).toBeLessThan(12);
    expect(verse(l, secher(l, e), 24).h).toBeGreaterThan(0);
  });
});

describe('le gué, fermé par l’hiver puis rouvert', () => {
  it('au dégel, l’arbre a soif et le gué est encore fermé : on attend ; rouvert, on traverse et l’on arrose', () => {
    const l = riviere({ gues: true, jour: 97 });
    expect(guesOuverts(M.climatDe(l.e))).toBe(false);
    expect(ordre(l)).toBe('Cet arbre est de l’autre côté du gué, fermé par l’hiver : bâtis un pont, ou attends le redoux.');
    let { e } = l;
    let ouvert = -1;
    for (let h = 0; h < 48 && ouvert < 0; h++) {
      const r = verse(l, e, 1);
      expect(r.h > 0 && !guesOuverts(M.climatDe(r.e))).toBe(false);
      e = r.e;
      if (guesOuverts(M.climatDe(e))) ouvert = h;
    }
    expect(ouvert).toBeGreaterThan(0);
    // De nouveau sec, si la pluie est passée par là.
    expect(verse(l, secher(l, e), 24).h).toBeGreaterThan(0);
  });
  it('le même matin, un pont le remplace', () => {
    const l = riviere({ gues: true, jour: 97 });
    expect(ordre(l, ponter(l))).toBe('');
    expect(verse(l, ponter(l), 8).h).toBeGreaterThan(0);
  });
});

describe('un îlot entouré de douves, chez soi, sans terrain forcé', () => {
  it('les douves le coupent ; le pont par-dessus le canal le rend', () => {
    let e = allumer(nouvelle(1), true);
    const d = M.carteDe(e)!.depart;
    const o = { x: Math.floor(d.x) + 24, y: Math.floor(d.y) + 20 };
    for (const { bx, by } of M.blocsVisibles(e, { x0: o.x - 25, y0: o.y - 16, x1: o.x + 16, y1: o.y + 16 })) for (const s of M.sauvagesDuBloc(e, bx, by)) if (Math.abs(s.x - o.x) < 25 && Math.abs(s.y - o.y) < 16) { const r = M.enleverSauvage(e, s.id); if (r.ok) e = r.etat; }
    const cases = rect(o.x - 12, o.y - 12, 25, 25).filter((c) => !M.estAMoi(e, c.x, c.y));
    if (cases.length) e = ok(M.agrandirTerrain(e, cases)).etat;
    // De la terre ferme (`d` négatif) vers l'îlot : douves de trois mètres de large, à neuf mètres du milieu.
    const l = preparer(e, (k, c = 0) => ({ x: o.x + 0.5 - 12 + k, y: o.y + 0.5 + c }), 3, 12, 12, 100);
    const eau = rect(o.x - 11, o.y - 11, 23, 23).filter((c) => Math.max(Math.abs(c.x - o.x), Math.abs(c.y - o.y)) > 8);
    const douves = avecSim(l.e, { terrassement: { ...l.e.simulation!.terrassement!, canaux: eau.map((c) => ({ x: c.x, y: c.y, depuis: 0 })) } });
    expect(ordre(l)).toBe('');
    expect(ordre(l, douves)).toBe(PONT);
    expect(verse(l, douves, 6)).toMatchObject({ h: -1, minutes: 0 });
    const pont = ok(essaiPont(douves, l.en(-2), l.en(6), 'bois', 2)).etat;
    expect(ordre(l, pont)).toBe('');
    expect(verse(l, pont, 6).h).toBeGreaterThan(0);
  });
});
