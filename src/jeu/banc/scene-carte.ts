import { climatPour } from '../../carte';
import type { TailleCarte } from '../../carte/contrat';
import { brancherCarte, carteDe, constructible, convertirRoutes, nouvellePartieCarte } from '../../modele';
import { boiteMaison } from '../../modele/etat';
import { ajouterPlages, masqueRectangle, plagesDe, unir } from '../../modele/masque';
import { sauvagesPres } from '../../modele/monde';
import type { EtatJeu, MeublePose, SauvageChange } from '../contrat';
import { generateurPret } from '../moteur';
import { ETAT_ESSAI } from './scene-essai';

/** Un village de trente maisons meublées sur la carte, écrit d'un coup, sans passer par les règles du modèle. */
export function sceneVillage(taille: TailleCarte, graine: number, maisons = 30, toutVoir = false): EtatJeu {
  brancherCarte(generateurPret, climatPour);
  const etat = nouvellePartieCarte({ taille, graine });
  const carte = carteDe(etat)!;
  const { x, y } = { x: carte.depart.x + 20, y: carte.depart.y + 20 };
  const R = maisons > 6 ? 62 : 24;
  const cases = [];
  for (let j = -R; j < R; j++) for (let i = -R; i < R; i++) if (i * i + j * j < R * R && constructible(carte, x + i, y + j)) cases.push({ x: x + i, y: y + j });
  const possede = ajouterPlages(etat.carte!.possede, plagesDe(cases, carte.cote, carte.cote));
  const n = etat.carte!.decouvert.largeur;
  const c = (v: number): number => Math.floor(v / 8);
  const decouvert = toutVoir ? masqueRectangle(n, n, 0, 0, n, n) : unir(etat.carte!.decouvert, masqueRectangle(n, n, c(x - R - 60), c(y - R - 45), c(2 * R + 110), c(2 * R + 100)));
  const plans = [];
  const meubles: MeublePose[] = [];
  const [chaumiere, artisan] = [ETAT_ESSAI.maisons[0]!, ETAT_ESSAI.maisons[1]!];
  for (let k = 0, j = -3; j < 3 && plans.length < maisons; j++) {
    for (let i = -3; i < 3 && plans.length < maisons; i++, k++) {
      const modele = k % 3 === 1 ? artisan : chaumiere;
      const m = { ...modele, id: `v${k}`, x: x + i * 16 + 2 + (k % 4), y: y + j * 15 + (k % 3), angle: ((k * 37) % 9) * 0.03 - 0.12, graine: k + 1, toit: ['chaume', 'tuiles', 'bardeaux', 'ardoise'][k % 4]! };
      plans.push(m);
      for (const q of ETAT_ESSAI.meubles) if (q.maisonId === modele.id) meubles.push({ ...q, id: `v${k}-${q.id}`, maisonId: m.id, graine: q.graine + (k % 3) });
    }
  }
  const nu: EtatJeu = { ...etat, carte: { ...etat.carte!, possede, decouvert }, maisons: plans, meubles };
  const enleves = new Map<string, SauvageChange>();
  for (const m of plans) {
    const b = boiteMaison(m);
    for (const s of sauvagesPres(nu, b, 1.5)) enleves.set(s.id, { id: s.id });
  }
  const jardin = ETAT_ESSAI.exterieurs.slice(0, 12).map((e, i) => ({ ...e, id: `j${i}`, x: x - 30 + e.x * 2.4, y: y - 30 + e.y * 2.4 }));
  const traces = [
    { id: 'rue', type: 'route_pavee', modele: 0, graine: 3, ferme: false, trace: [{ x: x - 48, y: y + 13 }, { x: x - 10, y: y + 12 }, { x: x + 20, y: y + 13.5 }, { x: x + 50, y: y + 12.5 }] },
    { id: 'chemin', type: 'route_terre', modele: 0, graine: 4, ferme: false, trace: [{ x: x - 1.5, y: y - 45 }, { x: x - 2.5, y: y - 10 }, { x: x - 1, y: y + 12 }, { x: x - 1, y: y + 44 }] },
  ];
  return convertirRoutes({ ...nu, carte: { ...nu.carte!, sauvages: [...enleves.values()] }, exterieurs: jardin, traces, horloge: { heure: 13, vitesse: 0, jour: 20 } });
}
