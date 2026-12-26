/**
 * Mémoire à plafond : quand elle déborde, les choses inutilisées depuis le plus longtemps partent les premières.
 * Ce qui a servi à l'image en cours n'est jamais jeté, même au-dessus du plafond.
 */
export class CacheBorne<T> {
  private readonly table = new Map<string, { valeur: T; poids: number; vu: number }>();
  private total = 0;

  constructor(
    public plafond: number,
    private readonly liberer: (valeur: T, cle: string) => void = () => {},
  ) {}

  get taille(): number {
    return this.table.size;
  }

  /** Somme des poids (des octets, pour les images). */
  get poids(): number {
    return this.total;
  }

  /** Poids de ce qui a servi à l'image `image` : rien de tout cela ne peut partir. */
  poidsServi(image: number): number {
    let n = 0;
    for (const e of this.table.values()) if (e.vu >= image) n += e.poids;
    return n;
  }

  a(cle: string): boolean {
    return this.table.has(cle);
  }

  /** Rend la valeur sans la compter comme utilisée. */
  voir(cle: string): T | undefined {
    return this.table.get(cle)?.valeur;
  }

  /** Rend la valeur et note qu'elle a servi à l'image `image`. */
  lire(cle: string, image: number): T | undefined {
    const e = this.table.get(cle);
    if (!e) return undefined;
    if (e.vu !== image) {
      e.vu = image;
      // Remise en queue : l'ordre de la table est l'ordre d'utilisation.
      this.table.delete(cle);
      this.table.set(cle, e);
    }
    return e.valeur;
  }

  ecrire(cle: string, valeur: T, poids: number, image: number): void {
    this.oublier(cle);
    this.table.set(cle, { valeur, poids, vu: image });
    this.total += poids;
  }

  oublier(cle: string): void {
    const e = this.table.get(cle);
    if (!e) return;
    this.table.delete(cle);
    this.total -= e.poids;
    this.liberer(e.valeur, cle);
  }

  /** Ramène le total sous le plafond. Renvoie le nombre d'éléments jetés. */
  evincer(image: number): number {
    let n = 0;
    for (const [cle, e] of this.table) {
      if (this.total <= this.plafond || e.vu >= image) break;
      this.oublier(cle);
      n++;
    }
    return n;
  }

  vider(): void {
    for (const cle of [...this.table.keys()]) this.oublier(cle);
  }
}
