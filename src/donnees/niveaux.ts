/** Échelle de richesse des familles, du plus modeste au plus riche. Les niveaux des autres fichiers de données s'y réfèrent. */
export interface Niveau {
  id: string;
  numero: number;
  /** Nom français montré au joueur. */
  nom: string;
}

export const NIVEAUX: readonly Niveau[] = [
  { id: 'paysan', numero: 1, nom: 'Paysan' },
  { id: 'fermier', numero: 2, nom: 'Fermier' },
  { id: 'artisan', numero: 3, nom: 'Artisan' },
  { id: 'marchand', numero: 4, nom: 'Marchand' },
  { id: 'negociant', numero: 5, nom: 'Négociant' },
  { id: 'bourgeois', numero: 6, nom: 'Bourgeois' },
  { id: 'notable', numero: 7, nom: 'Notable' },
  { id: 'noble', numero: 8, nom: 'Noble' },
  { id: 'royal', numero: 9, nom: 'Royal' },
];
