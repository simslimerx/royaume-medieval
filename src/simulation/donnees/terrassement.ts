/** Creuser et remblayer la terre (`activerTerrassement`). Aucune logique ici. Une case fait un mètre de côté ; il n'y a qu'un niveau. */
export const TERRASSEMENT = {
  /** Heures d'ouvrage par case. À la pelle, un homme seul ouvre une quinzaine de cases par jour. */
  heures: { creuser: 0.5, remblayer: 0.3 },
  /** Vitesse de l'outillage du pays : à remonter avec l'âge (meilleures pelles, charrues, puis machines). */
  allure: 1,
  /** Sans déblais en réserve, on va gratter la terre alentour : tant de fois plus long, jamais impossible. */
  sansDeblais: 1.5,
  /** Cases au plus d'un seul tracé. */
  max: 400,
  /** Largeurs du pinceau proposées (m). */
  pinceaux: [1, 2, 3, 5] as readonly number[],
  /** Cases que l'eau gagne par minute de jeu : une rangée à la fois, et jamais plus de tant. */
  eauParMinute: 4,
  /** À partir de ce gel (0..1), l'eau n'avance plus ; et la terre, trop dure, ne se creuse plus. */
  gelEau: 0.5,
  gelTerre: 0.95,
  /** Une alerte sur un tracé laissé reste tant d'heures. */
  annonce: 12,
};
/** Marcher (1 : l'herbe). Un canal d'un seul mètre s'enjambe ; plus large, il arrête : il faut un pont. */
export const MARCHE_TERRE = { fosse: 2.2, enjambe: 3, remblai: 1.1 };
/** Combler l'eau de la carte, par petites touches. */
export const COMBLER = {
  /** Mètres depuis la rive d'origine, dans un lac ou une mare. */
  lac: 3,
  /** D'une rivière, on ne prend que ses bords et ses anses : jamais la moitié de sa largeur, mesurée à tant de mètres autour. */
  voisinage: 4,
};
/** Le poisson : jours pour peupler un canal relié à une rivière ou à un lac, puis un étang fermé ; et surface (m²) d'un bon étang. */
export const PEUPLER = { relie: 6, ferme: 24, surface: 20 };
