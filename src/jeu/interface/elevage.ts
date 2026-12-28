import type { IdRessource } from '../../donnees/ressources';
import { nombre, quantiteEnClair } from '../../economie';
import type { Vec } from '../../rendu/contrat';
import type { EtatJeu } from '../contrat';
import type { Fiche, InfoFiche, LigneFiche } from './fiches';
import { type VueEnclos, type VuePre, ELEVAGE, ID_JOUEUR, POULAILLER, PRE, allerA, annulerOrdres, candidatEnclos, creerEnclos, direContenance, enclosA, lireElevage, nommerBetes, ordonner, prioriserPre, reglerEnclos, retirerEnclos, supprimerPre, vendreVolaille } from './lectures';

/**
 * L'enclos, le poulailler et le pré à foin dans les petits menus d'Agir. Tout vient des règles (`lireElevage`) ; chaque bouton porte sa commande.
 * Sans élément de page. Réglage éteint : rien ne répond ici.
 */
const s = (n: number): string => (n > 1 ? 's' : '');
const jauge = (id: string, nom: string, part: number, detail: string, court = `${Math.round(part * 100)} %`): LigneFiche => ({ id, nom, bouton: '', detail, sorte: 'etat', avancement: Math.max(0, Math.min(1, part)), court });
const unChiffre = (n: number): string => n.toLocaleString('fr-FR', { maximumFractionDigits: 1 });
const enMots = (r: IdRessource, q: number): string => (r === 'plumes' && q < 1 ? 'des plumes' : quantiteEnClair(r, r === 'oeufs' ? Math.floor(q) : Math.round(q * 10) / 10));

export const vueEnclos = (etat: EtatJeu, id: string): VueEnclos | undefined => (etat.simulation?.elevage?.enclos.length ? lireElevage(etat)?.enclos.find((e) => e.id === id) : undefined);
export const vuePre = (etat: EtatJeu, id: string): VuePre | undefined => (etat.simulation?.elevage?.pres.length ? lireElevage(etat)?.pres.find((p) => p.id === id) : undefined);
/** Le pré à cet endroit. */
export function preSous(etat: EtatJeu, p: Vec): string | null {
  const [x, y] = [Math.floor(p.x), Math.floor(p.y)];
  return etat.simulation?.elevage?.pres.find((q) => q.cases.some((c) => c.x === x && c.y === y))?.id ?? null;
}
/** « En faire un enclos », quand on touche l'herbe au milieu d'une clôture fermée. Ce qui l'empêche se dit. */
export function lignesClos(etat: EtatJeu, p: Vec): LigneFiche[] {
  const c = candidatEnclos(etat, p);
  if (!c) return [];
  const l = { id: 'enclos-faire', nom: 'En faire un enclos', bouton: 'Faire' };
  return [c.possible ? { ...l, sorte: 'proposee', court: `${nombre(c.surface)}\u00a0m²`, detail: `${nombre(c.surface)} m² : de quoi loger ${direContenance(c.surface)}.`, ordre: (e) => creerEnclos(e, p), dit: () => `C’est un enclos : ${direContenance(c.surface)} y tiendraient. Le marchand vend des bêtes.` }
    : { ...l, sorte: 'refusee', detail: c.raison ?? '' }];
}
/** La clôture touchée entoure-t-elle un enclos, ou de quoi en faire un ? On regarde de part et d'autre du doigt. */
export function closAupres(etat: EtatJeu, p: Vec): LigneFiche[] {
  if (!etat.simulation?.elevage) return [];
  for (const [dx, dy] of [[0, 0.9], [0, -0.9], [0.9, 0], [-0.9, 0]] as const) {
    const q = { x: p.x + dx, y: p.y + dy };
    const id = enclosA(etat, q);
    if (id) return [{ id: 'enclos-voir', nom: 'Voir l’enclos', bouton: 'Voir', detail: 'Ses bêtes, et ce qu’il faut y faire.', sorte: 'proposee', vers: { enclosId: id } }];
    const l = lignesClos(etat, q);
    if (l.length) return l;
  }
  return [];
}

// ───────────────────────────── L'enclos ─────────────────────────────

const suivi = (etat: EtatJeu, cle: string): boolean => !!etat.simulation?.personnes.find((p) => p.id === ID_JOUEUR)?.ordres.some((o) => o.cle === cle);
/** Ce qu'il y a à y faire maintenant : ramasser, ou donner le grain. */
function ligneSoins(etat: EtatJeu, e: VueEnclos): LigneFiche[] {
  if (!e.tetes && !e.aRamasser.length) return [];
  const [r] = e.aRamasser;
  const l = r ? { id: 'enclos-soin', nom: `Ramasser ${enMots(r.ressource, r.quantite)}`, bouton: 'Ramasser', donne: r.ressource, court: r.ressource === 'oeufs' ? nombre(r.quantite) : '' } : { id: 'enclos-soin', nom: 'S’en occuper', bouton: 'Y aller' };
  if (!e.cle) return [{ ...l, sorte: 'refusee', detail: 'C’est déjà fait pour aujourd’hui.', court: 'Fait' }];
  if (suivi(etat, e.cle)) return [{ ...l, bouton: 'Arrêter', sorte: 'demandee', detail: 'Il s’en charge.', ordre: (x) => annulerOrdres(x, ID_JOUEUR) }];
  const cle = e.cle;
  return [{ ...l, sorte: 'proposee', detail: `Le grain, l’eau, la litière et les nids : ${Math.max(6, Math.round(e.heures * 60))} minutes.`, dit: () => 'Il y va.', ordre: (x) => ordonner(x, ID_JOUEUR, { genre: 'reprendre', cle }) }];
}
function lignesMangeoire(etat: EtatJeu, e: VueEnclos): LigneFiche[] {
  for (const id of e.mangeoires) {
    const cle = `d:elevage/mangeoire/${id}`;
    if (suivi(etat, cle)) return [{ id: 'mangeoire', nom: 'Garnir la mangeoire', bouton: 'Arrêter', detail: 'Il s’en charge.', sorte: 'demandee', ordre: (x) => annulerOrdres(x, ID_JOUEUR) }];
    if (ordonner(etat, ID_JOUEUR, { genre: 'reprendre', cle }).ok) return [{ id: 'mangeoire', nom: 'Garnir la mangeoire', bouton: 'Garnir', detail: 'Il y porte du grain ou du foin de tes réserves.', sorte: 'proposee', dit: () => 'Il y porte de quoi manger.', ordre: (x) => ordonner(x, ID_JOUEUR, { genre: 'reprendre', cle }) }];
  }
  return [];
}
function infosEnclos(e: VueEnclos): InfoFiche[] {
  if (!e.tetes) return [{ texte: `De quoi loger ${direContenance(e.surface)}.` }, { texte: 'Le marchand ambulant vend des poules et des oies.' }];
  const nourri = (ressource: 'ble' | 'fourrage'): string => (ressource === 'ble' ? 'Grain pour l’hiver' : 'Foin pour l’hiver');
  return [
    ...(e.ferme ? [] : [{ texte: 'La clôture est ouverte : répare-la.', ton: 'manque' as const, etat: 'Ouverte' }]),
    ...e.troupes.flatMap((t): InfoFiche[] => [
      { texte: t.dit, etat: t.malade !== undefined ? 'Malades' : t.ventre < 0.4 ? 'Ont faim' : t.forme < 0.6 ? 'Affaiblies' : 'En forme', ton: t.malade !== undefined || t.ventre < 0.4 || t.forme < 0.6 ? 'manque' : 'bon' },
      ...(t.parJour ? [{ ressource: t.parJour.ressource, texte: `Donnent ${unChiffre(t.parJour.quantite)} œuf${s(t.parJour.quantite)} par jour` }] : []),
      ...(t.parAn && t.parAn.quantite ? [{ ressource: t.parAn.ressource, texte: `Donneront ${enMots(t.parAn.ressource, t.parAn.quantite)}`, etat: 'à l’été' }] : []),
      ...(t.petits ? [{ texte: `${nommerBetes(t.espece, t.petits, true)} : grand${s(t.petits)} dans ${t.grands} jour${s(t.grands ?? 1)}` }] : []),
    ]),
    { texte: `${e.lits} place${s(e.lits)} au poulailler`, ...(e.dehors ? { etat: `${e.dehors} dehors`, ton: 'manque' as const } : { etat: 'Toutes à l’abri', ton: 'bon' as const }) },
    ...e.hiver.map((h) => ({ ressource: h.ressource, texte: nourri(h.ressource), etat: `${nombre(Math.floor(h.la))} sur ${nombre(Math.ceil(h.voulu))}`, ton: h.la >= h.voulu - 0.5 ? 'bon' as const : 'manque' as const })),
    { texte: e.soigne === undefined ? 'Personne ne s’en est encore occupé.' : e.soigne < 1 ? 'On vient de s’en occuper.' : e.soigne < 48 ? `On s’en est occupé il y a ${Math.round(e.soigne)} h.` : `Personne ne s’en occupe depuis ${Math.floor(e.soigne / 24)} jours.` },
  ];
}
const RENARD = 'Des traces de renard : il faut un poulailler, ou un chien.';
/** Le réglage de l'enclos : combien en garder, et que faire des autres. Le jeu ne pose jamais la question ensuite. */
function lignesReglage(e: VueEnclos): LigneFiche[] {
  if (!e.tetes) return [];
  const n = e.garder;
  const change = (id: string, nom: string, garder: number | null, detail: string): LigneFiche => ({ id, nom, bouton: 'Régler', detail, court: garder === null ? 'autant que possible' : nombre(garder), sorte: 'proposee', dit: () => (garder === null ? 'On en garde autant qu’il y a de place.' : `On en gardera ${garder}.`), ordre: (x) => reglerEnclos(x, e.id, { garder }) });
  return [
    change('garder-plus', n === undefined ? `En garder ${e.tetes}` : `En garder ${n + 1}`, n === undefined ? e.tetes : n + 1, n === undefined ? 'Aujourd’hui : autant qu’il y a de place.' : `Aujourd’hui : ${n}.`),
    ...(n === undefined ? [] : [...(n > 1 ? [change('garder-moins', `En garder ${n - 1}`, n - 1, `Aujourd’hui : ${n}.`)] : []), change('garder-tout', 'Autant qu’il y a de place', null, `Aujourd’hui : ${n}.`)]),
    { id: 'surplus', nom: e.surplus === 'eleveur' ? 'En trop : vendues' : 'En trop : aucune naissance', bouton: 'Changer', court: n === undefined ? '' : e.enTrop ? `${e.enTrop} en trop` : 'aucune', sorte: 'proposee',
      detail: e.surplus === 'eleveur' ? 'Qui s’en occupe vend celles qui dépassent au marchand ; aux premiers froids, le reste va à la cuisine.' : 'Au nombre voulu, il n’en naît plus. Rien n’est vendu.',
      dit: () => (e.surplus === 'eleveur' ? 'Au nombre voulu, il n’en naîtra plus.' : 'Celles qui dépassent seront vendues au marchand.'), ordre: (x) => reglerEnclos(x, e.id, { surplus: e.surplus === 'eleveur' ? 'naissances' : 'eleveur' }) },
  ];
}
/** `ouvert` : le toit du poulailler. `poulaillerId` : c'est lui que l'on a touché. */
export function ficheEnclos(etat: EtatJeu, id: string, { ici, ouvert }: { ici?: Vec; ouvert?: boolean } = {}, poulaillerId?: string): Fiche | null {
  const e = vueEnclos(etat, id);
  if (!e) return null;
  const pose = poulaillerId ?? e.poulaillers[0];
  const lignes: LigneFiche[] = [
    ...ligneSoins(etat, e), ...lignesMangeoire(etat, e),
    ...(e.tetes ? [{ id: 'tous-les-jours', nom: e.tousLesJours ? 'Il s’en occupe chaque jour' : 'S’en occuper chaque jour', bouton: e.tousLesJours ? 'Arrêter' : 'Chaque jour', detail: e.tousLesJours ? 'Ton personnage y va de lui-même.' : 'Un éleveur à ta solde le fait sans qu’on le lui dise.', court: e.tousLesJours ? 'Oui' : 'Non', sorte: e.tousLesJours ? 'demandee' as const : 'proposee' as const, dit: () => (e.tousLesJours ? 'Il ne le fera plus que sur ton ordre.' : 'Il s’en occupera chaque jour.'), ordre: (x: EtatJeu) => reglerEnclos(x, id, { tousLesJours: !e.tousLesJours }) }] : []),
    ...(pose ? [{ id: 'toit', nom: ouvert ? 'Refermer le toit' : 'Voir dedans', bouton: ouvert ? 'Fermer' : 'Ouvrir', detail: 'Le toit du poulailler.', sorte: 'proposee' as const, geste: 'toit' as const }] : []),
    ...lignesReglage(e),
    ...e.troupes.filter((t) => t.adultes).map((t): LigneFiche => {
      const r = vendreVolaille(etat, id, t.espece);
      const l = { id: `vendre-${t.espece}`, nom: `Vendre une ${ELEVAGE[t.espece].nom}`, bouton: 'Vendre' };
      return r.ok ? { ...l, sorte: 'proposee', court: `${Math.floor(ELEVAGE[t.espece].prix / 2)} pièces`, detail: `Le marchand en donne ${Math.floor(ELEVAGE[t.espece].prix / 2)} pièces.`, dit: () => 'Vendue.', ordre: (x) => vendreVolaille(x, id, t.espece) } : { ...l, sorte: 'refusee', detail: r.raison };
    }).filter((l) => l.sorte !== 'refusee'),
    ...(e.tetes ? [] : [{ id: 'enclos-retirer', nom: 'Ne plus en faire un enclos', bouton: 'Retirer', detail: 'La clôture reste.', sorte: 'proposee' as const, dit: () => 'Ce n’est plus un enclos : la clôture reste.', ordre: (x: EtatJeu) => retirerEnclos(x, id) }]),
    ...(ici ? [{ id: 'ici', nom: 'Aller ici', bouton: 'Y aller', detail: 'Il s’y rend, puis reprend ce qu’il faisait.', sorte: 'proposee' as const, ordre: (x: EtatJeu) => allerA(x, ici) }] : []),
  ];
  const note = !e.ferme ? 'La clôture est ouverte : répare-la.' : e.renard !== undefined ? RENARD : e.tetes && e.dehors && !e.chien ? `${e.dehors} dorment dehors : un poulailler loge ${POULAILLER.places} volailles.` : undefined;
  return {
    titre: poulaillerId ? 'Poulailler' : e.nom, avance: { texte: `${nombre(e.pris)} m² sur ${nombre(e.surface)}`, part: Math.min(1, e.pris / Math.max(1, e.surface)) }, details: null,
    ...(e.tetes ? { jauges: [] } : {}), infos: infosEnclos(e), lignes: e.tetes ? [...lignes.slice(0, 1), jauge('herbe', 'Herbe', e.herbe, 'Ce qui reste à brouter dans l’enclos.'), ...lignes.slice(1)] : lignes, ...(note && { note }),
  };
}
/** Un poulailler ou une mangeoire que l'on touche : on parle de l'enclos ; hors d'un enclos, on dit où il servirait. */
export function ficheBasseCour(etat: EtatJeu, objet: { id: string; type: string; x: number; y: number }, touche: { ici?: Vec; ouvert?: boolean }): Fiche | null {
  if (!etat.simulation?.elevage || (objet.type !== POULAILLER.type && objet.type !== 'mangeoire')) return null;
  const id = enclosA(etat, objet);
  if (id) return objet.type === POULAILLER.type ? ficheEnclos(etat, id, touche, objet.id) : ficheEnclos(etat, id, touche);
  if (objet.type !== POULAILLER.type) return null;
  return { titre: 'Poulailler', details: null, infos: [{ texte: 'Il est vide.' }, { texte: 'Entoure-le d’une clôture fermée, avec un portail : tiens ensuite le doigt sur l’herbe, « En faire un enclos ».' }], lignes: [...lignesClos(etat, { x: objet.x, y: objet.y + 1.6 }), ...(touche.ici ? [{ id: 'ici', nom: 'Aller ici', bouton: 'Y aller', detail: 'Il s’y rend, puis reprend ce qu’il faisait.', sorte: 'proposee' as const, ordre: (x: EtatJeu) => allerA(x, touche.ici!) }] : [])] };
}

// ───────────────────────────── Le pré à foin ─────────────────────────────

/** « Garder en foin » : le pinceau du terrain s'ouvre sur ce geste. */
export const lignePre = (etat: EtatJeu, id: string): LigneFiche[] => (etat.simulation?.elevage ? [{ id, nom: 'Garder un pré en foin', bouton: 'Peindre', court: 'pour les bêtes', donne: 'fourrage', detail: 'Peins de l’herbe sur ta terre : on la fauche deux fois l’an, elle sèche deux jours.', sorte: 'proposee', geste: 'terre' }] : []);
export function fichePre(etat: EtatJeu, id: string, { ici }: { ici?: Vec } = {}): Fiche | null {
  const p = vuePre(etat, id);
  if (!p) return null;
  const presse = p.priorite === 3;
  const { cle } = p;
  const l = { id: 'pre-faire', nom: p.phase === 'sec' ? 'Mettre en bottes' : 'Faucher ce pré', bouton: p.phase === 'sec' ? 'Botteler' : 'Faucher', donne: 'fourrage' as const };
  const essai = cle && ordonner(etat, ID_JOUEUR, { genre: 'reprendre', cle });
  return {
    titre: 'Pré à foin', details: null, avance: { texte: p.phrase.replace(/\.$/, ''), part: p.avancement },
    infos: [{ ressource: 'fourrage', texte: `Donne ${quantiteEnClair('fourrage', Math.floor(p.bottes))}`, etat: 'par coupe' }, { texte: `${nombre(p.cases.length)} m²`, etat: `${p.coupes} coupe${s(p.coupes)} sur ${PRE.coupes} cette année` }],
    lignes: [
      ...(!cle || !essai ? [] : [suivi(etat, cle) ? { ...l, bouton: 'Arrêter', sorte: 'demandee' as const, detail: 'Il s’en charge.', avancement: p.avancement, ordre: (x: EtatJeu) => annulerOrdres(x, ID_JOUEUR) }
        : essai.ok ? { ...l, sorte: 'proposee' as const, detail: 'Sinon, il s’en occupera de lui-même à son tour.', dit: () => 'Il y va.', ordre: (x: EtatJeu) => ordonner(x, ID_JOUEUR, { genre: 'reprendre', cle }) } : { ...l, sorte: 'refusee' as const, detail: essai.raison }]),
      { id: 'priorite', nom: presse ? 'En priorité' : 'Mettre en priorité', bouton: presse ? 'Retirer' : 'Priorité', detail: presse ? 'Avant le reste.' : 'Avant les autres travaux.', sorte: presse ? 'demandee' : 'proposee', dit: () => (presse ? 'Ce n’est plus une priorité.' : 'Ce sera fait en premier.'), ordre: (x) => prioriserPre(x, id, presse ? 2 : 3) },
      ...(p.phase === 'seche' || p.phase === 'sec' ? [] : [{ id: 'pre-enlever', nom: 'Ne plus le garder en foin', bouton: 'Enlever', detail: 'L’herbe redevient de l’herbe.', sorte: 'proposee' as const, dit: () => 'Ce n’est plus un pré à foin.', ordre: (x: EtatJeu) => supprimerPre(x, id) }]),
      ...(ici ? [{ id: 'ici', nom: 'Aller ici', bouton: 'Y aller', detail: 'Il s’y rend, puis reprend ce qu’il faisait.', sorte: 'proposee' as const, ordre: (x: EtatJeu) => allerA(x, ici) }] : []),
    ],
  };
}

// ───────────────────────────── La page Royaume ─────────────────────────────

/** Une ligne par sorte et par enclos, et une par pré, pour Biens › Bêtes. */
export interface LigneBasseCour { id: string; nom: string; phrase: string; refus?: string; part: number; ou: Vec; icone: 'sabot' | 'foin' | 'poule' }
export function basseCour(etat: EtatJeu): LigneBasseCour[] {
  const v = etat.simulation?.elevage && (etat.simulation.elevage.enclos.length || etat.simulation.elevage.pres.length) ? lireElevage(etat) : null;
  if (!v) return [];
  const ou = (q: Vec): Vec => ({ x: Math.round(q.x), y: Math.round(q.y) });
  return [
    ...v.enclos.flatMap((e): LigneBasseCour[] => (e.troupes.length ? e.troupes.map((t) => ({
      id: `${e.id}/${t.espece}`, nom: t.dit.charAt(0).toUpperCase() + t.dit.slice(1), icone: 'poule' as const, part: Math.round(Math.min(t.ventre, t.forme) * 20) / 20, ou: ou(e),
      phrase: [t.phrase, t.parJour ? `${unChiffre(t.parJour.quantite)} œuf${s(t.parJour.quantite)} par jour.` : '', e.aRamasser[0]?.ressource === 'oeufs' && t.parJour ? `${nombre(e.aRamasser[0].quantite)} à ramasser.` : ''].filter(Boolean).join(' '),
      ...(t.malade !== undefined || t.ventre < 0.4 ? { refus: t.phrase } : !e.ferme ? { refus: 'La clôture est ouverte.' } : e.dehors ? { refus: `${e.dehors} sans place au poulailler.` } : {}),
    })) : [{ id: e.id, nom: 'Enclos vide', phrase: `De quoi loger ${direContenance(e.surface)}.`, part: 0, ou: ou(e), icone: 'poule' as const }])),
    ...v.pres.map((p): LigneBasseCour => ({ id: p.id, nom: `Pré à foin, ${nombre(p.cases.length)} m²`, phrase: p.phrase, part: Math.round(p.avancement * 20) / 20, ou: ou(p), icone: 'foin' })),
  ];
}
