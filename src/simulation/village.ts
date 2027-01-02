import { JOURS_ANNEE, JOURS_SAISON } from '../carte/contrat';
import { type IdBijou, estBijou } from '../donnees/recettes';
import type { IdRessource } from '../donnees/ressources';
import { coutRessource, nombre } from '../economie';
import type { EtatJeu } from '../jeu/contrat';
import { boiteMaison, numeros } from '../modele/etat';
import { estAMoi, prixCase } from '../modele';
import { calerPied } from '../modele/regles';
import type { PlanMaison } from '../modele/plan';
import type { Vec } from '../rendu/contrat';
import type { Alerte } from './alertes';
import { compterAuCommun, mangerAuCommun } from './au-commun';
import { perteDuToit, valeurChezEux } from './avoir';
import { aucunBijou, bijouSimple, bijouxLibres, unBijou } from './bijoux';
import { inscrireBati } from './chantiers';
import { avancerCommun, enPanne, prixDuCommun, tracerZone } from './communs';
import { IMPOTS, GRACE_JOURS, type IdImpot } from './donnees/impots';
import { ESTIME_COMMUNS, ESTIME_IMPOTS, REPUTATION_EVENEMENTS } from './donnees/estime';
import { LOYER } from './donnees/familles';
import { AIDE, BONHEUR, COLERE_DU_DEPART, COMPTE_FAMILLE, DOUBLE, FOIS_BIJOU, JOURNAL, LAISSEE, OFFRIR, PREVENIR_LOYER, RECOLTES, RENVOI, REMISE_COMMUN, TOIT } from './donnees/village';
import { valeur as valeurMeuble } from './mobilier';
import { estimeDesHabits } from './habits';
import { TAPISSERIE_DITE, aOffrir, estimeDeLaMaison, estimeDesVitres } from './roles';
import { attraitsDe, avancerEstime, avancerReputation, bonsTraitements, estimeParJour, marquerDepart, marquerEstime, phraseDeReputation } from './estime';
import { changer, cheminsDe, ecrire, marcher, produitDe, repartir, trouver } from './familles';
import {
  metierAuVillage, type Alentours, type CauseBonheur, type Ecriture, type LieuCommun, anneeDe, causesBonheur, communsPres, direDernier, enClair, enGrace, gardienDe, jourDeVersement, joursDeVivres, lieuxCommunsDe, manqueDuJour, nourritureDe, ouvrirCompte, patienceDe, poidsPour, quEmporte, tauxPour, tauxVoulus, unJour, verser, villageDe, vitIci,
  poidsRessenti,
} from './familles-compte';
import type { CauseDepart, CompteFamille, EtatVillage, FaitVillage, Famille, LivreVillage, MaisonLaissee, ZonePosee } from './familles-etat';
import { type Jugement, type Taux, joursAvantDeMenager, jugementDe, leverImpots, lireTable, tauxLu } from './impots';
import { poserAtelier } from './familles-maisons';
import { type VueArgent, alertesMarche, lireArgent, tenirCommandes, tenirMarche } from './familles-marche';
import { lire } from './lecture';
import { MINUTES_JOUR, type Monde, noter, parEtat, quantite } from './monde';
import { NOURRITURE } from './donnees/ressources';
import { libreDe, prendreLibre } from './cote';
import { graineTexte, hacher } from '../rendu/alea';
import { suivreSoin } from './demeures';
import { vieillirToit } from './usure';
import { estimeDesRuines } from './ruines';
import { cleMaison, nomDonne, pancarteDuLieu, planterOfferte, recopier } from './noms-lieux';
import { type ResultatTache, commander } from './taches';

/** Ce que vivent ensemble les familles installées et le joueur : versements, estime, réputation, aide, départs, maisons laissées, lieux communs (lots A3 à A5). */

const rangDe = (m: Pick<Monde, 'sim'>): number => m.sim.richesse?.rang ?? 1;
const ecrireVillage = (m: Monde, v: Partial<EtatVillage>): void => ecrire(m, { village: { ...villageDe(m.sim.familles), ...v } });
export function inscrire(m: Monde, l: Ecriture): void {
  const livre = { ...villageDe(m.sim.familles).livre } as { -readonly [K in keyof LivreVillage]: number };
  for (const [k, v] of Object.entries(l) as [keyof LivreVillage, number][]) livre[k] += v;
  ecrireVillage(m, { livre });
}
/** Un fait qui bouge une jauge d'un coup, noté au journal. */
function marquer(m: Monde, f: Omit<FaitVillage, 'pas'>, v: Partial<EtatVillage>): void {
  ecrireVillage(m, { ...v, journal: [...villageDe(m.sim.familles).journal, { pas: m.sim.pas, ...f }].slice(-JOURNAL) });
}
const poidsActuel = (m: Pick<Monde, 'sim'>, f: Famille, communs: readonly LieuCommun[], voulus = tauxVoulus(m.sim.familles)): number =>
  poidsPour(f, tauxPour(f, voulus, rangDe(m), m.sim.pas, enGrace(m.sim.familles, m.sim.pas)), communsPres(communs, f).some((x) => x.quoi === 'four' && !enPanne(x.etat)));
/** La porte du barbier : une famille chez elle, ou l'un des gens du joueur, qui rase devant sa maison. */
function barbierDe(m: Pick<Monde, 'sim'>): Vec | undefined {
  const b = metierAuVillage(m, 'barbier');
  if (!b) return undefined;
  return b === 'toi' ? m.sim.familles!.familles.find((f) => f.chemins?.['chezToi']?.length)?.chemins!['chezToi']!.at(-1) : b.chemins?.['entree']?.[0];
}
const alentours = (m: Pick<Monde, 'sim' | 'jour'>, f: Famille, communs: readonly LieuCommun[]): Alentours => ({ ...((b) => b && { barbier: b })(barbierDe(m)), communs, voisins: m.sim.familles!.familles, estime: villageDe(m.sim.familles).estime, poids: poidsRessenti(f, Math.min(poidsActuel(m, f, communs), f.compte?.poids ?? 0)), pas: m.sim.pas, jour: Math.floor(m.jour) });

// ───────────── Le temps ─────────────

/** Une fois par heure, après `tenirFamilles`. Rien tant que personne n'est installé. */
export function tenirVillage(m: Monde): void {
  // Plus personne : ce qui était commandé et payé arrive quand même.
  if (!m.sim.familles!.familles.some((f) => f.etape === 'installee')) return tenirCommandes(m);
  const heure = Math.floor(m.heure);
  const jour = Math.floor(m.jour);
  const { pas } = m.sim;
  const siens = (): (Famille & { compte: CompteFamille })[] => m.sim.familles!.familles.filter(vitIci);
  for (const f of m.sim.familles!.familles) if (f.etape === 'installee' && !f.compte) {
    const { compte, livre } = ouvrirCompte(f, pas, rangDe(m) < LOYER.rang);
    changer(m, { ...poserAtelier(f), compte });
    inscrire(m, livre);
  }
  // Paysan libre depuis peu : ceux qui étaient déjà là sont prévenus avant leur premier loyer.
  if (rangDe(m) >= LOYER.rang) for (const f of siens()) if (f.compte.libre !== undefined && f.compte.libre > pas + PREVENIR_LOYER * MINUTES_JOUR) changer(m, { ...f, compte: { ...f.compte, libre: pas + PREVENIR_LOYER * MINUTES_JOUR } });
  // La nuit, on décide de ce que l'on portera le jour venu : la journée s'écrit d'après cela, et n'en bouge plus.
  if (heure === 3) for (const f of siens()) if (jourDeVersement(f, jour) && doitPorter(m, f)) changer(m, { ...f, compte: { ...f.compte, verse: jour } });
  if (heure === 7) for (const f of siens()) if (f.compte.part && pas >= f.compte.part.pas) partirDIci(m, f, f.compte.part.cause);
  if (heure === COMPTE_FAMILLE.versement) for (const f of siens()) if (jourDeVersement(f, jour)) {
    const taux = tauxPour(f, tauxVoulus(m.sim.familles), rangDe(m), pas, enGrace(m.sim.familles, pas));
    const r = verser(m, f, taux);
    changer(m, r.f);
    inscrire(m, r.livre);
  }
  if (heure === COMPTE_FAMILLE.soir) finDuJour(m);
  tenirMarche(m);
}
const doitPorter = (m: Monde, f: Famille & { compte: CompteFamille }): boolean => !!f.terre?.du || Object.keys(tauxPour(f, tauxVoulus(m.sim.familles), rangDe(m), m.sim.pas, enGrace(m.sim.familles, m.sim.pas))).length > 0;
function finDuJour(m: Monde): void {
  const jour = Math.floor(m.jour);
  const communs = lieuxCommunsDe(m.etat.simulation === m.sim ? m.etat : { ...m.etat, simulation: m.sim as never });
  // Chaque lieu commun s'use, ou se remet s'il est tenu.
  if (communs.length) {
    const l = m.sim.familles!.familles;
    ecrireVillage(m, { communs: Object.fromEntries(communs.map((x) => [x.id, avancerCommun(x.etat, gardienDe(x, l, jour) !== null, 1)])) });
  }
  const la = communs.map((x) => ({ ...x, etat: villageDe(m.sim.familles).communs?.[x.id] ?? 1 }));
  const avant = m.sim.familles!.familles.filter(vitIci).map((f) => ({ f, a: alentours(m, f, la) }));
  for (const { f: f0, a } of avant) {
    // Plus rien chez elle : elle mange au commun, en dernier recours.
    const manque = m.sim.terres ? manqueDuJour(f0, a, m.etat) : 0;
    const pris = manque > 0 ? mangerAuCommun(m, manque) : 0;
    const c = f0.compte;
    const f = !pris ? f0 : { ...f0, compte: { ...c, grenier: c.grenier + pris, commun: compterAuCommun(c.commun, Math.max(1, Math.round((3 * f0.membres.length * Math.min(manque, pris)) / nourritureDe(f0, a.pas))), pris), an: { ...c.an, recu: c.an.recu + pris } } };
    if (pris) inscrire(m, { recu: pris });
    const r = unJour(f, a, m.etat);
    changer(m, r.f);
    inscrire(m, r.livre);
  }
  if (!avant.length) return;
  const v = villageDe(m.sim.familles);
  const poids = avant.reduce((s, x) => s + x.a.poids, 0) / avant.length;
  const servis = la.filter((x) => avant.some(({ f }) => communsPres([x], f).length));
  const pannes = servis.filter((x) => enPanne(x.etat)).length;
  const estime = avancerEstime(v.estime, { poids, pannes, gratuits: prixDuCommun(rangDe(m), tauxVoulus(m.sim.familles)) === 0 ? servis.length - pannes : 0, meubles: estimeDeLaMaison(m) + estimeDesHabits(m) + estimeDesRuines(m.sim), vitres: estimeDesVitres(m) }, 1);
  const dons = v.journal.filter((x) => (x.quoi === 'don' || x.quoi === 'toit' || x.quoi === 'offre') && m.sim.pas - x.pas < JOURS_ANNEE * MINUTES_JOUR).length;
  const reputation = avancerReputation(v.reputation, bonsTraitements({ estime, poids, dons }), 1);
  ecrireVillage(m, { estime, reputation, ...(reputation >= 50 && v.parties > 0 && { parties: 0 }) });
}

// ───────────── S'en aller ─────────────

/**
 * Chassés par le joueur, renvoyés ou par un loyer, ceux qu'il loge s'en vont avec leurs biens, et tout peut arriver à la maison (décision du créateur) :
 * le plus souvent rien, parfois ils l'abîment, rarement ils la mettent à terre. Écrit d'avance pour chaque famille : recharger n'y change rien.
 */
function sortDeLaMaison(f: Famille): 'intacte' | 'abimee' | 'a_terre' {
  const x = hacher(f.numero, graineTexte(`${f.id}/maison`), 5081);
  return x < COLERE_DU_DEPART.aTerre ? 'a_terre' : x < COLERE_DU_DEPART.aTerre + COLERE_DU_DEPART.abimee ? 'abimee' : 'intacte';
}
/** Elle charge sa charrette et reprend la route. Sa maison reste, vide. */
export function partirDIci(m: Monde, f: Famille & { compte: CompteFamille }, cause: CauseDepart): void {
  const v = villageDe(m.sim.familles);
  const { emporte, laisse } = quEmporte(f.compte);
  const reste = m.sim.familles!.familles.filter(vitIci).length;
  // Renvoyée, le bruit en a couru le jour où tu l'as dit : il ne compte pas deux fois.
  // Rachetée de bon gré, rien ne se dit au loin.
  const reputation = cause === 'renvoi' || cause === 'rachat' || cause === 'loyer' ? v.reputation : marquerDepart(v.reputation, v.parties, reste + v.parties, f.compte.poids);
  const { du: _du, part: _part, ...terre } = f.terre!;
  // Ce qui n'est pas encore payé redevient au joueur : ne se rachète que la part payée.
  const payee = f.terre!.prix !== undefined ? { ...terre, prix: Math.max(0, f.terre!.prix - (f.terre!.du ?? 0)), ...(terre.convenu && { convenu: Math.max(0, terre.convenu - (f.terre!.du ?? 0)) }) } : terre;
  const plan = f.maison ?? m.etat.maisons.find((h) => h.id === terre.maisonId);
  const chasses = (cause === 'renvoi' || cause === 'loyer') && terre.facon !== 'vendue' && !terre.vendue;
  // Une maison que le joueur a bâtie lui-même peut être abîmée, jamais mise à terre.
  // Trop d'impôts : ils n'ont plus eu de quoi la tenir. Elle est toujours en mauvais état, et se rachète à son plein prix (décision du créateur).
  const ruines = cause === 'impots';
  const tire = chasses ? sortDeLaMaison(f) : ruines ? 'abimee' : 'intacte';
  const sort = tire === 'a_terre' && !f.maison ? 'abimee' : tire;
  if (sort === 'abimee' && terre.maisonId !== undefined) vieillirToit(m, terre.maisonId, COLERE_DU_DEPART.reste);
  const aUnNom = !!f.maison && nomDonne(m.etat, cleMaison(f.maison.id)) !== undefined;
  const laissee: MaisonLaissee | null = plan && sort !== 'a_terre' && (f.maison || terre.vendue) ? {
    id: `laissee-${f.numero}`, numero: f.numero, de: f.nom, terre: payee, maison: plan, meubles: chasses ? [] : (f.meubles ?? []).filter((x) => !/\/coffre$/.test(x.id)), traces: f.traces ?? [], depuis: m.sim.pas, chassee: true as const, ...(terre.facon === 'maison' && f.terre!.prix && f.terre!.du ? { payee: Math.max(0, 1 - f.terre!.du / f.terre!.prix) } : {}), ...(sort === 'abimee' && { abimee: COLERE_DU_DEPART.reste }),
    exterieurs: (f.exterieurs ?? []).map((x) => (x.texte === undefined || aUnNom ? x : { ...x, texte: 'À vendre' })), ...(f.chemins?.['entree']?.[0] && { entree: f.chemins['entree'][0] }),
  } : null;
  // La maison garde son nom, donc sa pancarte (décision 6) ; sans nom, elle dit qu'elle est à vendre. Celle d'une maison du joueur ne dit plus qui y vivait.
  const pancarte = terre.maisonId === undefined ? undefined : pancarteDuLieu(m.etat, cleMaison(terre.maisonId));
  if (pancarte !== undefined && nomDonne(m.etat, cleMaison(terre.maisonId!)) === undefined && m.etat.exterieurs.find((x) => x.id === pancarte)?.texte === `Les ${f.nom}`) recopier(m, pancarte, `Les ${f.nom}`, '');
  inscrire(m, { emporte, perdu: laisse, piecesParties: f.bourse });
  const { compte: _compte, ...nue } = repartir(m, f);
  changer(m, nue);
  if (laissee) ecrire(m, { laissees: [...(m.sim.familles!.laissees ?? []), laissee] });
  marquer(m, { quoi: 'depart', nom: f.nom, reputation: reputation - v.reputation }, { reputation, parties: v.parties + (cause === 'rachat' ? 0 : 1), partis: [...(v.partis ?? []), { nom: f.nom, pas: m.sim.pas, cause, ...(sort !== 'intacte' && { maison: sort }) }].slice(-4) });
}
/** L'état d'une maison laissée, de 1 le jour du départ à la ruine. */
const ageLaissee = (l: MaisonLaissee, pas: number): number => { const j = Math.max(0, pas - l.depuis) / MINUTES_JOUR; return (j <= LAISSEE.jours ? 1 - ((1 - LAISSEE.fin) * j) / LAISSEE.jours : Math.max(LAISSEE.ruine, LAISSEE.fin - ((LAISSEE.fin - LAISSEE.ruine) * (j - LAISSEE.jours)) / LAISSEE.jours)); };
export const etatLaissee = (l: MaisonLaissee, pas: number): number => (l.abimee ?? 1) * ageLaissee(l, pas);
/** Ce qu'on en demande au joueur : son plein prix, moins l'usure du toit, et la terre qu'ils avaient payée. La moitié, pour une famille qui la reprend, et pour une maison laissée avant la décision du 2 janvier. */
export function prixLaissee(etat: EtatJeu, l: MaisonLaissee, pour: 'joueur' | 'famille' = 'joueur'): number {
  // Prise par un prêteur : au prix où il l'a prise, moins ce qu'elle s'abîme.
  if (l.saisie && l.terre.prix) return Math.max(1, Math.round(l.terre.prix * etatLaissee(l, etat.simulation!.pas)));
  const neuve = l.terre.facon === 'maison' ? valeurDeLOrigine(etat, l) : valeurChezEux(etat, l);
  // Abîmée par ceux qu'on a chassés : on ne retire que la moitié de ce que son toit a vraiment perdu. Sans cela, elle rapporterait plus à revendre qu'une maison intacte.
  const [age, plan] = [ageLaissee(l, etat.simulation!.pas), l.terre.facon === 'maison' ? etat.maisons.find((x) => x.id === l.terre.maisonId) : l.maison];
  const casse = l.abimee === undefined || !plan ? 0 : perteDuToit(plan, age, age * l.abimee);
  // Quelle que soit la raison du départ : son plein prix (décisions du créateur, 1er et 2 janvier), moins ce que le toit a perdu. Attendre n'y gagne rien : à la revente, seul le toit compte.
  if (l.chassee && pour === 'joueur') return Math.max(1, Math.ceil(l.terre.convenu ?? 0), Math.round((neuve - (plan ? perteDuToit(plan, 1, etatLaissee(l, etat.simulation!.pas)) : 0)) * (l.payee ?? 1) + (l.terre.facon === 'vendue' ? (l.terre.prix ?? 0) : 0)));
  // Vendue au prix du joueur : jamais moins que ce qu'ils ont payé, même en attendant (seul le toit vieillit). Sans cela, la vendre cher puis les chasser par l'impôt rapporterait.
  const paye = pour === 'joueur' ? Math.ceil(l.terre.convenu ?? 0) : 0;
  return Math.max(1, paye, Math.round(LAISSEE.part * (neuve * age - casse + (l.terre.facon === 'vendue' ? (l.terre.prix ?? 0) : 0))));
}
const valeurDeLOrigine = (etat: EtatJeu, l: MaisonLaissee): number => {
  const h = etat.maisons.find((x) => x.id === l.terre.maisonId);
  if (!h) return 0;
  const b = boiteMaison(h);
  return valeurChezEux(etat, { maison: h, meubles: etat.meubles.filter((x) => x.maisonId === h.id), exterieurs: [] }) + (b.x1 - b.x0) * (b.y1 - b.y0) * prixCase(etat, Math.floor((b.x0 + b.x1) / 2), Math.floor((b.y0 + b.y1) / 2));
};
export const joursPourRacheter = (l: MaisonLaissee, pas: number): number => Math.max(0, Math.ceil(LAISSEE.jours - (pas - l.depuis) / MINUTES_JOUR));
/** Passé un an, la première famille qui passe peut la prendre : la plus ancienne d'abord. */
export const aReprendre = (m: Pick<Monde, 'sim' | 'etat'>): MaisonLaissee | null => (m.sim.familles?.laissees ?? []).find((l) => m.sim.pas - l.depuis >= LAISSEE.jours * MINUTES_JOUR && (l.terre.facon !== 'maison' || m.etat.maisons.some((h) => h.id === l.terre.maisonId))) ?? null;
/** Une famille en route s'y installe : elle paie ce qu'elle peut à ceux qui sont partis, et ne refait pas la maison. Null : on n'y va pas à pied. */
export function reprendre(m: Monde, f: Famille, l: MaisonLaissee, de: Vec): Famille | null {
  const { prix: _prix, refus: _refus, ...terre } = l.terre;
  const logee = l.terre.facon === 'maison';
  // Dans une maison que le joueur avait vendue, tout se cherche dès maintenant : la porte, les lits, le feu.
  const trajets = logee ? cheminsDe(m, { ...f, terre: { ...terre, depuis: m.sim.pas } }) : null;
  const entree = trajets?.['entree']?.[0] ?? l.entree;
  if (logee && !(trajets!['sol'] ?? trajets!['feu'])) return null;
  const but = entree ?? l.maison;
  const chemin = marcher(m, de, { x: but.x, y: but.y, portee: entree ? 0.8 : 2.5 });
  if (!chemin) return null;
  const prix = Math.min(f.bourse, prixLaissee(m.etat, l, 'famille'));
  const aUnNom = nomDonne(m.etat, cleMaison(l.maison.id)) !== undefined;
  ecrire(m, { laissees: m.sim.familles!.laissees!.filter((x) => x !== l) });
  inscrire(m, { piecesRachat: prix, piecesVenues: prix });
  return {
    ...f, bourse: f.bourse - prix, terre: { ...terre, depuis: m.sim.pas },
    ...(!logee && {
      maison: l.maison, meubles: l.meubles, traces: l.traces, exterieurs: l.exterieurs.map((x) => (x.texte === undefined || aUnNom ? x : { ...x, texte: `Les ${f.nom}` })),
      chantier: { fait: 60, debout: 0, couverte: 0, maison: 30 },
    }),
    chemins: trajets ?? { entree: [entree ?? but] }, trajet: { points: [...chemin, entree ?? chemin.at(-1)!], depuis: m.sim.pas, fin: m.sim.pas },
  };
}
/** « Racheter » : la maison, ses meubles, son jardin et sa clôture deviennent au joueur ; les pièces vont à ceux qui sont partis. */
export const racheterMaison = (recu: EtatJeu, id: string): ResultatTache =>
  commander(recu, (m) => {
    const l = m.sim.familles?.laissees?.find((x) => x.id === id);
    if (!l) return { raison: 'Cette maison n’est plus à vendre.' };
    const prix = prixLaissee(m.etat, l);
    if (m.sim.pieces < prix) return { raison: `Il te manque ${nombre(Math.ceil(prix - m.sim.pieces))} pièces.` };
    prendreMaison(m, l, prix);
    return { avis: `La maison des ${l.de} est à toi. ${nombre(prix)} pièces leur sont envoyées.` };
  });
/** La maison laissée devient au joueur, à ce prix. */
export function prendreMaison(m: Monde, l: MaisonLaissee, prix: number): void {
  m.sim.pieces -= prix;
  ecrire(m, { laissees: m.sim.familles!.laissees!.filter((x) => x !== l) });
  inscrire(m, { piecesRachat: prix });
  reprendreMurs(m, l);
}
/** Ses murs, ses meubles et son jardin prennent un numéro du joueur. Rend celui de la maison. */
function reprendreMurs(m: Monde, l: MaisonLaissee): string | undefined {
  const etat = etatLaissee(l, m.sim.pas);
  // Son nom vient avec elle, et une pancarte pour le porter : la leur, contre ses murs.
  const sonNom = nomDonne(m.etat, cleMaison(l.maison.id));
  let maisonId = l.terre.maisonId;
  if (l.terre.facon !== 'maison') {
    // Tout prend un numéro du joueur : plus rien n'y porte le nom de la famille.
    const n = numeros(m.etat);
    const noms = new Map<string, string>();
    const { maison, ...reste } = l;
    const { proprietaire: _proprietaire, habitude: _habitude, ...plan } = maison;
    const siens = JSON.parse(JSON.stringify({ maison: plan, meubles: reste.meubles, exterieurs: reste.exterieurs.filter((x) => x.texte === undefined), traces: reste.traces }).replace(/"famille-\d+\/([a-z]+)[^"]*"/g, (id0, genre: string) => {
      let neuf = noms.get(id0);
      if (!neuf) noms.set(id0, (neuf = n.id(genre)));
      return `"${neuf}"`;
    })) as { maison: PlanMaison; meubles: EtatJeu['meubles'][number][]; exterieurs: EtatJeu['exterieurs'][number][]; traces: EtatJeu['traces'][number][] };
    m.etat = { ...m.etat, maisons: [...m.etat.maisons, siens.maison], meubles: [...m.etat.meubles, ...siens.meubles], exterieurs: [...m.etat.exterieurs, ...siens.exterieurs], traces: [...m.etat.traces, ...siens.traces], compteur: n.compteur };
    // Chez eux, un bûcher pouvait frôler le mur : il prend tout de suite la place qu'il aurait à la prochaine ouverture.
    const cales = new Map(siens.exterieurs.map((x) => [x.id, { ...x, ...calerPied(m.etat, x) }]));
    m.etat = { ...m.etat, exterieurs: m.etat.exterieurs.map((x) => cales.get(x.id) ?? x) };
    inscrireBati(m, { ...siens, exterieurs: [...cales.values()] });
    maisonId = siens.maison.id;
    suivreSoin(m.sim, l.maison.id, siens.maison);
    if (sonNom !== undefined) planterOfferte(m, cleMaison(maisonId), sonNom, sonNom, l.exterieurs.find((x) => x.texte !== undefined));
  }
  // Elle a vieilli sans personne : son toit est à refaire, et cela se voit.
  if (maisonId) vieillirToit(m, maisonId, etat);
  return maisonId;
}

// ───────────── Aider ─────────────

const PARTIS = 'Ils ne sont plus là.';
const chezLui = (m: Monde, id: string): (Famille & { compte: CompteFamille }) | null => { const f = trouver(m, id); return f && vitIci(f) ? f : null; };
/** Des vivres du joueur, de quoi faire tant de pièces : ce qui se garde le moins d'abord. Rien n'est pris ici. */
function puiserVivres(m: Pick<Monde, 'sim'>, valeur: number): { r: IdRessource; q: number }[] {
  const l: { r: IdRessource; q: number }[] = [];
  let reste = valeur;
  for (const r of Object.keys(NOURRITURE) as IdRessource[]) {
    const prix = coutRessource(r);
    const la = Math.floor(libreDe(m, r) + 1e-6);
    const q = Math.min(la, Math.ceil(reste / prix - 1e-6));
    if (q <= 0) continue;
    l.push({ r, q });
    reste -= q * prix;
    if (reste <= 0) break;
  }
  return l;
}
const vautEnTout = (l: readonly { r: IdRessource; q: number }[]): number => l.reduce((s, x) => s + coutRessource(x.r) * x.q, 0);
function sortir(m: Monde, r: IdRessource, q: number): void {
  noter(m, 'vendu', r, q);
  prendreLibre(m, r, q);
}
/** Un cadeau ne compte dans l'estime qu'une fois tous les douze jours par famille. */
export function remercier(m: Monde, f: Famille & { compte: CompteFamille }, quoi: 'don' | 'toit'): void {
  const v = villageDe(m.sim.familles);
  const recent = f.compte.cadeau !== undefined && m.sim.pas - f.compte.cadeau < BONHEUR.oubli * MINUTES_JOUR;
  const estime = recent ? v.estime : marquerEstime(v.estime, 'don');
  marquer(m, { quoi, nom: f.nom, ...(estime !== v.estime && { estime: estime - v.estime }) }, { estime });
}
/** « Donner » : huit jours de vivres pris dans les réserves du joueur. */
export const donnerVivres = (recu: EtatJeu, id: string): ResultatTache =>
  commander(recu, (m) => {
    const f = chezLui(m, id);
    if (!f) return { raison: PARTIS };
    const voulu = nourritureDe(f, m.sim.pas) * AIDE.jours;
    const l = puiserVivres(m, voulu);
    if (vautEnTout(l) < nourritureDe(f, m.sim.pas)) return { raison: 'Tu n’as pas de vivres à leur donner.' };
    for (const x of l) sortir(m, x.r, x.q);
    const recus = vautEnTout(l);
    remercier(m, f, 'don');
    const c = f.compte;
    const part = c.part && c.part.cause === 'faim' ? undefined : c.part;
    const { part: _part, demande: _demande, aime: _aime, fois: _fois, ...reste } = c;
    changer(m, { ...f, compte: { ...reste, ...(part && { part }), grenier: c.grenier + recus, faim: 0, triste: 0, cadeau: m.sim.pas, demande: { pas: m.sim.pas, ouverte: false }, bonheur: Math.min(100, c.bonheur + BONHEUR.cadeau), an: { ...c.an, recu: c.an.recu + recus } } });
    inscrire(m, { recu: recus });
    const jours = Math.floor(recus / nourritureDe(f, m.sim.pas) + 1e-6);
    return { avis: `Tu donnes aux ${f.nom} ${l.map((x) => enClair(x.r, x.q)).join(', ')} : ${jours} jour${jours > 1 ? 's' : ''} de vivres.` };
  });
/** « Offrir » ce qu'ils aiment : un cadeau à leur goût compte double, dans leur cœur et au village. */
export const offrirCadeau = (recu: EtatJeu, id: string, bijou?: IdBijou): ResultatTache =>
  commander(recu, (m) => {
    const f = chezLui(m, id);
    if (!f) return { raison: PARTIS };
    const raison = (cadeauFrais(m, f) ? CADEAU_FRAIS : null) ?? (bijou === undefined ? refusCadeau(m, f) : !estBijou(bijou) || bijouxLibres(m, bijou) < 1 ? aucunBijou(estBijou(bijou) ? bijou : 'bijoux') : null);
    if (raison) return { raison };
    const d = bijou === undefined ? cadeauDe(m, f) : { r: bijou, q: 1, dit: unBijou(bijou) };
    const { meuble, r, q } = { meuble: undefined, ...d };
    const fois = bijou === undefined ? DOUBLE : FOIS_BIJOU[bijou];
    const vaut = meuble ? valeurMeuble(meuble) : coutRessource(r) * q;
    if (meuble) m.sim.ranges = m.sim.ranges!.filter((x) => x !== meuble);
    else sortir(m, r, q);
    const v = villageDe(m.sim.familles);
    const recent = f.compte.cadeau !== undefined && m.sim.pas - f.compte.cadeau < BONHEUR.oubli * MINUTES_JOUR;
    let { estime } = v;
    if (!recent) for (let i = 0; i < fois; i++) estime = marquerEstime(estime, 'don');
    marquer(m, { quoi: 'offre', nom: f.nom, ...(estime !== v.estime && { estime: estime - v.estime }) }, { estime });
    const { fois: _fois, ...compte } = f.compte;
    changer(m, { ...f, compte: { ...compte, triste: 0, cadeau: m.sim.pas, aime: true, ...(fois !== DOUBLE && { fois }), bonheur: Math.min(100, f.compte.bonheur + BONHEUR.cadeau * fois), an: { ...f.compte.an, recu: f.compte.an.recu + vaut } } });
    // Ils s'en servent aussitôt : cela n'entre pas dans leur grenier.
    inscrire(m, { recu: vaut, besoins: vaut });
    return { avis: `Tu offres aux ${f.nom} ${d.dit} : ${fois > DOUBLE ? 'ils n’ont jamais rien reçu d’aussi beau' : fois === DOUBLE ? 'c’est tout à fait à leur goût' : 'c’est un petit cadeau, qui leur fait plaisir'}.` };
  });
function refusCadeau(m: Pick<Monde, 'sim'>, f: Famille & { compte: CompteFamille }): string | null {
  const { ressource: r, quantite: q } = OFFRIR[f.gouts.aime];
  if (cadeauFrais(m, f)) return CADEAU_FRAIS;
  return cadeauDe(m, f).la ? null : `Il te faut ${enClair(r, q)}.`;
}
const CADEAU_FRAIS = 'Ils ont encore ton dernier cadeau en tête : attends quelques jours.';
const cadeauFrais = (m: Pick<Monde, 'sim'>, f: Famille & { compte: CompteFamille }): boolean => !!f.compte.aime && f.compte.cadeau !== undefined && m.sim.pas - f.compte.cadeau < BONHEUR.oubli * MINUTES_JOUR;
/** Ce que l'on offrirait sans rien choisir : ce qu'ils aiment ; sinon une tapisserie ; sinon un bijou tout simple. Un bijou plus cher ne part que si l'on le demande. `la` : on l'a. */
function cadeauDe(m: Pick<Monde, 'sim'>, f: Famille): { la: boolean; dit: string; r: IdRessource; q: number; meuble?: NonNullable<ReturnType<typeof aOffrir>> } {
  const { ressource: r, quantite: q } = OFFRIR[f.gouts.aime];
  const gout = { r, q, dit: enClair(r, q) };
  if (enAvons(m, r) >= q - 1e-6) return { la: true, ...gout };
  const meuble = aOffrir(m);
  if (meuble) return { la: true, ...gout, dit: TAPISSERIE_DITE, meuble };
  const b = bijouSimple(m, true);
  return b ? { la: true, r: b, q: 1, dit: unBijou(b) } : { la: false, ...gout };
}
/** Ce que l'on peut offrir : jamais ce qui est mis de côté pour un ouvrage, que `sortir` ne prendrait pas. */
const enAvons = (m: Pick<Monde, 'sim'>, r: IdRessource): number => libreDe(m, r);
/** « Renvoyer » : ils ont douze jours pour partir. Le village n'aime pas cela, et on en parle au loin. On ne renvoie pas quelqu'un de sa propre terre. */
export const renvoyerFamille = (recu: EtatJeu, id: string): ResultatTache =>
  commander(recu, (m) => {
    const f = chezLui(m, id);
    if (!f) return { raison: m.sim.familles?.familles.some((x) => x.id === id && x.terre) ? 'Ils s’installent encore : attends que leur maison soit finie.' : PARTIS };
    if (chezElle(f)) return { raison: 'Ils sont chez eux : cette terre leur appartient.' };
    if (f.compte.part?.cause === 'renvoi') return { raison: 'Tu le leur as déjà dit.' };
    if (f.compte.part?.cause === 'loyer') return { raison: 'Ils s’en vont déjà, à la fin de la saison.' };
    const v = villageDe(m.sim.familles);
    const [estime, reputation] = [marquerEstime(v.estime, 'renvoi'), Math.max(0, v.reputation + REPUTATION_EVENEMENTS.renvoi)];
    // Ils avaient déjà dit qu'ils partaient : ce jour-là tient, s'il vient avant.
    const pas = Math.min(f.compte.part?.pas ?? Infinity, m.sim.pas + RENVOI.delai * MINUTES_JOUR);
    changer(m, { ...f, compte: { ...f.compte, part: { pas, cause: 'renvoi' } } });
    marquer(m, { quoi: 'renvoi', nom: f.nom, estime: estime - v.estime, reputation: reputation - v.reputation }, { estime, reputation });
    return { avis: `Les ${f.nom} ont ${Math.ceil((pas - m.sim.pas) / MINUTES_JOUR)} jours pour partir.` };
  });
/** Ton nouveau loyer ne leur va pas : ils s'en iront à la fin de la saison (décision du créateur), à l'ancien loyer d'ici là. Cela revient à les renvoyer, et le pays en parle autant. */
export function partirDuLoyer(m: Monde, f: Famille & { compte: CompteFamille }): void {
  const v = villageDe(m.sim.familles);
  const [estime, reputation] = [marquerEstime(v.estime, 'renvoi'), Math.max(0, v.reputation + REPUTATION_EVENEMENTS.renvoi)];
  marquer(m, { quoi: 'loyer', nom: f.nom, estime: estime - v.estime, reputation: reputation - v.reputation }, { estime, reputation });
  const reste = (JOURS_SAISON[m.climat.saison] - m.climat.jourDeSaison + 1) * MINUTES_JOUR - Math.round(m.heure * 60);
  // Ils avaient déjà dit qu'ils partaient : ce jour-là tient, s'il vient avant.
  changer(m, { ...f, compte: { ...f.compte, part: { pas: Math.min(f.compte.part?.pas ?? Infinity, m.sim.pas + reste), cause: 'loyer' } } });
}
/**
 * Le joueur a racheté leur terre : ils y restent, et la louent (décision du créateur). Leur maison, leurs meubles et leur jardin deviennent au joueur ;
 * ils vivent désormais « dans une maison à toi ». Rend une phrase si l'on ne peut pas.
 */
export function devenirLocataire(m: Monde, f: Famille & { compte: CompteFamille }, loyer: number): { raison: string } | { maisonId: string } {
  const t = f.terre!;
  let { maisonId } = t;
  if (f.maison) {
    maisonId = reprendreMurs(m, { id: '', numero: f.numero, de: f.nom, terre: { facon: 'vendue', ...(t.parcelle && { parcelle: t.parcelle }), depuis: t.depuis }, maison: f.maison, meubles: (f.meubles ?? []).filter((x) => !/\/coffre$/.test(x.id)), exterieurs: f.exterieurs ?? [], traces: f.traces ?? [], depuis: m.sim.pas, ...(f.chemins?.['entree']?.[0] && { entree: f.chemins['entree'][0] }) });
  }
  if (maisonId === undefined) return { raison: 'Ils n’ont pas encore de maison.' };
  const { maison: _maison, meubles: _meubles, exterieurs: _exterieurs, traces: _traces, chantier: _chantier, ...reste } = f;
  const locataire = { ...reste, terre: { facon: 'maison' as const, maisonId, loyer, depuis: t.depuis } };
  changer(m, locataire);
  // La marche lit l'état : elle y voit encore leurs murs sans porte tant qu'on ne le lui dit pas.
  m.etat = { ...m.etat, simulation: { ...m.etat.simulation!, familles: m.sim.familles! } };
  const chemins = cheminsDe(m, locataire);
  if (!(chemins['sol'] ?? chemins['feu'])) return { raison: 'On ne peut pas entrer chez eux : ouvre un passage jusqu’à leur porte.' };
  changer(m, { ...locataire, chemins });
  return { maisonId };
}
const chezElle = (f: Famille): boolean => f.terre?.facon === 'vendue' || !!f.terre?.vendue;
/** « Refuser » l'aide demandée : ils se débrouilleront, ou non. */
export const refuserAide = (recu: EtatJeu, id: string): ResultatTache =>
  commander(recu, (m) => {
    const f = chezLui(m, id);
    if (!f?.compte.demande?.ouverte) return { raison: 'Ils ne demandent rien.' };
    changer(m, { ...f, compte: { ...f.compte, demande: { ...f.compte.demande, ouverte: false } } });
    return { avis: `Les ${f.nom} se débrouilleront seuls.` };
  });
/** « Aider » : de la paille et du bois pour leur toit. */
export const reparerLeurToit = (recu: EtatJeu, id: string): ResultatTache =>
  commander(recu, (m) => {
    const f = chezLui(m, id);
    if (!f) return { raison: PARTIS };
    if (f.compte.toit < TOIT.fuit) return { raison: 'Leur toit est en bon état.' };
    const l = Object.entries(TOIT.reparer) as [IdRessource, number][];
    const manque = l.filter(([r, q]) => libreDe(m, r) < q);
    if (manque.length) return { raison: `Il te faut ${l.map(([r, q]) => enClair(r, q)).join(' et ')}.` };
    for (const [r, q] of l) sortir(m, r, q);
    remercier(m, f, 'toit');
    const c = f.compte;
    const { part, aime: _aime, fois: _fois, ...reste } = c;
    changer(m, { ...f, compte: { ...reste, ...(part && part.cause !== 'toit' && { part }), toit: 0, triste: 0, cadeau: m.sim.pas, bonheur: Math.min(100, c.bonheur + BONHEUR.cadeau) } });
    // Employé aussitôt sur leur toit : reçu, puis dépensé.
    const vaut = l.reduce((s, [r, q]) => s + coutRessource(r) * q, 0);
    inscrire(m, { recu: vaut, besoins: vaut });
    return { avis: `Tu donnes aux ${f.nom} de quoi refaire leur toit.` };
  });

// ───────────── Impôts ─────────────

const PAS_DE_FAMILLES = 'Les familles ne viennent pas encore ici.';
/** « Appliquer » : les nouveaux taux, dès maintenant. */
export const reglerImpots = (recu: EtatJeu, taux: Taux): ResultatTache =>
  commander(recu, (m) => {
    if (!m.sim.familles) return { raison: PAS_DE_FAMILLES };
    const permis = levables(m);
    if (!permis.length) return { raison: `Il faut être paysan libre pour lever un loyer.` };
    const avant = tauxVoulus(m.sim.familles);
    ecrireVillage(m, { taux: { ...avant, ...Object.fromEntries(permis.filter((i) => taux[i] !== undefined).map((i) => [i, tauxLu(taux[i])])) } });
    return { avis: 'C’est dit : tout le monde le sait au village.' };
  });
/** « Faire grâce » : plus d'impôts pendant douze jours, et l'estime monte. */
export const faireGrace = (recu: EtatJeu): ResultatTache =>
  commander(recu, (m) => {
    if (!m.sim.familles?.familles.some(vitIci)) return { raison: 'Aucune famille ne vit encore chez toi.' };
    if (!levables(m).length) return { raison: 'Tu ne lèves encore aucun impôt.' };
    if (enGrace(m.sim.familles, m.sim.pas)) return { raison: 'Tu leur fais déjà grâce.' };
    const v = villageDe(m.sim.familles);
    const estime = marquerEstime(v.estime, 'grace');
    marquer(m, { quoi: 'grace', estime: estime - v.estime }, { estime, grace: m.sim.pas + GRACE_JOURS * MINUTES_JOUR });
    return { avis: `Pas d’impôts pendant ${GRACE_JOURS} jours. Le village s’en souviendra.` };
  });
/** Ceux qui ont un sens aujourd'hui : le rang qu'il faut, et de quoi les lever. La taxe de marché attend le marché. */
function levables(m: Pick<Monde, 'sim' | 'etat'>): IdImpot[] {
  const rang = rangDe(m);
  return (['loyer', 'taille', 'banalites'] as const).filter((i) => rang >= IMPOTS[i].rang && (i !== 'banalites' || lieuxCommunsDe({ ...m.etat, simulation: m.sim as never }).some((x) => x.quoi === 'four' || x.quoi === 'moulin')));
}

export interface EffetImpots {
  /** Pièces par an, au prix de ce qu'elles portent. */
  parAn: number;
  /** Par impôt. */
  lignes: Readonly<Partial<Record<IdImpot, number>>>;
  /** Part prise en tout à une famille ordinaire, et le mot qui va avec. */
  poids: number;
  jugement: Jugement;
  /** Familles qui partiraient dans l'année ; la première, dans tant de jours. */
  partiraient: number;
  premiere: number | null;
  /** Points d'estime par jour. */
  estime: number;
  /** « À 60 %, … » : ce qu'il faut savoir avant de valider ; absent : rien à craindre. */
  alerte?: string;
}
/** Ce que feraient ces taux, si on les appliquait : à chaque mouvement du curseur, sans rien changer. */
export function essayerImpots(recu: EtatJeu, taux: Taux): EffetImpots {
  const m = lire(recu);
  const familles = m?.sim.familles?.familles.filter(vitIci) ?? [];
  const rien: EffetImpots = { parAn: 0, lignes: {}, poids: 0, jugement: 'libre', partiraient: 0, premiere: null, estime: 0 };
  if (!m?.sim.familles) return rien;
  const communs = lieuxCommunsDe(m.etat);
  const lignes: Partial<Record<IdImpot, number>> = {};
  let [parAn, somme, partiraient] = [0, 0, 0];
  let premiere: number | null = null;
  for (const f of familles) {
    const cuit = communsPres(communs, f).some((x) => x.quoi === 'four' && !enPanne(x.etat));
    const v = leverImpots({ revenu: produitDe(f), banalites: cuit ? (nourritureDe(f, m.sim.pas) * JOURS_ANNEE) / 3 : 0 }, tauxPour(f, taux, rangDe(m), Infinity, false));
    for (const l of v.lignes) lignes[l.impot] = (lignes[l.impot] ?? 0) + l.pris;
    parAn += v.pris;
    somme += v.poids;
    const n = joursAvantDeMenager(v.poids, patienceDe(f));
    const reste = n === null ? null : Math.max(1, Math.ceil((1 - f.compte.colere) * n));
    if (reste !== null && reste <= JOURS_ANNEE) { partiraient++; premiere = Math.min(premiere ?? Infinity, reste); }
  }
  const poids = familles.length ? somme / familles.length : leverImpots({ revenu: 100 }, tauxPour({}, taux, rangDe(m), 0, false)).poids;
  const pannes = communs.filter((x) => enPanne(x.etat)).length;
  const estime = estimeParJour({ poids, pannes, gratuits: prixDuCommun(rangDe(m), taux) === 0 ? communs.length - pannes : 0, meubles: estimeDeLaMaison(m) + estimeDesHabits(m) + estimeDesRuines(m.sim), vitres: estimeDesVitres(m) });
  const [n, t] = [familles.length, Math.round(poids)];
  const alerte = !partiraient ? (poids > 25 ? `À ${t} %, l’impôt est ${jugementDe(poids)} : ${n > 1 ? 'elles tiennent' : 'elle tient'}, mais ne met${n > 1 ? 'tent' : ''} plus rien de côté. À la première disette, ${n > 1 ? 'elles auront' : 'elle aura'} faim.` : undefined)
    : `À ${t} %, l’impôt ruine tes gens. ${n === 1 ? `La famille partirait dans ${premiere} jour${premiere! > 1 ? 's' : ''}, et tu perdrais sa part.` : `${partiraient === n ? `Les ${n} familles partiraient` : `${partiraient} famille${partiraient > 1 ? 's' : ''} sur ${n} partirai${partiraient > 1 ? 'en' : ''}t`}, la première dans ${premiere} jour${premiere! > 1 ? 's' : ''}, et tu perdrais leur part.`}`;
  return { parAn, lignes, poids, jugement: jugementDe(poids), partiraient, premiere, estime, ...(alerte && { alerte }) };
}

export interface VueImpots {
  /** Ceux que l'on peut régler aujourd'hui, avec leur taux. Vide : pas encore le rang. */
  impots: readonly { id: IdImpot; nom: string; porte: string; taux: number }[];
  taux: Taux;
  /** Jours de grâce qui restent. */
  grace: number;
  familles: number;
  estime: number;
  /** Pourquoi rien ne se règle encore. */
  phrase?: string;
  /** Ce qui a été porté chez toi depuis le début. */
  verse: number;
}
export const lireImpots = parEtat((recu: EtatJeu): VueImpots | null => {
  const m = recu.simulation?.familles ? lire(recu) : null;
  if (!m) return null;
  const s = m.sim.familles!;
  const taux = tauxVoulus(s);
  const plusieurs = s.familles.filter(vitIci).length > 1;
  const impots = levables(m).map((id) => ({ id, nom: IMPOTS[id].nom, porte: (plusieurs && IMPOTS[id].portes) || IMPOTS[id].porte, taux: tauxLu(taux[id]) }));
  return {
    impots, taux, grace: enGrace(s, m.sim.pas) ? Math.ceil((s.village!.grace! - m.sim.pas) / MINUTES_JOUR) : 0, familles: s.familles.filter(vitIci).length, estime: villageDe(s).estime, verse: villageDe(s).livre.verse,
    ...(!impots.length && { phrase: 'Tu pourras lever un loyer quand tu seras paysan libre, au niveau 6. D’ici là, tes voisins ne te doivent rien.' }),
  };
});

export interface LigneEstime { quoi: string; points: number; parSaison?: true; jours?: number; /** On peut y faire quelque chose : les lieux communs, les impôts. */ sur?: 'communs' | 'impots' }
export interface VueEstime {
  estime: number;
  reputation: number;
  /** Ce qu'on dit au loin. */
  phrase: string;
  monteEstime: readonly LigneEstime[];
  baisseEstime: readonly LigneEstime[];
  monteReputation: readonly LigneEstime[];
  baisseReputation: readonly LigneEstime[];
  /** Ce que cela change : familles, ouvriers, prix du marchand. */
  effets: readonly string[];
  /** Quelqu'un vit-il ici ? Sinon les jauges attendent. */
  vit: boolean;
}
const SAISON = 12;
const FAITS: Readonly<Record<FaitVillage['quoi'], (n?: string) => string>> = { grace: () => 'Tu as fait grâce', don: (n) => `Tu as nourri les ${n}`, toit: (n) => `Tu as refait le toit des ${n}`, depart: (n) => `Les ${n} sont partis`, offre: (n) => `Tu as fait un cadeau aux ${n}`, renvoi: (n) => `Tu as renvoyé les ${n}`, loyer: (n) => `Ton loyer fait partir les ${n}`, saisie: () => 'Une dette n’a pas été rendue' };
export const lireEstime = parEtat((recu: EtatJeu): VueEstime | null => {
  const m = recu.simulation?.familles ? lire(recu) : null;
  if (!m) return null;
  const s = m.sim.familles!;
  const v = villageDe(s);
  const siens = s.familles.filter(vitIci);
  const communs = lieuxCommunsDe(m.etat).filter((x) => siens.some((f) => communsPres([x], f).length));
  const poids = siens.length ? siens.reduce((n, f) => n + poidsRessenti(f, Math.min(poidsActuel(m, f, communs), f.compte.poids)), 0) / siens.length : 0;
  const pannes = Math.min(ESTIME_COMMUNS.lieux, communs.filter((x) => enPanne(x.etat)).length);
  const gratuits = prixDuCommun(rangDe(m), tauxVoulus(s)) === 0 ? Math.min(ESTIME_COMMUNS.lieux, communs.length - pannes) : 0;
  const [e, r]: [LigneEstime[], LigneEstime[]] = [[], []];
  if (siens.length) {
    const i = lireTable(ESTIME_IMPOTS, poids) * SAISON;
    if (Math.abs(i) >= 0.5) e.push({ quoi: poids === 0 ? 'Aucun impôt' : `Impôts ${jugementDe(poids)}s`, points: i, parSaison: true, ...(i < 0 && { sur: 'impots' as const }) });
    if (gratuits) e.push({ quoi: gratuits > 1 ? `${gratuits} lieux communs gratuits` : 'Un lieu commun gratuit', points: gratuits * ESTIME_COMMUNS.gratuit * SAISON, parSaison: true });
    if (pannes) e.push({ quoi: pannes > 1 ? `${pannes} lieux communs en panne` : 'Un lieu commun en panne', points: pannes * ESTIME_COMMUNS.panne * SAISON, parSaison: true, sur: 'communs' });
    const dons = v.journal.filter((x) => (x.quoi === 'don' || x.quoi === 'toit' || x.quoi === 'offre') && m.sim.pas - x.pas < JOURS_ANNEE * MINUTES_JOUR).length;
    const va = (avancerReputation(v.reputation, bonsTraitements({ estime: v.estime, poids, dons }), 1) - v.reputation) * SAISON;
    if (Math.abs(va) >= 0.05) r.push({ quoi: va > 0 ? (v.reputation < 50 ? 'Le temps fait oublier' : 'Tes gens sont bien traités') : 'On parle moins de toi', points: va, parSaison: true });
  }
  const t = m.sim.roles?.tenue;
  if (t?.perdu && t.dernier !== undefined && t.saison === Math.floor(m.sim.pas / (SAISON * MINUTES_JOUR))) e.push({ quoi: 'Ton habit n’était pas au niveau', points: -t.perdu, jours: Math.floor((m.sim.pas - t.dernier) / MINUTES_JOUR) });
  for (const x of [...v.journal].reverse()) {
    const jours = Math.floor((m.sim.pas - x.pas) / MINUTES_JOUR);
    if (jours > JOURS_ANNEE) continue;
    if (x.estime) e.push({ quoi: FAITS[x.quoi](x.nom), points: x.estime, jours });
    if (x.reputation) r.push({ quoi: FAITS[x.quoi](x.nom), points: x.reputation, jours });
  }
  const a = attraitsDe(v.estime, v.reputation);
  const pc = (n: number): number => Math.round(Math.abs(n - 1) * 100);
  const effets = [
    a.familles > 1.02 ? `Les familles viennent plus vite : ${pc(a.familles)} % de plus.` : a.familles < 0.98 ? `Les familles viennent moins : ${pc(a.familles)} % de moins.` : 'Les familles viennent comme partout ailleurs.',
    ...(a.habilete > 1.005 ? [`Les ouvriers qui se présentent sont plus habiles : ${pc(a.habilete)} % de mieux.`] : []), ...(a.vente > 1.005 ? [`Le marchand te fait de meilleurs prix : ${pc(a.vente)} %.`] : []), ...(a.marchand < 0.98 ? ['Le marchand saute certains passages.'] : []),
  ];
  const [haut, bas] = [(l: LigneEstime[]) => l.filter((x) => x.points > 0), (l: LigneEstime[]) => l.filter((x) => x.points < 0)];
  return { estime: v.estime, reputation: v.reputation, phrase: phraseDeReputation(v.reputation), monteEstime: haut(e), baisseEstime: bas(e), monteReputation: haut(r), baisseReputation: bas(r), effets, vit: siens.length > 0 };
});

// ───────────── La zone commune ─────────────

export interface TriZone { zone: { x: number; y: number; l: number; h: number }; surface: number; lieux: readonly LieuCommun[]; raison?: string }
/** Ce que vaudrait cette zone, sans rien changer : à chaque mouvement du doigt. */
export function trierZone(recu: EtatJeu, p: { x: number; y: number; l: number; h: number }): TriZone {
  const v = villageDe(recu.simulation?.familles);
  const cases: Vec[] = [];
  if (p.l * p.h <= 1600) for (let y = p.y; y < p.y + p.h; y++) for (let x = p.x; x < p.x + p.l; x++) cases.push({ x, y });
  const r = cases.length ? tracerZone('zone', cases) : { raison: 'Cette zone est trop grande : 400 cases au plus.' };
  const avec: EtatJeu = { ...recu, simulation: { ...recu.simulation!, familles: { ...recu.simulation!.familles!, village: { ...v, zones: [{ id: 'zone', ...p }] } } } };
  const lieux = lieuxCommunsDe(avec).filter((x) => x.x >= p.x && x.x < p.x + p.l && x.y >= p.y && x.y < p.y + p.h);
  const raison = 'raison' in r ? r.raison : cases.some((c) => !estAMoi(recu, c.x, c.y)) ? 'Une partie de cette terre n’est pas à toi.' : (v.zones ?? []).some((z) => p.x < z.x + z.l && p.x + p.l > z.x && p.y < z.y + z.h && p.y + p.h > z.y) ? 'Une zone commune est déjà ici.'
    : (recu.simulation?.familles?.familles ?? []).some((f) => { const q = f.terre?.parcelle; return q && p.x < q.x + q.l && p.x + p.l > q.x && p.y < q.y + q.h && p.y + p.h > q.y; }) ? 'C’est la terre d’une famille.' : undefined;
  return { zone: p, surface: p.l * p.h, lieux, ...(raison && { raison }) };
}
/** Le plus grand numéro porté par ces zones : « zone-3 » → 3. */
const rangsDe = (zones: readonly ZonePosee[]): number => zones.reduce((k, z) => Math.max(k, Number(z.id.slice(5)) || 0), 0);
export const creerZoneCommune = (recu: EtatJeu, p: { x: number; y: number; l: number; h: number }): ResultatTache =>
  commander(recu, (m) => {
    if (!m.sim.familles) return { raison: PAS_DE_FAMILLES };
    const t = trierZone({ ...m.etat, simulation: m.sim as never }, p);
    if (t.raison) return { raison: t.raison };
    const zones = villageDe(m.sim.familles).zones ?? [];
    const n = Math.max(villageDe(m.sim.familles).derniereZone ?? 0, rangsDe(zones)) + 1;
    ecrireVillage(m, { zones: [...zones, { id: `zone-${n}`, x: p.x, y: p.y, l: p.l, h: p.h }] });
    return { avis: t.lieux.length ? `${majuscule(nommer(t.lieux))} ${t.lieux.length > 1 ? 'servent' : 'sert'} maintenant à tout le village.` : 'La zone est tracée. Bâtis-y un puits, un four ou un fumoir : ils serviront à tous.' };
  });
export const retirerZoneCommune = (recu: EtatJeu, id: string): ResultatTache =>
  commander(recu, (m) => {
    const v = villageDe(m.sim.familles);
    if (!v.zones?.some((z) => z.id === id)) return { raison: 'Cette zone n’existe plus.' };
    const { zones, ...reste } = v;
    const l = zones.filter((z) => z.id !== id);
    // Un identifiant ne sert qu'une fois : sans cela, la zone suivante prendrait le nom et le numéro de celle-ci.
    ecrire(m, { village: { ...reste, ...(l.length && { zones: l }), derniereZone: Math.max(reste.derniereZone ?? 0, rangsDe(zones)) } });
    return { avis: 'Ce qui s’y trouve n’est plus qu’à toi.' };
  });
/** Le joueur remet lui-même un lieu commun en état. */
export const reparerCommun = (recu: EtatJeu, id: string): ResultatTache =>
  commander(recu, (m) => {
    const x = lieuxCommunsDe({ ...m.etat, simulation: m.sim as never }).find((c) => c.id === id);
    if (!x) return { raison: 'Ce lieu ne sert plus à tous.' };
    if (x.etat > 0.95) return { raison: 'Il est en bon état.' };
    const l = Object.entries(REMISE_COMMUN) as [IdRessource, number][];
    if (l.some(([r, q]) => libreDe(m, r) < q)) return { raison: `Il te faut ${l.map(([r, q]) => enClair(r, q)).join(' et ')}.` };
    for (const [r, q] of l) { sortirPour(m, r, q); }
    ecrireVillage(m, { communs: { ...villageDe(m.sim.familles).communs, [id]: 1 } });
    return { avis: `${majuscule(NOMS_COMMUNS[x.quoi])} est remis en état.` };
  });
/** Employé sur place, et non donné. */
function sortirPour(m: Monde, r: IdRessource, q: number): void {
  noter(m, 'utilise', r, prendreLibre(m, r, q));
}
const majuscule = (t: string): string => t.charAt(0).toUpperCase() + t.slice(1);
export const NOMS_COMMUNS: Readonly<Record<LieuCommun['quoi'], string>> = { four: 'le four', moulin: 'le moulin', puits: 'le puits', fumoir: 'le fumoir' };
const nommer = (l: readonly LieuCommun[]): string => { const n = l.map((x) => NOMS_COMMUNS[x.quoi]); return n.length > 1 ? `${n.slice(0, -1).join(', ')} et ${n.at(-1)}` : n[0]!; };
export interface VueCommun { id: string; quoi: LieuCommun['quoi']; nom: string; ou: Vec; etat: number; panne: boolean; usagers: number; /** « Au tour des Caron de l'entretenir. » */ phrase: string }
export interface VueCommuns { zones: readonly ZonePosee[]; lieux: readonly VueCommun[]; phrase: string }
export const lireCommuns = parEtat((recu: EtatJeu): VueCommuns | null => {
  const m = recu.simulation?.familles ? lire(recu) : null;
  if (!m) return null;
  const s = m.sim.familles!;
  const siens = s.familles.filter(vitIci);
  const jour = Math.floor(m.jour);
  const lieux = lieuxCommunsDe(m.etat).map((x): VueCommun => {
    const usagers = siens.filter((f) => communsPres([x], f).length);
    const g = gardienDe(x, siens, jour);
    const phrase = !usagers.length ? 'Aucune famille n’habite assez près pour s’en servir.' : g ? `Au tour des ${g.nom} de l’entretenir.` : 'Celle dont c’est le tour n’en a pas le cœur : il s’abîme.';
    return { id: x.id, quoi: x.quoi, nom: majuscule(NOMS_COMMUNS[x.quoi]), ou: { x: x.x, y: x.y }, etat: x.etat, panne: enPanne(x.etat), usagers: usagers.length, phrase };
  });
  const zones = s.village?.zones ?? [];
  return { zones, lieux, phrase: zones.length || lieux.length ? '' : `${m.sim.terres ? 'Peins ta' : 'Trace une'} zone commune : Construire, Zones, Zone commune. Le puits, le four et le fumoir qui s’y trouvent serviront à toutes les familles.` };
});

// ───────────── Ce que la fiche en montre ─────────────

export interface VueCompte {
  /** Repas pris au commun, et ce que vaut tout ce qu'ils y ont pris. */
  commun?: { repas: number; /** Les mêmes repas, en jours pour toute la famille. */ jours: number; valeur: number };
  bonheur: number;
  /** « Contents », « Ça va », « Malheureux ». */
  humeur: string;
  /** La cause qui pèse le plus. */
  cause: string;
  causes: readonly CauseBonheur[];
  /** Jours de vivres devant eux. */
  vivres: number;
  /** « 7 pains » : ce qu'ils ont porté la dernière fois. */
  dernier?: string;
  /** « 7 pains tous les six jours » n'est vrai que si l'on prend quelque chose : ce qu'ils portent par an, en pièces. */
  parAn: number;
  /** Ce qu'ils doivent encore de la terre achetée. */
  du?: number;
  toitFuit: boolean;
  /** Ils demandent des vivres ; et ce que le joueur donnerait. */
  demande: boolean;
  don: { jours: number; quoi: string; possible: boolean };
  /** Son argent, ses clients, sa maison. */
  argent: VueArgent;
  /** Ce qu'ils aimeraient recevoir ; `refus` : pourquoi on ne peut pas l'offrir maintenant. */
  cadeau: { quoi: string; refus?: string };
  /** On peut les renvoyer : la terre est au joueur, et ce n'est pas déjà dit. */
  renvoyable: boolean;
  /** Ils partiront dans tant de jours, et pourquoi. */
  part?: { jours: number; phrase: string };
  /** L'année en cours et celle d'avant. */
  an: CompteFamille['an'];
  avant?: CompteFamille['an'];
  cote: number;
}
const CAUSES: Readonly<Record<CauseDepart, string>> = { impots: 'l’impôt est trop lourd', faim: 'ils ne mangent pas à leur faim', toit: 'leur maison prend l’eau', malheur: 'ils ne sont pas heureux ici', renvoi: 'tu les as renvoyés', dette: 'ils ne peuvent plus rendre leur dette', rachat: 'tu as racheté leur terre', loyer: 'ton loyer était trop haut pour eux' };
export function lireCompte(m: Monde, f: Famille): VueCompte | null {
  if (!vitIci(f)) return null;
  const communs = lieuxCommunsDe(m.etat);
  const a = alentours(m, f, communs);
  const causes = causesBonheur(f, a, m.etat);
  const c = f.compte;
  // Contents : ce qui leur plaît le plus. Sinon, ce qui pèse le plus ; s'il ne reste rien qui pèse, ils se remettent.
  const triees = [...causes].sort((x, y) => x.points - y.points);
  const dit = c.bonheur >= BONHEUR.content ? triees.at(-1) : triees[0] && triees[0].points < 0 ? triees[0] : { quoi: 'Ils se remettent peu à peu' };
  const p = f.compte.part;
  const refus = refusCadeau(m, f);
  const l = puiserVivres(m, nourritureDe(f, m.sim.pas) * AIDE.jours);
  const jours = Math.floor(vautEnTout(l) / nourritureDe(f, m.sim.pas) + 1e-6);
  const reste = p ? Math.max(1, Math.ceil((p.pas - m.sim.pas) / MINUTES_JOUR)) : 0;
  return {
    bonheur: c.bonheur, humeur: c.bonheur >= BONHEUR.content ? 'Contents' : c.bonheur >= BONHEUR.triste ? 'Ça va' : 'Malheureux', cause: dit?.quoi ?? '', causes, vivres: Math.floor(joursDeVivres(f, m.sim.pas)), parAn: Math.round((produitDe(f) * poidsActuel(m, f, communs)) / 100),
    ...(c.dernier && { dernier: direDernier(c.dernier) }), ...(f.terre?.du && { du: Math.ceil(f.terre.du) }), toitFuit: c.toit >= TOIT.fuit, demande: !!c.demande?.ouverte, don: { jours: Math.min(AIDE.jours, jours), quoi: l.map((x) => enClair(x.r, x.q)).join(', '), possible: jours >= 1 },
    ...(m.sim.terres && { commun: { repas: c.commun?.repas ?? 0, jours: (c.commun?.repas ?? 0) / (3 * Math.max(1, f.membres.length)), valeur: Math.round(c.commun?.valeur ?? 0) } }),
    argent: lireArgent(m, f), cadeau: { quoi: cadeauDe(m, f).dit, ...(refus && { refus }) }, renvoyable: !chezElle(f) && p?.cause !== 'renvoi' && p?.cause !== 'loyer',
    ...(p && { part: { jours: reste, phrase: `Les ${f.nom} partiront dans ${reste} jour${reste > 1 ? 's' : ''} : ${CAUSES[p.cause]}.` } }), an: c.an, ...(c.avant && { avant: c.avant }), cote: Math.round(c.cote),
  };
}
export interface VueLaissee { id: string; de: string; prix: number; /** Jours pour la racheter ; 0 : une autre famille peut la prendre. */ jours: number; etat: number; phrase: string; ou: Vec; parcelle?: { x: number; y: number; l: number; h: number }; maisonId?: string; possible: boolean }
export const lireLaissees = parEtat((recu: EtatJeu): readonly VueLaissee[] => {
  const m = recu.simulation?.familles?.laissees?.length ? lire(recu) : null;
  if (!m) return [];
  return m.sim.familles!.laissees!.map((l) => {
    const jours = joursPourRacheter(l, m.sim.pas);
    const prix = prixLaissee(m.etat, l);
    return {
      id: l.id, de: l.de, prix, jours, etat: etatLaissee(l, m.sim.pas), ou: { x: l.maison.x, y: l.maison.y }, possible: m.sim.pieces >= prix, ...(l.terre.parcelle && { parcelle: l.terre.parcelle }), ...(l.terre.maisonId && { maisonId: l.terre.maisonId }),
      phrase: jours > 0 ? `Elle t’est proposée encore ${jours} jour${jours > 1 ? 's' : ''}. Ensuite, une autre famille pourra la prendre.` : 'Une famille de passage peut la prendre. Tu peux encore la racheter avant elle.',
    };
  });
});
export const laisseeEn = (etat: EtatJeu, x: number, y: number): string | null => etat.simulation?.familles?.laissees?.find((l) => { const p = l.terre.parcelle; return p && x >= p.x && x < p.x + p.l && y >= p.y && y < p.y + p.h; })?.id ?? null;

/** Ce que les alertes en disent, à la suite de celles des familles. */
export function alertesVillage(m: Monde): Alerte[] {
  const s = m.sim.familles;
  if (!s) return [];
  const res: Alerte[] = [];
  const { pas } = m.sim;
  const siens = s.familles.filter(vitIci);
  const ouDe = (f: Famille): Vec => f.chemins?.['entree']?.[0] ?? f.sortie;
  for (const f of siens) {
    const c = f.compte;
    const plus = { ou: ouDe(f), familleId: f.id };
    if (c.part) { const j = Math.max(1, Math.ceil((c.part.pas - pas) / MINUTES_JOUR)); res.push({ id: `famille_part:${f.id}`, niveau: j <= 3 ? 'grave' : 'attention', phrase: `Les ${f.nom} partiront dans ${j} jour${j > 1 ? 's' : ''} : ${CAUSES[c.part.cause]}.`, court: { titre: `Les ${f.nom}`, etat: j > 1 ? `Partent dans ${j} jours` : 'Partent demain' }, ...plus }); }
    else if (c.demande?.ouverte) res.push({ id: `famille_aide:${f.id}`, niveau: 'attention', phrase: `Les ${f.nom} n’ont presque plus rien : « Il nous manque ${AIDE.jours} jours de pain. »`, ...plus });
    else if (c.toit >= TOIT.fuit) res.push({ id: `famille_toit:${f.id}`, niveau: 'info', phrase: `Le toit des ${f.nom} fuit : ils n’ont plus de quoi l’entretenir.`, ...plus });
    if (c.libre !== undefined && c.libre > pas && c.libre <= pas + PREVENIR_LOYER * MINUTES_JOUR && c.libre - pas > (PREVENIR_LOYER - 1) * MINUTES_JOUR) res.push({ id: `famille_loyer:${f.id}`, niveau: 'info', phrase: `Tu es paysan libre : les ${f.nom} te porteront un loyer dans ${PREVENIR_LOYER} jours.`, ...plus });
    if (c.dernier && c.dernier.pas - c.depuis < 12 * MINUTES_JOUR && pas - c.dernier.pas < 180) res.push({ id: `famille_loyer:${f.id}`, niveau: 'info', phrase: `Les ${f.nom} t’ont apporté leur ${f.terre?.facon === 'vendue' || f.terre?.vendue ? 'dû' : 'loyer'} : ${direDernier(c.dernier)}.`, ...plus });
  }
  for (const p of s.village?.partis ?? []) if (pas - p.pas < 1.5 * MINUTES_JOUR) { const l = s.laissees?.find((x) => x.de === p.nom && x.depuis === p.pas); res.push({ id: `famille_partie:${p.nom}`, niveau: 'attention', phrase: `Les ${p.nom} sont partis : ${CAUSES[p.cause]}.${p.maison === 'a_terre' ? ' De colère, ils ont mis leur maison à terre.' : p.maison && p.cause === 'impots' ? ' Ils n’avaient plus de quoi entretenir la maison.' : p.maison ? ' De colère, ils ont abîmé la maison.' : ''}${l ? ' Tu as un an pour racheter leur maison.' : ''}`, ...(l && { ou: l.entree ?? { x: l.maison.x, y: l.maison.y }, familleId: l.id }) }); }
  if (siens.length) {
    const jour = Math.floor(m.jour);
    const debut = (((jour - RECOLTES.debut) % JOURS_ANNEE) + JOURS_ANNEE) % JOURS_ANNEE;
    const a = anneeDe(m.etat.carte!.graine, jour);
    if (debut < RECOLTES.annonce && a !== 'ordinaire') res.push({ id: 'famille_annee', niveau: a === 'disette' ? 'attention' : 'info', phrase: a === 'disette' ? 'Mauvaise année chez les familles : leurs récoltes seront maigres jusqu’à l’été prochain. Baisse l’impôt, ou garde de quoi les aider.' : 'Belle année chez les familles : leurs granges seront pleines.' });
    for (const x of lieuxCommunsDe(m.etat)) if (enPanne(x.etat) && siens.some((f) => communsPres([x], f).length)) res.push({ id: `famille_panne:${x.id}`, niveau: 'info', phrase: `${majuscule(NOMS_COMMUNS[x.quoi])} commun est en panne : remets-le en état.`, ou: { x: x.x, y: x.y } });
  }
  // Plus personne : une commande livrée, ou qui attend de la place, se dit encore.
  if (siens.length || s.village?.commandes?.length || s.village?.livres?.length) res.push(...alertesMarche(m));
  return res;
}
