import { JOURS_ANNEE } from '../carte/contrat';
import type { PlanMaison } from '../modele';
import { parIdentifiant } from '../modele/index-spatial';
import { graineTexte, hacher } from '../rendu/alea';
import type { Alerte } from './alertes';
import type { Stock } from './contrat';
import { INCIDENTS, MOTS_INCIDENT } from './donnees/vieillir';
import type { GenreIncident, IncidentMaison } from './incidents-etat';
import { type Monde, changer, noter, nouvelId, quantite, remplacer } from './monde';
import { nomDuBatiment } from './noms-lieux';
import { conteneursDe } from './stocks';
import type { Travail } from './travaux';
import { CLE_MAISON, auPied, ecrireIncidents, gardienDe, incidentsDe, maisonsATenir } from './vieillir';

/**
 * LES PETITS ENNUIS D'UNE MAISON, rares : un ou deux par an dans tout le pays. Ses gens s'en occupent seuls dès qu'ils sont libres ; sinon le joueur,
 * depuis la maison. Aucun n'abîme quoi que ce soit d'un coup, et tous se disent.
 */
const sesStocks = (m: Monde, id: string): Stock[] => m.sim.stocks.filter((s) => conteneursDe(m.etat).get(s.id)?.maisonId === id);
const grainDe = (m: Monde, id: string): number => sesStocks(m, id).reduce((n, s) => n + INCIDENTS.souris.grains.reduce((k, r) => k + quantite(s.contenu, r), 0), 0);
/** Cet ennui peut-il arriver ici, aujourd'hui ? */
function possible(m: Monde, quoi: GenreIncident, h: PlanMaison): boolean {
  const dedans = (type: RegExp): boolean => m.etat.meubles.some((f) => f.maisonId === h.id && type.test(f.type));
  switch (quoi) {
    case 'souris': return grainDe(m, h.id) >= INCIDENTS.souris.attire && !dedans(/^chat$/);
    case 'eau': return !!h.etages?.some((e) => e.n < 0) && m.climat.saison !== 'hiver';
    case 'neige': return m.climat.neige > 0.5;
    case 'fumee': return sesStocks(m, h.id).some((s) => s.genre === 'foyer') && m.climat.saison !== 'ete';
    case 'vitre': return h.ouvertures.some((o) => o.type === 'fenetre');
  }
}
/** Les jours de l'année où il en arrive un, écrits d'avance : recharger n'y change rien. */
export function joursDIncident(graine: number, annee: number): number[] {
  const n = hacher(graine, annee, 1, 5501) < INCIDENTS.deux ? 2 : 1;
  const part = JOURS_ANNEE / n;
  return Array.from({ length: n }, (_, i) => annee * JOURS_ANNEE + Math.floor(part * i + hacher(graine, annee, i + 2, 5501) * part));
}
/** À minuit : un ennui peut arriver, et ceux qui sont là font leur petit dégât. */
export function passerIncidents(m: Monde): void {
  const e = incidentsDe(m);
  const jour = Math.floor(m.jour);
  for (const x of e.liste) if (x.quoi === 'souris') manger(m, x.maisonId);
  // Ce qui n'a plus lieu d'être s'en va seul : la neige a fondu, il n'y a plus de grain, la maison n'est plus là.
  const reste = e.liste.filter((x) => {
    const h = parIdentifiant(m.etat.maisons).get(x.maisonId);
    return !!h && gardienDe(m, h.id) === 'joueur' && (x.quoi === 'neige' ? m.climat.neige > 0.2 : x.quoi !== 'souris' || grainDe(m, h.id) > 0);
  });
  const neuf = !m.sim.seulement && e.tire !== jour && jour - e.depuis >= INCIDENTS.repit && m.etat.carte && joursDIncident(m.etat.carte.graine, Math.floor(jour / JOURS_ANNEE)).includes(jour) ? choisir(m, m.etat.carte.graine, jour, reste) : null;
  if (reste.length !== e.liste.length || neuf) ecrireIncidents(m, { liste: [...reste, ...(neuf ? [neuf] : [])], ...(neuf && { tire: jour }) });
}
function choisir(m: Monde, graine: number, jour: number, la: readonly IncidentMaison[]): IncidentMaison | null {
  const tous = maisonsATenir(m).filter((x) => x.gardien === 'joueur').flatMap(({ plan }) => (['souris', 'eau', 'neige', 'fumee', 'vitre'] as const).filter((q) => !la.some((x) => x.maisonId === plan.id && x.quoi === q) && possible(m, q, plan)).map((quoi) => ({ quoi, maisonId: plan.id })));
  const x = tous.sort((a, b) => hacher(graine, jour, graineTexte(a.maisonId + a.quoi)) - hacher(graine, jour, graineTexte(b.maisonId + b.quoi)))[0];
  return x ? { id: nouvelId(m, 'incident'), ...x, jour, fait: 0 } : null;
}
function manger(m: Monde, id: string): void {
  for (const r of INCIDENTS.souris.grains) for (const s of sesStocks(m, id)) {
    const q = Math.min(INCIDENTS.souris.parJour, quantite(s.contenu, r));
    if (q <= 0) continue;
    remplacer(m.sim.stocks, { ...s, contenu: changer(s.contenu, r, -q) });
    noter(m, 'perdu', r, q);
    return;
  }
}
/** La neige qui pèse : le toit de cette maison s'use plus vite. 1 : comme d'ordinaire. */
export const poidsDeLaNeige = (sim: Monde['sim'], id: string): number => (sim.demeures?.incidents?.liste.some((x) => x.maisonId === id && x.quoi === 'neige') ? INCIDENTS.neige : 1);

export function travailIncident(m: Monde, id: string): Travail | null {
  const x = incidentsDe(m).liste.find((q) => q.id === id);
  const h = x && parIdentifiant(m.etat.maisons).get(x.maisonId);
  return h ? { cle: `${CLE_MAISON}incident/${id}`, genre: 'entretenir_maison', priorite: 3, ...auPied(m, h), heures: INCIDENTS.heures[x.quoi], fait: x.fait, ensemble: 1 } : null;
}
export function ouvrerIncident(m: Monde, t: Travail, id: string, heures: number): boolean {
  const { liste } = incidentsDe(m);
  const fait = t.fait + heures;
  const fini = fait >= t.heures - 1e-9;
  ecrireIncidents(m, { liste: fini ? liste.filter((x) => x.id !== id) : liste.map((x) => (x.id === id ? { ...x, fait } : x)) });
  return fini;
}
export const alertesIncidents = (m: Monde): Alerte[] => (m.sim.demeures?.incidents?.liste ?? []).flatMap((x): Alerte[] => {
  const t = travailIncident(m, x.id);
  if (!t) return [];
  const la = m.sim.personnes.find((p) => p.activite.cle === t.cle);
  return [{ id: `maison:${x.id}`, niveau: la ? 'info' : 'attention', phrase: `${nomDuBatiment(m.etat, x.maisonId)}. ${MOTS_INCIDENT[x.quoi].mal}. ${la ? 'On s’en occupe.' : m.sim.personnes.some((p) => p.statut === 'solde') ? 'Tes gens iront dès qu’ils le peuvent.' : 'Touche la maison pour t’en occuper.'}`, cause: x.quoi, ou: { x: t.x, y: t.y } }];
});
