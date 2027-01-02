import type { IdRessource } from '../donnees/ressources';
import type { EtatJeu } from '../jeu/contrat';
import type { PlanMaison } from '../modele';
import { travailParcelle } from './champs';
import { HEURES_BATIES_PAR_JOUR } from './donnees/chantiers';
import { lire } from './lecture';
import { devisChantier, devisTrace, maisonConseillee, manqueEnTout } from './chantiers';
import { DEBUT_HIVER } from './provisions';
import { JOURS_ANNEE } from '../carte/contrat';

/** Ce qu'une personne seule rapporte en un jour, marche comprise. Bois : en abattant, mesuré sur huit pays une fois rangé. */
const PAR_JOUR: Readonly<Partial<Record<IdRessource, number>>> = { bois: 11, pierre: 5, paille: 20, osier: 10, argile: 5, planches: 8 };
export interface AvantHiver {
  /** Jours qu'il faudrait à une personne seule, matériaux à trouver et champs compris ; jours qu'il reste avant l'hiver (0 : c'est l'hiver). */
  jours: number;
  reste: number;
  pret: boolean;
  /** À montrer dès le tracé ; absente quand tout va bien. */
  phrase?: string;
}
/** Cette maison, pas encore bâtie, sera-t-elle prête avant l'hiver ? À demander pendant qu'on la trace. Null : la question ne se pose pas (Atelier, palier sans besoins). */
export function avantHiver(etat: EtatJeu, maison: PlanMaison): AvantHiver | null {
  const m = lire(etat);
  if (!m || m.sim.seulement || !maison.pieces.length) return null;
  // Ce que donne la caravane ne coûte que le temps de le monter.
  const devis = devisTrace(m.etat, maison);
  // Ce que les autres chantiers prendront ne servira pas à celui-ci.
  const autres = new Map(manqueEnTout(m.etat).map((x) => [x.ressource, x.reste]));
  const siens = devisChantier(m.etat, maison.id)?.materiaux ?? [];
  let collecte = 0;
  for (const { ressource: r, voulu, enReserve } of devis.materiaux) {
    const promis = Math.max(0, (autres.get(r) ?? 0) - (siens.find((x) => x.ressource === r)?.reste ?? 0));
    collecte += Math.max(0, voulu - Math.max(0, enReserve - promis)) / (PAR_JOUR[r] ?? 4);
  }
  const champs = m.sim.parcelles.reduce((s, p) => s + (travailParcelle(p, m.jour)?.heures ?? 0), 0);
  const bras = Math.max(1, m.sim.personnes.filter((p) => p.statut !== 'libre').length);
  const jours = Math.ceil((collecte + devis.jours + champs / HEURES_BATIES_PAR_JOUR) / bras);
  const reste = Math.max(0, Math.floor(DEBUT_HIVER - (m.jour % JOURS_ANNEE)));
  const pret = jours <= reste;
  const { l, h } = maisonConseillee(m.etat);
  return { jours, reste, pret, ...(!pret && { phrase: reste ? `Trop grande pour être prête avant l’hiver : environ ${jours} jours de travail, il en reste ${reste}. Une maison de ${l} mètres sur ${h} irait plus vite.` : `C’est déjà l’hiver : cette maison demande environ ${jours} jours seul. Plus petite, elle t’abriterait plus tôt.` }) };
}
