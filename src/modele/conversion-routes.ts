import { ficheExterieur } from '../donnees/exterieur';
import type { EtatJeu } from '../jeu/contrat';
import { convertirCases } from './dallage';
import { oublierBattants } from './etat';
import { JEU, estRoute } from './ponts';
import { ouvrirClotures } from './portails';
import { segmentsTrace } from './regles';
import { accorderPonts, batirPonts, repartir, traversees } from './tabliers';

/**
 * Les parties d'avant avaient des routes. À la lecture, chacune devient un sol peint de même matière et de même largeur, avec ses ponts,
 * et un portail partout où elle traversait une clôture.
 */
const SOL_DE_ROUTE: Readonly<Record<string, string>> = { route_terre: 'terre_battue', route_gravier: 'gravier', route_pavee: 'paves' };

/** L'état sans ses routes. Rend l'état lui-même s'il n'y en a pas. */
export function convertirRoutes(etat: EtatJeu): EtatJeu {
  const routes = etat.traces.filter((t) => estRoute(t.type));
  if (!routes.length) return etat;
  let suite: EtatJeu = { ...etat, traces: etat.traces.filter((t) => !estRoute(t.type)) };
  // Dans l'ordre : la dernière tracée est celle qu'on voyait au croisement.
  for (const t of routes) {
    const f = ficheExterieur(t.type);
    const largeur = f?.mode === 'trace' ? f.largeur : 3;
    const sol = SOL_DE_ROUTE[t.type] ?? 'terre_battue';
    const trait = t.ferme ? [...t.trace, t.trace[0]!] : t.trace;
    suite = convertirCases(suite, trait, largeur, sol);
    const { neufs, raccords } = repartir(suite, traversees(suite, trait, JEU).ponts, largeur);
    for (const r of raccords) suite = convertirCases(suite, [r.a, r.b], largeur, sol);
    suite = batirPonts(suite, neufs, largeur, sol).etat;
    for (const [a, b] of segmentsTrace(t)) suite = ouvrirClotures(suite, a, b, largeur).etat;
  }
  return oublierBattants(accorderPonts(suite));
}
