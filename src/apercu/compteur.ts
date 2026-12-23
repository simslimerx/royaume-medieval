/** Mesure la fluidité ressentie : images par seconde pendant les gestes, pire image, et temps pour que la vue redevienne nette. */
export class Compteur {
  /** Durées des images récentes, pendant les gestes seulement. */
  private images: { t: number; d: number }[] = [];
  private avant = 0;
  private flou = 0;
  private nettete: number | null = null;

  /** À appeler à chaque image. `bouge` : un geste ou un voyage est en cours ; `nette` : tout l'écran est à la bonne finesse. */
  image(t: number, bouge: boolean, nette: boolean): void {
    // La première image d'un geste ne compte pas : la page dormait avant elle.
    if (bouge && this.avant) this.images.push({ t, d: t - this.avant });
    this.avant = bouge ? t : 0;
    while (this.images.length && t - this.images[0]!.t > 5000) this.images.shift();
    if (!nette) this.flou ||= t;
    else if (this.flou) {
      this.nettete = t - this.flou;
      this.flou = 0;
    }
  }

  /** Images par seconde des derniers gestes ; null si rien n'a bougé depuis cinq secondes. */
  get ips(): number | null {
    if (this.images.length < 5) return null;
    return (1000 * this.images.length) / this.images.reduce((s, i) => s + i.d, 0);
  }

  texte(): { avis: 'Fluide' | 'Correct' | 'Saccadé' | null; lignes: string[] } {
    const ips = this.ips;
    const secondes = (ms: number): string => `${(ms / 1000).toFixed(1).replace('.', ',')} s`;
    const nettete = this.flou ? 'Se précise…' : this.nettete === null ? '' : `Nette en ${secondes(this.nettete)}`;
    if (ips === null) return { avis: null, lignes: ['Glisse ou pince la carte pour mesurer', ...(nettete ? [nettete] : [])] };
    return {
      avis: ips >= 50 ? 'Fluide' : ips >= 30 ? 'Correct' : 'Saccadé',
      lignes: [`${Math.round(ips)} images par seconde`, `Pire image : ${Math.round(Math.max(...this.images.map((i) => i.d)))} ms`, ...(nettete ? [nettete] : [])],
    };
  }
}
