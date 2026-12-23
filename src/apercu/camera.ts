/** Vue sur la carte : point du monde au centre de l'écran, et pixels d'écran par mètre. */
export interface Vue {
  x: number;
  y: number;
  z: number;
}
export const Z_MAX = 60;

const lisser = (t: number): number => t * t * (3 - 2 * t);

/**
 * Voyage d'une vue à l'autre : on prend de la hauteur, on survole, on redescend (Van Wijk et Nuij).
 * `large` : largeur de l'écran en pixels. Rend la vue à l'instant t (0..1) et la durée conseillée, en ms.
 */
export function voyage(de: Vue, vers: Vue, large: number): { duree: number; a(t: number): Vue } {
  const [w0, w1] = [large / de.z, large / vers.z];
  const d = Math.hypot(vers.x - de.x, vers.y - de.y);
  const RHO = 1.3;
  if (d < w0 * 0.02) {
    const s = Math.abs(Math.log(w1 / w0));
    return { duree: 260 + s * 220, a: (t) => ({ x: de.x + (vers.x - de.x) * lisser(t), y: de.y + (vers.y - de.y) * lisser(t), z: de.z * (vers.z / de.z) ** lisser(t) }) };
  }
  const b = (i: 0 | 1): number => (w1 * w1 - w0 * w0 + (i ? -1 : 1) * RHO ** 4 * d * d) / (2 * (i ? w1 : w0) * RHO * RHO * d);
  const r = (i: 0 | 1): number => Math.log(-b(i) + Math.sqrt(b(i) ** 2 + 1));
  const [r0, r1] = [r(0), r(1)];
  const S = (r1 - r0) / RHO;
  return {
    duree: Math.max(500, Math.min(2400, S * 620)),
    a(t) {
      if (t >= 1) return vers;
      const s = S * lisser(t);
      const u = (w0 / (RHO * RHO * d)) * (Math.cosh(r0) * Math.tanh(RHO * s + r0) - Math.sinh(r0));
      const w = (w0 * Math.cosh(r0)) / Math.cosh(RHO * s + r0);
      return { x: de.x + (vers.x - de.x) * u, y: de.y + (vers.y - de.y) * u, z: large / w };
    },
  };
}

/** Glisser, pincer, molette, double toucher. `bouger` reçoit la nouvelle vue ; `poser` est appelé quand la main se lève. */
export function ecouterGestes(cible: HTMLElement, o: { vue(): Vue; bouger(v: Vue): void; poser(): void; doubleToucher(x: number, y: number): void; debut(): void }): void {
  const doigts = new Map<number, { x: number; y: number }>();
  let traces: { t: number; x: number; y: number }[] = [];
  let elan = 0;
  let dernierToucher = { t: -Infinity, x: 0, y: 0 };
  let parcouru = 0;
  let plusieurs = false;
  const milieu = (): { x: number; y: number; d: number } => {
    const p = [...doigts.values()];
    const [a, b] = [p[0]!, p[1] ?? p[0]!];
    return { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2, d: Math.hypot(a.x - b.x, a.y - b.y) };
  };
  const centre = (): { x: number; y: number } => ({ x: cible.clientWidth / 2, y: cible.clientHeight / 2 });
  /** Zoome en gardant sous (x, y) le même point du monde. */
  const zoomer = (x: number, y: number, k: number): void => {
    const v = o.vue();
    const c = centre();
    const z = v.z * k;
    o.bouger({ x: v.x + (x - c.x) * (1 / v.z - 1 / z), y: v.y + (y - c.y) * (1 / v.z - 1 / z), z });
  };
  const lieu = (e: PointerEvent | WheelEvent): { x: number; y: number } => {
    const r = cible.getBoundingClientRect();
    return { x: e.clientX - r.left, y: e.clientY - r.top };
  };
  cible.addEventListener('pointerdown', (e) => {
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    cancelAnimationFrame(elan);
    cible.setPointerCapture(e.pointerId);
    doigts.set(e.pointerId, lieu(e));
    if (doigts.size === 1) {
      parcouru = 0;
      plusieurs = false;
      traces = [];
      o.debut();
    } else plusieurs = true;
  });
  cible.addEventListener('pointermove', (e) => {
    const avant = doigts.get(e.pointerId);
    if (!avant || doigts.size > 2) return;
    const m0 = milieu();
    const p = lieu(e);
    doigts.set(e.pointerId, p);
    const m1 = milieu();
    parcouru += Math.hypot(p.x - avant.x, p.y - avant.y);
    const v = o.vue();
    const c = centre();
    const z = v.z * (doigts.size === 2 && m0.d > 10 && m1.d > 10 ? m1.d / m0.d : 1);
    // Le point du monde qui était sous le milieu des doigts y reste.
    o.bouger({ x: v.x + (m0.x - c.x) / v.z - (m1.x - c.x) / z, y: v.y + (m0.y - c.y) / v.z - (m1.y - c.y) / z, z });
    traces.push({ t: e.timeStamp, x: m1.x, y: m1.y });
    if (traces.length > 12) traces.shift();
  });
  const lever = (e: PointerEvent): void => {
    if (!doigts.delete(e.pointerId)) return;
    if (doigts.size) {
      traces = [];
      return;
    }
    const p = lieu(e);
    if (e.type === 'pointerup' && parcouru < 8 && !plusieurs) {
      if (e.timeStamp - dernierToucher.t < 320 && Math.hypot(p.x - dernierToucher.x, p.y - dernierToucher.y) < 36) {
        dernierToucher.t = -Infinity;
        o.doubleToucher(p.x, p.y);
        return;
      }
      dernierToucher = { t: e.timeStamp, ...p };
    }
    // Élan : la carte continue un peu sur sa lancée.
    const recents = traces.filter((q) => e.timeStamp - q.t < 90);
    const [a, b] = [recents[0], recents[recents.length - 1]];
    if (!plusieurs && a && b && b.t - a.t > 12) {
      let [vx, vy] = [(b.x - a.x) / (b.t - a.t), (b.y - a.y) / (b.t - a.t)];
      let t0 = performance.now();
      const glisser = (t: number): void => {
        const dt = Math.min(50, t - t0);
        t0 = t;
        const f = Math.exp(-dt / 220);
        [vx, vy] = [vx * f, vy * f];
        if (Math.hypot(vx, vy) < 0.03) return o.poser();
        const v = o.vue();
        o.bouger({ x: v.x - (vx * dt) / v.z, y: v.y - (vy * dt) / v.z, z: v.z });
        elan = requestAnimationFrame(glisser);
      };
      if (Math.hypot(vx, vy) > 0.15) {
        elan = requestAnimationFrame(glisser);
        return;
      }
    }
    o.poser();
  };
  cible.addEventListener('pointerup', lever);
  cible.addEventListener('pointercancel', lever);
  let fin = 0;
  cible.addEventListener('wheel', (e) => {
    e.preventDefault();
    cancelAnimationFrame(elan);
    o.debut();
    const p = lieu(e);
    zoomer(p.x, p.y, Math.exp(-e.deltaY * (e.deltaMode === 1 ? 0.05 : e.ctrlKey ? 0.01 : 0.0016)));
    clearTimeout(fin);
    fin = window.setTimeout(o.poser, 140);
  }, { passive: false });
}
