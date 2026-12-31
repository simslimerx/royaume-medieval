import { JOURS_ANNEE, JOURS_SAISON } from '../carte/contrat';
import { poseMonde } from '../modele';
import type { Vec } from '../rendu/contrat';
import { estFait, meubleDe } from './bati';
import type { Personne } from './contrat';
import { ID_JOUEUR } from './donnees/depart';
import { GUE } from './donnees/besoins';
import { caseLibre, caseVisible, peutEtreRelie } from './grille';
import { type Monde, grille, nouvelId, remplacer } from './monde';

/** L'hiver ferme les gués : qui est de l'autre côté ne peut plus rentrer avant que la rivière porte (décision du créateur : on prévient avant). */

const HIVER = JOURS_SAISON.printemps + JOURS_SAISON.ete + JOURS_SAISON.automne;
/** Jours avant que l'hiver ne ferme les gués ; null : c'est encore loin, ou déjà fait. */
function joursAvantFermeture(m: Pick<Monde, 'jour'>): number | null {
  const reste = HIVER - (Math.floor(m.jour) % JOURS_ANNEE);
  return reste > 0 && reste <= GUE.prevenir ? reste : null;
}
/** Où il se chauffe ou dort : ses feux, sinon son lit. */
function chezLui(m: Monde, p: Personne): Vec[] {
  const feux = m.sim.stocks.filter((s) => s.genre === 'foyer' && s.etage === undefined);
  if (feux.length) return feux;
  const lit = meubleDe(m.etat, p.lit);
  return lit && estFait(m.etat, lit.id) ? [poseMonde(m.etat, lit)] : [];
}
const parLeGue = (m: Monde, p: Vec, la: Vec): 'sec' | 'gue' | 'non' => {
  const g = grille(m);
  const [a, b] = [caseVisible(g, p, 2), caseVisible(g, la, 3)];
  if (!a || !b) return 'sec';
  const [ka, kb] = [a.y * g.cote + a.x, b.y * g.cote + b.x];
  return peutEtreRelie(g, ka, kb) ? 'sec' : peutEtreRelie(g, ka, kb, true) ? 'gue' : 'non';
};
/** Il n'a plus ni feu ni lit de ce côté-ci de l'eau, et l'hiver va fermer le gué : où rentrer, et dans combien de jours il sera trop tard. */
export function bientotCoupe(m: Monde, p: Personne): { jours: number; vers: Vec } | null {
  const jours = joursAvantFermeture(m);
  if (jours === null || p.statut === 'libre' || p.etage !== undefined) return null;
  const par = chezLui(m, p).map((la) => ({ la, passe: parLeGue(m, p, la) }));
  if (!par.length || par.some((x) => x.passe === 'sec')) return null;
  const loin = (q: Vec): number => Math.hypot(q.x - p.x, q.y - p.y);
  const la = par.filter((x) => x.passe === 'gue').sort((x, y) => loin(x.la) - loin(y.la))[0]?.la;
  return la ? { jours, vers: la } : null;
}
/** Le bouton de l'alerte. On lui fait signe de loin : il n'a pas à être à portée de voix. */
export function rappelerDeLAutreRive(m: Monde, id: string): { raison: string } | undefined {
  const p = m.sim.personnes.find((x) => x.id === id);
  const r = p && bientotCoupe(m, p);
  if (!p || !r) return { raison: 'Plus rien ne presse : le gué ne le sépare pas de chez lui.' };
  const lieu = caseLibre(grille(m), r.vers, 6) ?? r.vers;
  const { refus: _refus, voyage: _voyage, ...reste } = p;
  const activite = p.activite.halte || p.activite.genre === 'se_deplacer' ? { genre: 'oisif' as const, etape: 'faire' as const } : p.activite;
  remplacer(m.sim.personnes, { ...reste, activite, ...(activite !== p.activite && { chemin: [] }), ordres: [{ id: nouvelId(m, 'ordre'), donnePar: ID_JOUEUR, transmis: true, presse: true, genre: 'aller', lieu: { x: lieu.x, y: lieu.y } }, ...p.ordres.filter((o) => o.genre !== 'aller')] });
  return undefined;
}
