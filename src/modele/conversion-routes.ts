import { ficheExterieur } from '../donnees/exterieur';
import type { EtatJeu } from '../jeu/contrat';
import { convertirCases } from './dallage';
import { oublierBattants } from './etat';
import { accorderPonts, batirPonts, franchit } from './tabliers';
import { ouvrirClotures, pointA } from './portails';
import { estRoute } from './ponts';
import { segmentsTrace } from './regles';

/**
 * Plus de routes, seulement des sols : à la lecture d'une partie, si `CONVERSION_ROUTES.active` (`ponts.ts`), chaque route devient un
 * sol peint de même matière et de même largeur, avec ses ponts, et un portail partout où elle traversait une clôture.
 */

const SOL_DE_ROUTE: Readonly<Record<string, string>> = { route_terre: 'terre_battue', route_gravier: 'gravier', route_pavee: 'paves' };

/** L'état sans ses routes. Rend l'état lui-même s'il n'y en a pas. Ne regarde pas le drapeau : sert aussi à une partie fabriquée par du code. */
export function convertirRoutes(etat: EtatJeu): EtatJeu {
  const routes = etat.traces.filter((t) => estRoute(t.type));
  if (!routes.length) return etat;
  let suite: EtatJeu = { ...etat, traces: etat.traces.filter((t) => !estRoute(t.type)) };
  // Dans l'ordre : la dernière tracée est celle qu'on voyait au croisement.
  for (const t of routes) {
    const f = ficheExterieur(t.type);
    const largeur = f?.mode === 'trace' ? f.largeur : 3;
    const sol = SOL_DE_ROUTE[t.type] ?? 'terre_battue';
    suite = convertirCases(suite, t.ferme ? [...t.trace, t.trace[0]!] : t.trace, largeur, sol);
    if (t.ponts?.length) suite = batirPonts(suite, t.ponts.map((p) => ({ a: pointA(t, p.debut), b: pointA(t, p.fin) })).filter((p) => franchit(suite, p.a, p.b)), largeur, sol).etat;
    for (const [a, b] of segmentsTrace(t)) suite = ouvrirClotures(suite, a, b, largeur).etat;
  }
  return oublierBattants(accorderPonts(suite));
}
