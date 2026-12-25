import { animauxDuBloc } from '../carte/animaux';
import { COTE_BLOC_SAUVAGES } from '../carte/contrat';
import { constructible, solEn } from '../carte/lecture';
import type { EtatJeu } from '../jeu/contrat';
import { carteDe, estDecouvert, pieceSous } from '../modele';
import { sauvagesPres } from '../modele/monde';
import { graineTexte, hacher } from '../rendu/alea';
import type { Vec } from '../rendu/contrat';
import { PART_LIEVRES, estLievre } from '../rendu/nature/lievre';
import type { Collet, Contenu, EtatPeche, Tache } from './contrat';
import type { Designation, Neuve } from './designation';
import { ajouterTache } from './designation';
import { COLLETS } from './donnees/peche';
import { SOURCES } from './donnees/travaux';
import { coutEn, grilleDe } from './grille';
import { MINUTES_JOUR, type Monde, nouvelId, retirer } from './monde';
import { PAS_DE_PECHE, ouPrendre, prelever, prisesPres, recetteTenue, recolter, resteDuFonds } from './peche';
import type { Travail } from './travaux';

/** Les collets : un nœud d'osier tendu dans les herbes ou en lisière, qui prend parfois un lapin au petit matin. */

/** Herbes hautes, fougères ou lisière : là où passent les lapins. */
export function bonnePlace(etat: EtatJeu, p: Vec): boolean {
  const carte = carteDe(etat);
  if (!carte || !Number.isFinite(p.x) || !Number.isFinite(p.y) || !constructible(carte, Math.floor(p.x), Math.floor(p.y)) || !estDecouvert(etat, p.x, p.y) || pieceSous(etat, p)) return false;
  if (sauvagesPres(etat, { x0: p.x, y0: p.y, x1: p.x, y1: p.y }, 3).some((s) => s.sorte !== 'arbre' && s.type !== 'roseaux' && Object.hasOwn(SOURCES, s.type) && Math.hypot(s.x - p.x, s.y - p.y) < 2.5)) return true;
  const bois = solEn(carte, p.x, p.y) === 'foret';
  const d = COLLETS.lisiere;
  return [[d, 0], [-d, 0], [0, d], [0, -d]].some(([dx, dy]) => {
    const s = solEn(carte, p.x + dx!, p.y + dy!);
    return bois ? s === 'plaine' || s === 'coteau' : s === 'foret';
  });
}
export const colletPres = (etat: EtatJeu, p: Vec, tolerance: number): Collet | undefined =>
  etat.simulation?.peche?.collets.filter((c) => Math.hypot(c.x - p.x, c.y - p.y) <= tolerance).sort((a, b) => Math.hypot(a.x - p.x, a.y - p.y) - Math.hypot(b.x - p.x, b.y - p.y))[0];

const MAX = `Tu as déjà ${COLLETS.max} collets : c’est assez, relève ceux-là d’abord.`;
type Demandes = Extract<Designation, { genre: 'poser_collet' | 'relever_collet' }>;
export function preparerCollet(etat: EtatJeu, d: Demandes): Neuve | { raison: string; zone?: Vec[] } {
  const s = etat.simulation?.peche;
  if (!s) return { raison: PAS_DE_PECHE };
  if (d.genre === 'relever_collet') {
    const c = s.collets.find((x) => x.id === d.colletId);
    return c ? { genre: 'relever_collet', objetId: c.id, x: c.x, y: c.y, rayon: 0.2, heures: COLLETS.relever, produit: c.prise ? COLLETS.donne : {} } : { raison: 'Il n’y a plus de collet ici.' };
  }
  const { x, y } = d.point;
  if (!bonnePlace(etat, d.point) || !coutEn(grilleDe(etat), d.point)) return { raison: 'Un collet se pose dans les herbes hautes, dans les fougères ou à la lisière d’un bois.' };
  const poses = [...s.collets, ...etat.simulation!.taches.filter((t) => t.genre === 'poser_collet')];
  if (poses.length >= COLLETS.max) return { raison: MAX };
  if (poses.some((c) => Math.hypot(c.x - x, c.y - y) < COLLETS.ecart)) return { raison: 'Il y a déjà un collet tout près : pose celui-ci plus loin.' };
  return { genre: 'poser_collet', x, y, rayon: 0.2, heures: COLLETS.poser, produit: {} };
}
/** D'abord nouer les collets, près de l'osier ; puis les tendre. */
export function travailDeCollet(m: Monde, t: Tache): Pick<Travail, 'x' | 'y' | 'heures' | 'fait'> {
  const s = m.sim.peche;
  const ou = t.genre === 'poser_collet' && s && s.prets < 1 ? ouPrendre(m, recetteTenue(m, COLLETS.recettes) ?? COLLETS.recettes[0]!, t) : null;
  return ou ? { ...ou, heures: COLLETS.facon, fait: s!.facon.collet } : { x: t.x, y: t.y, heures: t.heures, fait: t.fait };
}
export function blocageDeCollet(m: Monde, t: Tache): string | null {
  const s = m.sim.peche;
  if (!s) return PAS_DE_PECHE;
  return t.genre === 'poser_collet' && s.prets < 1 && !recetteTenue(m, COLLETS.recettes) ? 'Il te faut un fagot d’osier pour nouer des collets : coupe-en au bord de l’eau ou dans les roseaux.' : null;
}
/** Des heures d'ouvrage. Vrai : c'est fini. */
export function tendre(m: Monde, t: Tache, heures: number): boolean {
  const s = m.sim.peche;
  const finir = (): true => (retirer(m.sim.taches, t.id), true);
  if (!s) return finir();
  if (t.genre === 'poser_collet' && s.prets < 1) {
    const collet = s.facon.collet + heures;
    const fini = collet >= COLLETS.facon;
    if (fini && !prelever(m, recetteTenue(m, COLLETS.recettes) ?? COLLETS.recettes[0]!)) return true;
    m.sim.peche = { ...m.sim.peche!, facon: { ...s.facon, collet: fini ? 0 : collet }, prets: s.prets + (fini ? COLLETS.lot : 0) };
    return false;
  }
  if (t.fait + heures < t.heures) {
    m.sim.taches = m.sim.taches.map((x) => (x.id === t.id ? { ...x, fait: t.fait + heures } : x));
    return false;
  }
  if (t.genre === 'poser_collet') {
    m.sim.peche = { ...s, prets: s.prets - 1, collets: [...s.collets, { id: nouvelId(m, 'collet'), x: t.x, y: t.y, depuis: m.sim.pas, usure: 0 }] };
    return finir();
  }
  const c = s.collets.find((x) => x.id === t.objetId);
  if (!c) return finir();
  const autres = s.collets.filter((x) => x !== c);
  if (c.prise) {
    // Il prend la bête et retend le collet, tant qu'il tient encore.
    recolter(m, COLLETS.donne, c.x, c.y);
    m.sim.peche = { ...s, collets: c.usure >= COLLETS.duree ? autres : s.collets.map((x) => (x === c ? { id: c.id, x: c.x, y: c.y, usure: c.usure, depuis: m.sim.pas } : x)) };
  } else if (c.detendu) m.sim.peche = { ...s, collets: s.collets.map((x) => (x === c ? { id: c.id, x: c.x, y: c.y, usure: c.usure, depuis: m.sim.pas } : x)) };
  else if (!Object.keys(t.produit).length) m.sim.peche = { ...s, prets: s.prets + 1, collets: autres };
  return finir();
}

// ───────────── La nuit des lapins ─────────────

/** Le groupe de lapins du décor le plus proche de ce point, s'il vit tout près. */
export function lapinsPres(etat: EtatJeu, p: Vec): string | undefined {
  const carte = carteDe(etat);
  if (!carte) return undefined;
  const r = COLLETS.voisins.rayon;
  const B = COTE_BLOC_SAUVAGES;
  let mieux: string | undefined;
  let d: number = r;
  for (let by = Math.floor((p.y - r) / B); by <= (p.y + r) / B; by++) for (let bx = Math.floor((p.x - r) / B); bx <= (p.x + r) / B; bx++) for (const a of animauxDuBloc(carte, bx, by)) {
    const e = Math.hypot(a.x - p.x, a.y - p.y);
    if (a.espece === 'lapin' && e < d) [mieux, d] = [a.id, e];
  }
  return mieux;
}
/** Chance qu'un collet prenne une bête ce matin. */
export function chanceDuCollet(m: Monde, c: Pick<Collet, 'id' | 'x' | 'y'>): number {
  const s = m.sim.peche!;
  const autres = s.collets.filter((x) => x.id !== c.id && Math.hypot(x.x - c.x, x.y - c.y) < COLLETS.foule.rayon).length;
  const f = COLLETS.chance * COLLETS.saisons[m.climat.saison] * Math.max(0, 1 - autres * COLLETS.foule.part) * COLLETS.coin.part ** prisesPres(s.coins, 'gibier', c, m.sim.pas, COLLETS.coin);
  return f > 0 && lapinsPres(m.etat, c) ? Math.min(1, f * COLLETS.voisins.part) : f;
}
/** Chaque heure ; tout se joue au petit matin. */
export function passerCollets(m: Monde): void {
  if (Math.floor(m.heure) !== COLLETS.heure || !m.sim.peche?.collets.length) return;
  const [graine, jour] = [m.etat.carte!.graine, Math.floor(m.jour)];
  for (const c of m.sim.peche.collets) {
    const s: EtatPeche = m.sim.peche!;
    const garder = (x: Collet): void => void (m.sim.peche = { ...m.sim.peche!, collets: m.sim.peche!.collets.map((y) => (y.id === x.id ? x : y)) });
    if (c.prise) {
      if (m.sim.pas - c.prise.pas < COLLETS.renard * MINUTES_JOUR) continue;
      garder({ id: c.id, x: c.x, y: c.y, usure: c.usure, depuis: m.sim.pas });
      m.sim.taches = m.sim.taches.filter((t) => t.genre !== 'relever_collet' || t.objetId !== c.id);
      continue;
    }
    if (c.detendu) continue;
    const reste = resteDuFonds(s.gibier, m.sim.pas, COLLETS.fonds);
    const tirage = (k: number): number => hacher(graine, jour, graineTexte(c.id), k);
    if (m.sim.pas - c.depuis < COLLETS.attente * 60) continue;
    // Le relever ou le retendre est une tâche comme une autre : il ira de lui-même entre deux ouvrages.
    const aRelever = (produit: Contenu): void => void ajouterTache(m, { genre: 'relever_collet', objetId: c.id, x: c.x, y: c.y, rayon: 0.2, heures: COLLETS.relever, produit }, 2);
    if (tirage(315) < COLLETS.vide) {
      garder({ ...c, detendu: true });
      aRelever({});
      continue;
    }
    if (reste < 1 || tirage(313) >= chanceDuCollet(m, c)) continue;
    const groupe = lapinsPres(m.etat, c);
    // Des lièvres vivent là : c'en est un. Sans groupe tout près, la même part que dans le pays.
    const lievre = groupe ? estLievre({ id: groupe, espece: 'lapin' }) : tirage(314) < PART_LIEVRES;
    m.sim.peche = { ...s, gibier: { reste: reste - 1, pas: m.sim.pas }, coins: [...s.coins, { id: nouvelId(m, 'coin'), genre: 'gibier', x: c.x, y: c.y, pas: m.sim.pas, ...(groupe && { groupe }) }] };
    garder({ ...c, usure: c.usure + 1, prise: { espece: lievre ? 'lievre' : 'lapin', pas: m.sim.pas } });
    aRelever(COLLETS.donne);
  }
}
