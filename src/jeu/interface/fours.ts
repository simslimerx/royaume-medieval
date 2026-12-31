import { RECETTES_FOUR } from './lectures';
import { heuresPour, quiSait } from './temps';
import { type IdRessource, RESSOURCES } from '../../donnees/ressources';
import { MEUBLES } from '../../donnees/meubles';
import { ficheExterieur } from '../../donnees/exterieur';
import { METIERS } from '../../donnees/metiers';
import { nombre, quantiteEnClair } from '../../economie';
import type { EtatJeu } from '../contrat';
import { type Fiche, type InfoFiche, type LigneFiche, PAUSE } from './fiches';
import { type LigneFour, type OffreFour, type VueFour, type VuePierre, ATELIERS, ID_JOUEUR, allerA, annulerFournee, estFait, gens, lancerFournee, lireFours, menerFournee, reglerAtelier, reglerFournee, reglerTri, stocks } from './lectures';
import { ligneRanger } from './vivres';

/**
 * Meules, fours et rangements des minéraux : ce que dit leur fiche, et ce que l'on peut y demander. Tout vient des règles (`lireFours`) ;
 * chaque bouton porte sa commande. Sans élément de page. Réglage éteint : rien ne répond ici, et ces objets se voient comme avant.
 */

type Fournee = NonNullable<VueFour['fournee']>;
const RANGEMENTS: ReadonlySet<string> = new Set(['parc_minerai', 'appentis_charbon', 'ratelier_barres', 'ecrin_gemmes']);
const majuscule = (s: string): string => s.charAt(0).toUpperCase() + s.slice(1);
const petit = (s: string): string => s.charAt(0).toLowerCase() + s.slice(1);
const combien = (r: IdRessource, q: number): string => quantiteEnClair(r, Math.ceil(q - 1e-6));
/** Le même arrondi que les phrases de la simulation (`duree`, `fours.ts`) : l'œil et la voix disent pareil. */
const heures = (h: number): string => { const n = Math.max(1, Math.ceil(h - 1e-6)); return n < 24 ? `${n} h` : n < 36 ? 'un jour' : `${Math.round(n / 24)} jours`; };

export const fourDe = (etat: EtatJeu, id: string): VueFour | null => (etat.simulation?.fours ? (lireFours(etat)?.fours.find((f) => f.objetId === id && f.bati) ?? null) : null);
/** Un four, une meule, ou un rangement de minéraux, bâti : le toucher ouvre sa fiche. */
export function estMinerale(etat: EtatJeu, id: string): boolean {
  if (!etat.simulation?.fours) return false;
  const type = (etat.exterieurs.find((e) => e.id === id) ?? etat.meubles.find((m) => m.id === id))?.type;
  return type !== undefined && (Object.hasOwn(ATELIERS, type) || RANGEMENTS.has(type)) && estFait(etat, id);
}

/** Une matière à y mettre : dedans, à portée de main, ou ce qui manque. */
const infoMatiere = (m: LigneFour): InfoFiche => {
  const reste = m.voulu - m.dedans;
  const manque = reste - m.enReserve;
  return { ressource: m.ressource, texte: combien(m.ressource, m.voulu), ...(reste <= 1e-6 ? { etat: 'Dedans', ton: 'bon' as const } : manque > 1e-6 ? { etat: `Il en manque ${nombre(Math.ceil(manque - 1e-6))}`, ton: 'manque' as const } : { etat: m.dedans ? `${nombre(Math.floor(m.dedans))} dedans` : 'Tu en as assez', ton: 'bon' as const }) };
};
const infoFeu = (c: NonNullable<OffreFour['combustible']>): InfoFiche =>
  c.phrase === '' ? { ressource: 'charbon_bois', texte: 'Le charbon', etat: 'Dedans', ton: 'bon' }
    : { ressource: 'charbon_bois', texte: c.phrase, ...(c.voulu - c.dedans - c.enReserve > 1e-6 ? { etat: 'Il en manque', ton: 'manque' as const } : { etat: 'Tu en as assez', ton: 'bon' as const }) };
/** Ce qui empêche de commencer tout de suite, sans empêcher de lancer : on y portera au fur et à mesure. */
const manques = (o: Pick<OffreFour, 'matieres' | 'combustible'>): string[] => [
  ...o.matieres.filter((m) => m.voulu - m.dedans - m.enReserve > 1e-6).map((m) => combien(m.ressource, m.voulu - m.dedans - m.enReserve)),
  ...(o.combustible && o.combustible.voulu - o.combustible.dedans - o.combustible.enReserve > 1e-6 ? ['du charbon'] : []),
];
const sortie = (s: { ressource: IdRessource; quantite: number; meuble?: string }): string => (s.meuble ? `${s.quantite} ${MEUBLES[s.meuble]!.nom.toLowerCase()}, rangée sous ce toit` : quantiteEnClair(s.ressource, s.quantite));

/** Le temps qu'y mettra celui qui ira : un homme du métier s'il y en a un, sinon ton personnage. */
function tempsDe(etat: EtatJeu, f: VueFour, o: OffreFour): string {
  const { id, metier } = quiSait(etat, RECETTES_FOUR[o.recette as keyof typeof RECETTES_FOUR].metiers);
  return heures(heuresPour(etat, { genre: f.mots ? 'ouvrager' : 'fondre', metier }, o.ouvrage, id));
}
function ligneOffre(etat: EtatJeu, f: VueFour, o: OffreFour): LigneFiche {
  const l = { id: `cuire-${o.recette}`, nom: o.nom, bouton: 'Lancer', donne: o.sort.ressource };
  if (!o.possible) return { ...l, sorte: 'refusee', detail: o.raison ?? '' };
  const manque = manques(o);
  const temps = tempsDe(etat, f, o);
  if (f.mots) return {
    ...l, sorte: 'proposee', sous: manque.length ? `Il manque ${manque.join(' et ')}` : `${majuscule(sortie(o.sort))}, ${temps}${o.cuisson ? `, puis ${heures(o.cuisson)} d’attente` : ''}`, court: manque.length ? 'à réunir' : `donne ${nombre(o.sort.quantite)}`, ...(manque.length && { pale: true as const }),
    detail: `${manque.length ? `Il manque ${manque.join(' et ')}. ` : ''}${majuscule(o.matieres.map((m) => combien(m.ressource, m.voulu)).join(' et '))} : ${sortie(o.sort)}, en ${temps} de travail${o.cuisson ? ` et ${heures(o.cuisson)} d’attente` : ''}.${o.avecLeMetier && !o.sort.meuble ? ` ${nombre(o.avecLeMetier.quantite)} avec ${unDuMetier(o.avecLeMetier.metier)}.` : ''}`,
    ordre: (e) => lancerFournee(e, { objetId: f.objetId, recette: o.recette }),
    dit: () => (manque.length ? `C’est noté. Il manque ${manque.join(' et ')}.` : `C’est lancé : ${f.mots!.lance}.`),
  };
  const met = [...o.matieres.map((m) => combien(m.ressource, m.voulu)), ...(o.combustible ? [o.combustible.phrase] : [])].join(' ; ');
  return {
    ...l, sorte: 'proposee', sous: manque.length ? `Il manque ${manque.join(' et ')}` : `${majuscule(sortie(o.sort))}, ${heures(o.cuisson)} au feu`, court: manque.length ? 'à réunir' : `donne ${nombre(o.sort.quantite)}`, ...(manque.length && { pale: true as const }),
    detail: manque.length ? `Il manque ${manque.join(' et ')}. Donnera ${sortie(o.sort)}, en ${heures(o.cuisson)} au feu.` : `Avec ${met} : ${sortie(o.sort)}, en ${heures(o.cuisson)} au feu.`,
    ordre: (e) => lancerFournee(e, { objetId: f.objetId, recette: o.recette }),
    dit: () => (manque.length ? `C’est noté. Il manque ${manque.join(' et ')}.` : `C’est lancé : il y porte ce qu’il faut, puis il allume.`),
  };
}
/** « une fileuse », « un tanneur ». */
const unDuMetier = (nom: string): string => `${nom === 'fileuse' ? 'une' : 'un'} ${nom}`;
/** Seulement pour un atelier qui marche seul (`seul`) : les autres, comme l'enclume, n'ont pas de `metier`. */
const leMetier = (f: Pick<VueFour, 'metier'>): string => unDuMetier(METIERS[f.metier!].nom);
/** Qui a le métier s'y met sans un ordre ; le joueur peut dire non. */
function lignesSeul(f: VueFour): LigneFiche[] {
  // Redescendu sous le niveau de tout ce qu'il fait : rien à proposer.
  if (!f.seul || !f.offres.length) return [];
  // Personne du métier : cela se lit, et ne se commande pas.
  if (f.seul === 'attend') return [{ id: 'seul', nom: `Avec ${leMetier(f)}`, bouton: '', sorte: 'etat', court: `donne ${sortie({ ...f.offres[0]!.sort, quantite: f.offres[0]!.avecLeMetier?.quantite ?? f.offres[0]!.sort.quantite })}`, detail: `À ton service, ${leMetier(f)} s’y mettrait sans un ordre, dès qu’il y a de quoi.` }];
  const qui = majuscule(leMetier(f));
  const non = f.seul === 'non';
  return [{
    id: 'seul', nom: non ? 'Laisser faire sans ordre' : 'Attendre mes ordres', bouton: non ? 'Laisser' : 'Attendre', sorte: 'proposee', sous: non ? 'Dès qu’il y a de quoi' : 'Rien ne se fera sans toi',
    detail: non ? `${qui} s’y mettra dès qu’il y a de quoi.` : `${qui} s’y met sans un ordre dès qu’il y a de quoi, et te laisse une réserve.`,
    dit: () => (non ? 'Il marchera sans un ordre.' : 'Il attendra tes ordres.'), ordre: (e) => reglerAtelier(e, f.objetId, non),
  }];
}
const ETAPES = { charger: 'On la remplit', cuire: 'Au feu', prete: 'C’est cuit' } as const;
function lignesFournee(etat: EtatJeu, f: Fournee, mots?: VueFour['mots']): LigneFiche[] {
  const mener = { id: 'mener', nom: 'M’en occuper maintenant', bouton: 'M’en occuper' };
  const r = menerFournee(etat, f.id);
  const [presse, encore] = [f.priorite === 3, f.encore];
  return [
    // Où il en est, dès le petit menu.
    ...(mots && f.etape === 'cuire' ? [{ id: 'attente', nom: mots.attente!, bouton: '', sorte: 'etat' as const, avancement: f.avancement, court: f.heures ? `encore ${heures(Math.max(1, f.heures))}` : 'presque prêt', detail: f.phrase }] : []),
    // Il y est déjà, ou le feu n'attend rien de lui : pas de bouton.
    ...(f.personneId === ID_JOUEUR || (f.etape === 'cuire' && !r.ok) ? [] : [r.ok ? { ...mener, sorte: 'proposee' as const, detail: f.etape === 'prete' ? (mots ? 'Il va sortir ce qui est prêt.' : 'Il va sortir la fournée.') : f.etape === 'cuire' ? (mots?.passer ? `Il va ${mots.passer}.` : 'Il va surveiller le feu.') : 'Avant ses autres ordres.', dit: () => 'Il s’en occupe.', ordre: (e: EtatJeu) => menerFournee(e, f.id) }
      : { ...mener, sorte: 'refusee' as const, detail: r.raison }]),
    { id: 'priorite', nom: presse ? 'En priorité' : 'Mettre en priorité', bouton: presse ? 'Retirer' : 'Priorité', detail: presse ? 'Avant le reste.' : 'Avant les autres travaux.', sorte: presse ? 'demandee' : 'proposee', dit: () => (presse ? 'Ce n’est plus une priorité.' : 'Ce sera fait en premier.'), ordre: (e) => reglerFournee(e, f.id, { priorite: presse ? 2 : 3 }) },
    { id: 'encore', nom: mots ? `${majuscule(mots.tour)} de plus` : 'Une fournée de plus', bouton: 'Ajouter', detail: encore ? `${encore} à la suite.` : 'La même chose, à la suite.', sous: encore ? `${encore} à la suite` : 'La même chose, à la suite', sorte: 'proposee', dit: (e) => `${lireFours(e)?.fours.find((x) => x.fournee?.id === f.id)?.fournee?.encore ?? 1} à la suite de celle-ci.`, ordre: (e) => reglerFournee(e, f.id, { encore: encore + 1 }) },
    ...(encore ? [{ id: 'derniere', nom: mots ? 'Ce sera la dernière' : 'Celle-ci sera la dernière', bouton: 'Arrêter', detail: 'Rien à la suite.', sorte: 'proposee' as const, dit: () => 'Celle-ci sera la dernière.', ordre: (e: EtatJeu) => reglerFournee(e, f.id, { encore: 0 }) }] : []),
    ...(f.annulable ? [{ id: 'annuler', nom: mots ? 'Y renoncer' : 'Annuler la fournée', bouton: 'Annuler', detail: 'Ce qui est dedans revient à terre, à côté.', sorte: 'proposee' as const, dit: () => 'C’est annulé : ce qui était dedans est à terre.', ordre: (e: EtatJeu) => annulerFournee(e, f.id) }] : []),
  ];
}
/** « Ton personnage s'en occupe. » */
const quiDit = (etat: EtatJeu, id: string | undefined): InfoFiche[] => (id === undefined ? [] : [{ texte: id === ID_JOUEUR ? 'Ton personnage s’en occupe.' : `${gens(etat).find((g) => g.id === id)?.nom ?? 'Quelqu’un'} s’en occupe.` }]);

/** La fiche d'un four ou d'une meule ; null : ce n'en est pas un, ou il n'est pas encore bâti. */
export function ficheFour(etat: EtatJeu, id: string): Fiche | null {
  const f = fourDe(etat, id);
  if (!f) return null;
  const ici: LigneFiche = { id: 'ici', nom: 'Aller à côté', bouton: 'Y aller', detail: 'Il s’y rend, puis reprend ce qu’il faisait.', sorte: 'proposee', dit: () => 'Il y va.', ordre: (e) => allerA(e, f) };
  const { fournee: q } = f;
  const pause = etat.horloge.vitesse ? {} : { note: PAUSE };
  // `jauges` vide : la fiche du bas garde ses boutons.
  if (!q) {
    // Impossibles toutes pour la même raison : elle se dit une fois.
    const raison = f.offres.every((o) => !o.possible && o.raison === f.offres[0]!.raison) ? f.offres[0]?.raison : undefined;
    return { titre: f.nom, jauges: [], infos: [{ texte: f.offres.length ? 'Rien dedans. Choisis ce que tu veux y faire.' : 'Rien ne s’y fait encore à ton niveau.' }, ...(f.attend ? [{ texte: f.attend, ton: 'manque' as const }] : []), ...(f.conseil && !raison ? [{ texte: f.conseil }] : [])], lignes: [...f.offres.map((o) => ligneOffre(etat, f, o)), ...lignesSeul(f), ici], ...(raison ? { note: raison } : f.attend ? { note: f.attend } : pause) };
  }
  const { mots } = f;
  const ou = mots ? (q.etape === 'cuire' && q.heures ? `${mots.attente}, encore ${heures(Math.max(1, q.heures))}` : q.etape === 'cuire' ? mots.attente! : q.etape === 'prete' ? 'C’est prêt' : q.matieres.every((m) => m.dedans >= m.voulu - 1e-6) ? 'On y travaille' : 'On y porte ce qu’il faut') : q.etape === 'cuire' && q.heures ? `au feu, encore ${heures(Math.max(1, q.heures))}` : ETAPES[q.etape];
  return {
    titre: f.nom, jauges: [], avance: { texte: `${q.nom} : ${petit(ou)}`, part: q.avancement },
    infos: [...q.matieres.map(infoMatiere), ...(q.combustible ? [infoFeu(q.combustible)] : []), { ressource: q.sort.ressource, texte: sortie(q.sort), etat: q.etape === 'prete' ? 'À sortir' : 'En sortira' }, ...quiDit(etat, q.personneId)],
    lignes: [...lignesFournee(etat, q, mots), ...lignesSeul(f), ici], ...(q.raison ? { note: q.raison } : pause),
  };
}

// ───────────── Les rangements ─────────────

/** Tailler une pierre fine : combien on veut en garder. */
function lignesPierre(p: VuePierre): LigneFiche[] {
  const nom = petit(p.nom);
  const encore = Math.max(p.garder, p.finies) + 1;
  return [
    { id: `tri-${p.pierre}`, nom: `Tailler\u00a0: ${nom}`, bouton: 'Tailler', donne: p.pierre, court: p.garder > p.finies ? `${nombre(p.garder - p.finies)} en vue` : `${p.nombre} brutes`, sous: p.garder > p.finies ? `${nombre(p.garder - p.finies)} en vue` : `Il faut ${combien(p.brute, p.nombre)}`, detail: p.raison ?? `Il faut ${combien(p.brute, p.nombre)} pour une pierre. Tu en as ${nombre(Math.floor(p.brutes))}.`, sorte: 'proposee', dit: (e) => lireFours(e)?.pierres.find((x) => x.pierre === p.pierre)?.raison ?? 'Ce sera taillé.', ordre: (e) => reglerTri(e, p.pierre, encore) },
    ...(p.garder > p.finies ? [{ id: `tri-stop-${p.pierre}`, nom: `Ne plus tailler\u00a0: ${nom}`, bouton: 'Arrêter', detail: 'Les brutes restent rangées.', sorte: 'proposee' as const, dit: () => 'On n’en taille plus.', ordre: (e: EtatJeu) => reglerTri(e, p.pierre, 0) }] : []),
  ];
}
/** Le parc, l'appentis, le râtelier, l'écrin : ce qu'ils gardent, sorte par sorte. */
export function ficheRangement(etat: EtatJeu, id: string): Fiche | null {
  if (!estMinerale(etat, id)) return null;
  const type = (etat.exterieurs.find((e) => e.id === id) ?? etat.meubles.find((m) => m.id === id))!.type;
  const s = RANGEMENTS.has(type) ? stocks(etat).find((x) => x.objetId === id) : undefined;
  if (!s) return null;
  const sortes = (Object.entries(s.contenu) as [IdRessource, number][]).filter(([, q]) => q >= 1).sort((a, b) => b[1] - a[1]);
  const pierres = (lireFours(etat)?.pierres ?? []).filter((p) => type === 'ecrin_gemmes' || (s.contenu[p.brute] ?? 0) >= 1);
  return {
    titre: MEUBLES[type]?.nom ?? ficheExterieur(type)?.nom ?? 'Réserve', jauges: [],
    ...(s.capacite && { avance: { texte: `${nombre(Math.floor(s.occupe))} sur ${nombre(s.capacite)}`, part: s.occupe / s.capacite } }),
    infos: sortes.length ? sortes.map(([ressource, q]) => ({ ressource, texte: RESSOURCES[ressource].nom, etat: nombre(Math.floor(q)) })) : [{ texte: 'Rien dedans pour le moment.' }],
    lignes: [...pierres.flatMap(lignesPierre), ...ligneRanger(etat), { id: 'aller', nom: 'Aller à côté', bouton: 'Y aller', detail: 'On y rapporte de soi-même ce qui s’y range.', sorte: 'proposee', dit: () => 'Il y va.', ordre: (e) => allerA(e, s) }],
  };
}

export const ficheMinerale = (etat: EtatJeu, id: string): Fiche | null => ficheFour(etat, id) ?? ficheRangement(etat, id);
