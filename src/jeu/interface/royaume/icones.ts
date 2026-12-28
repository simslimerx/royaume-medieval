/** Dessins propres au Royaume, sur la même grille de 24 que `../icones.ts`. */
const TRACES = {
  repas: 'M3.500 11h17a8.500 8.500 0 0 1-17 0zM9 8c0-1.500 1.500-1.500 1.500-3.500M14 8c0-1.500 1.500-1.500 1.500-3.500',
  eau: 'M12 3.500s6 6.500 6 11a6 6 0 0 1-12 0c0-4.500 6-11 6-11zM9.500 14.500a2.500 2.500 0 0 0 2 2.500',
  sommeil: 'M19.500 14.500A8 8 0 1 1 10 4.500a6.500 6.500 0 0 0 9.500 10z',
  chaleur: 'M12 3c1 3.500 5.500 5.500 5.500 11a5.500 5.500 0 0 1-11 0c0-2.500 1.500-4 2.500-5.500.5 1.500 1 2 2 2.500 0-3 .5-5.500 1-8z',
  repos: 'M12 4v0M9 21l1.500-6L8 12l1.500-5 4 1 3 3.500M10.500 15l4 2 .5 4M9.500 7L6 9.500V13',
  alerte: 'M12 4L2.500 20h19zM12 10v5M12 17.500v0',
  savoir: 'M12 3.500a8.500 8.500 0 1 0 0 17 8.500 8.500 0 0 0 0-17zM12 11v5.500M12 7.700v0',
  lettre: 'M3.500 6h17v12.500h-17zM3.500 7l8.500 6.500L20.500 7',
  valide: 'M4.500 12.500l5 5L19.500 7',
  coeur: 'M12 19.500C6 15 3.500 12 3.500 8.700A4.200 4.200 0 0 1 7.700 4.500c1.800 0 3.300 1 4.300 2.700 1-1.700 2.500-2.700 4.300-2.700a4.200 4.200 0 0 1 4.200 4.200c0 3.300-2.500 6.300-8.500 10.800z',
  gens: 'M8.500 5a3 3 0 1 0 0 6 3 3 0 0 0 0-6zM2.500 19.500c0-3.800 2.500-6 6-6s6 2.200 6 6M16 6a2.600 2.600 0 1 1 0 5.200M17 13.700c2.700.4 4.500 2.500 4.500 5.800',
  coffre: 'M3.500 11V8.500a3 3 0 0 1 3-3h11a3 3 0 0 1 3 3V11zM3.500 11h17v8h-17zM10 9.500h4v4.500h-4z',
  fete: 'M4 20l4.500-11 6.500 6.500zM14 9c0-2.500 1.500-2.500 1.500-5M16.500 11.500c1.500-1.500 2.500-.5 4-2M19 4.500v0M20 15v0M10 5v0',
  baisse: 'M4 6l6 6.500 3.500-3.500L20 16.500M20 11v5.500h-5.500',
} as const;
export type NomIconeRoyaume = keyof typeof TRACES;
export const estIconeRoyaume = (nom: string): nom is NomIconeRoyaume => Object.hasOwn(TRACES, nom);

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
