import type { EtatJeu } from '../contrat';
import * as M from '../../modele';
import * as C from '../../modele/chantier-etages';
import { ID_JOUEUR, activerSousSols, avancer, ordonner } from '../../simulation';
import { nouvellePersonne } from '../../simulation/gens';
import { casesCreusees } from '../../simulation/trous';
import { type Logis, aNiveau, garnirChantier, hameau } from './etages';
import { type P, avecSim, batiTout } from './ferme';

/** Des sous-sols finis, commandés ou en plein chantier, pour les essais (`tests/`, `scripts/essai-jeu.mjs`). Ce fichier n'est pas dans la page. */
function ok<T extends { ok: boolean }>(r: T): Extract<T, { ok: true }> {
  if (!r.ok) throw new Error(`refusé : ${(r as unknown as { raison: string }).raison}`);
  return r as Extract<T, { ok: true }>;
}
/** Les demi-mètres d'un rectangle, `x`, `y`, `l` et `h` en mètres depuis `o`. */
export const rectangle = (o: P, x: number, y: number, l: number, h: number): P[] => Array.from({ length: l * h * 4 }, (_, i) => ({ x: Math.round((o.x + x) * 2) + (i % (l * 2)), y: Math.round((o.y + y) * 2) + Math.floor(i / (l * 2)) }));
export const allumer = (L: Logis): Logis => ({ ...L, e: ok(activerSousSols(L.e)).etat });
/** Peint une zone à creuser. */
export const zone = (L: Logis, n: M.Niveau, x: number, y: number, l: number, h: number, sol = 'bois'): Logis => ({ ...L, e: aNiveau(L.e, n, (v) => M.peindreSol(v, rectangle(L.o, x, y, l, h), sol)) });
/** L'échelle ou l'escalier qui descend du niveau `n`. */
export const descendre = (L: Logis, n = 0, p: P = { x: 2, y: 2 }, q: Partial<C.PoseLiaison> = {}): Logis => ({ ...L, e: ok(C.poserLiaison(L.e, n, { forme: 'echelle', richesse: 3, ...q, point: { x: L.o.x + p.x, y: L.o.y + p.y }, mene: 'soussol' })).etat });
/** Chacun retourne au chantier dès qu'il ne fait plus rien. */
export const auTravail = (e: EtatJeu): EtatJeu => { for (const p of e.simulation!.personnes) if (p.statut !== 'libre' && !p.ordres.length) for (const c of e.simulation!.chantiers) { const r = ordonner(e, p.id, { genre: 'chantier', chantierId: c.id }); if (r.ok) { e = r.etat; break; } } return e; };
export function jusqua(e: EtatJeu, vrai: (e: EtatJeu) => boolean, max = 9000): EtatJeu {
  for (let i = 0; i < max && !vrai(e); i++) e = avancer(i % 15 ? e : auTravail(e), 1 / 60);
  if (!vrai(e)) throw new Error(`Ce chantier n’avance pas : ${JSON.stringify([e.simulation!.chantiers.map((c) => [c.id, c.etape, c.fait, c.total, c.apporte]), e.simulation!.personnes.map((p) => [p.id, p.x, p.y, p.auNiveau, p.activite, p.refus?.phrase])])}`);
  return e;
}

/**
 * Le hameau des sous-sols : la maison du joueur, sans rien dessous, un ruisseau à l'ouest et la fin de son terrain au nord ; une voisine à deux sous-sols
 * finis et meublés, plus grands qu'elle, avec sa trappe dehors ; et une troisième où l'on creuse, à trois moments.
 */
export function hameauSouterrain(): { e: EtatJeu; debut: EtatJeu; moitie: EtatJeu; murs: EtatJeu; chez: P; cave: P; chantier: P; ids: Readonly<Record<'chez' | 'cave' | 'chantier', string>> } {
  const H = hameau();
  let { e } = H;
  const coin = (id: string): P => { const m = e.maisons.find((x) => x.id === id)!; return { x: m.x, y: m.y }; };
  const logis = (id: string): Logis => ({ e, id, o: coin(id) });
  e = ok(activerSousSols(e)).etat;
  // La voisine : une grande cave de pierre sous elle et sous la cour, une petite à côté, et un deuxième sous-sol.
  let V = descendre(logis(H.ids.voisine), 0, { x: 4.5, y: 3.5 });
  V = zone(V, -1, 0, 0, 6, 5, 'pierre');
  V = { ...V, e: aNiveau(V.e, -1, (v) => ok(M.changerMateriauMur(v, V.id, 'pierre')) as never) };
  V = { ...V, e: batiTout(V.e) };
  V = zone(V, -1, 6, 0, 6, 6, 'pierre');
  V = descendre(V, 0, { x: 9, y: 4 }, { forme: 'echelle' });
  V = descendre(V, -1, { x: 1.2, y: 3.5 });
  V = zone(V, -2, 0, 1, 5, 4, 'terre_battue');
  const poser = (n: M.Niveau, type: string, x: number, y: number, angle = 0): void => { V = { ...V, e: aNiveau(V.e, n, (v) => M.poserMeuble(v, { type, point: { x: V.o.x + x, y: V.o.y + y }, angle })) }; };
  for (const x of [0.9, 1.8, 2.7]) poser(-1, 'tonneau', x, 0.9);
  poser(-1, 'casier_vin', 10.5, 0.8);
  poser(-2, 'tonneau', 3.4, 1.9);
  poser(-2, 'coffre', 3.5, 3.6);
  e = batiTout(V.e);
  const casier = e.meubles.find((m) => m.type === 'casier_vin')!.id;
  e = avecSim(e, { stocks: e.simulation!.stocks.map((s) => (s.objetId === casier ? { ...s, contenu: { vin_bouteille: 6 } } : s)) });
  // La troisième : quatre personnes, et de quoi bâtir.
  let T = descendre(logis(H.ids.balcon));
  T = zone(T, -1, 0, 0, 6, 5);
  const metiers = { macon: 1, menuisier: 1, charpentier: 1 };
  const aide = (i: number) => nouvellePersonne({ id: `aide-${i}`, nom: ['Aubin', 'Mahaut', 'Gauthier'][i]!, statut: 'solde', vocation: 'macon', metiers, x: T.o.x + 2 + i, y: T.o.y + 10 });
  T = { ...T, e: avecSim(T.e, { personnes: [...T.e.simulation!.personnes.map((p) => (p.id === ID_JOUEUR ? { ...p, metiers: { ...p.metiers, ...metiers } } : p)), aide(0), aide(1), aide(2)] }) };
  T = garnirChantier(T, { outils: 12, pierre: 400, pierre_taillee: 120, chaux: 60, planches: 200, clous: 40 });
  const fait = (n: number) => (x: EtatJeu): boolean => casesCreusees(x, -1).size - avant >= n * 4;
  const avant = casesCreusees(T.e, -1).size;
  const debut = jusqua(T.e, fait(4));
  const moitie = jusqua(debut, fait(17));
  const murs = jusqua(moitie, (x) => x.simulation!.chantiers.some((c) => c.id === `${T.id}^-1` && c.etape === 'murs' && c.fait / (c.total || 1) > 0.4), 14000);
  // Le ruisseau et la limite du terrain, près de chez lui.
  const o = coin(H.ids.chez);
  const possede = { ...e.carte!.possede, lignes: e.carte!.possede.lignes.map((l, y) => {
    if (y >= o.y - 3 || y < o.y - 6) return l;
    const [a, b] = [Math.floor(o.x) - 6, Math.floor(o.x) + 11];
    return l.flatMap((x0, i) => { if (i % 2) return []; const x1 = l[i + 1]!; return [[x0, Math.min(x1, a)], [Math.max(x0, b), x1]].flatMap(([u, v]) => (u! < v! ? [u!, v!] : [])); });
  }) };
  const canaux = Array.from({ length: 24 }, (_, i) => ({ x: Math.floor(o.x) - 5, y: Math.floor(o.y) - 2 + i, depuis: 0 }));
  e = { ...avecSim(e, { terrassement: { ...(e.simulation!.terrassement ?? { fosses: [], remblais: [], projets: [], deblais: 0 }), canaux } as never }), carte: { ...e.carte!, possede } };
  return { e, debut, moitie, murs, chez: { x: o.x + 3.5, y: o.y + 3 }, cave: { x: V.o.x + 6, y: V.o.y + 3 }, chantier: { x: T.o.x + 3, y: T.o.y + 2.5 }, ids: { chez: H.ids.chez, cave: V.id, chantier: T.id } };
}
