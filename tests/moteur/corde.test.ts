import { describe, expect, it } from 'vitest';
import { climatPour, generateur } from '../../src/carte';
import { betesMenees } from '../../src/jeu/banc/longe';
import type { EtatJeu } from '../../src/jeu/contrat';
import { CORDE_MAX, figuresAttelage, mainDe } from '../../src/jeu/moteur/attelages';
import { ETAPES } from '../../src/jeu/moteur/etapes';
import type { Figure, Passant } from '../../src/jeu/moteur/foule';
import * as M from '../../src/modele';
import { REPERES } from '../../src/rendu/attelage';
import * as S from '../../src/simulation';

M.brancherCarte(generateur, climatPour);
const ete = ETAPES[4]!;
type V = { x: number; y: number };
const ecart = (a: V, b: V): number => Math.hypot(a.x - b.x, a.y - b.y);
/** Les deux bouts de la corde peinte : sa longueur est celle de son image, au milieu de sa figure. */
const bouts = (q: Figure): [V, V] => {
  const l = Number(q.cle.split('|')[2]) / 2;
  const [c, s] = [Math.cos(q.angle) * l, Math.sin(q.angle) * l];
  return [{ x: q.x - c, y: q.y - s }, { x: q.x + c, y: q.y + s }];
};
const cordes = (f: readonly Figure[]): Figure[] => f.filter((q) => q.id.startsWith('corde/'));

describe('la corde d’une bête que l’on mène', () => {
  for (const [espece, vitesse] of [['ane', 1], ['ane', 3], ['cheval', 1]] as const) it(`${espece}, vitesse ${vitesse} : à chaque instant, d’un seul tenant de la main au licol`, () => {
    let e: EtatJeu = betesMenees(espece).e;
    const [vus, cles] = [{ marche: 0, arret: 0, tourne: 0 }, new Set<string>()];
    let [pire, avant, lachee] = [0, NaN, 0];
    for (let k = 0; k < 3000; k++) {
      e = S.avancer(e, vitesse / 720);
      const gens = S.gens(e) as unknown as Passant[];
      const t = S.attelage(e, gens as unknown as S.Gens[])!;
      const b = t.betes[0]!;
      const l = cordes(figuresAttelage(t, 5, k / 30, ete, [], gens));
      const j = gens.find((g) => g.id === b.meneur);
      if (!j) { expect(l).toEqual([]); continue; }
      if (j.perche) continue;
      // Son licol est au bout de sa tête, qui tourne un peu : jamais loin de l'axe de son corps.
      const licol = { x: b.x + Math.cos(b.angle) * REPERES[espece].licol, y: b.y + Math.sin(b.angle) * REPERES[espece].licol };
      // Restée à l'entrée d'une cour, elle l'attend : personne ne tient sa corde.
      const loin = ecart(licol, mainDe(j));
      if (!l.length && loin > CORDE_MAX - 0.36) { lachee++; continue; }
      expect(loin).toBeLessThan(CORDE_MAX + 0.36);
      expect(l.length, `une corde à ${e.horloge.heure.toFixed(2)} h`).toBe(1);
      const [a, z] = bouts(l[0]!);
      pire = Math.max(pire, ecart(a, mainDe(j)));
      expect(ecart(z, licol)).toBeLessThan(0.36);
      expect(ecart(a, j)).toBeLessThan(0.75);
      cles.add(l[0]!.cle);
      vus[b.allure === 'arret' ? 'arret' : 'marche']++;
      if (Math.abs(Math.sin(b.angle - avant)) > 0.02) vus.tourne++;
      avant = b.angle;
    }
    expect(pire).toBeLessThan(0.03);
    for (const n of Object.values(vus)) expect(n, JSON.stringify(vus)).toBeGreaterThan(20);
    expect(lachee).toBeLessThan(1500);
    // Une image par longueur, à cinq centimètres près.
    expect(cles.size).toBeLessThan(45);
  });
  it('devant la charrette aussi, dans tous les sens ; aucune quand personne ne la mène', () => {
    const { e, o } = betesMenees();
    const { attelage, personnes } = e.simulation!;
    const b = attelage!.betes[0]!;
    for (let k = 0; k < 8; k++) {
      const angle = (k * Math.PI) / 4;
      const p = { x: o.x + 25, y: o.y + 20 };
      const bete = { ...b, x: p.x - 1.65 * Math.cos(angle), y: p.y - 1.65 * Math.sin(angle), angle, meneur: 'joueur' };
      const c = { id: 'charrette-9', x: p.x - 4.4 * Math.cos(angle), y: p.y - 4.4 * Math.sin(angle), angle };
      const m = { ...e, simulation: { ...e.simulation!, attelage: { ...attelage!, betes: [bete], charrettes: [c] }, personnes: personnes.map((q) => (q.statut === 'joueur' ? { ...q, ...p, mene: { bete: b.id, avec: 'charrette' as const, charrette: c.id } } : q)) } };
      const gens = S.gens(m) as unknown as Passant[];
      const f = figuresAttelage(S.attelage(m, gens as unknown as S.Gens[])!, 5, 0, ete, [], gens);
      expect(cordes(f).length).toBe(1);
      // Au-dessus de la bête, des brancards et du chariot.
      expect(f.at(-1)!.id).toBe(`corde/${b.id}`);
      const [a, z] = bouts(f.at(-1)!);
      const attelee = f.find((q) => q.id.startsWith('attelee/'))!;
      expect(ecart(a, mainDe(gens.find((g) => g.personne.joueur)!))).toBeLessThan(0.03);
      expect(ecart(z, { x: attelee.x + Math.cos(attelee.angle) * REPERES.ane.licol, y: attelee.y + Math.sin(attelee.angle) * REPERES.ane.licol })).toBeLessThan(0.36);
    }
    const libre = S.gens(e) as unknown as Passant[];
    expect(cordes(figuresAttelage(S.attelage(e)!, 5, 0, ete, [], libre))).toEqual([]);
  });
});
