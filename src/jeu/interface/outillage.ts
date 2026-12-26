import { quantiteEnClair } from '../../economie';
import type { IdRessource } from '../../donnees/ressources';
import { ACCUEIL } from '../../simulation/donnees/embauche';
import type { EtatJeu } from '../contrat';
import type { Fiche, LigneFiche } from './fiches';
import { ID_JOUEUR, type IdOutil, type IdQualite, type VueOutil, annulerCommandeOutil, attrait, commanderOutil, gens, lecons, outils, prendreLecon, tailleOutil, taillerOutilDeBois, trousse } from './lectures';
import type { Offre } from './vivres';

/** Les vrais outils, la trousse de chacun et les leçons, dans les petits menus. Rien n'est changé ici. */

const cout = (c: { materiaux?: Partial<Record<IdRessource, number>> } | object): string => Object.entries('materiaux' in c ? (c.materiaux ?? {}) : c).filter(([, q]) => typeof q === 'number' && q > 0).map(([r, q]) => quantiteEnClair(r as IdRessource, q as number)).join(', ');
/** Usé aux trois quarts, on le voit ; « 40 % ». */
const etatEnClair = (o: VueOutil): string => `${Math.round(o.etat * 100)} %`;

/** Les cinq outils de quelqu'un : celui qu'il prendrait, ou celui qui manque. */
export function ficheTrousse(etat: EtatJeu, id: string): Fiche | null {
  const t = trousse(etat, id);
  if (!t.length) return null;
  const moi = id === ID_JOUEUR;
  return {
    titre: moi ? 'Ma trousse' : `La trousse de ${gens(etat).find((g) => g.id === id)?.nom ?? ''}`,
    infos: t.map((x) => ({ texte: x.nom, etat: x.prend ? x.prend.phrase : (x.raison ?? 'Il manque'), ...(!x.prend && { ton: 'manque' as const }) })),
    lignes: t.map((x): LigneFiche => ({
      id: `outil-${x.outil}`, nom: x.nom, bouton: 'Voir', detail: x.prend?.phrase ?? x.raison ?? 'Il manque.', sorte: 'proposee', vers: { outil: x.outil }, dessin: { genre: 'outil', outil: x.outil, qualite: x.prend?.qualite ?? 'bois', usure: x.prend ? 1 - x.prend.etat : 0 },
      ...(x.prend ? { avancement: x.prend.etat, court: etatEnClair(x.prend) } : { pale: true as const, court: 'Manque' }), ...(x.enMain && { petit: 'en main' }),
    })),
  };
}
const sansForgeron = (etat: EtatJeu): boolean => !etat.simulation?.personnes.some((p) => p.statut !== 'libre' && p.metiers.forgeron !== undefined);
/** Quand le forgeron peut venir : la commande faite, c'est lui le prochain à se présenter. */
export function direForgeron(etat: EtatJeu): string {
  if (etat.simulation?.personnes.some((p) => p.statut === 'libre' && p.metiers.forgeron !== undefined)) return 'C’est commandé. Un forgeron est là : engage-le.';
  const a = attrait(etat);
  if (!a?.pret) return `C’est commandé : un forgeron viendra. ${a?.phrase ?? ''}`.trim();
  if (etat.simulation?.personnes.some((p) => p.venue && p.venue.etape !== 'repartir')) return 'C’est commandé : un forgeron viendra après celui qui attend déjà.';
  // Le même calcul que la route des journaliers : un avis cloué les fait venir plus vite.
  const { venus, pas = 0, avis } = etat.simulation!;
  const ecart = avis?.some((x) => x.etat === 'affiche') ? ACCUEIL.ecartAvis : ACCUEIL.ecart + ACCUEIL.refus * Math.min(3, venus?.refus ?? 0);
  const n = venus ? Math.max(1, Math.ceil(ecart - (pas - venus.pas) / 1440)) : 1;
  return `C’est commandé : un forgeron se présentera ${n <= 1 ? 'demain' : `d’ici ${n} jours`}.`;
}
/** Commander se peut toujours : ce qui manque se trouve ensuite, et la commande attend. */
function commandable(etat: EtatJeu, outil: IdOutil, qualite: IdQualite, commun: Pick<LigneFiche, 'id' | 'nom' | 'dessin'>, possible: boolean, detail: string): LigneFiche {
  const ordre = (e: EtatJeu): ReturnType<typeof commanderOutil> => commanderOutil(e, { outil, qualite });
  const r = ordre(etat);
  if (!r.ok) return { ...commun, bouton: 'Commander', sorte: 'refusee', detail: r.raison, court: 'Pas possible' };
  const seul = sansForgeron(etat);
  return { ...commun, bouton: 'Commander', sorte: 'proposee', detail, ...(possible ? { court: 'Commander' } : { pale: true as const, court: seul ? 'Forgeron à venir' : 'Il manque' }), ordre, dit: (e) => (seul ? direForgeron(e) : possible ? 'C’est commandé à la forge.' : `C’est commandé. ${detail}`) };
}
/** Un outil : ceux que l'on a, en tailler un de bois, en commander un meilleur. */
export function ficheOutil(etat: EtatJeu, outil: IdOutil): Fiche | null {
  const v = outils(etat);
  const f = v?.familles.find((x) => x.outil === outil);
  if (!v || !f) return null;
  const t = tailleOutil(etat, outil) ?? f.taille;
  const lignes: LigneFiche[] = f.outils.slice(0, 3).map((o) => ({ id: `la-${o.id}`, nom: o.nom, bouton: '', detail: o.phrase, sorte: 'etat', avancement: o.etat, court: etatEnClair(o), dessin: { genre: 'outil', outil, qualite: o.qualite, usure: 1 - o.etat }, ...(o.tenuPar && { petit: o.tenuPar === ID_JOUEUR ? 'en main' : `à ${gens(etat).find((g) => g.id === o.tenuPar)?.nom ?? 'quelqu’un'}` }) }));
  const bois = { id: 'tailler', nom: `Tailler : ${t.donne.toLowerCase()}`, bouton: 'Tailler', dessin: { genre: 'outil' as const, outil, qualite: 'bois' as const, usure: 0 } };
  const enCours = v.commandes.find((c) => c.outil === outil && c.qualite === 'bois');
  lignes.push(t.avancement !== undefined ? { ...bois, detail: 'Il s’y met avant ses autres ordres.', sorte: 'demandee', bouton: 'Arrêter', avancement: t.avancement, ...(enCours && { ordre: (e) => annulerCommandeOutil(e, enCours.id) }) }
    : { ...bois, detail: t.raison ?? `${cout(t.cout)}, ${Math.round(t.heures)} h.`, sorte: t.faisable ? 'proposee' : 'refusee', court: t.faisable ? cout(t.cout) : 'Il manque', ordre: (e) => taillerOutilDeBois(e, outil) });
  for (const o of v.offres.filter((x) => x.outil === outil && x.qualite !== 'bois')) {
    const c = v.commandes.find((x) => x.outil === outil && x.qualite === o.qualite);
    const commun = { id: `forger-${o.qualite}`, nom: o.nom, dessin: { genre: 'outil' as const, outil, qualite: o.qualite, usure: 0 } };
    lignes.push(c ? { ...commun, bouton: 'Arrêter', sorte: 'demandee', detail: c.raison ?? 'Commandé à la forge.', avancement: c.avancement, ordre: (e) => annulerCommandeOutil(e, c.id) }
      : commandable(etat, outil, o.qualite, commun, o.possible, o.raison ?? cout(o.cout)));
  }
  return { titre: f.nom, infos: [{ texte: f.sert }, ...(f.manque ? [{ texte: f.manque, ton: 'manque' as const }] : []), { texte: `Au marchand : ${v.prochainAchat.nom.toLowerCase()}, quand il en a.` }], lignes };
}

/** Ce que quelqu'un peut enseigner au personnage. */
export const lignesLecon = (etat: EtatJeu, id: string): LigneFiche[] => lecons(etat).filter((l) => l.personneId === id).map((l) => ({
  id: `lecon-${l.metier}`, nom: l.titre, bouton: 'Apprendre', detail: l.raison ?? `${l.ouvre} ${l.heures} h côte à côte.`, sorte: l.faisable ? 'proposee' : 'refusee', court: l.avancement !== undefined ? 'Reprendre' : `${l.pieces} pièces`,
  ...(l.avancement !== undefined && { avancement: l.avancement }), ordre: (e) => prendreLecon(e, id, l.metier),
}));
/** Un outil manque ou vient de casser : le bouton est sur l'annonce. */
export function offreOutil(a: { id: string; phrase: string; action?: { outil: IdOutil; nom: string } } | undefined, etat: EtatJeu): Offre[] {
  if (!a?.action) return [];
  const { outil, nom } = a.action;
  const t = tailleOutil(etat, outil);
  return t?.avancement !== undefined ? [] : [{ cle: a.id, texte: a.phrase, bouton: nom, dit: 'Il s’y met tout de suite.', ...(!t?.faisable && { impossible: true as const }), ordre: (e) => taillerOutilDeBois(e, outil) }];
}
