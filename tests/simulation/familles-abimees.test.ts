import { beforeAll, expect, it } from 'vitest';
import { climatPour, generateur } from '../../src/carte';
import { domaine, familles, jusqua, quandIlsAttendent } from '../../src/jeu/banc/domaine';
import type { EtatJeu } from '../../src/jeu/contrat';
import * as M from '../../src/modele';
import * as S from '../../src/simulation';
import { boiteMaison } from '../../src/modele/etat';
import { relireRichesse } from '../../src/simulation/richesse-etat';
import { ok } from './joueur';

/** Une sauvegarde dont la maison d'une famille est abîmée : réparée, ou écartée ; jamais une partie qui s'ouvre puis plante. */
beforeAll(() => { M.brancherCarte(generateur, climatPour); S.lecturesSeveres(true); });
type Noeud = Record<string | number, unknown>;
const installee = (() => { let e: EtatJeu | null = null; return () => {
  if (e) return e;
  const a = quandIlsAttendent(domaine().e);
  const { pre } = domaine();
  return (e = jusqua(ok(S.installerFamille(a, 'famille-1', 'loue', { x: pre.x + 3, y: pre.y + 3, l: 12, h: Math.ceil(familles(a)[0]!.surface / 12) })).etat, (x) => familles(x)[0]!.etape === 'installee'));
}; })();
const brut = (): { simulation: { familles: { familles: { maison: Noeud }[]; laissees?: unknown[] } } } => JSON.parse(M.serialiser(installee()));
const ouvrir = (b: unknown): EtatJeu => { const r = M.deserialiser(JSON.stringify(b)); if (!r.ok) throw new Error(r.raison); return r.etat; };
/** Tous les chemins du plan ; dans une liste, le premier et le dernier suffisent. */
const chemins = (v: unknown, ici: (string | number)[] = []): (string | number)[][] => (typeof v !== 'object' || v === null ? [ici]
  : [...(ici.length ? [ici] : []), ...Object.entries(v).filter((_, i, l) => !Array.isArray(v) || i === 0 || i === l.length - 1).flatMap(([k, x]) => chemins(x, [...ici, k]))]);

it('un mur sans son coin : les murs se refont d’après les pièces, et la famille reste chez elle', () => {
  const b = brut();
  (b.simulation.familles.familles[0]!.maison['murs'] as Noeud[])[1]!['b'] = 'x';
  const e = ouvrir(b);
  const [avant, apres] = [familles(installee())[0]!, familles(e)[0]!];
  expect(apres.etape).toBe('installee');
  expect(apres.maison!.pieces.map((p) => p.id)).toEqual(avant.maison!.pieces.map((p) => p.id));
  expect(apres.maison!.ouvertures).toHaveLength(avant.maison!.ouvertures.length);
  expect(apres.maison!.murs!.every((m) => m.id.startsWith('famille-1/'))).toBe(true);
  expect(() => S.avancer(e, 30)).not.toThrow();
  // Une fois réparée, elle se relit telle quelle.
  expect(familles(ouvrir(JSON.parse(M.serialiser(e))))[0]!.maison).toEqual(JSON.parse(JSON.stringify(apres.maison)));
}, 120_000);
it('n’importe quoi, n’importe où dans le plan : la partie s’ouvre et le temps avance', () => {
  let [abimes, chezElle, dehors] = [0, 0, 0];
  for (const chemin of chemins(brut().simulation.familles.familles[0]!.maison)) for (const valeur of ['x', null, -1e9, [], undefined]) {
    const b = brut();
    const f = b.simulation.familles.familles[0]!;
    const parent = chemin.slice(0, -1).reduce((x, k) => x[k] as Noeud, f.maison);
    parent[chemin.at(-1)!] = valeur;
    if (abimes % 5 === 0) b.simulation.familles.laissees = [{ id: 'laissee-1', de: 'Tuilier', terre: (f as unknown as Noeud)['terre'], maison: f.maison, meubles: [], exterieurs: [], traces: [], depuis: 12 }];
    const dit = `${chemin.join('.')} = ${JSON.stringify(valeur)}`;
    const e = ouvrir(b);
    if (familles(e)[0]!.maison) chezElle++;
    else dehors++;
    abimes++;
    expect(() => S.avancer(e, 1.5), dit).not.toThrow();
    expect(() => S.avecFamilles(e).maisons.map((m) => boiteMaison(m)), dit).not.toThrow();
  }
  expect(abimes).toBeGreaterThan(50);
  // Souvent réparée ; sinon la famille se présente de nouveau.
  expect([chezElle > 0, dehors > 0]).toEqual([true, true]);
}, 300_000);
it('le repère de fortune se relit avec des dettes plus grandes que la bourse', () => {
  const repere = { niveau: 4, maisons: 100, meubles: 10, terres: 50, betes: 0, reserves: 5, pieces: -80, toits: 0, outils: 0, clotures: 0 };
  const r = { niveau: 4, rang: 2, terres: { depart: 1600, achetees: { surface: 0, payees: 0 }, recues: [] } };
  expect(relireRichesse({ ...r, repere })!.repere).toEqual(repere);
  for (const x of [{ pieces: null }, { pieces: 'x' }, { maisons: -1 }]) expect(relireRichesse({ ...r, repere: { ...repere, ...x } })!.repere).toBeUndefined();
});
it('rachetée, ce qui frôlait le mur prend tout de suite sa place : rien ne bouge à l’ouverture suivante', () => {
  const e = installee();
  const f = familles(e)[0]!;
  const b = boiteMaison(f.maison!);
  const [modele] = f.exterieurs!;
  // De plus en plus près du mur de droite.
  for (const d of [0.05, 0.2, 0.35, 0.5]) {
    const bucher = { ...modele!, id: 'famille-1/objet-99', type: 'bucher', modele: 0, angle: 0, x: b.x1 + d, y: (b.y0 + b.y1) / 2 };
    delete (bucher as { texte?: string }).texte;
    const laissee: S.MaisonLaissee = { id: 'laissee-1', de: f.nom, terre: f.terre!, maison: f.maison!, meubles: [], exterieurs: [bucher], traces: [], depuis: e.simulation!.pas };
    const r = ok(S.racheterMaison({ ...e, simulation: { ...e.simulation!, pieces: 1e6, familles: { ...e.simulation!.familles!, familles: [], laissees: [laissee] } } }, 'laissee-1')).etat;
    const relu = M.deserialiser(M.serialiser(r));
    if (!relu.ok) throw new Error(relu.raison);
    expect(relu.reparations, `à ${d} m`).toEqual([]);
    expect(relu.etat.exterieurs.at(-1)).toMatchObject({ type: 'bucher', x: r.exterieurs.at(-1)!.x, y: r.exterieurs.at(-1)!.y });
  }
}, 60_000);
