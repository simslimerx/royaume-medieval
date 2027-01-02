import { ouvrirVin } from './vin';
import { type IdRessource, RESSOURCES } from '../donnees/ressources';
import type { EtatJeu } from '../jeu/contrat';
import { devisChantier } from './chantiers';
import type { Bete } from './contrat';
import { ID_JOUEUR } from './donnees/depart';
import type { Troupe } from './elevage-etat';
import { type Monde, RIEN, mettre, noter } from './monde';
import { deposer, placePour, poserASol, stockDe } from './stocks';
import { type ResultatTache, commander } from './taches';
import { type EtatTriche, allumages, betesSansBesoins, comble, servie } from './triche-etat';
import { reservePour } from './travaux';

/** Les commandes de la triche. Elles passent par le plan de travail comme les autres : même partie, mêmes commandes, même résultat. */

export type ReglageTriche = { [K in Exclude<keyof EtatTriche, 'fois' | 'avant'>]?: EtatTriche[K] | undefined };
const ETEINTE = 'La triche est éteinte : allume-la dans le Menu.';
const PAS_ICI = 'Il n’y a personne ici à aider.';
/** Allume, éteint ou règle. Une fois touchée, le pays s'en souvient (`triche` reste, même éteinte). */
export const reglerTriche = (etat: EtatJeu, r: ReglageTriche): ResultatTache =>
  commander(etat, (m) => {
    if (m.sim.seulement) return { raison: PAS_ICI };
    const avant = m.sim.triche;
    const t = Object.fromEntries(Object.entries({ ...avant, ...r }).filter(([, v]) => v !== undefined)) as EtatTriche;
    m.sim.triche = servie(t, allumages(avant, t), avant ?? {});
    comblerTous(m, false);
    return undefined;
  });

/** Dans les réserves qui en veulent, la plus proche de lui d'abord ; le reste en tas, à ses pieds. */
function donner(m: Monde, r: IdRessource, q: number): void {
  const lui = m.sim.personnes.find((p) => p.id === ID_JOUEUR)!;
  noter(m, 'depart', r, q);
  if (r === 'vin' || r === 'vin_bouteille') ouvrirVin(m);
  let reste = q;
  while (reste > RIEN) {
    const s = reservePour(m, r, reste, lui);
    const n = s ? Math.min(reste, Math.floor(placePour(m.etat, s, r) + 1e-9)) : 0;
    if (!s || n <= RIEN) break;
    deposer(m, stockDe(m, s.id)!, r, n);
    reste -= n;
  }
  poserASol(m, r, reste, lui.x, lui.y, lui.etage);
}
export const DON_MAX = 9999;
export const donnerRessource = (etat: EtatJeu, r: IdRessource | 'pieces', q: number): ResultatTache =>
  commander(etat, (m) => {
    if (!m.sim.triche?.allumee) return { raison: ETEINTE };
    if (r !== 'pieces' && !Object.hasOwn(RESSOURCES, r)) return { raison: 'Cette ressource n’existe pas.' };
    if (!Number.isSafeInteger(q) || q < 1 || q > DON_MAX) return { raison: `Choisis une quantité de 1 à ${DON_MAX}.` };
    if (r === 'pieces') m.sim.pieces += q;
    else donner(m, r, q);
    m.sim.triche = servie(m.sim.triche, 1);
    return undefined;
  });
/** Tout ce qui manque encore à ce chantier, jusqu'au bout. */
export const donnerCeQuiManque = (etat: EtatJeu, chantierId: string): ResultatTache =>
  commander(etat, (m) => {
    if (!m.sim.triche?.allumee) return { raison: ETEINTE };
    const manque = (devisChantier(m.etat, chantierId)?.materiaux ?? []).filter((l) => l.manque > RIEN);
    if (!manque.length) return { raison: 'Il ne manque rien à ce chantier.' };
    for (const l of manque) donner(m, l.ressource, Math.ceil(l.manque - 1e-6));
    m.sim.triche = servie(m.sim.triche, 1);
    return undefined;
  });

const enForme = (b: Bete): Bete => { const { malade: _malade, ...saine } = b; return { ...saine, faim: 0, fatigue: 0, etat: 1 }; };
const troupeEnForme = (t: Troupe): Troupe => { const { malade: _malade, ...saine } = t; return { ...saine, faim: 0, etat: 1 }; };
/** Les bêtes, repues et guéries. Chaque heure quand elles n'ont plus de besoins, avant qu'elles ne mangent. */
export function comblerLesBetes(m: Monde): void {
  if (m.sim.attelage) m.sim.attelage = { ...m.sim.attelage, betes: m.sim.attelage.betes.map(enForme) };
  if (m.sim.elevage) m.sim.elevage = { ...m.sim.elevage, enclos: m.sim.elevage.enclos.map((e) => ({ ...e, troupes: e.troupes.map(troupeEnForme) })) };
}
function comblerTous(m: Monde, tous: boolean): void {
  const t = m.sim.triche;
  for (const [i, p] of m.sim.personnes.entries()) if (p.statut !== 'libre' && (tous || (t?.allumee && (p.statut === 'joueur' ? t.sansBesoins : t.gensSansBesoins)))) mettre(m.sim.personnes, i, comble(p));
  if (tous || betesSansBesoins(m.sim)) comblerLesBetes(m);
}
/** « Tout remplir » : lui, ses gens et ses bêtes, une fois. */
export const toutRemplir = (etat: EtatJeu): ResultatTache =>
  commander(etat, (m) => {
    if (!m.sim.triche?.allumee) return { raison: ETEINTE };
    comblerTous(m, true);
    m.sim.triche = servie(m.sim.triche, 1);
    return undefined;
  });
