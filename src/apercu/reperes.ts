import { type Carte, COTE_DEPART } from '../carte/contrat';

type Ctx = CanvasRenderingContext2D;
type Vers = (v: number) => number;

/** Terrain de départ : quatre coins et un tireté discret. */
export function cadreDepart(ctx: Ctx, c: Carte, X: Vers, Y: Vers, s: number, ratio: number): void {
  const [x0, y0, l] = [X(c.depart.x), Y(c.depart.y), COTE_DEPART * s];
  if (l < 24 * ratio || x0 > ctx.canvas.width || y0 > ctx.canvas.height || x0 + l < 0 || y0 + l < 0) return;
  ctx.save();
  ctx.lineJoin = 'round';
  const coin = Math.min(l * 0.2, 26 * ratio);
  const tracer = (): void => {
    ctx.beginPath();
    for (const [u, v, a, b] of [[x0, y0, 1, 1], [x0 + l, y0, -1, 1], [x0 + l, y0 + l, -1, -1], [x0, y0 + l, 1, -1]] as const) {
      ctx.moveTo(u + a * coin, v);
      ctx.lineTo(u, v);
      ctx.lineTo(u, v + b * coin);
    }
    ctx.stroke();
  };
  ctx.setLineDash([3 * ratio, 6 * ratio]);
  ctx.strokeStyle = 'rgba(255,248,226,0.75)';
  ctx.lineWidth = 1.5 * ratio;
  ctx.strokeRect(x0, y0, l, l);
  ctx.setLineDash([]);
  ctx.strokeStyle = 'rgba(42,26,22,0.8)';
  ctx.lineWidth = 5 * ratio;
  tracer();
  ctx.strokeStyle = '#ffe9b0';
  ctx.lineWidth = 2.5 * ratio;
  tracer();
  ctx.restore();
}

/** Repères de la vue de loin : une étoile par lieu à découvrir, un drapeau au départ. Ils s'effacent quand on s'approche. */
export function reperes(ctx: Ctx, c: Carte, X: Vers, Y: Vers, z: number, ratio: number): void {
  const a = Math.max(0, Math.min(1, (6 - z) / 2));
  if (a <= 0) return;
  ctx.save();
  ctx.globalAlpha = a;
  ctx.lineJoin = 'round';
  const k = ratio * (z < 1 ? 0.72 : 1);
  for (const l of c.lieux) {
    const [x, y] = [X(l.x), Y(l.y)];
    ctx.beginPath();
    for (let i = 0; i < 8; i++) {
      const r = (i % 2 ? 2.6 : 7) * k;
      ctx[i ? 'lineTo' : 'moveTo'](x + Math.sin((i * Math.PI) / 4) * r, y - Math.cos((i * Math.PI) / 4) * r);
    }
    ctx.closePath();
    ctx.lineWidth = 3 * k;
    ctx.strokeStyle = '#2a1a16';
    ctx.stroke();
    ctx.fillStyle = '#f3c24c';
    ctx.fill();
  }
  const [x, y] = [X(c.depart.x + COTE_DEPART / 2), Y(c.depart.y + COTE_DEPART / 2)];
  ctx.lineWidth = 3 * k;
  ctx.strokeStyle = '#2a1a16';
  ctx.beginPath();
  ctx.moveTo(x, y);
  ctx.lineTo(x, y - 24 * k);
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(x, y - 25 * k);
  ctx.lineTo(x + 17 * k, y - 19.5 * k);
  ctx.lineTo(x, y - 13 * k);
  ctx.closePath();
  ctx.lineWidth = 2.4 * k;
  ctx.stroke();
  ctx.fillStyle = '#c0432e';
  ctx.fill();
  ctx.restore();
}
