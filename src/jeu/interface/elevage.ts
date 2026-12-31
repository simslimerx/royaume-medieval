import { avecSonNom } from './lieux';
import { RUCHES } from '../../simulation/donnees/elevage';
import { enTemps, heuresPour } from './temps';
import type { IdRessource } from '../../donnees/ressources';
import { ficheExterieur } from '../../donnees/exterieur';
import { nombre, quantiteEnClair } from '../../economie';
import type { Vec } from '../../rendu/contrat';
import type { EtatJeu } from '../contrat';
import type { Fiche, InfoFiche, LigneFiche } from './fiches';
import { type EspeceElevage, type VueEnclos, type VuePre, type VueRuche, type VueTroupe, BETAIL, COUPLE, ELEVAGE, ETABLE, FUMIER, ID_JOUEUR, MONTREES, POULAILLER, PRE, allerA, annulerOrdres, candidatEnclos, creerEnclos, direContenance, enclosA, etablesDe, fumerChamp, garderBetes, lireElevage, lireRuche, menerBoucher, nommerBetes, ordonner, prioriserPre, reglerEnclos, retirerEnclos, supprimerPre, vendreVolaille } from './lectures';

/**
 * L'enclos, le poulailler et le pré à foin dans les petits menus d'Agir. Tout vient des règles (`lireElevage`) ; chaque bouton porte sa commande.
 * Sans élément de page. Réglage éteint : rien ne répond ici.
 */
const s = (n: number): string => (n > 1 ? 's' : '');
const jauge = (id: string, nom: string, part: number, detail: string, court = `${Math.round(part * 100)} %`): LigneFiche => ({ id, nom, bouton: '', detail, sorte: 'etat', avancement: Math.max(0, Math.min(1, part)), court });
const unChiffre = (n: number): string => n.toLocaleString('fr-FR', { maximumFractionDigits: 1 });
const majuscule = (t: string): string => t.charAt(0).toUpperCase() + t.slice(1);
const estBetail = (e: EspeceElevage): boolean => BETAIL.includes(e);
/** « malades », « affaiblies » : comme la bête. */
const accord = (t: Pick<VueTroupe, 'espece' | 'adultes' | 'petits'>, mot: string): string => `${mot}${ELEVAGE[t.espece].feminin ? 'e' : ''}${s(tetes(t))}`;
const tetes = (t: Pick<VueTroupe, 'adultes' | 'petits'>): number => t.adultes + t.petits;
const un = (e: EspeceElevage): string => `${ELEVAGE[e].feminin ? 'une' : 'un'} ${ELEVAGE[e].nom}`;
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
  if (c.enclosId) return [VOIR(c.enclosId, c.raison!)];
  const l = { id: 'enclos-faire', nom: 'En faire un enclos', bouton: 'Faire' };
  return [c.possible ? { ...l, sorte: 'proposee', court: `${nombre(c.surface)}\u00a0m²`, detail: `${nombre(c.surface)} m² : de quoi loger ${direContenance(c.surface)}.`, ordre: (e) => creerEnclos(e, p), dit: () => `C’est un enclos : ${direContenance(c.surface)} y tiendraient. Le marchand vend des bêtes.` }
    : { ...l, sorte: 'refusee', detail: c.raison ?? '', ...(c.court && { court: c.court }) }];
}
const VOIR = (enclosId: string, detail = 'Ses bêtes, et ce qu’il faut y faire.'): LigneFiche => ({ id: 'enclos-voir', nom: 'Voir l’enclos', bouton: 'Voir', detail, sorte: 'proposee', vers: { enclosId } });
/** La clôture touchée entoure-t-elle un enclos, ou de quoi en faire un ? On regarde de part et d'autre du doigt. */
export function closAupres(etat: EtatJeu, p: Vec): LigneFiche[] {
  if (!etat.simulation?.elevage) return [];
  for (const [dx, dy] of [[0, 0.9], [0, -0.9], [0.9, 0], [-0.9, 0]] as const) {
    const q = { x: p.x + dx, y: p.y + dy };
    const id = enclosA(etat, q);
    if (id) return [VOIR(id)];
    const l = lignesClos(etat, q);
    if (l.length) return l;
  }
  return [];
}

// ───────────────────────────── L'enclos ─────────────────────────────

const suivi = (etat: EtatJeu, cle: string): boolean => !!etat.simulation?.personnes.find((p) => p.id === ID_JOUEUR)?.ordres.some((o) => o.cle === cle);
/** Ce qu'il y a à y faire maintenant : ramasser, ou donner le grain. */
export function ligneSoins(etat: EtatJeu, e: VueEnclos): LigneFiche[] {
  if (!e.tetes && !e.aRamasser.length) return [];
  const [r] = e.aRamasser;
  const lait = e.aRamasser.find((x) => x.ressource === 'lait');
  const l = lait ? { id: 'enclos-soin', nom: `Traire ${enMots('lait', lait.quantite)}`, bouton: 'Traire', donne: 'lait' as const, court: nombre(Math.round(lait.quantite * 10) / 10) } : r ? { id: 'enclos-soin', nom: `Ramasser ${enMots(r.ressource, r.quantite)}`, bouton: 'Ramasser', donne: r.ressource, court: r.ressource === 'oeufs' ? nombre(r.quantite) : '' } : { id: 'enclos-soin', nom: 'S’en occuper', bouton: 'Y aller', ...(e.betail && { donne: 'fourrage' as const }) };
  if (!e.cle) return [{ ...l, sorte: 'refusee', detail: 'C’est déjà fait pour aujourd’hui.', court: 'Fait' }];
  if (suivi(etat, e.cle)) return [{ ...l, bouton: 'Arrêter', sorte: 'demandee', detail: 'Il s’en charge.', ordre: (x) => annulerOrdres(x, ID_JOUEUR) }];
  const cle = e.cle;
  const temps = enTemps(Math.max(0.1, heuresPour(etat, { genre: 'soigner', cle }, e.heures)));
  return [{ ...l, sorte: 'proposee', sous: temps, detail: `${e.betail ? 'Le foin, l’eau, la litière et la traite' : 'Le grain, l’eau, la litière et les nids'} : ${temps}.`, dit: () => 'Il y va.', ordre: (x) => ordonner(x, ID_JOUEUR, { genre: 'reprendre', cle }) }];
}
/** La tonte et le boucher : ce qui attend, à faire tout de suite. Un éleveur s'en charge sans qu'on le lui dise. */
function lignesTroupeau(etat: EtatJeu, e: VueEnclos): LigneFiche[] {
  const faire = (l: Pick<LigneFiche, 'id' | 'nom' | 'bouton' | 'detail'> & Partial<LigneFiche>, cle: string): LigneFiche => (suivi(etat, cle) ? { ...l, bouton: 'Arrêter', sorte: 'demandee', detail: 'Il s’en charge.', ordre: (x) => annulerOrdres(x, ID_JOUEUR) } : { ...l, sorte: 'proposee', dit: () => 'Il y va.', ordre: (x) => ordonner(x, ID_JOUEUR, { genre: 'reprendre', cle }) });
  const tonte = e.tonte ? enTemps(heuresPour(etat, { genre: 'tondre', cle: e.tonte.cle }, e.tonte.nombre * ELEVAGE.mouton.parAn!.heures! * (1 - e.tonte.part))) : '';
  return [
    ...(e.tonte ? [faire({ id: 'enclos-tonte', nom: `Tondre ${nommerBetes('mouton', e.tonte.nombre)}`, bouton: 'Tondre', sous: `${majuscule(enMots('laine', e.tonte.laine))}, ${tonte}`, detail: `${majuscule(enMots('laine', e.tonte.laine))}, en ${tonte}.`, donne: 'laine', ...(e.tonte.part > 0 && { avancement: e.tonte.part }) }, e.tonte.cle)] : []),
    ...(e.boucherie ? [faire({ id: 'enclos-boucher', nom: 'Aller chez le boucher', bouton: 'Y aller', detail: `${e.boucherie.nombre} bête${s(e.boucherie.nombre)} l’attend${e.boucherie.nombre > 1 ? 'ent' : ''}.`, donne: 'viande' }, e.boucherie.cle)] : []),
  ];
}
/** Une bête de plus chez le boucher ; et, tant qu'il ne l'a pas prise, on peut encore changer d'avis. */
function lignesBoucher(e: VueEnclos, id: string): LigneFiche[] {
  return e.troupes.filter((t) => estBetail(t.espece) && t.adultes).flatMap((t): LigneFiche[] => {
    const f = ELEVAGE[t.espece];
    const donne = Object.entries(f.boucherie).map(([r, q]) => quantiteEnClair(r as IdRessource, q!)).join(', ');
    const n = t.abattre ?? 0;
    return [
      ...(n < t.adultes ? [{ id: `boucher-${t.espece}`, nom: `${majuscule(un(t.espece))} chez le boucher`, bouton: 'Mener', sous: majuscule(donne), detail: `Porte fermée. On en tire ${donne}.`, donne: 'viande' as const, sorte: 'proposee' as const, dit: () => 'L’éleveur s’en charge ; sans éleveur, dis à ton personnage d’y aller.', ordre: (x: EtatJeu) => menerBoucher(x, id, t.espece) }] : []),
      ...(n ? [{ id: `boucher-garder-${t.espece}`, nom: `Garder ${un(t.espece)}`, bouton: 'Garder', detail: `${nommerBetes(t.espece, n)} attend${n > 1 ? 'ent' : ''} le boucher.`, court: `${n} l’attend${n > 1 ? 'ent' : ''}`, sorte: 'demandee' as const, dit: () => `On ${f.feminin ? 'la' : 'le'} garde.`, ordre: (x: EtatJeu) => menerBoucher(x, id, t.espece, -1) }] : []),
    ];
  });
}
/** De quoi leur donner à manger : garnir la mangeoire ou le râtelier. Vide : il n'y en a pas, ils sont pleins, ou les réserves sont vides. */
export function lignesMangeoire(etat: EtatJeu, e: VueEnclos): LigneFiche[] {
  for (const id of e.mangeoires) {
    const cle = `d:elevage/mangeoire/${id}`;
    if (suivi(etat, cle)) return [{ id: 'mangeoire', nom: 'Garnir la mangeoire', bouton: 'Arrêter', detail: 'Il s’en charge.', sorte: 'demandee', ordre: (x) => annulerOrdres(x, ID_JOUEUR) }];
    if (ordonner(etat, ID_JOUEUR, { genre: 'reprendre', cle }).ok) return [{ id: 'mangeoire', nom: 'Garnir la mangeoire', bouton: 'Garnir', detail: 'Il y porte du grain ou du foin de tes réserves.', sorte: 'proposee', dit: () => 'Il y porte de quoi manger.', ordre: (x) => ordonner(x, ID_JOUEUR, { genre: 'reprendre', cle }) }];
  }
  return [];
}
function infosEnclos(e: VueEnclos): InfoFiche[] {
  if (!e.tetes) return [{ texte: `De quoi loger ${direContenance(e.surface)}.` }, { texte: e.surface >= 2 * ELEVAGE.mouton.prairie ? 'Le marchand ambulant vend des volailles, des moutons, des chèvres, des cochons et des vaches.' : 'Le marchand ambulant vend des poules et des oies.' }];
  const nourri = (ressource: 'ble' | 'fourrage'): string => (ressource === 'ble' ? 'Grain pour l’hiver' : 'Foin pour l’hiver');
  return [
    ...(e.depart ? [{ texte: e.depart, ton: 'manque' as const }] : []),
    ...soucis(e).map((x) => ({ texte: x.phrase, ton: 'manque' as const })),
    ...e.troupes.flatMap((t): InfoFiche[] => [
      { texte: t.dit, etat: allure(t), ton: allure(t) === BIEN ? 'bon' : 'manque' },
      ...(t.parJour ? [{ ressource: t.parJour.ressource, texte: `${t.adultes > 1 ? 'Donnent' : 'Donne'} ${parJour(t.parJour)} par jour` }] : []),
      ...(t.parAn && t.parAn.quantite ? [{ ressource: t.parAn.ressource, texte: `${t.adultes > 1 ? 'Donneront' : 'Donnera'} ${enMots(t.parAn.ressource, t.parAn.quantite)}`, etat: t.laine === 'a_tondre' ? 'À tondre' : QUAND[t.parAn.saison], ...(t.laine === 'a_tondre' && { ton: 'bon' as const }) }] : []),
      ...(t.petits ? [{ texte: `${nommerBetes(t.espece, t.petits, true)} : grand${s(t.petits)} dans ${t.grands} jour${s(t.grands ?? 1)}` }] : []),
    ]),
    ...(e.tetes > e.betail || e.lits ? [{ texte: `${e.lits} place${s(e.lits)} au poulailler`, ...(e.dehors ? { etat: `${e.dehors} dehors`, ton: 'manque' as const } : { etat: e.tetes - e.betail === 1 ? 'À l’abri' : 'Toutes à l’abri', ton: 'bon' as const }) }] : []),
    ...(e.betail || e.etable.surface ? [{ texte: e.etable.surface ? `${nombre(e.etable.surface)} m² d’étable` : 'Pas d’étable', ...(e.betailDehors ? { etat: `${e.betailDehors} dehors`, ton: 'manque' as const } : { etat: `${nombre(e.etable.libre)} m² libres`, ton: 'bon' as const }) }] : []),
    ...(e.betail ? [{ texte: `Fumier : ${e.fumier} charge${s(e.fumier)}`, etat: 'pour tes champs' }] : []),
    ...e.hiver.map((h) => ({ ressource: h.ressource, texte: nourri(h.ressource), etat: `${nombre(Math.floor(h.la))} sur ${nombre(Math.ceil(h.voulu))}`, ton: h.la >= h.voulu - 0.5 ? 'bon' as const : 'manque' as const })),
    ...([['troupeaux', e.betail], ['volailles', e.tetes - e.betail]] as const).flatMap(([quoi, n]) => (n > MONTREES[quoi] ? [{ texte: `À l’image, on en voit ${MONTREES[quoi]} au plus : les ${nombre(n)} sont bien là.` }] : [])),
    { texte: 'Herbe à brouter', etat: `${Math.round(e.herbe * 100)} %` },
    { texte: e.soigne === undefined ? 'Personne ne s’en est encore occupé.' : e.soigne < 1 ? 'On vient de s’en occuper.' : e.soigne < 48 ? `On s’en est occupé il y a ${Math.round(e.soigne)} h.` : `Personne ne s’en occupe depuis ${Math.floor(e.soigne / 24)} jours.` },
  ];
}
const QUAND = { printemps: 'au printemps', ete: 'à l’été', automne: 'à l’automne', hiver: 'à l’hiver' } as const;
const parJour = (d: { ressource: IdRessource; quantite: number }): string => (d.ressource === 'oeufs' ? `${unChiffre(d.quantite)} œuf${s(d.quantite)}` : `${unChiffre(d.quantite)} seau${d.quantite > 1 ? 'x' : ''} de lait`);
const BIEN = 'En forme';
/** Comment va cette sorte de bête, en deux mots, accordés. */
const allure = (t: VueTroupe): string => (t.malade !== undefined ? `Malade${s(tetes(t))}` : t.ventre < 0.4 ? (tetes(t) > 1 ? 'Ont faim' : 'A faim') : t.forme < 0.6 ? accord(t, 'Affaibli') : BIEN);
/** Ce qui ne va pas, le plus pressant d'abord ; `bref` : pour le petit menu. */
function soucis(e: VueEnclos): { bref: string; phrase: string }[] {
  if (!e.tetes) return e.ferme ? (e.acces ? [] : [{ bref: 'Plus de portail', phrase: 'Il n’a plus de portail : personne ne peut y entrer.' }]) : [{ bref: 'Clôture ouverte', phrase: 'La clôture est ouverte : répare-la.' }];
  const dehors = e.tetes - e.betail > 0 ? e.dehors : 0;
  return [
    ...(e.ferme ? [] : [{ bref: 'Clôture ouverte', phrase: 'La clôture est ouverte : répare-la. On peut toujours nourrir les bêtes.' }]),
    ...(e.acces ? [] : [{ bref: 'Plus de portail', phrase: 'Plus de portail : personne ne peut entrer soigner les bêtes. Poses-en un dans la clôture.' }]),
    ...(e.renard !== undefined ? [{ bref: 'Traces de renard', phrase: `Des traces de renard : il faut un poulailler${e.lits ? ' de plus' : ''}, ou un chien, ${e.renard <= 1 ? 'avant cette nuit' : `avant ${Math.ceil(e.renard)} nuits`}.` }]
      : dehors && !e.chien ? [{ bref: '', phrase: `${dehors} volaille${s(dehors)} ${dehors > 1 ? 'dorment' : 'dort'} dehors : un poulailler en loge ${POULAILLER.places}.` }] : []),
    ...(e.betailDehors ? [{ bref: '', phrase: e.etable.surface ? `${e.betailDehors} n’${e.betailDehors > 1 ? 'ont' : 'a'} pas de place à l’étable pour l’hiver.` : 'Pour l’hiver, il faut une étable : une pièce couverte contre l’enclos, avec un râtelier à foin.' }] : []),
  ];
}
/** Deux ou trois lignes sous le titre du petit menu : le souci s'il y en a un, puis comment vont les bêtes. */
function resumer(e: VueEnclos): string {
  const [souci] = [...(e.depart ? [{ bref: `Départ ${/^Demain/.test(e.depart) ? 'demain' : 'aujourd’hui'}` }] : []), ...soucis(e).filter((x) => x.bref)];
  if (!e.tetes) return `${souci ? `${souci.bref}. ` : ''}Vide : de quoi loger ${direContenance(e.surface)}.`;
  const bete = (t: VueTroupe): string => nommerBetes(t.espece, t.adultes || t.petits, !t.adultes);
  const mal = e.troupes.filter((t) => allure(t) !== BIEN);
  const debut = souci ? `${souci.bref}. ` : '';
  if (!mal.length) return `${debut}${e.troupes.length > 2 ? `${e.tetes} bêtes` : e.troupes.map(bete).join(', ')} en forme.`;
  // Trois sortes ou plus : leur nombre suffit, « Détails » dit le reste.
  if (mal.length > 2) return `${debut}${mal.length} sortes de bêtes à soigner.`;
  return debut + (mal[1] && allure(mal[0]!) === allure(mal[1]) ? `${allure(mal[0]!)} : ${mal.map(bete).join(', ')}.` : mal.map((t) => `${allure(t)} : ${bete(t)}.`).join(' '));
}
/** Trois façons de faire, l'une après l'autre au toucher. */
const SURPLUS = {
  eleveur: { nom: 'En trop : vendues', detail: 'Qui s’en occupe vend celles qui dépassent au marchand, les jeunes mâles d’abord ; aux premiers froids, le reste va à la cuisine. Jamais une mère pleine ou qui allaite.', dit: 'Celles qui dépassent seront vendues au marchand.', suite: 'cuisine' },
  cuisine: { nom: 'En trop : à la cuisine', detail: 'Une par jour au plus, tant qu’il y en a trop. Rien n’est vendu. Jamais une mère pleine ou qui allaite.', dit: 'Celles qui dépassent iront à la cuisine, une par jour.', suite: 'naissances' },
  naissances: { nom: 'En trop : aucune naissance', detail: 'Au nombre voulu, il n’en naît plus. Rien n’est vendu.', dit: 'Au nombre voulu, il n’en naîtra plus.', suite: 'eleveur' },
} as const;
/** Ce qui part demain, et de quoi dire non : en premier, tant que c'est annoncé. */
const ligneDepart = (e: VueEnclos): LigneFiche[] => (e.depart ? [{ id: 'garder-depart', nom: 'Garder celles qui partent', bouton: 'Garder', sous: `Départ ${/^Demain/.test(e.depart) ? 'demain' : 'aujourd’hui'}`, detail: e.depart, sorte: 'proposee', dit: () => 'On les garde.', ordre: (x) => garderBetes(x, e.id) }] : []);
/** Le réglage de l'enclos : combien garder de chaque sorte (un petit menu chacune), et que faire des autres. */
function lignesReglage(e: VueEnclos): LigneFiche[] {
  if (!e.tetes) return [];
  return [
    ...e.troupes.map((t): LigneFiche => ({ id: `garder-${t.espece}`, nom: `${t.nom} à garder`, bouton: 'Régler', court: t.garder === undefined ? 'sans limite' : nombre(t.garder), sorte: 'proposee', vers: { enclosId: e.id, garder: t.espece },
      detail: t.garder === undefined ? 'Autant qu’il y a de place.' : `${nommerBetes(t.espece, t.garder)}. Les petits ne comptent qu’une fois grands.` })),
    ...(e.troupes.some((t) => t.garder !== undefined) ? [{ id: 'surplus', nom: SURPLUS[e.surplus].nom, bouton: 'Changer', sous: e.enTrop ? `${e.enTrop} en trop` : 'Aucune en trop', sorte: 'proposee' as const,
      detail: SURPLUS[e.surplus].detail, dit: () => SURPLUS[SURPLUS[e.surplus].suite].dit, ordre: (x: EtatJeu) => reglerEnclos(x, e.id, { surplus: SURPLUS[e.surplus].suite }) }] : []),
  ];
}
/** Combien garder d'une sorte. Le premier choix est ce que l'on a : il ne fait partir personne. */
export function ficheGarder(etat: EtatJeu, id: string, espece: EspeceElevage): Fiche | null {
  const e = vueEnclos(etat, id);
  const t = e?.troupes.find((x) => x.espece === espece);
  if (!e || !t) return null;
  const la = Math.max(COUPLE, t.adultes);
  const n = t.garder ?? la;
  const change = (cle: string, garder: number | null): LigneFiche => {
    const partent = garder === null || e.surplus === 'naissances' ? 0 : Math.max(0, t.adultes - (t.abattre ?? 0) - garder);
    return { id: cle, nom: garder === null ? 'Autant qu’il y a de place' : `En garder ${nombre(garder)}`, bouton: 'Régler', sorte: 'proposee', ...(garder === (t.garder ?? null) && { choisie: true as const }), sous: partent ? `${partent} partir${partent > 1 ? 'ont' : 'a'} plus tard` : 'Aucune ne part',
      detail: partent ? 'Celles qui dépassent partiront plus tard, et tu en seras prévenu la veille.' : 'Aucune ne part.', dit: () => (garder === null ? 'On en garde autant qu’il y a de place.' : `On en gardera ${nombre(garder)}.${partent ? ' Tu seras prévenu la veille d’un départ.' : ''}`), ordre: (x) => reglerEnclos(x, id, { garder: { [espece]: garder } }) };
  };
  return {
    titre: `${t.nom} à garder`, details: null, sansPause: true, infos: [],
    resume: `${majuscule(t.dit)}. ${t.petits ? 'Les petits ne comptent qu’une fois grands. ' : ''}Il reste toujours un couple.`,
    lignes: [change('garder-ici', n), change('garder-plus', n + 1), ...(n > COUPLE ? [change('garder-moins', n - 1)] : []), ...(n !== la && n + 1 !== la && n - 1 !== la ? [change('garder-la', la)] : []), change('garder-tout', null)],
  };
}
/** `ouvert` : le toit du poulailler. `poulaillerId` : c'est lui que l'on a touché. */
export function ficheEnclos(etat: EtatJeu, id: string, { ici, ouvert }: { ici?: Vec; ouvert?: boolean } = {}, poulaillerId?: string): Fiche | null {
  const e = vueEnclos(etat, id);
  if (!e) return null;
  const pose = poulaillerId ?? e.poulaillers[0];
  const lignes: LigneFiche[] = [
    ...ligneDepart(e), ...ligneSoins(etat, e), ...lignesTroupeau(etat, e), ...lignesMangeoire(etat, e),
    ...(e.tetes ? [{ id: 'tous-les-jours', nom: e.tousLesJours ? 'Il s’en occupe chaque jour' : 'S’en occuper chaque jour', bouton: e.tousLesJours ? 'Ne plus' : 'Chaque jour', detail: e.tousLesJours ? 'Ton personnage y va de lui-même.' : 'Un éleveur à ta solde le fait sans qu’on le lui dise.', court: e.tousLesJours ? 'Oui' : 'Non', sorte: e.tousLesJours ? 'demandee' as const : 'proposee' as const, dit: () => (e.tousLesJours ? 'Il ne le fera plus que sur ton ordre.' : 'Il s’en occupera chaque jour.'), ordre: (x: EtatJeu) => reglerEnclos(x, id, { tousLesJours: !e.tousLesJours }) }] : []),
    ...(pose || e.etable.maisons.length ? [{ id: 'toit', nom: ouvert ? 'Refermer le toit' : 'Voir dedans', bouton: ouvert ? 'Fermer' : 'Ouvrir', detail: pose && e.etable.maisons.length ? 'Le poulailler et l’étable.' : pose ? 'Le toit du poulailler.' : 'Le toit de l’étable.', sorte: 'proposee' as const, geste: 'toit' as const }] : []),
    ...lignesReglage(e),
    ...e.troupes.filter((t) => t.adultes).map((t): LigneFiche => {
      const r = vendreVolaille(etat, id, t.espece);
      const l = { id: `vendre-${t.espece}`, nom: `Vendre ${un(t.espece)}`, bouton: 'Vendre' };
      return r.ok ? { ...l, sorte: 'proposee', court: `${Math.floor(ELEVAGE[t.espece].prix / 2)} pièces`, detail: `Le marchand en donne ${Math.floor(ELEVAGE[t.espece].prix / 2)} pièces.`, dit: () => (ELEVAGE[t.espece].feminin ? 'Vendue.' : 'Vendu.'), ordre: (x) => vendreVolaille(x, id, t.espece) } : { ...l, sorte: 'refusee', detail: r.raison };
    }).filter((l) => l.sorte !== 'refusee'),
    ...lignesBoucher(e, id),
    ...(e.tetes ? [] : [{ id: 'enclos-retirer', nom: 'Ne plus en faire un enclos', bouton: 'Retirer', detail: 'La clôture reste.', sorte: 'proposee' as const, ...(avecSonNom(etat, `enclos/${id}`) && { question: { titre: 'Ne plus en faire un enclos ?', texte: `La clôture reste.${avecSonNom(etat, `enclos/${id}`)}` } }), dit: () => 'Ce n’est plus un enclos : la clôture reste.', ordre: (x: EtatJeu) => retirerEnclos(x, id) }]),
    ...(ici ? [{ id: 'ici', nom: 'Aller ici', bouton: 'Y aller', detail: 'Il s’y rend, puis reprend ce qu’il faisait.', sorte: 'proposee' as const, ordre: (x: EtatJeu) => allerA(x, ici) }] : []),
  ];
  return {
    titre: poulaillerId ? 'Poulailler' : e.nom, avance: { texte: `Place prise : ${nombre(e.pris)} m² sur ${nombre(e.surface)}`, part: Math.min(1, e.pris / Math.max(1, e.surface)) }, resume: resumer(e),
    infos: infosEnclos(e), lignes: e.tetes ? [...lignes.slice(0, 1), jauge('herbe', 'Herbe', e.herbe, 'Ce qui reste à brouter dans l’enclos.'), ...lignes.slice(1)] : lignes,
  };
}
/** La maison touchée est-elle une étable ? Son enclos, et ce qu'elle loge. */
export function infosEtable(etat: EtatJeu, maisonId: string): { titre: string; infos: InfoFiche[]; lignes: LigneFiche[] } | null {
  const e = etat.simulation?.elevage?.enclos.length && etat.meubles.some((f) => f.type === ETABLE.ratelier) ? lireElevage(etat)?.enclos.find((x) => x.etable.maisons.includes(maisonId)) : undefined;
  if (!e) return null;
  const surface = Math.floor(etablesDe(etat, e.id).filter((x) => x.maisonId === maisonId).reduce((n, x) => n + x.surface, 0));
  const place = (x: EspeceElevage): string => nommerBetes(x, Math.floor(surface / ELEVAGE[x].place));
  return { titre: 'Étable', infos: [{ texte: `${nombre(surface)} m² : de quoi loger ${place('vache')}, ou ${place('mouton')}.` }], lignes: [VOIR(e.id)] };
}
/** « Fumer ce champ », dès qu'un troupeau a fait un tas. */
export function lignesFumier(etat: EtatJeu, parcelleId: string): { lignes: LigneFiche[]; infos: InfoFiche[] } {
  const p = etat.simulation?.parcelles.find((x) => x.id === parcelleId);
  if (!p || !(p.fumer || p.fume || etat.simulation?.elevage?.enclos.some((e) => (e.fumier ?? 0) > 0))) return { lignes: [], infos: [] };
  const plus = `+${Math.round((FUMIER.recolte - 1) * 100)} %`;
  const charges = Math.max(1, Math.ceil(p.surface / FUMIER.couvre));
  return {
    infos: p.fume ? [{ texte: 'La terre est fumée', etat: plus, ton: 'bon' }] : [],
    lignes: [{ id: 'fumer', nom: p.fumer ? 'Fumé chaque année' : 'Fumer ce champ', bouton: p.fumer ? 'Ne plus' : 'Fumer', sous: `${charges} charge${s(charges)}, ${plus} à la récolte`, detail: p.fumer ? 'On y répand le fumier du troupeau avant chaque récolte.' : `${charges} charge${s(charges)} de fumier : la récolte suivante donne ${Math.round((FUMIER.recolte - 1) * 100)} % de plus.`, sorte: p.fumer ? 'demandee' : 'proposee', dit: () => (p.fumer ? 'On n’y mettra plus de fumier.' : 'On y mettra du fumier avant chaque récolte.'), ordre: (x) => fumerChamp(x, parcelleId, !p.fumer) }],
  };
}
/** Le râtelier d'une étable, touché toit ouvert : on parle de l'enclos. */
export function ficheRatelier(etat: EtatJeu, meuble: { id: string; type: string }, touche: { ici?: Vec; ouvert?: boolean }): Fiche | null {
  const e = meuble.type === ETABLE.ratelier && etat.simulation?.elevage?.enclos.length ? lireElevage(etat)?.enclos.find((x) => x.mangeoires.includes(meuble.id)) : undefined;
  return e ? ficheEnclos(etat, e.id, touche) : null;
}
/** Un poulailler ou une mangeoire que l'on touche : on parle de l'enclos ; hors d'un enclos, on dit où il servirait. */
export function ficheBasseCour(etat: EtatJeu, objet: { id: string; type: string; x: number; y: number }, touche: { ici?: Vec; ouvert?: boolean }): Fiche | null {
  if (!etat.simulation?.elevage || (objet.type !== POULAILLER.type && objet.type !== 'mangeoire')) return null;
  // La clôture ouverte, il est encore au même enclos, même loin du milieu.
  const id = enclosA(etat, objet) ?? lireElevage(etat)?.enclos.find((e) => !e.ferme && [...e.poulaillers, ...e.mangeoires].includes(objet.id))?.id;
  if (id) return objet.type === POULAILLER.type ? ficheEnclos(etat, id, touche, objet.id) : ficheEnclos(etat, id, touche);
  if (objet.type !== POULAILLER.type) return null;
  return { titre: 'Poulailler', resume: 'Vide, et hors d’un enclos.', infos: [{ texte: 'Il est vide.' }, { texte: 'Entoure-le d’une clôture fermée, avec un portail : tiens ensuite le doigt sur l’herbe, « En faire un enclos ».' }], lignes: [...lignesClos(etat, { x: objet.x, y: objet.y + 1.6 }), ...(touche.ici ? [{ id: 'ici', nom: 'Aller ici', bouton: 'Y aller', detail: 'Il s’y rend, puis reprend ce qu’il faisait.', sorte: 'proposee' as const, ordre: (x: EtatJeu) => allerA(x, touche.ici!) }] : [])] };
}

// ───────────────────────────── Les ruches ─────────────────────────────

const enListe = (c: object): string[] => (Object.entries(c) as [IdRessource, number][]).map(([x, q]) => quantiteEnClair(x, q));
/** Une ruche touchée : ce qu'elle donne, quand, et la récolter. */
export function ficheRuche(etat: EtatJeu, id: string, { ici }: { ici?: Vec } = {}): Fiche | null {
  const r = etat.simulation?.elevage ? lireRuche(etat, id) : null;
  if (!r) return null;
  const l = { id: 'ruche', nom: 'Récolter la ruche', bouton: 'Récolter', donne: 'miel' as const };
  const { cle } = r;
  // C'est ton personnage qui ira : ce qu'il en tirera, lui, et en combien de temps ; un apiculteur en tire davantage.
  const objet = etat.exterieurs.find((x) => x.id === id)!;
  const sait = etat.simulation!.personnes.find((p) => p.id === ID_JOUEUR)?.metiers.apiculteur !== undefined;
  const donne = sait || r.avecLeMetier ? r.donne : (RUCHES[objet.type]?.sans ?? r.donne);
  const temps = enTemps(heuresPour(etat, { genre: 'recolter_ruche', ...(cle && { cle }) }, r.heures * (1 - r.part)));
  const faire: LigneFiche[] = !cle ? [] : suivi(etat, cle) ? [{ ...l, bouton: 'Arrêter', sorte: 'demandee', detail: 'Il s’en charge.', ordre: (x) => annulerOrdres(x, ID_JOUEUR) }]
    : [{ ...l, sorte: 'proposee', sous: [...enListe(donne), temps].join(', '), detail: `${enListe(donne).join(' et ')}, en ${temps}.`, dit: () => 'Il y va.', ...(r.part > 0 && { avancement: r.part }), ordre: (x) => ordonner(x, ID_JOUEUR, { genre: 'reprendre', cle }) }];
  const dire = (c: VueRuche['donne']): InfoFiche[] => (Object.entries(c) as [IdRessource, number][]).map(([ressource, q]) => ({ ressource, texte: quantiteEnClair(ressource, q), etat: r.etat === 'pleine' ? 'À prendre' : 'Par an' }));
  const mieux = sait ? '' : enListe(r.avecLeMetier ?? (donne === r.donne ? {} : r.donne)).join(' et ');
  const phrase = donne === r.donne || r.etat !== 'pleine' ? r.phrase : `Elle est pleine : ${enListe(donne).join(' et ')}.`;
  return {
    titre: ficheExterieur(objet.type)?.nom ?? 'Ruche', resume: phrase, infos: [{ texte: phrase }, ...(r.etat === 'nue' ? [] : dire(donne)), ...(mieux ? [{ texte: `Un apiculteur en tire ${mieux}, sans un ordre.` }] : [])],
    lignes: [...faire, ...(ici ? [{ id: 'ici', nom: 'Aller ici', bouton: 'Y aller', detail: 'Il s’y rend, puis reprend ce qu’il faisait.', sorte: 'proposee' as const, ordre: (x: EtatJeu) => allerA(x, ici) }] : [])],
  };
}

// ───────────────────────────── Le pré à foin ─────────────────────────────

/** « Garder en foin » : le pinceau du terrain s'ouvre sur ce geste. */
export const lignePre = (etat: EtatJeu, id: string): LigneFiche[] => (etat.simulation?.elevage ? [{ id, nom: 'Garder un pré en foin', bouton: 'Peindre', court: 'pour les bêtes', donne: 'fourrage', detail: 'Peins de l’herbe sur ta terre : on la fauche deux fois l’an, elle sèche deux jours.', sorte: 'proposee', geste: 'terre' }] : []);
export function fichePre(etat: EtatJeu, id: string, { ici }: { ici?: Vec } = {}): Fiche | null {
  const p = vuePre(etat, id);
  if (!p) return null;
  const presse = p.priorite === 3;
  const { cle } = p;
  const l = { id: 'pre-faire', nom: p.phase === 'sec' || p.phase === 'seche' ? 'Mettre en bottes' : 'Faucher ce pré', bouton: p.phase === 'sec' || p.phase === 'seche' ? 'Botteler' : 'Faucher', donne: 'fourrage' as const };
  const essai = cle && ordonner(etat, ID_JOUEUR, { genre: 'reprendre', cle });
  return {
    titre: 'Pré à foin', resume: p.phrase, avance: { texte: p.phrase.replace(/\.$/, ''), part: p.avancement },
    infos: [{ ressource: 'fourrage', texte: `Donne ${quantiteEnClair('fourrage', Math.floor(p.bottes))}`, etat: 'par coupe' }, { texte: `${nombre(p.cases.length)} m²`, etat: `${p.coupes} coupe${s(p.coupes)} sur ${PRE.coupes} cette année` }],
    lignes: [
      ...(!cle || !essai ? [] : [suivi(etat, cle) ? { ...l, bouton: 'Arrêter', sorte: 'demandee' as const, detail: 'Il s’en charge.', avancement: p.avancement, ordre: (x: EtatJeu) => annulerOrdres(x, ID_JOUEUR) }
        : essai.ok ? { ...l, sorte: 'proposee' as const, sous: majuscule(quantiteEnClair('fourrage', Math.floor(p.bottes))), detail: 'Sinon, il s’en occupera de lui-même à son tour.', dit: () => 'Il y va.', ordre: (x: EtatJeu) => ordonner(x, ID_JOUEUR, { genre: 'reprendre', cle }) } : { ...l, sorte: 'refusee' as const, detail: essai.raison }]),
      { id: 'priorite', nom: presse ? 'En priorité' : 'Mettre en priorité', bouton: presse ? 'Retirer' : 'Priorité', detail: presse ? 'Avant le reste.' : 'Avant les autres travaux.', sorte: presse ? 'demandee' : 'proposee', dit: () => (presse ? 'Ce n’est plus une priorité.' : 'Ce sera fait en premier.'), ordre: (x) => prioriserPre(x, id, presse ? 2 : 3) },
      ...(p.phase === 'seche' || p.phase === 'sec' ? [] : [{ id: 'pre-enlever', nom: 'Ne plus le garder en foin', bouton: 'Enlever', detail: 'L’herbe redevient de l’herbe.', sorte: 'proposee' as const, question: { titre: 'Ne plus garder ce pré en foin ?', texte: 'Le foin qui y pousse est perdu, et cela ne s’annule pas.', fait: 'Ce n’est plus un pré à foin.' }, ordre: (x: EtatJeu) => supprimerPre(x, id) }]),
      ...(ici ? [{ id: 'ici', nom: 'Aller ici', bouton: 'Y aller', detail: 'Il s’y rend, puis reprend ce qu’il faisait.', sorte: 'proposee' as const, ordre: (x: EtatJeu) => allerA(x, ici) }] : []),
    ],
  };
}

// ───────────────────────────── La page Royaume ─────────────────────────────

/** Une ligne par sorte et par enclos, et une par pré, pour Biens › Bêtes. */
export interface LigneBasseCour { id: string; nom: string; phrase: string; refus?: string; part: number; ou: Vec; icone: 'sabot' | 'foin' | 'poule' }
/** « Foin pour l'hiver : 40 sur 60. » */
const foinDit = (e: VueEnclos): string => { const f = e.hiver.find((h) => h.ressource === 'fourrage'); return f ? `Foin pour l’hiver : ${nombre(Math.min(Math.floor(f.la), Math.ceil(f.voulu)))} sur ${nombre(Math.ceil(f.voulu))}.` : ''; };
export function basseCour(etat: EtatJeu): LigneBasseCour[] {
  const v = etat.simulation?.elevage && (etat.simulation.elevage.enclos.length || etat.simulation.elevage.pres.length) ? lireElevage(etat) : null;
  if (!v) return [];
  const ou = (q: Vec): Vec => ({ x: Math.round(q.x), y: Math.round(q.y) });
  return [
    ...v.enclos.flatMap((e): LigneBasseCour[] => {
      // Les nids sont à toutes : leurs œufs ne se disent qu'une fois.
      const oeufs = e.aRamasser.find((x) => x.ressource === 'oeufs')?.quantite;
      const pondeuse = e.troupes.find((t) => t.parJour?.ressource === 'oeufs') ?? e.troupes.find((t) => ELEVAGE[t.espece].parJour?.ressource === 'oeufs');
      // Le foin aussi est à toutes : il se dit une fois, avec la première qui en mange.
      const premiere = e.troupes.find((t) => estBetail(t.espece));
      return e.troupes.length ? e.troupes.map((t) => ({
      id: `${e.id}/${t.espece}`, nom: t.dit.charAt(0).toUpperCase() + t.dit.slice(1), icone: estBetail(t.espece) ? 'sabot' as const : 'poule' as const, part: Math.round(Math.min(t.ventre, t.forme) * 20) / 20, ou: ou(e),
      phrase: [t.phrase, t.parJour ? `${majuscule(parJour(t.parJour))} par jour.` : '', t.laine === 'a_tondre' ? 'Laine : à tondre.' : '', t === pondeuse && oeufs ? `${enMots('oeufs', oeufs)} à ramasser.` : '', t === premiere ? foinDit(e) : ''].filter(Boolean).join(' '),
      ...(t.malade !== undefined || t.ventre < 0.4 ? { refus: t.phrase } : !e.ferme ? { refus: 'La clôture est ouverte.' } : !e.acces ? { refus: 'Plus de portail : personne n’entre.' } : !estBetail(t.espece) && e.dehors ? { refus: `${e.dehors} sans place au poulailler.` } : estBetail(t.espece) && e.betailDehors ? { refus: `${e.betailDehors} sans place à l’étable.` } : {}),
      })) : [{ id: e.id, nom: 'Enclos vide', phrase: `De quoi loger ${direContenance(e.surface)}.`, part: 0, ou: ou(e), icone: 'poule' as const }];
    }),
    ...v.pres.map((p): LigneBasseCour => ({ id: p.id, nom: `Pré à foin, ${nombre(p.cases.length)} m²`, phrase: p.phrase, part: Math.round(p.avancement * 20) / 20, ou: ou(p), icone: 'foin' })),
  ];
}
