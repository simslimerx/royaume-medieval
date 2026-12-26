import * as S from '../../simulation';
import { noterIncident } from './incidents';

/**
 * La simulation, vue par l'interface. Tout s'importe d'ici plutôt que de `../../simulation` : une lecture qui échoue laisse sa rubrique vide
 * et se note au diagnostic, un ordre qui échoue se refuse avec une phrase. Rien de tout cela ne doit fermer le pays du joueur.
 */
export * from '../../simulation';

let fautes = 0;
/** Lectures et ordres ratés depuis l'ouverture de la page. */
export const lecturesRatees = (): number => fautes;
const dites = new Set<string>();
function noter(nom: string, e: unknown): void {
  fautes++;
  const texte = `${nom} : ${String(e)}`;
  noterIncident(texte);
  if (dites.has(texte)) return;
  dites.add(texte);
  console.error('Lecture impossible', nom, e);
}
/** La même fonction, qui rend `vide` si elle échoue. */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export function sure<F extends (...a: any[]) => unknown>(nom: string, f: F, vide: NoInfer<ReturnType<F>>): F {
  return ((...a: Parameters<F>) => {
    try {
      return f(...a);
    } catch (e) {
      noter(nom, e);
      return vide;
    }
  }) as F;
}
const REFUS = { ok: false as const, raison: 'Cela n’a pas marché. Essaie autrement, ou un peu plus tard.' };

// ───────────── Lectures ─────────────
export const casesProtegees = sure('casesProtegees', S.casesProtegees, []);
export const alertes = sure('alertes', S.alertes, []);
export const alternatives = sure('alternatives', S.alternatives, []);
export const gens = sure('gens', S.gens, []);
export const champs = sure('champs', S.champs, []);
export const chantiers = sure('chantiers', S.chantiers, []);
export const stocks = sure('stocks', S.stocks, []);
export const feux = sure('feux', S.feux, []);
export const lettres = sure('lettres', S.lettres, []);
export const tachesMarquees = sure('tachesMarquees', S.tachesMarquees, []);
export const actionsSur = sure('actionsSur', S.actionsSur, []);
export const manqueEnTout = sure('manqueEnTout', S.manqueEnTout, []);
export const inventaire = sure('inventaire', S.inventaire, {});
export const disponible = sure('disponible', S.disponible, {});
export const pieces = sure('pieces', S.pieces, 0);
export const joursDeNourriture = sure('joursDeNourriture', S.joursDeNourriture, 0);
export const nourritureApres = sure('nourritureApres', S.nourritureApres, 0);
export const champsSous = sure('champsSous', S.champsSous, 0);
export const aFaireDans = sure('aFaireDans', S.aFaireDans, 0);
export const ceQuOnDoit = sure('ceQuOnDoit', S.ceQuOnDoit, 0);
export const richesseDe = sure('richesseDe', S.richesseDe, 0);
export const attrait = sure('attrait', S.attrait, null);
export const lireCommerce = sure('lireCommerce', S.lireCommerce, null);
export const devisChantier = sure('devisChantier', S.devisChantier, null);
export const etapeMaison = sure('etapeMaison', S.etapeMaison, null);
export const chantierDe = sure('chantierDe', S.chantierDe, null);
export const stockDeLObjet = sure('stockDeLObjet', S.stockDeLObjet, null);
export const ouvrageDuJoueur = sure('ouvrageDuJoueur', S.ouvrageDuJoueur, null);
export const soucheSous = sure('soucheSous', S.soucheSous, null);
export const avisJoueur = sure('avisJoueur', S.avisJoueur, null);
export const destination = sure('destination', S.destination, null);
export const babillard = sure('babillard', S.babillard, { avis: [], aClouer: 0 });
export const faisable = sure('faisable', S.faisable, { possible: true });
export const peutDeplacerMaison = sure('peutDeplacerMaison', S.peutDeplacerMaison, { possible: true });
export const trierChamp = sure('trierChamp', S.trierChamp, { bonnes: [], refusees: [], valide: false, jours: 0, graines: 0 });
export const devisAchat = sure('devisAchat', S.devisAchat, { acceptees: [], refusees: [], offerts: 0, resteDuBon: 0, pieces: 0, assez: false });
export const estFait = sure('estFait', S.estFait, true);
export const estCouverte = sure('estCouverte', S.estCouverte, true);

// ───────────── Ordres ─────────────
export const ordonner = sure('ordonner', S.ordonner, REFUS);
export const annulerOrdres = sure('annulerOrdres', S.annulerOrdres, REFUS);
export const annulerTache = sure('annulerTache', S.annulerTache, REFUS);
export const allerA = sure('allerA', S.allerA, REFUS);
export const arreterJoueur = sure('arreterJoueur', S.arreterJoueur, REFUS);
export const creerChamp = sure('creerChamp', S.creerChamp, REFUS);
export const changerCulture = sure('changerCulture', S.changerCulture, REFUS);
export const supprimerChamp = sure('supprimerChamp', S.supprimerChamp, REFUS);
export const designer = sure('designer', S.designer, REFUS);
export const designerZone = sure('designerZone', S.designerZone, REFUS);
export const ameliorer = sure('ameliorer', S.ameliorer, REFUS);
export const rangerMeuble = sure('rangerMeuble', S.rangerMeuble, REFUS);
export const prioriser = sure('prioriser', S.prioriser, REFUS);
export const choisirAlternative = sure('choisirAlternative', S.choisirAlternative, REFUS);
export const engager = sure('engager', S.engager, REFUS);
export const payer = sure('payer', S.payer, REFUS);
export const reglerSalaire = sure('reglerSalaire', S.reglerSalaire, REFUS);
export const renvoyer = sure('renvoyer', S.renvoyer, REFUS);
export const donnerConsignes = sure('donnerConsignes', S.donnerConsignes, REFUS);
export const reglerAutonomie = sure('reglerAutonomie', S.reglerAutonomie, REFUS);
export const preparerAvis = sure('preparerAvis', S.preparerAvis, REFUS);
export const retirerAvis = sure('retirerAvis', S.retirerAvis, REFUS);
export const nommerIntendant = sure('nommerIntendant', S.nommerIntendant, REFUS);
export const echanger = sure('echanger', S.echanger, REFUS);
export const acheterTerrain = sure('acheterTerrain', S.acheterTerrain, REFUS);
