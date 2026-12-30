import { quantiteEnClair } from '../../economie';
import type { IdMetier } from '../../donnees/metiers';
import type { IdRessource } from '../../donnees/ressources';
import { EQUIPEMENTS } from '../../simulation/donnees/attelage';
import { ACCUEIL } from '../../simulation/donnees/embauche';
import type { EtatJeu } from '../contrat';
import type { Fiche, LigneFiche } from './fiches';
import { ID_JOUEUR, type IdOutil, type IdQualite, type VueOutil, annulerCommandeOutil, attrait, carriereDe, changerMetier, commanderOutil, fabriquerEquipement, gens, lecons, lireMetiers, metierPour, outils, prendreLecon, tailleOutil, taillerOutilDeBois, trousse } from './lectures';
import { type Offre, auFeminin } from './vivres';

/** Les vrais outils, la trousse de chacun et les leçons, dans les petits menus. Rien n'est changé ici. */

const cout = (c: { materiaux?: Partial<Record<IdRessource, number>> } | object): string => Object.entries('materiaux' in c ? (c.materiaux ?? {}) : c).filter(([, q]) => typeof q === 'number' && q > 0).map(([r, q]) => quantiteEnClair(r as IdRessource, q as number)).join(', ');
/** Usé aux trois quarts, on le voit ; « 40 % ». */
const etatEnClair = (o: VueOutil): string => `${Math.round(o.etat * 100)} %`;

/** Les cinq outils de quelqu'un : celui qu'il prendrait, ou celui qui manque. */
export function ficheTrousse(etat: EtatJeu, id: string): Fiche | null {
  const t = trousse(etat, id);
  if (!t.length) return null;
  const moi = id === ID_JOUEUR;
  const charrette = moi ? ligneCharrette(etat) : [];
  return {
    titre: moi ? 'Ma trousse' : `La trousse de ${gens(etat).find((g) => g.id === id)?.nom ?? ''}`,
    infos: t.map((x) => ({ texte: x.nom, etat: x.prend ? x.prend.phrase : (x.raison ?? 'Il manque'), ...(!x.prend && { ton: 'manque' as const }) })),
    lignes: [...t.map((x): LigneFiche => ({
      id: `outil-${x.outil}`, nom: x.nom, bouton: 'Voir', detail: x.prend?.phrase ?? x.raison ?? 'Il manque.', sorte: 'proposee', vers: { outil: x.outil }, dessin: { genre: 'outil', outil: x.outil, qualite: x.prend?.qualite ?? 'bois', usure: x.prend ? 1 - x.prend.etat : 0 },
      ...(x.prend ? { avancement: x.prend.etat, court: etatEnClair(x.prend) } : { pale: true as const, court: 'Manque' }), ...(x.enMain && { petit: 'en main' }),
    })), ...charrette],
  };
}
export const sansForgeron = (etat: EtatJeu): boolean => !etat.simulation?.personnes.some((p) => p.statut !== 'libre' && p.metiers.forgeron !== undefined);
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
  return { ...commun, bouton: 'Commander', sorte: 'proposee', detail, ...(possible ? { sous: detail } : { pale: true as const, court: seul ? 'Forgeron à venir' : 'Il manque', ...(!seul && { sous: detail.replace(/\.$/, '') }) }), ordre, dit: (e) => (seul ? direForgeron(e) : possible ? 'C’est commandé à la forge.' : `C’est commandé. ${detail}`) };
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
export const lignesLecon = (etat: EtatJeu, id: string): LigneFiche[] => {
  const l = toutesLecons(etat, id);
  // Avec les métiers nouveaux, un couvreur enseigne aussi la charpente : ses leçons tiennent derrière une seule ligne.
  return l.length > 1 && lireMetiers(etat) ? [{ id: 'lecons', nom: 'Ses leçons', bouton: 'Voir', detail: 'Ce que tu peux apprendre à ses côtés.', sorte: 'proposee', vers: { lecons: id }, sous: `${l.length} métiers à apprendre` }] : l;
};
export function ficheLecons(etat: EtatJeu, id: string): Fiche | null {
  const lignes = toutesLecons(etat, id);
  return lignes.length ? { titre: 'Ses leçons', details: null, sansPause: true, infos: [{ texte: `Tu as ${etat.simulation?.pieces === undefined ? 0 : Math.floor(etat.simulation.pieces)} pièces` }], lignes } : null;
}
const toutesLecons = (etat: EtatJeu, id: string): LigneFiche[] => lecons(etat).filter((l) => l.personneId === id).map((l) => ({
  id: `lecon-${l.metier}`, nom: l.titre, bouton: 'Apprendre', detail: l.raison ?? `${l.ouvre} ${l.heures} h côte à côte.`, sorte: l.faisable ? 'proposee' : 'refusee', court: l.avancement !== undefined ? 'Reprendre' : `${l.pieces} pièces`,
  sous: `${l.avancement !== undefined ? 'À reprendre' : `${l.pieces} pièces`}, ${l.heures} h`, ...(l.avancement !== undefined && { avancement: l.avancement }), ordre: (e) => prendreLecon(e, id, l.metier),
}));

// ───────────────────────────── Les métiers ─────────────────────────────

type Femme = boolean;
const majuscule = (t: string): string => t.charAt(0).toUpperCase() + t.slice(1);
const heures = (n: number): string => `${Math.floor(n + 1e-6)} h`;
/** « débutant », « débutante » ; un maître reste un maître. */
export const accorder = (mot: string, f: Femme): string => (f && mot !== 'maître' ? mot.replace(/é$/, 'ée').replace(/ant$/, 'ante') : mot);
/** Ce que ce métier change, en une phrase et son chiffre ; vide : un métier d'avant. */
const apport = (etat: EtatJeu, id: IdMetier, f: Femme): { dit: string; chiffre: string } | null => {
  const x = lireMetiers(etat)?.metiers.find((q) => q.id === id);
  return x?.dit && x.chiffre ? { dit: `${x.dit.replace(/^(?:Il|Elle) /, f ? 'Elle ' : 'Il ').replace(/\.$/, '')} : ${x.chiffre}.`, chiffre: x.chiffre } : null;
};
/** Fabriquer une charrette : le travail du charron. Refusé, il dit pourquoi. */
export function ligneCharrette(etat: EtatJeu): LigneFiche[] {
  const a = etat.simulation?.metiersNouveaux ? etat.simulation.attelage : undefined;
  if (!a) return [];
  const l = { id: 'charrette', nom: 'Fabriquer une charrette', bouton: 'Fabriquer' };
  if (a.ouvrage?.quoi === 'charrette') return [{ ...l, nom: 'La charrette', bouton: '', sorte: 'etat', detail: 'Elle se fabrique.', avancement: a.ouvrage.fait / EQUIPEMENTS.charrette.heures, court: `${Math.floor((a.ouvrage.fait / EQUIPEMENTS.charrette.heures) * 100)} %` }];
  const r = fabriquerEquipement(etat, 'charrette');
  return [r.ok ? { ...l, sorte: 'proposee', petit: cout(EQUIPEMENTS.charrette), detail: `${cout(EQUIPEMENTS.charrette)}, et plusieurs jours de travail.`, dit: () => 'La charrette est commandée.', ordre: (e) => fabriquerEquipement(e, 'charrette') }
    : { ...l, sorte: 'refusee', detail: r.raison, court: /charron/.test(r.raison) ? 'Sans charron' : /planches/.test(r.raison) ? 'Il manque' : 'Déjà en cours' }];
}
/** Dans la fiche de quelqu'un : son métier, et tout le reste derrière. */
export function ligneMetier(etat: EtatJeu, id: string): LigneFiche[] {
  const c = carriereDe(etat, id);
  if (!c) return [];
  const s = c.specialite;
  return [{ id: 'carriere', nom: id === ID_JOUEUR ? 'Mon métier' : 'Son métier', bouton: 'Voir', detail: 'Sa spécialité, ce qu’on y sait, et comment en changer.', sorte: 'proposee', vers: { carriere: id }, petit: s ? (s.metier === c.metier ? `${c.nom}, spécialiste` : `${c.nom}, spécialiste : ${s.nom}`) : c.nom }];
}
/** Son métier : ce qu'il change, sa spécialité, ce qu'il sait, en changer, et ses leçons. */
export function ficheCarriere(etat: EtatJeu, id: string): Fiche | null {
  const c = carriereDe(etat, id);
  const p = etat.simulation?.personnes.find((x) => x.id === id);
  if (!c || !p) return null;
  const [moi, f] = [id === ID_JOUEUR, auFeminin(etat, id)];
  const change = apport(etat, c.metier, f);
  const plus = Math.max(0, ...Object.values(p.heures ?? {}));
  return {
    titre: moi ? 'Mon métier' : p.nom, details: null, sansPause: true, infos: [{ texte: majuscule(c.nom) }],
    lignes: [
      ...(change ? [{ id: 'apport', nom: 'Ce que cela change', bouton: '', petit: change.chiffre, detail: change.dit, sorte: 'etat' as const }] : []),
      c.specialite ? { id: 'specialite', nom: `Spécialiste : ${c.specialite.nom}`, bouton: '', sorte: 'etat', court: heures(c.specialite.heures), detail: `${f ? 'Elle' : 'Il'} a fait ce métier plus que tout autre : ${Math.floor(c.specialite.heures)} heures.` }
        : { id: 'specialite', nom: 'Pas encore de spécialité', bouton: '', sorte: 'etat', avancement: Math.min(1, plus / 40), court: `${Math.floor(plus)} sur 40 h`, detail: 'On devient spécialiste en faisant quarante heures du même métier.' },
      ...(c.tenue !== c.metier ? [{ id: 'tenue', nom: `Tablier : ${metierPour(c.tenue, p)}`, bouton: '', sorte: 'etat' as const, detail: 'C’est le tablier de son dernier ouvrage.' }] : []),
      ...c.savoirs.slice(0, 6).map((x): LigneFiche => ({ id: `savoir-${x.metier}`, nom: majuscule(x.nom), bouton: '', sorte: 'etat', petit: accorder(x.maitrise, f), avancement: Math.min(1, x.habilete), detail: apport(etat, x.metier, f)?.dit ?? `${majuscule(x.nom)}, ${accorder(x.maitrise, f)}.`, ...(x.heures >= 1 && { court: heures(x.heures) }) })),
      ...(p.statut === 'solde' ? [{ id: 'metier', nom: 'Changer de métier', bouton: 'Choisir', petit: f ? 'elle repart débutante' : 'il repart débutant', detail: `${f ? 'Elle repart débutante' : 'Il repart débutant'} dans le nouveau, et garde ce qu’${f ? 'elle' : 'il'} sait déjà.`, sorte: 'proposee' as const, vers: { metier: id } }] : []),
      ...(moi ? [] : lignesLecon(etat, id)),
      ...(p.metiers.charron !== undefined && p.statut !== 'libre' ? ligneCharrette(etat) : []),
    ],
  };
}
type Metier = NonNullable<ReturnType<typeof lireMetiers>>['metiers'][number];
/** Les métiers, les plus utiles d'abord. `id` : celui de ses gens qui en change ; null : on lit seulement. Sans ouvrage encore : grisé, et muet. */
export function ficheMetiers(etat: EtatJeu, id: string | null, tous = false): Fiche | null {
  const v = lireMetiers(etat);
  const p = id === null ? undefined : etat.simulation?.personnes.find((x) => x.id === id);
  if (!v || (id !== null && !p)) return null;
  const f = id !== null && auFeminin(etat, id);
  const ligne = (x: Metier): LigneFiche => {
    const nom = p ? metierPour(x.id, p) : x.nom;
    const l = { id: `metier-${x.id}`, nom: majuscule(nom), bouton: 'Choisir' };
    if (x.grise) return { ...l, sorte: 'refusee', muet: true, pale: true, petit: x.raison ?? '', court: '', detail: majuscule(x.raison ?? '') + '.' };
    const dit = apport(etat, x.id, f)?.dit ?? `${majuscule(nom)}, ${x.salaire} pièces par jour.`;
    if (!p) return { ...l, bouton: '', sorte: 'etat', detail: dit, petit: x.chiffre || `${x.salaire} pièces par jour`, court: x.gens[0]?.nom ?? '' };
    const su = p.metiers[x.id];
    const paie = `${x.salaire} pièces par jour`;
    const petit = p.vocation === x.id ? 'son métier' : su === undefined ? (x.chiffre ?? '') : 'déjà su';
    return { ...l, sorte: p.vocation === x.id ? 'etat' : 'proposee', ...(p.vocation === x.id && { choisie: true as const }), ...(petit ? { petit } : { sous: paie }), detail: dit, dit: () => `${p.nom} : ${nom}${su === undefined ? `, ${accorder('débutant', f)}` : ''}.`, ordre: (e) => changerMetier(e, p.id, x.id) };
  };
  const connu = (x: Metier): boolean => !!p && p.metiers[x.id] !== undefined;
  const [prets, attendent] = [v.metiers.filter((x) => !x.grise), v.metiers.filter((x) => x.grise)];
  const premiers = prets.filter((x) => x.utile || connu(x));
  // Utile, puis nouveau, puis ceux d'avant.
  const rang = (x: Metier): number => (premiers.includes(x) ? 0 : x.chiffre ? 1 : 2);
  return {
    titre: p ? 'Quel métier ?' : tous ? 'Tous les métiers' : 'Métiers utiles', details: null, sansPause: true, infos: [{ texte: p ? (f ? 'Elle repart débutante' : 'Il repart débutant') : tous ? 'En gris : plus tard' : premiers.length ? 'Pour ton domaine' : 'Rien ne manque' }],
    lignes: [
      ...(tous ? [...prets].sort((a, b) => rang(a) - rang(b)) : premiers).map(ligne),
      ...(tous ? attendent.map(ligne) : [{ id: 'metiers-tous', nom: 'Tous les métiers', bouton: 'Voir', detail: 'Ceux d’aujourd’hui, et ceux qui viendront.', sorte: 'proposee' as const, vers: { metier: id, tous: true as const } }]),
    ],
  };
}
/** Au babillard : ce que dit l'intendant, et quels métiers serviraient. */
export function lignesMetiersPanneau(etat: EtatJeu): LigneFiche[] {
  const v = lireMetiers(etat);
  if (!v) return [];
  const n = v.metiers.filter((x) => x.utile).length;
  return [
    ...(v.intendant ? [{ id: 'intendant', nom: 'Ce qui manque', bouton: '', sorte: 'etat' as const, petit: `selon ${v.intendant.nom}`, detail: v.intendant.phrase }] : []),
    { id: 'metiers', nom: 'Métiers utiles', bouton: 'Voir', detail: 'Qui pourrait t’aider, et ce que chacun change.', sorte: 'proposee', vers: { metier: null }, ...(n && { sous: `${n} te servirai${n > 1 ? 'en' : ''}t` }) },
  ];
}
/** Un outil manque ou vient de casser : le bouton est sur l'annonce. */
export function offreOutil(a: { id: string; phrase: string; action?: { outil: IdOutil; nom: string } } | undefined, etat: EtatJeu): Offre[] {
  if (!a?.action) return [];
  const { outil, nom } = a.action;
  const t = tailleOutil(etat, outil);
  return t?.avancement !== undefined ? [] : [{ cle: a.id, texte: a.phrase, bouton: nom, dit: 'Il s’y met tout de suite.', ...(!t?.faisable && { impossible: true as const }), ordre: (e) => taillerOutilDeBois(e, outil) }];
}
