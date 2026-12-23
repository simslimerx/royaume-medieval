/** Icônes de l'interface : tracés originaux sur une grille de 24, en traits (`currentColor`). */
const TRACES = {
  regarder: 'M2.5 12s3.5-6.5 9.5-6.5S21.500 12 21.500 12 18 18.500 12 18.500 2.500 12 2.500 12zM12 9a3 3 0 1 0 0 6 3 3 0 0 0 0-6z',
  batir: 'M4 20h16V10H4zM4 15h16M9 10v5M15 10v5M12 15v5M7 15v0M6 10l6-6 6 6',
  meubler: 'M3 20V6M3 16h18v4M21 16v-3a3 3 0 0 0-3-3h-7v6M3 10h4.500a2 2 0 0 1 2 2v4',
  jardin: 'M12 21v-7M12 17l3.500-2.500M12 14a5 5 0 0 1-5.500-4.500A3.500 3.500 0 0 1 8 6a4.200 4.200 0 0 1 8 0 3.500 3.500 0 0 1 1.500 3.500A5 5 0 0 1 12 14zM7 21h10',
  catalogue: 'M12 6.500C10 4.800 7 4.500 3.500 4.800v13.400c3.500-.3 6.500 0 8.500 1.800 2-1.800 5-2.100 8.500-1.800V4.800C17 4.500 14 4.800 12 6.500zM12 6.500V20',
  menu: 'M4 7h16M4 12h16M4 17h16',
  annuler: 'M8 5L4 9l4 4M4 9h10a5.500 5.500 0 0 1 0 11H9',
  refaire: 'M16 5l4 4-4 4M20 9H10a5.500 5.500 0 0 0 0 11h5',
  aimant: 'M5 4h4v8a3 3 0 0 0 6 0V4h4v8a7 7 0 0 1-14 0zM5 8h4M15 8h4',
  pause: 'M8 5v14M16 5v14',
  lecture: 'M8 5l10 7-10 7z',
  vite: 'M4 6l7 6-7 6zM13 6l7 6-7 6z',
  tracer: 'M4 8V4h4M20 16v4h-4M4 12v8h8M12 4h8v8M14 10l-4 4',
  maison: 'M3.500 11.500L12 4l8.500 7.500M6 10v10h12V10M10 20v-5h4v5',
  porte: 'M6 21V7a6 4 0 0 1 12 0v14M4 21h16M14.500 13v1.500',
  fenetre: 'M5 4h14v16H5zM12 4v16M5 12h14M3.500 20h17',
  modele: 'M4 9.500h7V4H4zM14 6.500h6M17 3.500l3 3-3 3M20 14.500h-7V20h7zM10 17.500H4M7 14.500l-3 3 3 3',
  tourner: 'M19 12a7 7 0 1 1-2.500-5.400M17 3v4h-4',
  dupliquer: 'M8 8h12v12H8zM16 8V4H4v12h4',
  supprimer: 'M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13M10 11v5M14 11v5',
  teinte: 'M12 3.500s6 6.500 6 11a6 6 0 0 1-12 0c0-4.500 6-11 6-11zM9 14.500a3 3 0 0 0 3 3',
  sol: 'M3.500 12L12 6l8.500 6L12 18zM7.700 9l8.500 6M16.300 9l-8.500 6',
  mur: 'M3.500 5h17v14h-17zM3.500 9.700h17M3.500 14.300h17M9 5v4.700M15 9.700v4.600M9 14.300V19',
  toit: 'M2.500 14L12 5l9.500 9M6 13.500h4M12 13.500h4M8 17.500h4M14 17.500h4M12 9.500v0',
  coin: 'M5 20V11l6-6h9M5 5v0M5 8V5h3',
  enlever: 'M5 20V5h15M15 15l5 5M20 15l-5 5',
  ajouter: 'M4 18l8-9 8 9M12 9v0M12 2.500v4M10 4.500h4',
  plans: 'M4 5h16v14H4zM4 12h7V5M11 15v4M15 12h5M15 12v3',
  enregistrer: 'M5 4h11l3 3v13H5zM8 4v5h7V4M8 20v-6h8v6',
  heure: 'M12 3.500a8.500 8.500 0 1 0 0 17 8.500 8.500 0 0 0 0-17zM12 7.500V12l3 2',
  nouveau: 'M4 4h16v16H4zM12 8.500v7M8.500 12h7',
  aide: 'M12 3.500a8.500 8.500 0 1 0 0 17 8.500 8.500 0 0 0 0-17zM9.500 9.800a2.500 2.500 0 1 1 3.600 2.200c-.8.4-1.100.8-1.100 1.700M12 16.800v0',
  diagnostic: 'M3 13h4l2.500-7 4 12 2.500-7H21',
  valider: 'M4.5 12.500l5 5L19.500 7',
  plus: 'M5 10.500a1.500 1.500 0 1 0 0 3 1.500 1.500 0 0 0 0-3zM12 10.500a1.500 1.500 0 1 0 0 3 1.500 1.500 0 0 0 0-3zM19 10.500a1.500 1.500 0 1 0 0 3 1.500 1.500 0 0 0 0-3z',
  main: 'M12 3v18M3 12h18M9 6l3-3 3 3M9 18l3 3 3-3M6 9l-3 3 3 3M18 9l3 3-3 3',
  clavier: 'M3 7h18v11H3zM6.500 10.500v0M10 10.500v0M14 10.500v0M17.500 10.500v0M7 14.500h10',
  plume: 'M20 4c-7 0-12 4-14 11l-2 5M6 15c5 1 11-1 14-11M9 12l5-2.500M4 20h7',
  croix: 'M6 6l12 12M18 6L6 18',
  retour: 'M15 5l-7 7 7 7',
  loupe: 'M10.500 4a6.500 6.500 0 1 0 0 13 6.500 6.500 0 0 0 0-13zM15.500 15.500L21 21',
  terrain: 'M3.500 7l5.500-2.500 6 2.500 5.500-2.500v12.500L15 19.500l-6-2.500-5.500 2.500zM9 4.500V17M15 7v12.500',
  agrandir: 'M4 4h9v9H4zM17 14v7M13.500 17.500h7M16 4h4v4M4 16v4h4',
  rendre: 'M4 4h9v9H4zM13.500 17.500h7M16 4h4v4M4 16v4h4',
  serpe: 'M6 21l4-6.500M10 14.500c-3-1.500-3.500-6-.5-8.800C12.500 3 17.500 3.300 20 7c-3-1.300-6.200-.8-7.600 1.200-1.300 1.800-1 4.300-2.400 6.300z',
  pinceau: 'M20 3.500L11 13M9.500 12l2.700 2.700c.4 3.300-2.200 5.800-8.200 5.300 1.500-1 1.600-2 1.800-3.700.2-2 1.500-3.600 3.700-4.300z',
  gomme: 'M9 19.500l-5-5L14 4.500l6 6-9 9zM9 9.500l6 6M9 19.500h11',
  mini: 'M4 4h16v16H4zM4 14l5-4 4 4 3-3 4 3M15.500 8v0',
  lieux: 'M12 21s-6-6-6-11a6 6 0 0 1 12 0c0 5-6 11-6 11zM12 7.500a2.500 2.500 0 1 0 0 5 2.500 2.500 0 0 0 0-5z',
  accueil: 'M10 4H4v16h6M9 12h11M16 8l4 4-4 4',
} as const;

export type NomIcone = keyof typeof TRACES;

export function icone(nom: NomIcone): SVGElement {
  const ns = 'http://www.w3.org/2000/svg';
  const s = document.createElementNS(ns, 'svg');
  s.setAttribute('viewBox', '0 0 24 24');
  s.setAttribute('aria-hidden', 'true');
  s.setAttribute('class', 'icone');
  const p = document.createElementNS(ns, 'path');
  p.setAttribute('d', TRACES[nom]);
  s.append(p);
  return s;
}
