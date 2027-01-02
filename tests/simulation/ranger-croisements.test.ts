import { describe, expect, it, vi } from 'vitest';
import { avecChasse, chasseDe, equiper, legroupe, paysDeChasse, poserLeJoueur } from '../../src/jeu/banc/chasse';
import { sousLeCiel } from '../../src/jeu/banc/ciel';
import { type P, avecSim } from '../../src/jeu/banc/ferme';
import { domaine, epandre, sansSouci, vider } from '../../src/jeu/banc/entrepots';
import type { EtatJeu } from '../../src/jeu/contrat';
import * as M from '../../src/modele';
import * as S from '../../src/simulation';
import { cielDu } from '../../src/simulation/meteo-ciel';
import { brancher, ok } from './joueur';

/** « Ranger ce qui traîne » avec les familles, la météo et la chasse. */
brancher();
vi.setConfig({ testTimeout: 120_000 });
const D = domaine();
const p = (x: number, y: number): P => ({ x: D.o.x + x, y: D.o.y + y });
const moi = (e: EtatJeu): S.Personne => e.simulation!.personnes.find((q) => q.statut === 'joueur')!;
const depart = (): EtatJeu => { const e = sansSouci(vider({ ...D.e, horloge: { ...D.e.horloge, heure: 8, vitesse: 1 } })); return avecSim(e, { personnes: e.simulation!.personnes.map((x) => (x.statut === 'joueur' ? { ...x, autonome: true, ...p(18, 16), chemin: [], activite: { genre: 'oisif', etape: 'faire' } } : x)) }); };
const parTerre = (e: EtatJeu, r: 'bois' | 'viande' | 'peaux'): number => e.simulation!.stocks.reduce((n, s) => n + (s.genre === 'sol' ? s.contenu[r] ?? 0 : 0), 0);
function suivre(e: EtatJeu, minutes: number, voir: (e: EtatJeu) => void | boolean = () => undefined): EtatJeu {
  for (let k = 0; k < minutes; k++) { e = S.avancer(e, 1 / 60); if (voir(e) === true) break; }
  return e;
}

it('il ne range rien chez une famille, et n’y prend rien', () => {
  const base = depart();
  const h = base.maisons[0]!;
  const milieu = M.versMonde(h, { x: h.pieces[0]!.contour.reduce((n, q) => n + q.x, 0) / h.pieces[0]!.contour.length, y: h.pieces[0]!.contour.reduce((n, q) => n + q.y, 0) / h.pieces[0]!.contour.length });
  const chez = (e: EtatJeu): EtatJeu => avecSim(e, { familles: { familles: [], venues: 0, laissees: [{ id: 'laissee-1', de: 'Brive', depuis: e.simulation!.pas, maison: h, meubles: [], exterieurs: [], traces: [], terre: { facon: 'maison', maisonId: h.id, depuis: 0 } }] } as unknown as S.EtatFamilles });
  const dedans = new Set(base.meubles.filter((m) => m.maisonId === h.id).map((m) => m.id));
  const e = suivre(epandre(epandre(chez(base), 'bois', 6, milieu), 'viande', 4, p(18, 12)), 300);
  expect(M.pieceSous(e, e.simulation!.stocks.find((s) => s.genre === 'sol' && (s.contenu.bois ?? 0) > 0)!)?.maison.id).toBe(h.id);
  expect(parTerre(e, 'bois')).toBe(6);
  for (const s of e.simulation!.stocks) if (s.objetId && dedans.has(s.objetId)) expect(s.contenu.viande ?? 0, s.id).toBe(0);
});
it('sous l’orage, il s’abrite d’abord ; il range une fois l’orage passé', () => {
  let jour = 96;
  const g = D.e.carte!.graine;
  while (cielDu(g, jour).temps !== 'orage') jour++;
  const c = cielDu(g, jour);
  const d = depart();
  const pas = d.simulation!.pas + Math.round((jour - (d.horloge.jour ?? 0)) * 1440 + (c.debut + 1 - d.horloge.heure) * 60);
  let e: EtatJeu = { ...avecSim(epandre(d, 'bois', 12, p(18, 12)), { pas, meteo: { depuis: 0 } }), horloge: { ...d.horloge, jour, heure: c.debut + 1 } };
  const vus = new Set<string>();
  e = suivre(e, 45, (x) => { vus.add(moi(x).activite.genre); });
  expect(vus).toContain('s_abriter');
  expect(vus).not.toContain('porter');
  e = suivre(e, Math.ceil((c.fin - e.horloge.heure) * 60) + 300);
  expect(parTerre(e, 'bois')).toBe(0);
});
describe('la chasse', () => {
  it('la prise que l’on rapporte n’est jamais par terre, et un trophée n’est pas un tas', () => {
    const { e, logis } = paysDeChasse({ jour: 20 });
    const pret = equiper(e, 'arc');
    const id = legroupe(pret, 'faisan')!.id;
    const part = (x: EtatJeu): EtatJeu => ok(S.ordonner(x, S.ID_JOUEUR, { genre: 'chasser', groupe: id, moyen: 'arc' })).etat;
    const la = poserLeJoueur(pret, chasseDe(part(pret)).sorties[0]!);
    for (let essais = 0; essais < 40; essais++) {
      let x = part(avecChasse(la, { essais }));
      for (let h = 0; h < 24 && chasseDe(x).sorties.length; h++) x = S.avancer(x, 1);
      if (!chasseDe(x).prises.faisan) continue;
      const avant = parTerre(x, 'viande');
      x = suivre(x, 600, (y) => { expect(parTerre(y, 'viande')).toBeLessThanOrEqual(avant); });
      expect(logis).toBeDefined();
      return;
    }
    throw new Error('jamais une prise');
  });
});
it('le foin coupé reste au pré tant qu’il n’est pas en bottes ; en bottes, il le rentre', () => {
  const { etats, pre } = sousLeCiel();
  const e = etats['veille']!;
  const sien = (x: EtatJeu) => x.simulation!.elevage!.pres.find((q) => q.id === pre)!;
  expect(sien(e).phase).toBe('seche');
  const seul = avecSim(e, { personnes: e.simulation!.personnes.filter((x) => x.statut === 'joueur').map((x) => ({ ...x, autonome: true })) });
  const foin = (x: EtatJeu): number => x.simulation!.stocks.reduce((n, s) => n + (s.contenu.fourrage ?? 0), 0) + (moi(x).porte.fourrage ?? 0);
  const avant = foin(seul);
  let vus = 0;
  // La pluie vient demain : « Rentrer le foin » passe avant tout rangement, puis les bottes ne se perdent pas en chemin.
  const fin = suivre(seul, 60 * 10, (x) => { if (sien(x).phase === 'seche') { vus++; expect(foin(x)).toBeLessThanOrEqual(avant + S.lireElevage(x)!.pres.find((q) => q.id === pre)!.bottes + 1); } });
  expect(vus).toBeGreaterThan(0);
  expect(sien(fin).phase).toBe('pousse');
  expect(foin(fin)).toBeGreaterThan(avant);
});
it('transi devant un foyer vide, des bûches plein les bras : il les met au feu, même avec un ordre qui l’attend', () => {
  const { e, logis } = paysDeChasse({ jour: 44, heure: 9 });
  const s = e.simulation!;
  const feu = s.stocks.find((x) => x.genre === 'foyer')!;
  const vide = avecSim(e, { chasse: undefined as never, stocks: s.stocks.map((x) => (x.id === feu.id ? { ...x, contenu: {} } : x)), personnes: s.personnes.map((x) => (x.statut === 'joueur' ? { ...x, x: logis.x + 3, y: logis.y + 3, porte: { bois: 4 }, besoins: { ...x.besoins, froid: 1, faim: 0, sommeil: 0 } } : x)) });
  const part = S.ordonner(vide, S.ID_JOUEUR, { genre: 'aller', vers: { x: logis.x + 30, y: logis.y + 3 } });
  const f = suivre(part.ok ? part.etat : vide, 60, (x) => (x.simulation!.stocks.find((q) => q.id === feu.id)!.contenu.bois ?? 0) > 0);
  expect(f.simulation!.stocks.find((q) => q.id === feu.id)!.contenu.bois ?? 0).toBeGreaterThan(0);
});
