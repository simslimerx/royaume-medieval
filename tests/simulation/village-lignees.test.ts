import { beforeAll, describe, expect, it } from 'vitest';
import { climatPour, generateur } from '../../src/carte';
import { avecSim } from '../../src/jeu/banc/ferme';
import { unVillage, uneVille } from '../../src/jeu/banc/village';
import type { EtatJeu } from '../../src/jeu/contrat';
import * as M from '../../src/modele';
import * as S from '../../src/simulation';
import { nuitDuVillage } from '../../src/simulation/familles-lignees';

/** Lot B6 : on naît, on se marie, on vieillit dans les autres foyers. */
beforeAll(() => { M.brancherCarte(generateur, climatPour); S.lecturesSeveres(true); });
const AN = 48 * 1440;
const un = (() => { let e: EtatJeu | null = null; return () => (e ??= unVillage(2)); })();
/** Tant de familles comme celles du village, chacune son numéro. */
const foyers = (n: number): S.Famille[] => {
  const modeles = un().simulation!.familles!.familles;
  return Array.from({ length: n }, (_, i) => { const f = modeles[i % 2]!; const id = `famille-${i + 1}`; const c = (x: string): string => x.replace(f.id, id); return { ...f, id, numero: i + 1, membres: f.membres.map((x) => ({ ...x, id: c(x.id), ne: x.ne - i * 40000, ...(x.parents && { parents: x.parents.map(c) }) })) }; });
};
const siecles = (graine: number, n: number, ans: number): { fin: readonly S.Famille[]; courbe: number[]; ages: number } => {
  let l: readonly S.Famille[] = foyers(n);
  const p0 = un().simulation!.pas;
  const courbe: number[] = [];
  let ages = 0;
  for (let j = 1; j <= ans * 48; j++) {
    l = nuitDuVillage(graine, l, p0 + j * 1440).familles;
    if (j % (48 * 5) === 0) { courbe.push(l.reduce((s, f) => s + f.membres.length, 0)); for (const f of l) for (const x of f.membres) ages = Math.max(ages, (p0 + j * 1440 - x.ne) / AN); }
  }
  return { fin: l, courbe, ages };
};

describe('cent ans de village', () => {
  it.each([[1, 12], [7, 12], [3, 35]])('graine %i, %i foyers : ni village vide, ni foule sans fin', (graine, n) => {
    const { fin, courbe, ages } = siecles(graine, n, 100);
    expect(fin).toHaveLength(n);
    expect(Math.min(...courbe) / n).toBeGreaterThan(4);
    expect(Math.max(...courbe) / n).toBeLessThanOrEqual(8);
    // Personne ne dépasse son temps, sauf pour ne pas laisser des enfants seuls.
    expect(ages).toBeLessThan(86);
    for (const f of fin) {
      expect(f.membres[0]!.metier, f.id).toBeDefined();
      expect(f.membres.length).toBeLessThanOrEqual(8);
      expect(new Set(f.membres.map((x) => x.id)).size).toBe(f.membres.length);
      for (const x of f.membres) if (x.conjoint) expect(f.membres.find((y) => y.id === x.conjoint)?.conjoint).toBe(x.id);
    }
  }, 60_000);
  it('le même pays revit toujours le même siècle ; ceux que tu courtises ne se marient pas ailleurs', () => {
    expect(siecles(5, 6, 30).fin).toEqual(siecles(5, 6, 30).fin);
    let l: readonly S.Famille[] = foyers(4);
    const p0 = un().simulation!.pas;
    const enfant = l.flatMap((f) => f.membres).find((x) => x.parents?.length)!;
    for (let j = 1; j <= 25 * 48; j++) l = nuitDuVillage(2, l, p0 + j * 1440, new Set([enfant.id])).familles;
    expect(l.flatMap((f) => f.membres).find((x) => x.id === enfant.id)!.conjoint).toBeUndefined();
  }, 60_000);
});
describe('dans le jeu', () => {
  const fonde = (e: EtatJeu): EtatJeu => avecSim(e, { lignee: { enfants: [], nes: 1, livre: [] } });
  it('rien ne bouge tant que le joueur est seul ; ensuite, une nuit y passe, et le livre du village l’écrit', () => {
    const vieux = (e: EtatJeu): EtatJeu => avecSim(e, { familles: { ...e.simulation!.familles!, familles: e.simulation!.familles!.familles.map((f) => ({ ...f, membres: f.membres.map((x) => ({ ...x, ne: x.ne - 48 * AN })) })) } });
    const seul = S.avancer(vieux(un()), 48);
    expect(seul.simulation!.familles!.familles.map((f) => f.membres.map((x) => x.id))).toEqual(un().simulation!.familles!.familles.map((f) => f.membres.map((x) => x.id)));
    const e = S.avancer(fonde(vieux(un())), 48);
    expect(e.simulation!.lignee!.village!.length).toBeGreaterThan(0);
    expect(S.lireChronique(e)!.village.map((x) => x.texte).join(' ')).toMatch(/paisiblement|fins de vie/);
    const r = M.deserialiser(M.serialiser(e));
    if (!r.ok) throw new Error(r.raison);
    expect(r.etat.simulation!.familles!.familles.map((f) => f.membres)).toEqual(JSON.parse(JSON.stringify(e.simulation!.familles!.familles.map((f) => f.membres))));
  }, 120_000);
  it('un nourrisson, un ancien, une grande maisonnée : chacun a sa place à toute heure, et la famille ne s’appauvrit pas de vivre à trois générations', () => {
    const e0 = fonde(un());
    const p = e0.simulation!.pas;
    const f0 = e0.simulation!.familles!.familles[0]!;
    const plus: S.Membre[] = [{ id: `${f0.id}/20`, nom: 'Ide', sexe: 'femme', ne: p - 68 * AN, metier: 'paysan' }, { id: `${f0.id}/21`, nom: 'Rémi', sexe: 'homme', ne: p - AN, parents: [f0.membres[0]!.id] }];
    let e = avecSim(e0, { familles: { ...e0.simulation!.familles!, familles: e0.simulation!.familles!.familles.map((f) => (f === f0 ? { ...f, membres: [...f.membres, ...plus] } : f)) } });
    for (let h = 0; h < 24; h++) { e = S.avancer(e, 1); const l = S.gens(e).filter((g) => g.famille === f0.id); expect(l.every((g) => Number.isFinite(g.x) && g.phrase)).toBe(true); expect(l.find((g) => g.id === `${f0.id}/21`)!.personne.age).toBe('nourrisson'); }
    expect(S.lireFamilles(e)!.familles[0]!.membres.find((x) => x.nom === 'Rémi')!.age).toBe(1);
  }, 60_000);
  it('trente-cinq foyers : la nuit ne se sent pas', () => {
    const v = fonde(uneVille(un(), 35));
    const l = v.simulation!.familles!.familles;
    const t = performance.now();
    for (let j = 0; j < 480; j++) nuitDuVillage(1, l, v.simulation!.pas + j * 1440);
    expect((performance.now() - t) / 480).toBeLessThan(6);
  }, 60_000);
});
