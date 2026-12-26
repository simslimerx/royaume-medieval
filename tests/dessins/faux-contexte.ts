type Matrice = [number, number, number, number, number, number];
export interface Journal { gestes: string[]; points: [number, number][] }

/** Contexte factice : suit la transformation, relève ce que l'on peint et où, refuse les nombres invalides et les `save` oubliés. */
export function fauxContexte(journal: Journal, taille = 400): CanvasRenderingContext2D {
  let m: Matrice = [1, 0, 0, 1, 0, 0];
  const pile: Matrice[] = [];
  let chemin: [number, number][] = [];
  const mult = (a: number, b: number, c: number, d: number, e: number, f: number): void => {
    const [p, q, r, s, u, v] = m;
    m = [p * a + r * b, q * a + s * b, p * c + r * d, q * c + s * d, p * e + r * f + u, q * e + s * f + v];
  };
  const noter = (x: number, y: number): void => void chemin.push([m[0] * x + m[2] * y + m[4], m[1] * x + m[3] * y + m[5]]);
  const degrade = () => { const l: string[] = []; return { addColorStop: (k: number, c: string) => void l.push(`${k}${c}`), toString: () => l.join() }; };
  const base: Record<string, unknown> = {
    canvas: { width: taille, height: taille }, globalAlpha: 1,
    getTransform: () => {
      const [a, b, c, d, e, f] = m;
      const k = a * d - b * c;
      // La même matrice, avec le peu de `DOMMatrix` que lisent les textures.
      const de = (a: number, b: number, c: number, d: number, e: number, f: number) => ({ a, b, c, d, e, f, transformPoint: (p: { x: number; y: number }) => ({ x: a * p.x + c * p.y + e, y: b * p.x + d * p.y + f }) });
      return { ...de(a, b, c, d, e, f), inverse: () => de(d / k, -b / k, -c / k, a / k, (c * f - d * e) / k, (b * e - a * f) / k) };
    },
    setTransform: (a: number, b: number, c: number, d: number, e: number, f: number) => void (m = [a, b, c, d, e, f]),
    createLinearGradient: degrade, createRadialGradient: degrade, createPattern: () => ({ setTransform: () => undefined, toString: () => 'motif' }),
    getImageData: (_x: number, _y: number, l: number, h: number) => ({ data: new Uint8ClampedArray(l * h * 4) }), createImageData: (l: number, h: number) => ({ data: new Uint8ClampedArray(l * h * 4), width: l, height: h }),
    save: () => void pile.push([...m]),
    restore: () => { const p = pile.pop(); if (!p) throw new Error('restore de trop'); m = p; },
    translate: (x: number, y: number) => mult(1, 0, 0, 1, x, y), scale: (x: number, y: number) => mult(x, 0, 0, y, 0, 0),
    rotate: (a: number) => mult(Math.cos(a), Math.sin(a), -Math.sin(a), Math.cos(a), 0, 0),
    beginPath: () => void (chemin = []), moveTo: noter, lineTo: noter, ellipse: noter, arc: noter,
    fillRect: (x: number, y: number, l: number, h: number) => void journal.gestes.push(`fillRect ${String(base.fillStyle)} ${[x, y, l, h].map((n) => n.toFixed(3)).join()}`),
    ouverts: () => pile.length,
  };
  const peindre = (quoi: 'fill' | 'stroke') => (): void => {
    journal.gestes.push(`${quoi} ${String(base[`${quoi}Style`])} ${chemin.map((p) => p.map((n) => n.toFixed(3)).join()).join(' ')}`);
    journal.points.push(...chemin);
  };
  Object.assign(base, { fill: peindre('fill'), stroke: peindre('stroke') });
  return new Proxy(base, {
    get: (cible, cle: string) => {
      const v = cle in cible ? cible[cle] : () => undefined;
      return typeof v !== 'function' ? v : (...args: unknown[]) => {
        for (const a of args) if (typeof a === 'number' && !Number.isFinite(a)) throw new Error(`${cle} : nombre invalide`);
        return (v as (...a: unknown[]) => unknown)(...args);
      };
    },
    set: (cible, cle: string, valeur) => { cible[cle] = valeur; return true; },
  }) as unknown as CanvasRenderingContext2D;
}
/** Peint à 100 px par mètre et rend le journal, points ramenés en mètres. */
export function relever(peindre: (ctx: CanvasRenderingContext2D) => void): Journal {
  const journal: Journal = { gestes: [], points: [] };
  const ctx = fauxContexte(journal);
  ctx.scale(100, 100);
  peindre(ctx);
  if ((ctx as unknown as { ouverts(): number }).ouverts()) throw new Error('save sans restore');
  return { gestes: journal.gestes, points: journal.points.map(([x, y]) => [x / 100, y / 100]) };
}

/** Ce qu'un navigateur fournit et que Node n'a pas : à poser dans `beforeAll`, à retirer avec `vi.unstubAllGlobals`. */
export function poserFauxNavigateur(poser: (nom: string, valeur: unknown) => void): void {
  poser('document', { createElement: () => { const ctx = fauxContexte({ gestes: [], points: [] }); return { width: 400, height: 400, getContext: () => ctx }; } });
  poser('DOMMatrix', class { constructor(readonly m: number[]) { if (!m.every(Number.isFinite)) throw new Error('DOMMatrix : nombre invalide'); } });
  poser('Path2D', class { moveTo(): void {} lineTo(): void {} quadraticCurveTo(): void {} bezierCurveTo(): void {} ellipse(): void {} arc(): void {} addPath(): void {} closePath(): void {} rect(): void {} });
}
