import { describe, expect, it } from 'vitest';
import { MINUTES_SURES, Souffle } from '../../src/jeu/interface/souffle';
import { deserialiser, etatInitial, reglerVitesse, serialiser } from '../../src/modele';
import { ok } from '../modele/outils';
import { telephone } from './outils';

/** Minutes de jeu que dure `s` secondes réelles : 3 par seconde à ×1. */
const minutes = (s: number, v: number): number => s * 3 * v;

describe('la vitesse ×10', () => {
  it('tient sa vitesse quand le calcul est léger, et se retient quand il est lourd', () => {
    const s = new Souffle();
    expect(s.tenir(0.1, 10)).toBe(0.1);
    s.noter(3, 3);
    expect(s.tenir(0.1, 10)).toBe(0.1);
    const lourd = new Souffle();
    lourd.noter(1, 50);
    expect(minutes(lourd.tenir(0.1, 10), 10)).toBeCloseTo(MINUTES_SURES);
    // À soixante images par seconde, une demi-minute par image : rien à retenir.
    expect(lourd.tenir(1 / 60, 10)).toBe(1 / 60);
    // De ×1 à ×5, rien ne change, même au pire.
    for (const v of [0, 1, 2, 3, 5] as const) expect(lourd.tenir(0.1, v), `×${v}`).toBeCloseTo(0.1, 12);
  });
  it('se choisit au bouton après ×5, puis revient à la pause ; construire l’arrête et la rend', () => {
    const { s } = telephone(etatInitial());
    s.partie.reglerVitesse(5);
    s.partie.reglerVitesse(10);
    expect(s.partie.etat.horloge.vitesse).toBe(10);
    s.partie.suspendre();
    expect(s.partie.etat.horloge.vitesse).toBe(0);
    s.partie.reprendre();
    expect(s.partie.etat.horloge.vitesse).toBe(10);
    s.partie.basculerPause();
    s.partie.basculerPause();
    expect(s.partie.etat.horloge.vitesse).toBe(10);
  });
  it('s’enregistre et se relit ; une vitesse inconnue redevient ×1', () => {
    const lire = (t: string) => { const r = deserialiser(t); if (!r.ok) throw new Error('illisible'); return r.etat.horloge.vitesse; };
    const texte = serialiser(ok(reglerVitesse(etatInitial(), 10)).etat);
    expect(lire(texte)).toBe(10);
    expect(lire(texte.replace('"vitesse":10', '"vitesse":5'))).toBe(5);
    expect(lire(texte.replace('"vitesse":10', '"vitesse":7'))).toBe(1);
  });
});
