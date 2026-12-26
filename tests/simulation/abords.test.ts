import { describe, expect, it } from 'vitest';
import type { EtatJeu, ExterieurPose } from '../../src/jeu/contrat';
import * as M from '../../src/modele';
import * as S from '../../src/simulation';
import { hacher } from '../../src/rendu/alea';
import { rectangle } from '../../src/rendu/formes';
import { penetration } from '../../src/modele/geometrie';
import { sansAbord } from '../../src/simulation/chantiers';
import { nouvellePersonne } from '../../src/simulation/gens';
import { ouvrir } from '../../src/simulation/monde';
import { accorder } from '../../src/simulation/temps';
import { raisonBlocage, tousLesTravaux } from '../../src/simulation/travaux';
import { tracerPiece } from '../modele/outils';
import { avec, brancher, ok, phrases, pret, rallier } from './joueur';

/** Les neuf objets neufs du chapitre 4 : posés, on peut toujours les bâtir ; sinon la pose les refuse, et un vieux chantier coincé le dit. */
brancher();
S.lecturesSeveres(true);
const DEHORS = ['meule_charbon', 'meule_briques', 'bas_fourneau', 'four_fondeur', 'puits_fortune', 'parc_minerai', 'appentis_charbon'];
const MEUBLES = ['ratelier_barres', 'ecrin_gemmes'];
const NEUF = [...DEHORS, ...MEUBLES];
const { e: E0, d } = avec();
const E = rallier(E0, { x: d.x + 34, y: d.y + 20 });
type P = { x: number; y: number };
/** Une plaine sans rien de sauvage, chez soi. */
const O: P = (() => {
  for (let y = Math.floor(d.y) + 7; y < d.y + 34; y++) for (let x = Math.floor(d.x) + 7; x < d.x + 32; x++) if (M.poserExterieur(E, { type: 'parc_minerai', point: { x, y } }).ok && [[-5, -4], [5, -4], [-5, 4], [5, 4]].every(([a, b]) => M.poserExterieur(E, { type: 'parc_minerai', point: { x: x + a!, y: y + b! } }).ok)) return { x, y };
  throw new Error('pas de place');
})();
const poser = (e: EtatJeu, type: string, point: P, angle = 0) => (DEHORS.includes(type) ? M.poserExterieur(e, { type, point, angle }) : M.poserMeuble(e, { type, point, angle }));
const contour = (e: EtatJeu, id: string): P[] => { const x = e.exterieurs.find((q) => q.id === id); if (x) return M.empriseObjet(x)!; const m = e.meubles.find((q) => q.id === id)!; const [p, t] = [M.poseMonde(e, m), M.tailleMeuble(m)]; return rectangle(p.x, p.y, t.l, t.h, p.angle); };
const neufs = (avant: EtatJeu, e: EtatJeu): string[] => [...e.exterieurs, ...e.meubles].map((x) => x.id).filter((id) => ![...avant.exterieurs, ...avant.meubles].some((x) => x.id === id));
/** Les phrases des chantiers coincés, une fois les chantiers ouverts : tous à la fois, puis tous bâtis sauf un. */
const coinces = (avant: EtatJeu, e: EtatJeu): string[] => {
  const ids = neufs(avant, e);
  return ids.flatMap((id) => {
    const finis = pret({ ...e, exterieurs: e.exterieurs.filter((x) => x.id !== id), meubles: e.meubles.filter((x) => x.id !== id) });
    const m = ouvrir({ ...finis, exterieurs: e.exterieurs, meubles: e.meubles });
    accorder(m, true);
    const c = m.sim.chantiers.find((x) => x.id === id);
    expect(c, id).toBeDefined();
    return sansAbord(m.etat, c!) ?? [];
  });
};
const tirer = (i: number, k: number): number => hacher(4243, i, k);

describe('la pose', () => {
  it('un bas fourneau ou un puits dans le parc à minerai : refusé, comme une meule ; à un mètre, accepté', () => {
    const e = ok(poser(E, 'parc_minerai', O)).etat;
    for (const type of NEUF.filter((t) => t !== 'parc_minerai')) for (const p of [O, { x: O.x + 1.5, y: O.y + 1 }]) {
      const r = poser(e, type, p);
      expect(r.ok, type).toBe(false);
      expect((r as { raison: string }).raison).toMatch(/occupe déjà cette place/);
    }
    expect(poser(e, 'bas_fourneau', { x: O.x + 4.5, y: O.y }).ok).toBe(true);
    // Et dans l'autre sens : le parc ne se pose pas sur ce qui est là.
    for (const type of NEUF) expect(poser(ok(poser(E, type, O)).etat, 'parc_minerai', O).ok, type).toBe(false);
  });
  it('entouré de tous côtés : refusé, avec la raison ; et l’on ne ferme pas le dernier côté d’un voisin', () => {
    const cotes = [[1.25, -3.2], [-1.25, 3.2], [-3.75, -0.8], [3.75, 0.8]] as const;
    let e = E;
    for (const [i, [x, y]] of cotes.entries()) {
      const t = { type: 'parc_minerai', modele: 0, graine: 1, id: `mur-${i}`, x: O.x + x, y: O.y + y, angle: 0 } as ExterieurPose;
      e = { ...e, exterieurs: [...e.exterieurs, t] };
    }
    const r = poser(e, 'puits_fortune', O);
    expect(r.ok).toBe(false);
    expect((r as { raison: string }).raison).toMatch(/un mètre libre/);
    const trois = { ...e, exterieurs: e.exterieurs.filter((x) => x.id !== 'mur-3') };
    const dedans = ok(poser(trois, 'puits_fortune', O)).etat;
    const ferme = poser(dedans, 'parc_minerai', { x: O.x + 3.75, y: O.y + 0.8 });
    expect(ferme).toMatchObject({ ok: false, raison: 'Il n’y aurait pas la place de se tenir à côté : laisse un mètre libre.' });
  });
  it('au hasard, collés deux à deux et contre un mur : ce qui est accepté ne se chevauche pas et se bâtit', { timeout: 120_000 }, () => {
    const mur = pret(ok(tracerPiece(E, { x: O.x - 4, y: O.y - 7 }, { x: O.x + 4, y: O.y - 3 })).etat);
    let [acceptes, refuses, n] = [0, 0, 0];
    for (const a of NEUF) for (const b of NEUF) for (let k = 0; k < 4; k++, n++) {
      const base = k % 2 ? mur : E;
      const angle = k < 2 ? 0 : tirer(n, 1) * Math.PI;
      const un = poser(base, a, k % 2 ? { x: O.x + (tirer(n, 2) - 0.5) * 5, y: O.y - 2.9 + tirer(n, 3) * 3 } : O, angle);
      if (!un.ok) { refuses++; expect(un.raison).toMatch(/^[A-ZÀ-Ü].*\.$/); continue; }
      const cap = tirer(n, 4) * 2 * Math.PI;
      const loin = tirer(n, 5) * 5;
      const id = neufs(base, un.etat)[0]!;
      const c = contour(un.etat, id);
      const milieu = { x: c.reduce((s, p) => s + p.x, 0) / c.length, y: c.reduce((s, p) => s + p.y, 0) / c.length };
      const deux = poser(un.etat, b, { x: milieu.x + Math.cos(cap) * loin, y: milieu.y + Math.sin(cap) * loin }, tirer(n, 6) * Math.PI);
      if (!deux.ok) { refuses++; expect(deux.raison).toMatch(/^[A-ZÀ-Ü].*\.$/); }
      else {
        acceptes++;
        const autre = neufs(un.etat, deux.etat)[0]!;
        const e = deux.etat;
        const surMeuble = MEUBLES.includes(a) && MEUBLES.includes(b);
        expect(penetration(c, contour(e, autre)).profondeur, `${a} et ${b}, tirage ${n}${surMeuble ? ' (meubles)' : ''}`).toBeLessThan(0.06);
        expect(coinces(base, e), `${a} et ${b}, tirage ${n}`).toEqual([]);
      }
    }
    expect(acceptes).toBeGreaterThan(60);
    expect(refuses).toBeGreaterThan(60);
  });
});

describe('un vieux chantier coincé', () => {
  /** Une partie d'avant ce refus : l'un dans l'autre, le parc déjà bâti. */
  const coince = (type: string): EtatJeu => {
    const avecParc = pret(ok(poser(E, 'parc_minerai', O)).etat);
    const s = avecParc.simulation!;
    const j = s.personnes[0]!;
    const aide = { ...nouvellePersonne({ id: 'aide', nom: 'Aubin', statut: 'solde', vocation: 'paysan', metiers: { paysan: 1, macon: 1, fondeur: 1, charpentier: 1, menuisier: 1, ebeniste: 1 }, x: j.x + 1, y: j.y }), contrat: { salaire: 0, payeJusqua: 1e9, depuis: s.pas, abrite: 1e9 } };
    const x = { id: 'coince', type, modele: 0, graine: 1, x: O.x, y: O.y, angle: 0 };
    const e = { ...avecParc, simulation: { ...s, personnes: [j, aide], stocks: [...s.stocks, { id: 'sol-900', genre: 'sol' as const, x: j.x + 2, y: j.y + 2, contenu: { bois: 60, planches: 40, pierre: 40, argile: 40, briques: 30, cuir: 2, paille: 20, fer: 4 } }] } };
    return MEUBLES.includes(type) ? { ...e, meubles: [...e.meubles, { ...x, maisonId: null } as never] } : { ...e, exterieurs: [...e.exterieurs, x] };
  };
  it.each(['meule_briques', 'bas_fourneau', 'four_fondeur', 'puits_fortune'])('%s dans le parc : une alerte et son remède, et l’ouvrier fait autre chose', { timeout: 60_000 }, (type) => {
    let e = S.avancer(coince(type), 0.1);
    const dit = /il n’y a pas la place de se tenir à côté pour le bâtir\. Dégage un côté, ou déplace-le\.$/;
    for (let h = 0; h < 12; h++) {
      e = S.avancer(e, 1);
      expect(phrases(e).filter((p) => dit.test(p)), `heure ${h}`).toHaveLength(1);
      for (const p of e.simulation!.personnes) expect(p.activite.cle ?? '').not.toMatch(/:coince$/);
      expect(e.simulation!.inaccessibles['c:coince']).toBeUndefined();
    }
    const m = ouvrir(e);
    expect(tousLesTravaux(m).filter((t) => /:coince$/.test(t.cle)).every((t) => dit.test(raisonBlocage(m, t)!))).toBe(true);
    // Déplacé : le chantier reprend, sans rien d'autre à faire.
    const libre = ok(M.deplacerExterieur(e, 'coince', { x: O.x + 6, y: O.y })).etat;
    expect(phrases(S.avancer(libre, 0.1)).some((p) => dit.test(p))).toBe(false);
  });
});
