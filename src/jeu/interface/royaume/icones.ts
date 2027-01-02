import { TRACES as COMMUNES } from '../icones';

/** Dessins propres au Royaume, sur la même grille de 24 que `../icones.ts`. */
const TRACES = {
  repas: COMMUNES.repas,
  eau: COMMUNES.goutte,
  fatigue: COMMUNES.dodo,
  chaleur: COMMUNES.chaleur,
  sante: COMMUNES.sante,
  humeur: COMMUNES.humeur,
  engager: 'M12 5v14M5 12h14',
  alerte: COMMUNES.alerte,
  savoir: 'M12 3.500a8.500 8.500 0 1 0 0 17 8.500 8.500 0 0 0 0-17zM12 11v5.500M12 7.700v0',
  lettre: 'M3.500 6h17v12.500h-17zM3.500 7l8.500 6.500L20.500 7',
  valide: 'M4.500 12.500l5 5L19.500 7',
  coeur: 'M12 19.500C6 15 3.500 12 3.500 8.700A4.200 4.200 0 0 1 7.700 4.500c1.800 0 3.300 1 4.300 2.700 1-1.700 2.500-2.700 4.300-2.700a4.200 4.200 0 0 1 4.200 4.200c0 3.300-2.500 6.300-8.500 10.800z',
  gens: 'M8.500 5a3 3 0 1 0 0 6 3 3 0 0 0 0-6zM2.500 19.500c0-3.800 2.500-6 6-6s6 2.200 6 6M16 6a2.600 2.600 0 1 1 0 5.200M17 13.700c2.700.4 4.500 2.500 4.500 5.800',
  coffre: 'M3.500 11V8.500a3 3 0 0 1 3-3h11a3 3 0 0 1 3 3V11zM3.500 11h17v8h-17zM10 9.500h4v4.500h-4z',
  estime: COMMUNES.estime,
  bourse: 'M9 3.500h6l-1.500 4h-3zM10.500 7.500C7.500 9.500 4.500 12.500 4.500 16c0 3 2.500 4.500 7.500 4.500s7.500-1.500 7.500-4.500c0-3.500-3-6.500-6-8.500M8.500 13.500h7',
  fete: 'M4 20l4.500-11 6.500 6.500zM14 9c0-2.500 1.500-2.500 1.500-5M16.500 11.500c1.500-1.500 2.500-.5 4-2M19 4.500v0M20 15v0M10 5v0',
  // Une tête par sorte de bête ; la poule est dans `../icones.ts`.
  vache: 'M7 8C5 8 3 7 3 5M17 8c2 0 4-1 4-3M7 8c0-2 2-3 5-3s5 1 5 3v5c0 4-2 7-5 7s-5-3-5-7zM9.500 10.500v.5M14.500 10.500v.5M8.500 15h7M10.500 17.500v0M13.500 17.500v0',
  mouton: 'M12 4.500c-1.800 0-3 .8-3.500 2C6 6.500 4.800 8.500 6 10.500c-1.200 2 0 4 2 4 .2 3 1.800 5.500 4 5.500s3.800-2.500 4-5.500c2 0 3.200-2 2-4 1.200-2 0-4-2.500-4-.5-1.200-1.700-2-3.500-2zM10 12v.5M14 12v.5M11 16h2',
  cochon: 'M6 4.500l3.500 2h5l3.500-2V10c1 5-2 10-6 10S5 15 6 10zM9 10.500v.5M15 10.500v.5M9 15a3 2.200 0 0 1 6 0 3 2.200 0 0 1-6 0zM11 15v0M13 15v0',
  chevre: 'M9 8C6 7 5 5 6 2.500M15 8c3-1 4-3 3-5.500M9 8l-4 2M15 8l4 2M9 8h6l-1 8-2 5-2-5zM10.500 11v.5M13.500 11v.5',
  oie: 'M6 8a2.500 2.500 0 1 1 5 0c0 3-2 4-2 7 0 3 2 4 5 4 4 0 6-2 7-6-3 1-6 0-8-1M6 8l-3 1 3 .8M8.500 7.500v0M12.500 19v2M15.500 19v2',
  cheval: 'M8 21c0-5 1-7 1-10L7 7l5-4 1 2c4 1 6 5 6 10v6M9 11l-4 4 2 3 4-2M11.500 8v0',
  ane: 'M8 21c0-5 1-6 1-9L7 8.500 7.500 2 10 6l2.500-4 .5 4.500c4 1 6 4 6 8.500v6M9 12l-4 4 2 3 4-2M11.500 9v0',
  ecu: 'M12 3.500l7 2.500v5.500c0 4.500-3 7.500-7 9-4-1.500-7-4.500-7-9V6z',
  personne: COMMUNES.moi,
  couronne: COMMUNES.royaume,
  toit: COMMUNES.maison,
  plume: COMMUNES.plume,
  anneaux: 'M9 8a5 5 0 1 0 0 10A5 5 0 0 0 9 8zM15 6a5 5 0 1 0 0 10 5 5 0 0 0 0-10z',
  pierre: 'M6.500 20V10a5.500 5.500 0 0 1 11 0v10M3.500 20h17M10 10.500h4M10 14h4',
  // Les six places où se porte quelque chose, tant qu'elles sont vides.
  place_tete: 'M4 18V8l4 4 4-7 4 7 4-4v10z',
  place_cou: 'M5 4c0 7 3 10 7 10s7-3 7-10M12 14v2M12 16l2.500 2.500L12 21l-2.500-2.500z',
  place_habit: 'M9 4c1 1.500 5 1.500 6 0l5.500 3-2.300 4.500L16 10.500V20H8v-9.500l-2.200 1L3.500 7z',
  place_manteau: 'M9 4c1 1.500 5 1.500 6 0l5 3v13h-5V11l-3 9-3-9v9H4V7z',
  place_poignet: 'M12 7c5 0 8 2 8 5s-3 5-8 5-8-2-8-5 3-5 8-5zM12 10c3 0 5 .8 5 2',
  place_lumiere: 'M9.500 5a2.500 2.500 0 0 1 5 0M7 8h10l-1.500-3h-7zM8 8v10M16 8v10M6.500 18h11v2.500h-11zM12 11c1.800 1.800 1.800 4 0 4.500-1.800-.500-1.800-2.700 0-4.500z',
  place_doigt: 'M12 8a6.500 6.500 0 1 0 0 13 6.500 6.500 0 0 0 0-13zM9 5l3-2 3 2-3 3z',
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
