import { describe, expect, it } from 'vitest';
import { ETAT_ESSAI } from '../../src/jeu/banc/scene-essai';
import { contient, puissanceDe, repartir, versMonde } from '../../src/jeu/moteur/placement';
import { clePlan, poseExterieur, poseMaison, poseMeuble, poseTrace, zoneModifiee } from '../../src/jeu/moteur/sujets';

const [chaumiere, artisan] = [ETAT_ESSAI.maisons[0]!, ETAT_ESSAI.maisons[1]!];

describe("clés d'image : ne refaire que ce qui change", () => {
  it('déplacer une maison ou un tracé garde la clé, modifier son plan la change', () => {
    const cle = poseMaison(artisan, [1, 2, 3]).cle;
    expect(poseMaison({ ...artisan, x: 3, y: 9 }, [1, 2, 3]).cle).toBe(cle);
    expect(poseMaison({ ...artisan, graine: 6 }, [1, 2, 3]).cle).not.toBe(cle);
    expect(poseMaison(artisan, [1, 2, 9]).cle).not.toBe(cle);
    const tire = { ...artisan, pieces: artisan.pieces.map((p, i) => (i ? p : { ...p, contour: p.contour.map((q, k) => (k ? q : { x: q.x - 0.01, y: q.y })) })) };
    expect(clePlan(tire).cle).not.toBe(clePlan(artisan).cle);
    const t = ETAT_ESSAI.traces[0]!;
    expect(poseTrace({ ...t, trace: t.trace.map((p) => ({ x: p.x + 1.25, y: p.y - 2 })) }).cle).toBe(poseTrace(t).cle);
  });

  it('tourner change la clé, mais pas la clé sans angle : l’ancienne image sert en attendant', () => {
    const a = poseMaison(chaumiere, []);
    const b = poseMaison({ ...chaumiere, angle: 0.4 }, []);
    expect(b.cle).not.toBe(a.cle);
    expect(b.cleSansAngle).toBe(a.cleSansAngle);
    const e = ETAT_ESSAI.exterieurs[0]!;
    expect(poseExterieur({ ...e, angle: Math.PI * 2 }).cle).toBe(poseExterieur({ ...e, angle: 0 }).cle);
  });

  it('deux meubles semblables partagent leur image, où qu’ils soient', () => {
    const m = ETAT_ESSAI.meubles[0]!;
    const place = (id: string, x: number) => poseMeuble({ meuble: { ...m, id }, maison: null, pieceId: null, x, y: 0, angle: 0 });
    expect(place('u', 1).cle).toBe(place('v', 7).cle);
    expect(place('u', 1).id).not.toBe(place('v', 7).id);
  });
});

describe('zone modifiée d’un plan', () => {
  it('se limite aux pièces touchées', () => {
    const tire = { ...artisan, pieces: artisan.pieces.map((p) => (p.id === 'chambre' ? { ...p, contour: p.contour.map((q, i) => (i === 3 ? { x: q.x + 1, y: q.y } : q)) } : p)) };
    const z = zoneModifiee(artisan, tire)!;
    expect(z.x0).toBeCloseTo(5.6 - 1.2);
    expect(z.x1).toBeCloseTo(10.2 + 1.2);
    expect(z.y1).toBeCloseTo(4.4 + 1.2);
  });
  it('abandonne quand tout change', () => {
    expect(zoneModifiee(artisan, { ...artisan, toit: 'ardoises' })).toBeNull();
    expect(zoneModifiee(artisan, { ...artisan, pieces: artisan.pieces.slice(1) })).toBeNull();
  });
});

describe('répartition des meubles', () => {
  const r = repartir(ETAT_ESSAI);
  it('trouve la pièce de chaque meuble et la lumière de chaque pièce', () => {
    const de = (id: string) => r.places.find((p) => p.meuble.id === id)!;
    expect(de('artisan-0').pieceId).toBe('salle');
    expect(de('artisan-18').pieceId).toBe('atelier');
    expect(de('dehors-0')).toMatchObject({ maison: null, pieceId: null });
    const [salle, chambre, atelier] = r.puissances.get('artisan')! as [number, number, number];
    expect(salle).toBeCloseTo(4.2 ** 2 * 1.15);
    expect(chambre).toBeCloseTo(1.8 ** 2 * 0.8);
    expect(atelier).toBeCloseTo(9 * 0.9);
    expect(r.puissances.get('chaumiere')![1]).toBe(0);
    expect(puissanceDe(ETAT_ESSAI.meubles[0]!)).toBe(0);
  });
  it('place dans le monde en suivant la maison', () => {
    const p = r.places[0]!;
    expect(p.angle).toBeCloseTo(chaumiere.angle + p.meuble.angle);
    const m = versMonde(chaumiere, p.meuble);
    expect([p.x, p.y]).toEqual([m.x, m.y]);
    expect(contient(chaumiere.pieces[0]!.contour, p.meuble)).toBe(true);
  });
});
