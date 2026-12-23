/** Dessins qui ont échoué : le joueur voit une vignette neutre, le détail va au panneau de diagnostic. */
export const incidents: string[] = [];

export function noterIncident(texte: string): void {
  if (!incidents.includes(texte) && incidents.length < 20) incidents.push(texte);
}

/** Peint, ou laisse un parchemin vide si le dessin échoue. */
export function peindreOuNeutre(canevas: HTMLCanvasElement, nom: string, peindre: () => void): void {
  try {
    peindre();
  } catch (e) {
    noterIncident(`${nom} : ${String(e)}`);
    const { width: l, height: h } = canevas;
    const ctx = canevas.getContext('2d');
    if (!ctx) return;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.globalAlpha = 1;
    ctx.fillStyle = '#c9b68c';
    ctx.fillRect(0, 0, l, h);
    ctx.strokeStyle = 'rgba(42, 26, 22, 0.28)';
    ctx.lineWidth = Math.max(1, l / 60);
    ctx.strokeRect(l * 0.12, h * 0.12, l * 0.76, h * 0.76);
  }
}
