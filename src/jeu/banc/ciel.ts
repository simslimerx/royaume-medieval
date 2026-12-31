import { toutCommun } from './commun';
import type { EtatJeu } from '../contrat';
import * as M from '../../modele';
import * as S from '../../simulation';
import { cielDu } from '../../simulation/meteo-ciel';
import type { Temps } from '../../simulation';
import { type Ferme, type P, auJour, avecSim, donner, engager, ferme, regler, remplir, troupe } from './ferme';

/** La même ferme par tous les temps, pour les essais d'écran et la mesure de fluidité (`scripts/`). Le jeu ne s'en sert pas. */
export interface SousLeCiel { f: Ferme; etats: Record<string, EtatJeu>; champ: string; pre: string }
const rect = (x: number, y: number, l: number, h: number): P[] => Array.from({ length: l * h }, (_, i) => ({ x: x + (i % l), y: y + Math.floor(i / l) }));
const GRAINE = 1;
/** Le premier jour de ce temps, à partir de la deuxième année. */
export const jourDe = (voulu: (c: ReturnType<typeof cielDu>, j: number) => boolean, graine = GRAINE): number => { for (let j = 48; j < 48 * 40; j++) if (voulu(cielDu(graine, j), j)) return j; throw new Error('aucun jour de ce temps'); };
export function sousLeCiel(): SousLeCiel {
  const f = ferme({ l: 18, h: 14, etable: 8, graine: GRAINE });
  let e = engager(engager(regler(f.e, { troupes: [troupe('vache', 2), troupe('mouton', 4)] }), 'eleveur', f.milieu), 'paysan', { x: f.o.x + f.l + 9, y: f.o.y + 9 });
  const [x, y] = [f.o.x, f.o.y + f.h + 3];
  const cases = rect(x - 3, y - 3, 34, 14).filter((c) => !M.estAMoi(e, c.x, c.y));
  if (cases.length) { const r = M.agrandirTerrain(e, cases); if (r.ok) e = toutCommun(r.etat); }
  for (const { bx, by } of M.blocsVisibles(e, { x0: x - 3, y0: y - 3, x1: x + 30, y1: y + 10 })) for (const s of M.sauvagesDuBloc(e, bx, by)) if (s.x > x - 1 && s.x < x + 22 && s.y > y - 1 && s.y < y + 9) { const r = M.enleverSauvage(e, s.id); if (r.ok) e = r.etat; }
  const ok = (r: S.ResultatTache): EtatJeu => { if (!r.ok) throw new Error(r.raison); return r.etat; };
  e = ok(S.creerChamp(e, rect(x, y, 9, 7), 'pois'));
  e = ok(S.creerPre(e, rect(x + 11, y, 9, 7)));
  const la = { x: f.o.x + f.l + 9.5, y: f.o.y + 4.6 };
  e = remplir(donner(donner(donner(e, 'pain', 200, la), 'bois', 80, la), 'paille', 40, la), 'meule_foin', 'fourrage', 30);
  const s = e.simulation!;
  const [champ, pre] = [s.parcelles[0]!.id, s.elevage!.pres[0]!.id];
  const pas = { meteo: { depuis: 0 }, usure: { ...s.usure!, depuis: 0 }, cuisine: { ...s.cuisine!, depuis: 0 } };
  /** Ce jour-là, à cette heure ; le champ et le pré dans l'état voulu. */
  const le = (jour: number, heure: number, croissance = 0.6, p: Partial<S.Pre> = { herbe: 0.8 }): EtatJeu => {
    const a = auJour(avecSim(e, pas), jour, heure);
    const t = a.simulation!;
    return avecSim(a, { parcelles: t.parcelles.map((q) => ({ ...q, phase: 'pousse' as const, croissance, soin: 1, depuis: t.pas - 6 * 1440 })), elevage: { ...t.elevage!, pres: t.elevage!.pres.map((q) => ({ ...q, ...p })) } });
  };
  const milieu = (j: number): number => (cielDu(GRAINE, j).debut + cielDu(GRAINE, j).fin) / 2;
  const plein = (t: Temps, sauf: (j: number) => boolean = () => true): number => jourDe((c, j) => c.temps === t && c.force >= (t === 'pluie' ? 0.55 : 0) && sauf(j));
  const [beau, pluie, orage, neige, brume, vent] = [plein('beau', (j) => j % 48 > 14 && j % 48 < 24), plein('pluie', (j) => cielDu(GRAINE, j).debut > 7 && cielDu(GRAINE, j).fin < 18), plein('orage'), plein('neige', (j) => j % 48 > 40), plein('brume', (j) => j % 48 < 38), plein('vent', (j) => j % 48 < 38)];
  const gel = jourDe((c) => !!c.gelee);
  return {
    f, champ, pre,
    etats: {
      beau: le(beau, 12), pluie: le(pluie, milieu(pluie)), orage: le(orage, milieu(orage)), neige: le(neige, 12), brume: le(brume, 7.5), vent: le(vent, 13),
      nuit_pluie: le(jourDe((c) => c.temps === 'pluie' && c.fin > 21.5), 21), nuit_neige: le(jourDe((c) => c.temps === 'neige' && c.fin > 21.5), 21),
      /** La veille de la pluie, le foin est coupé depuis plus d'un jour ; deux jours avant la gelée, les pois sortent de terre. */
      veille: le(pluie - 1, 9, 0.6, { phase: 'seche', herbe: 0, depuis: (pluie - 1) * 1440 + 540 - 30 * 60 }), gelee: le(gel - 2, 9, 0.05), avant: le(orage, cielDu(GRAINE, orage).debut - 0.4),
    },
  };
}
