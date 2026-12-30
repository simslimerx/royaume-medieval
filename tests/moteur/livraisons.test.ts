import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Demande, Livraison } from '../../src/jeu/moteur/atelier';
import { CacheBorne } from '../../src/jeu/moteur/cache';
import { Chantier, PRIORITE } from '../../src/jeu/moteur/chantier';
import { MoteurGl } from '../../src/jeu/moteur/moteur';
import { type Pose, poseMaison, poseMeuble } from '../../src/jeu/moteur/sujets';
import { ETAT_ESSAI } from '../../src/jeu/banc/scene-essai';

/** Un ouvrier que le test fait travailler quand il veut. */
const { ouvriers, FauxOuvrier } = vi.hoisted(() => {
  const ouvriers: { recues: unknown[]; onmessage?: (e: { data: unknown }) => void }[] = [];
  class FauxOuvrier {
    recues: unknown[] = [];
    onmessage?: (e: { data: unknown }) => void;
    constructor() {
      ouvriers.push(this);
    }
    postMessage(d: unknown): void {
      this.recues.push(d);
    }
    terminate(): void {}
  }
  return { ouvriers, FauxOuvrier };
});
vi.mock('../../src/jeu/moteur/ouvrier?worker&inline', () => ({ default: FauxOuvrier }));

/** Ce que l'atelier répondrait, sans rien peindre. */
const livrer = (d: Demande & { type: 'fiche' }): Livraison => ({
  cle: d.cle, images: [], ms: 1,
  fiche: { angle: d.sujet.genre === 'maison' ? d.sujet.plan.angle : 'angle' in d.sujet ? d.sujet.angle : 0, parties: [], ombres: [], lumieres: [], lumieresFermees: [], pastilles: [] },
});

/** Le suivi et le rangement du vrai moteur, sans carte graphique. */
function moteur() {
  const chantier = new Chantier(1);
  const m = Object.assign(Object.create(MoteurGl.prototype), {
    chantier, image: 1, serie: 0, retard: 0, palier: 64, variantes: ['jour'], manque: false, remuant: false, cadence: { blocs: 20 },
    suivis: new Map(), demandees: new Map(), images: new CacheBorne<unknown>(1e9), fiches: new CacheBorne<{ angle: number }>(1e9),
  });
  const ouvrier = ouvriers.at(-1)!;
  ouvrier.onmessage!({ data: 'pret' });
  return {
    /** Une image du jeu ; `ranger` faux : le moteur est occupé et laisse les livraisons attendre. */
    image(poses: Pose[], ranger = true): void {
      m.image++;
      if (ranger) m.recevoir(m.image * 16);
      chantier.nouvelleListe();
      for (const p of poses) m.suivre(p, PRIORITE.visible, m.image * 16);
      chantier.distribuer();
    },
    /** L'ouvrier rend tout ce qu'il a reçu ; renvoie le nombre de livraisons. */
    travailler(): number {
      const l = ouvrier.recues.splice(0) as (Demande & { type: 'fiche' })[];
      for (const d of l) ouvrier.onmessage!({ data: livrer(d) });
      return l.length;
    },
    fiche: (p: Pose): number | undefined => m.fiches.voir(p.cle)?.angle,
    suivi: (p: Pose): { courante: string; angle: number } => m.suivis.get(p.id),
    oublier: (): void => m.demandees.clear(),
  };
}

const plan = { ...ETAT_ESSAI.maisons[1]!, angle: 0.6 };
const meuble = (id: string, angle: number): Pose => poseMeuble({ meuble: { ...ETAT_ESSAI.meubles[0]!, id }, maison: null, x: 3, y: 4, angle } as unknown as Parameters<typeof poseMeuble>[0]);
const POSES: [string, Pose][] = [['un meuble tourné', meuble('a', Math.PI / 2)], ['une maison tournée', poseMaison(plan, [])]];

describe('livraisons des ouvriers', () => {
  beforeEach(() => vi.stubGlobal('OffscreenCanvas', class { getContext(): object { return {}; } }));
  afterEach(() => vi.unstubAllGlobals());

  it('range d’abord le plus pressé, puis dans l’ordre d’arrivée ; un souhait plus pressant fait passer devant', () => {
    const c = new Chantier(1);
    const ouvrier = ouvriers.at(-1)!;
    ouvrier.onmessage!({ data: 'pret' });
    const demander = (cle: string, priorite: number): void => c.vouloir(cle, priorite, () => ({ type: 'fiche', cle }) as unknown as Demande);
    const rendre = (cle: string, priorite: number): void => {
      demander(cle, priorite);
      c.distribuer();
      ouvrier.recues.length = 0;
      ouvrier.onmessage!({ data: { cle, images: [], ms: 1 } });
    };
    rendre('lointain 1', PRIORITE.avance);
    rendre('lointain 2', PRIORITE.avance);
    rendre('meuble', PRIORITE.dessous);
    rendre('écran', PRIORITE.visible);
    // On touche le toit : le meuble déjà livré passe devant tout.
    demander('meuble', PRIORITE.ouverture);
    expect([1, 2, 3, 4, 5].map(() => c.prendre()?.cle)).toEqual(['meuble', 'écran', 'lointain 1', 'lointain 2', undefined]);
    expect(c.attendues).toBe(0);
  });

  it.each(POSES)('ne redemande pas %s livré mais pas encore rangé, et garde son angle', (_, pose) => {
    const j = moteur();
    j.image([pose]);
    expect(j.travailler()).toBe(1);
    // Le moteur est occupé (grande retouche, images lourdes) : la livraison attend, la scène redit ce qui lui manque.
    j.image([pose], false);
    j.image([pose], false);
    j.image([pose]);
    expect.soft(j.travailler()).toBe(0);
    j.image([pose]);
    expect(j.fiche(pose)).toBeCloseTo(pose.angle, 2);
    expect(j.suivi(pose)).toMatchObject({ courante: pose.cle });
    expect(j.suivi(pose).angle).toBeCloseTo(pose.angle, 2);
  });

  it.each(POSES)('range %s à son angle même si la demande a été oubliée', (_, pose) => {
    const j = moteur();
    j.image([pose]);
    j.oublier();
    j.travailler();
    j.image([pose]);
    expect(j.fiche(pose)).toBeCloseTo(pose.angle, 2);
  });

  it('distingue ce qui est attendu à l’écran, ce qui borde l’écran et ce qui se prépare d’avance', () => {
    const c = new Chantier(1);
    const ouvrier = ouvriers.at(-1)!;
    ouvrier.onmessage!({ data: 'pret' });
    const demander = (cle: string, priorite: number): void => {
      c.vouloir(cle, priorite, () => ({ type: 'fiche', cle, sujet: POSES[0]![1].sujet, palier: 16, variantes: ['jour'], deja: [] }));
      c.distribuer();
      for (const d of ouvrier.recues.splice(0) as (Demande & { type: 'fiche' })[]) ouvrier.onmessage!({ data: livrer(d) });
    };
    demander('avance', PRIORITE.avance);
    expect([c.attendues, c.proches]).toEqual([0, 0]);
    // Un bloc à cheval sur le bord attend cette image-là : elle doit faire remonter la scène, sans retenir l'écran.
    demander('abords', PRIORITE.dessous);
    expect([c.attendues, c.proches]).toEqual([0, 1]);
    demander('ecran', PRIORITE.visible);
    expect([c.attendues, c.proches]).toEqual([1, 2]);
    while (c.prendre());
    expect([c.attendues, c.proches]).toEqual([0, 0]);
  });
});
