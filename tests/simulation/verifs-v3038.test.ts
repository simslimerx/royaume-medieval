import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import type { EtatJeu } from '../../src/jeu/contrat';
import * as M from '../../src/modele';
import * as S from '../../src/simulation';
import { nouvellePersonne } from '../../src/simulation/gens';
import { tracerPiece } from '../modele/outils';
import { accueillant, brancher, nouvelle, ok, pret } from './joueur';

/** Les trois gênants et le mineur du huitième rapport de vérification, rejoués. */
brancher();
S.lecturesSeveres(true);
const vide = { besoins: { faim: 0, sommeil: 0, froid: 0, repos: 0 }, activite: { genre: 'oisif' as const, etape: 'faire' as const }, chemin: [], porte: {} };

describe('le marchand s’installe, maisons ou pas', { timeout: 600_000 }, () => {
  /** `n` petites maisons bâties, en cercle autour de chez soi. */
  function village(graine: number, n: number): EtatJeu {
    let e = accueillant(graine);
    const p = e.simulation!.personnes[0]!;
    let faites = 0;
    for (let k = 0; k < 400 && faites < n; k++) {
      const [a, r] = [k * 0.7, 5 + k * 0.05];
      const o = { x: Math.round(p.x + Math.cos(a) * r), y: Math.round(p.y + Math.sin(a) * r) };
      const t = tracerPiece(e, o, { x: o.x + 4, y: o.y + 3 }, { mur: 'bois', toit: 'chaume', sol: 'terre_battue' });
      const q = t.ok ? M.poserOuvertureAuPoint(t.etat, 'porte', { x: o.x + 2, y: o.y + 3 }, 1, undefined, 'porte_planches') : t;
      if (q.ok) [e, faites] = [q.etat, faites + 1];
    }
    return pret(e);
  }
  it.each([1, 3, 10])('%i maisons : l’étal est là dans les vingt-quatre pays', (n) => {
    const sans: string[] = [];
    for (let g = 1; g <= 24; g++) {
      let e = village(g, n);
      e = { ...e, horloge: { ...e.horloge, jour: 3, heure: 5 }, simulation: { ...e.simulation!, personnes: e.simulation!.personnes.map((p) => ({ ...p, autonome: false })) } };
      let v: S.Gens | undefined;
      for (let i = 0; i < 2 * 24 * 7 && !v; i++) { e = S.avancer(e, 0.5); v = S.gens(e).find((x) => x.etal === 'tenir'); }
      const h = v?.halte ?? v?.halteReduite;
      if (!h) { sans.push(`pays ${g} : ${v ? 'debout' : 'pas arrivé'}`); continue; }
      for (const m of e.maisons) for (const c of M.contoursMonde(m)) for (const p of c) expect(p.x > h.x - 1.7 && p.x < h.x + 1 && p.y > h.y - 0.6 && p.y < h.y + 2, `pays ${g}, dans une maison`).toBe(false);
    }
    expect(sans).toEqual([]);
    // Au pays 13, la route fait douze heures : arrivé à 17 h, il reste quand même trois heures.
  });
});

describe('dormir', { timeout: 60_000 }, () => {
  /** Une maison à un seul lit, `huttes` huttes à côté, et un ouvrier. */
  function logis(huttes: number, jour = 20): EtatJeu {
    let e = nouvelle(1);
    const d = M.carteDe(e)!.depart;
    e = ok(tracerPiece(e, { x: d.x + 16, y: d.y + 10 }, { x: d.x + 21, y: d.y + 14 }, { mur: 'bois', toit: 'chaume', sol: 'terre_battue' })).etat;
    e = ok(M.poserOuvertureAuPoint(e, 'porte', { x: d.x + 19, y: d.y + 14 }, 1, undefined, 'porte_planches')).etat;
    e = ok(M.poserMeuble(e, { type: 'lit_planches', point: { x: d.x + 17.2, y: d.y + 11.4 }, angle: 0 })).etat;
    for (let k = 0; k < huttes; k++) e = ok(M.poserExterieur(e, { type: 'hutte_branches', point: { x: d.x + 25 + k * 4, y: d.y + 18 } })).etat;
    e = pret(e);
    const s = e.simulation!;
    const j = s.personnes[0]!;
    const aide: S.Personne = { ...nouvellePersonne({ id: 'aide', nom: 'Aubin', statut: 'solde', vocation: 'paysan', metiers: { paysan: 1 }, x: d.x + 20, y: d.y + 17 }), contrat: { salaire: 0, payeJusqua: 1e9, depuis: 0, abrite: 0 } };
    return { ...e, horloge: { ...e.horloge, jour, heure: 20.5 }, simulation: { ...s, personnes: [{ ...j, x: d.x + 19, y: d.y + 16 }, aide].map((p) => ({ ...p, besoins: { faim: 0, sommeil: 0.6, froid: 0, repos: 0.3 } })) } };
  }
  const nuit = (e: EtatJeu): readonly S.Gens[] => S.gens(S.avancer(e, 4));
  it('un lit pour l’un, une hutte pour l’autre, et non le sol de la maison', () => {
    const [moi, lui] = nuit(logis(2)) as [S.Gens, S.Gens];
    expect([moi.phrase, lui.phrase].sort()).toEqual(['Dort dans sa hutte', 'Dort dans son lit']);
    expect([moi, lui].find((g) => g.abri)).toBeDefined();
  });
  it('sans hutte, il dort par terre dans la maison, couché, les mains vides', () => {
    const g = nuit(logis(0));
    const lui = g.find((x) => /par terre/.test(x.phrase))!;
    expect(lui.lieu).toBe('dedans');
    expect(lui.dessin.pose).toBe('dormir');
    expect(lui.dessin.objetPorte ?? null).toBeNull();
  });
  it('l’hiver, un toit vaut mieux qu’une hutte', () => {
    expect(nuit(logis(2, 42)).filter((g) => g.abri)).toEqual([]);
  });
});

describe('personne ne reste planté sur un chantier', { timeout: 600_000 }, () => {
  const base = readFileSync(new URL('./pays/maison-equipe.json', import.meta.url), 'utf8');
  it.each([0, 1, 2])('avec %i ouvriers, seize départs : jamais une demi-heure sans bouger ni travailler', (n) => {
    const plantes: string[] = [];
    const plan = M.PLANS.find((p) => p.id === 'chaumiere_simple')!;
    for (const heure of [6, 8, 11, 14]) for (const pos of [{ x: 112, y: 100 }, { x: 113, y: 104 }, { x: 110, y: 91 }, { x: 98, y: 92 }]) {
      const e0 = JSON.parse(base) as EtatJeu;
      const s = e0.simulation!;
      const { poste: _p, perche: _q, ...joueur } = s.personnes[0]!;
      const { poste: _r, perche: _t, ...ouvrier } = s.personnes[1]!;
      const simulation: S.Simulation = {
        ...s, pas: Math.floor(s.pas / 1440) * 1440 + heure * 60, stocks: s.stocks.map((x, i) => (i ? x : { ...x, contenu: { ...x.contenu, bois: 400, pierre: 200, planches: 60, paille: 400, pain: 600 } })),
        personnes: [{ ...joueur, ...vide, x: 104.5, y: 100.5 }, ...Array.from({ length: n }, (_, i) => ({ ...ouvrier, ...vide, id: `j-${i}`, nom: `J${i}`, x: 104.5 + (i % 3), y: 105.5 }))],
      };
      let e = ok(M.poserPlan({ ...e0, horloge: { ...e0.horloge, heure }, simulation }, { ...plan, meubles: [] }, pos)).etat;
      const id = e.maisons.at(-1)!.id;
      const vus = new Map<string, { ou: string; n: number }>();
      for (let t = 0; t < 1440 * 12 && (t < 30 || S.chantierDe(e, id)); t += 5) {
        e = S.avancer(e, 5 / 60);
        for (const p of e.simulation!.personnes) {
          const ou = `${p.x.toFixed(1)},${p.y.toFixed(1)}`;
          const v = vus.get(p.id);
          const fige = v?.ou === ou && !p.perche && (p.activite.genre === 'travailler' || p.activite.genre === 'porter') && p.activite.etape !== 'faire';
          const suite = { ou, n: fige ? v!.n + 5 : 0 };
          vus.set(p.id, suite);
          if (suite.n === 30) plantes.push(`${heure} h, ${pos.x},${pos.y} : ${p.nom} à ${ou}`);
        }
      }
      expect(S.chantierDe(e, id), `${heure} h, ${pos.x},${pos.y}`).toBeNull();
    }
    expect(plantes).toEqual([]);
  });
});
