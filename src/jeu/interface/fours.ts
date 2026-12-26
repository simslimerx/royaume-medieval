import { type IdRessource, RESSOURCES } from '../../donnees/ressources';
import { MEUBLES } from '../../donnees/meubles';
import { ficheExterieur } from '../../donnees/exterieur';
import { nombre, quantiteEnClair } from '../../economie';
import type { EtatJeu } from '../contrat';
import { type Fiche, type InfoFiche, type LigneFiche, PAUSE } from './fiches';
import { type LigneFour, type OffreFour, type VueFour, type VuePierre, ATELIERS, ID_JOUEUR, allerA, annulerFournee, estFait, gens, lancerFournee, lireFours, menerFournee, reglerFournee, reglerTri, stocks } from './lectures';
import { ligneRanger } from './vivres';

/**
 * Meules, fours et rangements des minéraux : ce que dit leur fiche, et ce que l'on peut y demander. Tout vient des règles (`lireFours`) ;
 * chaque bouton porte sa commande. Sans élément de page. Réglage éteint : rien ne répond ici, et ces objets se voient comme avant.
 */

type Fournee = NonNullable<VueFour['fournee']>;
const RANGEMENTS: ReadonlySet<string> = new Set(['parc_minerai', 'appentis_charbon', 'ratelier_barres', 'ecrin_gemmes']);
const petit = (s: string): string => s.charAt(0).toLowerCase() + s.slice(1);
const combien = (r: IdRessource, q: number): string => quantiteEnClair(r, Math.ceil(q - 1e-6));
const heures = (h: number): string => (h < 24 ? `${Math.round(h)} h` : h < 36 ? 'un jour' : `${Math.round(h / 24)} jours`);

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
const sortie = (s: { ressource: IdRessource; quantite: number }): string => quantiteEnClair(s.ressource, s.quantite);

function ligneOffre(f: VueFour, o: OffreFour): LigneFiche {
  const l = { id: `cuire-${o.recette}`, nom: o.nom, bouton: 'Lancer', donne: o.sort.ressource };
  if (!o.possible) return { ...l, sorte: 'refusee', detail: o.raison ?? '' };
  const manque = manques(o);
  const met = [...o.matieres.map((m) => combien(m.ressource, m.voulu)), ...(o.combustible ? [o.combustible.phrase] : [])].join(' ; ');
  return {
    ...l, sorte: 'proposee', court: manque.length ? 'à réunir' : `donne ${nombre(o.sort.quantite)}`, ...(manque.length && { pale: true as const }),
    detail: manque.length ? `Il manque ${manque.join(' et ')}. Donnera ${sortie(o.sort)}, en ${heures(o.cuisson)} au feu.` : `Avec ${met} : ${sortie(o.sort)}, en ${heures(o.cuisson)} au feu.`,
    ordre: (e) => lancerFournee(e, { objetId: f.objetId, recette: o.recette }),
    dit: () => (manque.length ? `C’est noté. Il manque ${manque.join(' et ')}.` : `C’est lancé : il y porte ce qu’il faut, puis il allume.`),
  };
}
const ETAPES = { charger: 'On la remplit', cuire: 'Au feu', prete: 'C’est cuit' } as const;
function lignesFournee(etat: EtatJeu, f: Fournee): LigneFiche[] {
  const mener = { id: 'mener', nom: 'M’en occuper maintenant', bouton: 'M’en occuper' };
  const r = menerFournee(etat, f.id);
  const [presse, encore] = [f.priorite === 3, f.encore];
  return [
    // Il y est déjà, ou le feu n'attend rien de lui : pas de bouton.
    ...(f.personneId === ID_JOUEUR || (f.etape === 'cuire' && !r.ok) ? [] : [r.ok ? { ...mener, sorte: 'proposee' as const, detail: f.etape === 'prete' ? 'Il va sortir la fournée.' : f.etape === 'cuire' ? 'Il va surveiller le feu.' : 'Avant ses autres ordres.', dit: () => 'Il s’en occupe.', ordre: (e: EtatJeu) => menerFournee(e, f.id) }
      : { ...mener, sorte: 'refusee' as const, detail: r.raison }]),
    { id: 'priorite', nom: presse ? 'En priorité' : 'Mettre en priorité', bouton: presse ? 'Retirer' : 'Priorité', detail: presse ? 'Avant le reste.' : 'Avant les autres travaux.', sorte: presse ? 'demandee' : 'proposee', dit: () => (presse ? 'Ce n’est plus une priorité.' : 'Ce sera fait en premier.'), ordre: (e) => reglerFournee(e, f.id, { priorite: presse ? 2 : 3 }) },
    { id: 'encore', nom: 'Une fournée de plus', bouton: 'Ajouter', detail: encore ? `${encore} à la suite de celle-ci.` : 'La même, à la suite de celle-ci.', court: encore ? `+${encore}` : '', sorte: 'proposee', dit: (e) => `${lireFours(e)?.fours.find((x) => x.fournee?.id === f.id)?.fournee?.encore ?? 1} à la suite de celle-ci.`, ordre: (e) => reglerFournee(e, f.id, { encore: encore + 1 }) },
    ...(encore ? [{ id: 'derniere', nom: 'Celle-ci sera la dernière', bouton: 'Arrêter', detail: 'Rien à la suite.', sorte: 'proposee' as const, dit: () => 'Celle-ci sera la dernière.', ordre: (e: EtatJeu) => reglerFournee(e, f.id, { encore: 0 }) }] : []),
    ...(f.annulable ? [{ id: 'annuler', nom: 'Annuler la fournée', bouton: 'Annuler', detail: 'Ce qui est dedans revient à terre, à côté.', sorte: 'proposee' as const, dit: () => 'C’est annulé : ce qui était dedans est à terre.', ordre: (e: EtatJeu) => annulerFournee(e, f.id) }] : []),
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
    return { titre: f.nom, jauges: [], infos: [{ texte: 'Rien dedans. Choisis ce que tu veux y faire.' }], lignes: [...f.offres.map((o) => ligneOffre(f, o)), ici], ...(raison ? { note: raison } : pause) };
  }
  return {
    titre: f.nom, jauges: [], avance: { texte: `${q.nom} : ${petit(q.etape === 'cuire' && q.heures ? `au feu, encore ${heures(Math.max(1, q.heures))}` : ETAPES[q.etape])}`, part: q.avancement },
    infos: [...q.matieres.map(infoMatiere), ...(q.combustible ? [infoFeu(q.combustible)] : []), { ressource: q.sort.ressource, texte: sortie(q.sort), etat: q.etape === 'prete' ? 'À sortir' : 'En sortira' }, ...quiDit(etat, q.personneId)],
    lignes: [...lignesFournee(etat, q), ici], ...(q.raison ? { note: q.raison } : pause),
  };
}

// ───────────── Les rangements ─────────────

/** Tailler une pierre fine : combien on veut en garder. */
function lignesPierre(p: VuePierre): LigneFiche[] {
  const nom = petit(p.nom);
  const encore = Math.max(p.garder, p.finies) + 1;
  return [
    { id: `tri-${p.pierre}`, nom: `Tailler\u00a0: ${nom}`, bouton: 'Tailler', donne: p.pierre, court: p.garder > p.finies ? `${nombre(p.garder - p.finies)} en vue` : `${p.nombre} brutes`, detail: p.raison ?? `Il faut ${combien(p.brute, p.nombre)} pour une pierre. Tu en as ${nombre(Math.floor(p.brutes))}.`, sorte: 'proposee', dit: (e) => lireFours(e)?.pierres.find((x) => x.pierre === p.pierre)?.raison ?? 'Ce sera taillé.', ordre: (e) => reglerTri(e, p.pierre, encore) },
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
