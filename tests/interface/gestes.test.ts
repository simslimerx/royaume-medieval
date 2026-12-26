import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { DUREE_LONG, type DeuxDoigts, Gestes } from '../../src/jeu/interface/gestes';

let journal: string[];
let t: number;
let dernier: DeuxDoigts | null;
let g: Gestes;

beforeEach(() => {
  vi.useFakeTimers();
  journal = [];
  t = 0;
  dernier = null;
  g = new Gestes({
    toucher: (_p, o) => journal.push(o.double ? 'double' : 'toucher'),
    toucherLong: () => journal.push('long'),
    glisserDebut: (d, _p, o) => journal.push(`debut ${d.x},${d.y}${o.long ? ' long' : ''}${o.suite ? ' suite' : ''}`),
    glisser: () => { if (journal.at(-1) !== 'glisse') journal.push('glisse'); },
    glisserFin: () => journal.push('fin'),
    glisserCoupe: (c) => journal.push(`coupe ${c}`),
    deuxDebut: () => journal.push('deux'),
    deux: (d) => { dernier = d; },
    deuxFin: () => journal.push('deux fin'),
  }, () => t);
});
afterEach(() => vi.useRealTimers());

describe('gestes', () => {
  it('distingue toucher, tremblement du doigt et glisser', () => {
    g.poser(1, 100, 100);
    g.bouger(1, 104, 103);
    g.lever(1);
    expect(journal).toEqual(['toucher']);
    journal = [];
    g.poser(2, 100, 100);
    g.bouger(2, 110, 100);
    g.bouger(2, 150, 100);
    g.lever(2);
    expect(journal).toEqual(['debut 100,100', 'glisse', 'fin']);
  });

  it('reconnaît un double toucher, seulement au même endroit et assez vite', () => {
    const taper = (x: number): void => { g.poser(1, x, 50); g.lever(1); };
    taper(50); t = 200; taper(55);
    expect(journal).toEqual(['toucher', 'double']);
    t = 300; taper(55);
    expect(journal.at(-1)).toBe('toucher');
    t = 400; taper(200);
    expect(journal.at(-1)).toBe('toucher');
    t = 2000; taper(200);
    expect(journal.at(-1)).toBe('toucher');
  });

  it('reconnaît un toucher long, qui peut ensuite glisser', () => {
    g.poser(1, 10, 10);
    vi.advanceTimersByTime(DUREE_LONG + 1);
    expect(journal).toEqual(['long']);
    g.bouger(1, 40, 10);
    g.lever(1);
    expect(journal).toEqual(['long', 'debut 10,10 long', 'glisse', 'fin']);
    journal = [];
    g.poser(2, 10, 10);
    vi.advanceTimersByTime(DUREE_LONG + 1);
    g.lever(2);
    expect(journal).toEqual(['long']);
  });

  it('mesure pincement et rotation, même au-delà d’un demi-tour', () => {
    g.poser(1, 100, 100);
    g.poser(2, 200, 100);
    let facteur = 1;
    for (let i = 1; i <= 40; i++) {
      const a = (i / 40) * 1.5 * Math.PI;
      g.bouger(2, 100 + Math.cos(a) * (100 + i), 100 + Math.sin(a) * (100 + i));
      facteur *= dernier!.facteur;
    }
    expect(dernier!.angle).toBeCloseTo(1.5 * Math.PI, 5);
    expect(facteur).toBeCloseTo(1.4, 5);
    g.lever(1);
    g.lever(2);
    expect(journal).toEqual(['deux', 'deux fin']);
  });

  it('un deuxième doigt coupe le glisser ; le doigt restant ne fait que « suite »', () => {
    g.poser(1, 10, 10);
    g.bouger(1, 60, 10);
    g.poser(2, 200, 200);
    g.poser(3, 300, 300); // une paume : ignorée
    g.lever(3);
    g.lever(2);
    g.bouger(1, 90, 10);
    g.lever(1);
    expect(journal).toEqual(['debut 10,10', 'glisse', 'coupe deuxieme', 'deux', 'deux fin', 'debut 60,10 suite', 'glisse', 'fin']);
  });

  it('pointercancel et interruption coupent net, sans fausse suite', () => {
    g.poser(1, 10, 10);
    g.bouger(1, 60, 10);
    g.perdre(1);
    g.bouger(1, 90, 10);
    g.lever(1);
    expect(journal).toEqual(['debut 10,10', 'glisse', 'coupe systeme']);
    journal = [];
    g.poser(4, 10, 10);
    g.interrompre();
    g.lever(4);
    expect(journal).toEqual([]);
    expect(g.actif).toBe(false);
  });

  it('adopte un doigt venu d’ailleurs', () => {
    g.adopter(7, { x: 5, y: 700 }, { x: 5, y: 600 });
    g.bouger(7, 50, 400);
    g.lever(7);
    expect(journal).toEqual(['debut 5,700', 'glisse', 'fin']);
  });
});
