import {
  COTE_BLOC_SAUVAGES, COTE_CARTE, COTE_DEPART, type Carte, type ClimatPour, EAUX, type Generateur, JOURS_ANNEE, JOURS_SAISON, SAISONS, SOLS, type Saison, type Sauvage,
} from '../../src/carte/contrat';
import { brancherCarte } from '../../src/modele';
import { hacher } from '../../src/rendu/alea';

/**
 * Carte factice, conforme au contrat. Au centre, le départ. À sa droite (4 m plus loin), une rivière de 8 m de haut en bas ;
 * à sa gauche, une montagne ; en haut, un lac de 50 m. Partout ailleurs, plaine et forêt.
 */
export const RIVIERE = { x: 44, l: 8 };
const indice = (s: (typeof SOLS)[number]): number => SOLS.indexOf(s);

export const generateur: Generateur = {
  genererCarte(graine, taille): Carte {
    const cote = COTE_CARTE[taille];
    const depart = { x: cote / 2 - 20, y: cote / 2 - 20 };
    const sols = new Uint8Array(cote * cote);
    const eaux = new Uint8Array(cote * cote);
    for (let y = 0; y < cote; y++) {
      for (let x = 0; x < cote; x++) {
        const [u, v] = [x - depart.x, y - depart.y];
        const i = y * cote + x;
        if (u >= RIVIERE.x && u < RIVIERE.x + RIVIERE.l) [sols[i], eaux[i]] = [indice('eau'), EAUX.indexOf('riviere')];
        else if (v < -10 && v >= -60) [sols[i], eaux[i]] = [indice('eau'), EAUX.indexOf('lac')];
        else if (u < -30) sols[i] = indice('montagne');
        else sols[i] = indice(hacher(Math.floor(x / 9), Math.floor(y / 9), graine) < 0.3 ? 'foret' : 'plaine');
      }
    }
    return {
      graine, taille, cote, sols, eaux, relief: new Uint8Array(cote * cote), varietes: new Uint8Array(cote * cote), depart, gisements: [],
      lieux: [
        { id: 'l:0', type: 'ruines', modele: 0, x: depart.x + 20, y: depart.y + 55, angle: 0, rayon: 4 },
        { id: 'l:1', type: 'grotte', modele: 0, x: 5, y: 5, angle: 0, rayon: 5 },
      ],
    };
  },
  sauvagesDuBloc(carte, bx, by) {
    const res: Sauvage[] = [];
    for (let n = 0; n < 14; n++) {
      const h = (k: number): number => hacher(bx * 97 + by, n, k, carte.graine);
      const x = (bx + h(1)) * COTE_BLOC_SAUVAGES;
      const y = (by + h(2)) * COTE_BLOC_SAUVAGES;
      const chezMoi = x > carte.depart.x - 1 && x < carte.depart.x + COTE_DEPART + 1 && y > carte.depart.y - 1 && y < carte.depart.y + COTE_DEPART + 1;
      if (!this.constructible(carte, Math.floor(x), Math.floor(y)) || (chezMoi && n > 2) || carte.lieux.some((l) => Math.hypot(l.x - x, l.y - y) < l.rayon)) continue;
      const sorte = (['arbre', 'rocher', 'buisson'] as const)[n % 3]!;
      res.push({ id: `s:${bx}:${by}:${n}`, sorte, type: { arbre: 'chene', rocher: 'rocher', buisson: n % 6 === 5 ? 'fougere' : 'buisson' }[sorte], modele: 0, x, y, angle: h(3) * 6, echelle: 0.8 + h(4) * 0.4 });
    }
    return res;
  },
  animauxDuBloc: (_c, bx, by) => [{ id: `a:${bx}:${by}:0`, espece: 'lapin', x: bx * 32 + 5, y: by * 32 + 5, domaine: 6, nombre: 2 }],
  solEn: (c, x, y) => SOLS[c.sols[Math.floor(y) * c.cote + Math.floor(x)]!]!,
  constructible(c, x, y) {
    const s = this.solEn(c, x, y);
    return s !== 'eau' && s !== 'montagne' && s !== undefined;
  },
};

export const climat: ClimatPour = (jour) => {
  let reste = jour % JOURS_ANNEE;
  let saison: Saison = 'printemps';
  for (const s of SAISONS) {
    saison = s;
    if (reste < JOURS_SAISON[s]) break;
    reste -= JOURS_SAISON[s];
  }
  const poids = { printemps: 0, ete: 0, automne: 0, hiver: 0, [saison]: 1 };
  return { saison, jourDeSaison: Math.floor(reste) + 1, annee: Math.floor(jour / JOURS_ANNEE) + 1, poids, neige: saison === 'hiver' ? 1 : 0, gel: 0 };
};

export const brancher = (): void => brancherCarte(generateur, climat);
