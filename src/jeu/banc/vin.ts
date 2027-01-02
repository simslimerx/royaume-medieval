import type { EtatJeu } from '../contrat';
import * as M from '../../modele';
import * as S from '../../simulation';
import { ALIX, domaine, plait, unFoyer } from './domaine';
import { type P, avecSim, batiTout, donner } from './ferme';
import { productions } from './productions';

/** Le vin en bouteilles et le vin d'une fête (`scripts/essai-jeu.mjs`). Le jeu lui-même ne s'en sert pas. */
const servi = (e: EtatJeu, tonnelets: number, bouteilles: number, ou: P): EtatJeu => {
  let x = avecSim(e, { vin: { depuis: 0, millesimes: [{ an: 0, quantite: tonnelets, age: 2 }], ...(bouteilles && { bouteilles: [{ an: 0, quantite: bouteilles, age: 8 }] }), verres: {} } });
  x = donner(x, 'vin', tonnelets, ou);
  return bouteilles ? donner(x, 'vin_bouteille', bouteilles, { x: ou.x + 1.5, y: ou.y }) : x;
};
/** Un niveau à fêter et des noces promises : du vin au tonneau, et tant de bouteilles. */
export function deuxFetes(bouteilles: number): EtatJeu {
  const { o } = domaine();
  let e = plait(unFoyer(), 95);
  const r = S.demanderEnMariage(e, ALIX);
  if (!r.ok) throw new Error(r.raison);
  e = donner(servi(r.etat, 4, bouteilles, { x: o.x + 24, y: o.y + 16 }), 'pain', 200, { x: o.x + 22, y: o.y + 18 });
  const s = e.simulation!;
  return avecSim(e, { richesse: { ...s.richesse!, fetes: [s.richesse!.niveau], annonce: { niveau: s.richesse!.niveau, pas: s.pas } } });
}
/** Le même pays sans un tonnelet, avec du raisin et des bouteilles vides : « Les deux » presse, puis met en bouteilles. */
export function deQuoiPresser(): EtatJeu {
  const { e, pressoir } = deQuoiEmbouteiller();
  const s = e.simulation!;
  const vide = avecSim(e, { vin: { ...s.vin!, millesimes: [] }, fours: { ...s.fours!, fournees: [] }, stocks: s.stocks.map((x) => { const { vin: _vin, ...contenu } = x.contenu; return { ...x, contenu }; }) });
  return donner(donner(vide, 'raisin', 16, { x: pressoir.x, y: pressoir.y + 3.5 }), 'bouteilles', 20, { x: pressoir.x + 1.5, y: pressoir.y + 3.5 });
}
/** Le pressoir, où du raisin attend déjà, des bouteilles vides, et un casier où le vin vieillit. */
export function deQuoiEmbouteiller(): { e: EtatJeu; pressoir: P; casier: P; logis: P } {
  const p = productions();
  // Loin du feu : au doigt, c'est lui que l'on ouvrirait.
  const feux = p.e.meubles.filter((x) => x.type === 'foyer').map((x) => M.poseMonde(p.e, x));
  const r = [[0, 1.5], [0.5, 2], [-0.5, 1], [0, 0.5], [1, 0.5], [-1, 2.5], [1, 2.5]].map(([x, y]) => ({ x: p.logis.x + x!, y: p.logis.y + y! })).filter((q) => feux.every((f) => Math.hypot(f.x - q.x, f.y - q.y) > 1.8))
    .map((point) => M.poserMeuble(p.e, { type: 'casier_vin', point, angle: 0 })).find((x) => x.ok);
  if (!r?.ok) throw new Error('Pas de place pour le casier');
  const id = r.etat.meubles.at(-1)!.id;
  let e = batiTout(r.etat);
  e = donner(servi(e, 5, 0, { x: p.lieux['pressoir']!.x + 3, y: p.lieux['pressoir']!.y + 2 }), 'bouteilles', 20, { x: p.lieux['pressoir']!.x + 3, y: p.lieux['pressoir']!.y + 3.5 });
  const s = e.simulation!;
  e = avecSim(e, {
    vin: { ...s.vin!, bouteilles: [{ an: 0, quantite: 12, age: 8 }] }, stocks: s.stocks.map((x) => (x.objetId === id ? { ...x, contenu: { vin_bouteille: 12 } } : x)),
    fours: { ...s.fours!, fournees: [{ id: 'fournee-900', objetId: e.exterieurs.find((x) => x.type === 'pressoir')!.id, recette: 'vin', etape: 'cuire', priorite: 2, apporte: {}, fait: 0, allume: s.pas - 60 * 20 }] },
  });
  const m = M.poseMonde(e, e.meubles.find((x) => x.id === id)!);
  return { e, pressoir: p.lieux['pressoir']!, casier: { x: m.x, y: m.y }, logis: p.logis };
}
