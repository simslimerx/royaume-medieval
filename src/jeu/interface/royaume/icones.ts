/** Dessins propres au Royaume, sur la même grille de 24 que `../icones.ts`. */
const TRACES = {
  royaume: 'M4.500 19h15M4.500 16L3 6.500l5 4 4-6.500 4 6.500 5-4L19.500 16z',
  repas: 'M3.500 11h17a8.500 8.500 0 0 1-17 0zM9 8c0-1.500 1.500-1.500 1.500-3.500M14 8c0-1.500 1.500-1.500 1.500-3.500',
  sommeil: 'M19.500 14.500A8 8 0 1 1 10 4.500a6.500 6.500 0 0 0 9.500 10z',
  chaleur: 'M12 3c1 3.500 5.500 5.500 5.500 11a5.500 5.500 0 0 1-11 0c0-2.500 1.500-4 2.500-5.500.5 1.500 1 2 2 2.500 0-3 .5-5.500 1-8z',
  repos: 'M12 4v0M9 21l1.500-6L8 12l1.500-5 4 1 3 3.500M10.500 15l4 2 .5 4M9.500 7L6 9.500V13',
  alerte: 'M12 4L2.500 20h19zM12 10v5M12 17.500v0',
  savoir: 'M12 3.500a8.500 8.500 0 1 0 0 17 8.500 8.500 0 0 0 0-17zM12 11v5.500M12 7.700v0',
  lettre: 'M3.500 6h17v12.500h-17zM3.500 7l8.500 6.500L20.500 7',
  valide: 'M4.500 12.500l5 5L19.500 7',
} as const;
export type NomIconeRoyaume = keyof typeof TRACES;

export function iconeRoyaume(nom: NomIconeRoyaume): SVGElement {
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
