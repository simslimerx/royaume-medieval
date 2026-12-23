/**
 * Objets graphiques qui ne servent plus aux caches, mais peut-être encore à la scène affichée.
 * Règle : on ne détruit jamais sur-le-champ. Un cache JETTE ici ; après chaque nouvelle scène, on VIDE
 * en gardant tout ce qu'elle montre encore. Rien de ce qui est à l'écran ne peut donc être détruit.
 */
export class Corbeille<T extends object> {
  private readonly jetes = new Set<T>();

  constructor(private readonly detruire: (chose: T) => void) {}

  get taille(): number {
    return this.jetes.size;
  }

  jeter(chose: T): void {
    this.jetes.add(chose);
  }

  /** Détruit tout ce qui n'est pas dans `affiches`. */
  vider(affiches: ReadonlySet<T>): void {
    for (const chose of this.jetes) {
      if (affiches.has(chose)) continue;
      this.jetes.delete(chose);
      this.detruire(chose);
    }
  }
}
