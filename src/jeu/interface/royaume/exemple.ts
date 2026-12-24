import { climatPour, generateur } from '../../../carte';
import { PLANS, blocsVisibles, brancherCarte, carteDe, estAMoi, nouvellePartieCarte, poserExterieur, poserPlan, sauvagesDuBloc } from '../../../modele';
import { ID_JOUEUR, avancer, commencer, creerChamp, designer, estFait, ordonner } from '../../../simulation';
import type { EtatJeu } from '../../contrat';

/** États d'exemple pour l'essai et les tests : des parties jouées par la simulation, avec ses commandes. Absent du jeu. */
export const EXEMPLES = ['debut', 'campement', 'hameau'] as const;
export type Exemple = (typeof EXEMPLES)[number];

type Rendu = { ok: true; etat: EtatJeu } | { ok: false; raison: string };
const bon = (r: Rendu): EtatJeu => {
  if (!r.ok) throw new Error(`Exemple refusé : ${r.raison}`);
  return r.etat;
};

export function creerExemple(nom: Exemple): EtatJeu {
  brancherCarte(generateur, climatPour);
  let e = bon(commencer(nouvellePartieCarte({ taille: 'petite', graine: 1 })));
  if (nom === 'debut') return e;
  const { x, y } = carteDe(e)!.depart;
  const rect = (dx: number, dy: number, l: number, h: number) => Array.from({ length: l * h }, (_, i) => ({ x: x + dx + (i % l), y: y + dy + Math.floor(i / l) }));
  e = bon(creerChamp(e, rect(13, 24, 6, 6), 'legumes'));
  e = bon(creerChamp(e, rect(21, 24, 12, 10), 'ble'));
  e = bon(poserExterieur(e, { type: 'bucher', point: { x: x + 30, y: y + 18 } }));
  e = bon(poserPlan(e, PLANS.find((p) => p.id === 'chaumiere_simple')!, { x: x + 20, y: y + 14 }));
  const arbres = blocsVisibles(e, { x0: x, y0: y, x1: x + 40, y1: y + 40 }).flatMap(({ bx, by }) => sauvagesDuBloc(e, bx, by)).filter((s) => s.sorte === 'arbre' && estAMoi(e, s.x, s.y)).slice(0, 3);
  for (const s of arbres) {
    const r = designer(e, { genre: 'abattre', sauvageId: s.id });
    if (r.ok) e = r.etat;
  }
  if (nom === 'campement') return avancer(e, 24 * 5 + 5);
  // Personne ne s'engage encore : deux voisins sont ajoutés à la main, comme dans les tests de la simulation.
  const p = e.simulation!.personnes.find((q) => q.id === ID_JOUEUR)!;
  const venus = [{ id: 'aubin', nom: 'Aubin', vocation: 'bucheron' as const, dx: 4 }, { id: 'margot', nom: 'Margot', vocation: 'paysan' as const, dx: -4 }]
    .map((q) => ({ ...p, id: q.id, nom: q.nom, statut: 'solde' as const, vocation: q.vocation, metiers: { [q.vocation]: 1 }, x: p.x + q.dx, y: p.y }));
  e = { ...e, simulation: { ...e.simulation!, personnes: [...e.simulation!.personnes, ...venus] } };
  // Jusqu'à ce que le bûcher soit là, et un peu après.
  for (let i = 0; i < 12 && !e.exterieurs.every((q) => estFait(e, q.id)); i++) e = avancer(e, 24);
  e = avancer(e, 24 * 2 + 3);
  const r = ordonner(e, 'aubin', { genre: 'aller', vers: { x: x + 6.5, y: y + 6.5 } });
  return r.ok ? r.etat : e;
}
