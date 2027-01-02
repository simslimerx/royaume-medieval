import { travailDeChasse } from './chasse';
import type { Vec } from '../../rendu/contrat';
import { type IdRessource, RESSOURCES } from '../../donnees/ressources';
import { ficheExterieur } from '../../donnees/exterieur';
import type { EtatJeu } from '../contrat';
import type { NomIcone } from './icones';
import { deLa } from './vivres';
import { lireRang } from './lectures';
import { aideAuChamp, pourquoiAttend, arbreDeLaCle, ATELIERS, type ActionOuvrage, actionDe, type Demande, direOuvrage, type IdRecetteFour, type Ordre, ID_JOUEUR, RECETTES_FOUR, TRAVAUX, veutFabriquer, lireEtages, lireElevage, lireEntrepots, lireFours, lireSciage, annulerOrdres, annulerTache, champs, chantierDe, chantiers, collets, culturesActives, gens, ordonner, ouvrageDuJoueur, recolteActive, tachesMarquees, voyageDuJoueur } from './lectures';
import { direNature, vent } from './nature';

/**
 * Ce que fait le personnage du joueur, et ce qui l'attend : le travail du moment, sa file d'ordres dans l'ordre où il la suivra, puis ce
 * qu'il fera de lui-même. Tout se lit dans la simulation ; rien n'est décidé ici. Sans DOM.
 */

export interface LigneFile {
  cle: string;
  icone: NomIcone;
  donne?: IdRessource;
  /** « Couper : hêtre ». */
  nom: string;
  /** Pourquoi cela attend. */
  detail?: string;
  ou?: Vec;
  /** 0..1 */
  part?: number;
  /** Sa place dans la file, à partir de 1 ; absent : il le fera de lui-même. */
  rang?: number;
  /** L'ordre derrière la ligne. */
  ordreId?: string;
}
export interface FileJoueur {
  maintenant: { nom: string; icone: NomIcone; donne?: IdRessource; part?: number; ou?: Vec; /** « Il va manger, puis il reprend. » */ avant?: string; /** L'ordre qu'il suit. */ suivi?: LigneFile };
  ensuite: LigneFile[];
  /** Sans ordre : dans un ordre qu'il choisit sur le moment. */
  apres: LigneFile[];
  /** Range-t-il de lui-même ce qui traîne, quand il n'a rien d'autre à faire ? La case à cocher. Absent : il ne sait pas encore ranger. */
  range?: boolean;
  /** Fabrique-t-il de lui-même ce qui manque aux entrepôts ? La seconde case. Absent comme la première. */
  fabrique?: boolean;
  /** Prend-il de lui-même le travail qui attend : champs, chantiers, coupes ? La troisième case. Absent comme la première. */
  travaille?: boolean;
  /** Il va là où on l'a envoyé du doigt : cela s'arrête aussi. */
  voyage: boolean;
  /** Le nombre d'ordres donnés, celui du moment compris. */
  ordres: number;
  /** Ses ordres peuvent-ils changer de place ? */
  mobile: boolean;
}
type Rendu = { ok: true; etat: EtatJeu; avis?: string } | { ok: false; raison: string };

const ICONE_TRAVAIL: Readonly<Record<string, NomIcone>> = {
  abattre: 'agir', scier: 'couper', becher: 'jardin', semer: 'jardin', desherber: 'jardin', recolter: 'ble', vendanger: 'legumes', tailler_vigne: 'couper', cueillir: 'ble', ranger: 'reserve', approvisionner: 'reserve', replanter: 'jardin', apporter_materiaux: 'reserve', apporter_graines: 'jardin', batir: 'construire', poser: 'meubler', debroussailler: 'serpe',
  puiser: 'goutte', extraire: 'pioche', creuser: 'pioche', effondrer: 'pioche', fondre: 'eclair', ouvrager: 'marteau', recolter_ruche: 'agir', trier: 'marteau',
  chasser: 'arc', equiper: 'marteau', dresser: 'sabot', garnir_feu: 'soleil', soigner: 'poule', tondre: 'couper', boucherie: 'sabot', fumer_champ: 'pelle', pailler: 'foin', entretenir_maison: 'maison', faucher_foin: 'foin', botteler: 'foin', fabriquer_outil: 'construire', afficher: 'plume', lire_avis: 'plume',
};
const ICONE_OUVRAGE: Readonly<Record<ActionOuvrage, NomIcone>> = { batir: 'construire', fabriquer: 'construire', tailler: 'construire', peindre: 'construire', monter: 'construire', amenager: 'construire', planter: 'jardin', creuser: 'pioche', poser: 'meubler', ameliorer: 'marteau', accueillir: 'agir' };
const VERBE: Readonly<Record<string, string>> = { abattre: 'Couper', enlever_rocher: 'Casser', deplacer_rocher: 'Pousser', debroussailler: 'Débroussailler', glaner: 'Ramasser', arracher_souche: 'Arracher la souche' };
/** Les mots du petit menu : la file redit ce que l'on a touché. */
const VERBE_COLLET = { pris: 'Relever le collet', detendu: 'Remettre le collet', tendu: 'Enlever le collet' } as const;
const VERBE_CHAMP: Readonly<Record<string, string>> = { becher: 'Bêcher', semer: 'Semer', desherber: 'Désherber', recolter: 'Moissonner', apporter_graines: 'Semer' };
const nomDuChamp = (etat: EtatJeu, c: ReturnType<typeof champs>[number]): string => (culturesActives(etat) ? deLa(c.nom) : c.culture === 'ble' ? 'de blé' : 'de légumes');
/** Les travaux du premier lot du chapitre 4 : la soif, les étages de la mine, les meules et les fours. */
function travailDuLot(etat: EtatJeu, cle: string): { icone: NomIcone; nom: string; donne?: IdRessource; ou?: Vec } {
  const [, lot, quoi, reste] = /^d:(\w+)\/([^/]*)(?:\/(.*))?$/.exec(cle) ?? [];
  if (lot === 'soif') {
    const pour = quoi === 'outre' && reste !== ID_JOUEUR ? gens(etat).find((g) => g.id === reste)?.nom : undefined;
    return { icone: 'goutte', nom: quoi === 'boire' ? 'Boire' : quoi === 'plein' ? 'Remplir son outre' : quoi === 'cruche' ? 'Remplir la cruche' : pour ? `Coudre une outre pour ${pour}` : 'Coudre une outre' };
  }
  if (lot === 'etage') {
    const id = cle.slice('d:etage/'.length);
    if (id === 'effondrer') return { icone: 'pioche', nom: 'Faire effondrer la mine' };
    const f = lireEtages(etat)?.etages.flatMap((e) => e.filons).find((x) => x.id === id);
    return { icone: 'pioche', nom: f ? `Piocher : ${petit(RESSOURCES[f.ressource].nom)}` : 'Piocher un filon', ...(f && { donne: f.ressource, ou: { x: f.x, y: f.y } }) };
  }
  if (lot === 'four') {
    if (quoi === 'tri') return { icone: 'marteau', nom: 'Dégrossir des pierres' };
    const f = etat.simulation?.fours?.fournees.find((x) => x.id === quoi);
    const r = f && RECETTES_FOUR[f.recette as IdRecetteFour];
    const v = f && lireFours(etat)?.fours.find((x) => x.objetId === f.objetId);
    const e = v && { x: v.x, y: v.y };
    return { icone: v?.mots ? 'marteau' : 'eclair', nom: r ? `${ATELIERS[r.atelier].nom} : ${petit(r.nom)}` : 'S’occuper du four', ...(r && { donne: r.produit.ressource }), ...(e && { ou: { x: e.x, y: e.y } }) };
  }
  if (lot === 'elevage') {
    const v = lireElevage(etat);
    const clos = v?.enclos.find((x) => x.id === reste);
    const la = clos && { ou: { x: clos.x, y: clos.y } };
    if (quoi === 'tonte') return { icone: 'couper', nom: 'Tondre les moutons', donne: 'laine', ...la };
    if (quoi === 'boucherie') return { icone: 'sabot', nom: 'Aller chez le boucher', donne: 'viande', ...la };
    if (quoi === 'ruche') { const r = etat.exterieurs.find((x) => x.id === reste); return { icone: 'agir', nom: 'Récolter une ruche', donne: 'miel', ...(r && { ou: { x: r.x, y: r.y } }) }; }
    if (quoi === 'fumier') { const p = etat.simulation?.parcelles.find((x) => x.id === reste); return { icone: 'pelle', nom: 'Fumer un champ', ...(p && { ou: { x: p.x, y: p.y } }) }; }
    if (quoi === 'pre') { const p = v?.pres.find((x) => x.id === reste); return { icone: 'foin', nom: p?.phase === 'sec' || p?.phase === 'seche' ? 'Mettre le foin en bottes' : 'Faucher le pré', donne: 'fourrage', ...(p && { ou: { x: p.x, y: p.y } }) }; }
    const e = quoi === 'soin' ? v?.enclos.find((x) => x.id === reste) : undefined;
    return { icone: e?.betail ? 'sabot' : 'poule', nom: quoi === 'mangeoire' ? 'Garnir la mangeoire' : 'S’occuper des bêtes', ...(e && { ou: { x: e.x, y: e.y } }) };
  }
  if (lot === 'chasse') return travailDeChasse(etat, quoi, reste);
  if (lot === 'meteo') { const p = etat.simulation?.parcelles.find((x) => x.id === reste); return { icone: 'foin', nom: 'Couvrir un champ de paille', ...(p && { ou: { x: p.x, y: p.y } }) }; }
  return { icone: 'agir', nom: 'Un travail' };
}
/** L'entrepôt d'une clé « m:<entrepôt>/* ». */
const entrepotDe = (cle: string): string => cle.slice(2, cle.lastIndexOf('/'));
const petit = (s: string): string => s.charAt(0).toLowerCase() + s.slice(1);

type Tache = ReturnType<typeof tachesMarquees>[number]['tache'];
function ligneTache(etat: EtatJeu, t: Tache, part: number): LigneFile {
  const donne = Object.keys(t.produit ?? {})[0] as IdRessource | undefined;
  const chose = t.genre === 'glaner' ? donne && RESSOURCES[donne]?.nom : t.sauvageId !== undefined ? direNature(etat, { genre: 'sauvage', sauvageId: t.sauvageId })?.titre : undefined;
  const collet = t.genre === 'relever_collet' ? collets(etat).find((c) => c.id === t.objetId) : undefined;
  const verbe = collet ? VERBE_COLLET[collet.etat] : VERBE[t.genre] ?? TRAVAUX[t.genre].nom;
  return { cle: `t:${t.id}`, icone: ICONE_TRAVAIL[t.genre] ?? 'agir', ...(donne && { donne }), nom: chose ? `${verbe} : ${petit(chose)}` : verbe, ou: { x: t.x, y: t.y }, ...(part > 0 && { part: Math.round(part * 100) / 100 }) };
}
function ligneChantier(etat: EtatJeu, id: string): LigneFile | null {
  const c = chantierDe(etat, id);
  if (!c) return null;
  return { cle: `c:${id}`, icone: c.genre === 'maison' ? 'maison' : ICONE_OUVRAGE[actionDe(c)], nom: direOuvrage(etat, c), ou: { x: c.x, y: c.y }, ...(c.avancement > 0 && { part: Math.round(c.avancement * 100) / 100 }), ...(c.raison && !c.gens && { detail: c.raison }) };
}
function ligneChamp(etat: EtatJeu, id: string): LigneFile | null {
  const c = champs(etat).find((x) => x.id === id);
  if (!c) return null;
  return { cle: `p:${id}`, icone: c.culture === 'ble' ? 'ble' : 'legumes', nom: `${VERBE_CHAMP[c.travail?.genre ?? ''] ?? 'S’occuper'} : champ ${nomDuChamp(etat, c)}`, ou: { x: c.x, y: c.y }, ...(c.travail?.avancement && { part: Math.round(c.travail.avancement * 100) / 100 }), ...(c.raison && { detail: c.raison }) };
}
/** Les travaux qui ne sont ni une récolte, ni un chantier, ni un champ à faire. */
function autreTravail(etat: EtatJeu, o: Ordre): { icone: NomIcone; nom: string; donne?: IdRessource; ou?: Vec } {
  const [sorte, id] = [o.cle?.[0], o.cle?.slice(2) ?? ''];
  if (o.quoi) return { icone: 'charrette', nom: { conduire: 'Conduire la charrette', charger: 'Charger la charrette', decharger: 'Décharger la charrette' }[o.quoi], ...(o.lieu && { ou: o.lieu }) };
  switch (sorte) {
    case 'd': return travailDuLot(etat, o.cle!);
    case 'u': return { icone: 'marmite', nom: 'Faire à manger' };
    case 'g': return { icone: 'reserve', nom: id === '*' ? 'Tout ranger' : 'Ranger' };
    case 'm': { const l = lireEntrepots(etat).find((x) => x.id === entrepotDe(o.cle!)); return { icone: 'reserve', nom: l ? `Remplir : ${petit(l.nom)}` : 'Remplir un entrepôt', ...(l && { ou: { x: l.x, y: l.y } }) }; }
    case 'w': {
      const arbre = etat.exterieurs.find((x) => x.id === arbreDeLaCle(o.cle));
      if (arbre) return { icone: 'arrosoir', nom: `Arroser : ${petit(ficheExterieur(arbre.type)?.nom ?? 'arbre')}`, ou: { x: arbre.x, y: arbre.y } };
      const c = champs(etat).find((x) => x.id === id);
      return { icone: 'arrosoir', nom: c ? `Arroser : champ ${nomDuChamp(etat, c)}` : 'Arroser' };
    }
    case 'q': {
      const q = lireSciage(o.cle);
      return { icone: 'couper', donne: 'planches', nom: q && q.voulues !== null ? `Planches : ${Math.min(q.faites, q.voulues)} sur ${q.voulues}` : 'Scier des planches' };
    }
    case 'x': return { icone: 'soleil', nom: 'Mettre à sécher ou à fumer' };
    case 'f': { const r = lireRang(etat, id); return r ? { icone: r.travail === 'tailler_vigne' ? 'couper' : 'legumes', nom: r.travail === 'tailler_vigne' ? 'Tailler : rang de vigne' : 'Vendanger : rang de vigne' } : { icone: 'ble', nom: 'Cueillir les fruits' }; }
    case 'e': return { icone: 'pelle', nom: 'Creuser la terre' };
    case 'z': return { icone: 'sabot', nom: 'Ramener une bête' };
    default: return { icone: 'agir', nom: 'Un travail' };
  }
}
function ligneOrdre(etat: EtatJeu, o: Ordre): LigneFile {
  const [sorte, id] = [o.cle?.[0], o.cle?.slice(2) ?? ''];
  const m = sorte === 't' ? tachesMarquees(etat).find((x) => x.tache.id === id) : undefined;
  const l = m ? ligneTache(etat, m.tache, m.avancement) : sorte === 'c' || sorte === 'a' ? ligneChantier(etat, id) : sorte === 'p' || sorte === 's' ? ligneChamp(etat, id) : null;
  if (l) return { ...l, ordreId: o.id };
  const base = { cle: o.id, ordreId: o.id };
  switch (o.genre) {
    case 'aller': return { ...base, icone: 'lieux', nom: 'Aller où tu l’envoies', ...(o.lieu && { ou: o.lieu }) };
    case 'manger': return { ...base, icone: 'ble', nom: 'Manger' };
    case 'dormir': return { ...base, icone: 'lune', nom: 'Dormir' };
    case 'prevenir': return { ...base, icone: 'moi', nom: `Aller voir ${gens(etat).find((g) => g.id === o.personneId)?.nom ?? 'quelqu’un'}` };
    case 'porter': if (o.lieu) return { ...base, icone: 'reserve', nom: 'Déplacer : le sac', ou: o.lieu };
      return { ...base, icone: 'reserve', ...(o.ressource && { donne: o.ressource }), nom: `Porter : ${petit(o.ressource ? RESSOURCES[o.ressource].nom : 'ce qu’il a')}` };
    case 'travailler': return { ...base, ...autreTravail(etat, o) };
  }
}

const BESOINS: Readonly<Record<string, [string, NomIcone]>> = { manger: ['Il mange', 'ble'], boire: ['Il boit', 'goutte'], dormir: ['Il dort', 'lune'], se_chauffer: ['Il se réchauffe', 'soleil'], souffler: ['Il souffle un peu', 'heure'] };
const APRES_MAX = 4;

/** « En route vers le nord-est, encore 640 m : il dort, puis repart. » */
export function direVoyage(ou: Vec, v: NonNullable<ReturnType<typeof voyageDuJoueur>>): string {
  const m = v.metres < 10 ? 'il y est presque' : `encore ${Math.round(v.metres / 10) * 10} m`;
  return `En route vers ${vent(v.x - ou.x, v.y - ou.y)}, ${m}${v.arret ? ` : ${v.arret}` : ''}.`;
}
export function lireFile(etat: EtatJeu): FileJoueur | null {
  const p = etat.simulation?.personnes.find((x) => x.id === ID_JOUEUR);
  const g = gens(etat).find((x) => x.id === ID_JOUEUR);
  if (!p || !g) return null;
  const a = p.activite;
  const file = ordresDe(etat).map((o, i): LigneFile => ({ ...ligneOrdre(etat, o), rang: i + 1 }));
  const suivi = a.ordre === undefined ? undefined : file.find((l) => l.ordreId === a.ordre);
  const ouvrage = ouvrageDuJoueur(etat);
  const besoin = a.ordre === undefined ? BESOINS[a.genre] : undefined;
  // Une moisson mûre, des semailles pressées, la maison de la caravane : cela passe devant ses ordres, sans les oublier.
  const devant = !besoin && a.ordre === undefined && file.length > 0 && (a.genre === 'travailler' || a.genre === 'porter');
  const voyage = voyageDuJoueur(etat);
  const aide = aideAuChamp(etat);
  const enCours = a.cle ? [`${a.cle}`, `c:${a.cle.slice(2)}`, `p:${a.cle.slice(2)}`] : [];
  // Il a des ordres et rien en main (le temps est en pause, on vient de les changer) : le premier est ce qu'il fera.
  const prochain = a.genre === 'oisif' && !suivi && !voyage ? file[0] : undefined;
  const maintenant: FileJoueur['maintenant'] = prochain ? { nom: prochain.nom, icone: prochain.icone, ...(prochain.donne && { donne: prochain.donne }), ...(prochain.part !== undefined && { part: prochain.part }), ou: { x: Math.round(g.x), y: Math.round(g.y) }, suivi: prochain } : {
    nom: g.phrase, icone: besoin?.[1] ?? suivi?.icone ?? (g.travail ? ICONE_TRAVAIL[g.travail] : undefined) ?? 'moi', ...(suivi?.donne && { donne: suivi.donne }),
    ...(!besoin && ouvrage?.avancement !== undefined && { part: Math.round(ouvrage.avancement * 100) / 100 }), ou: { x: Math.round(g.x), y: Math.round(g.y) }, ...(suivi && { suivi }),
    ...(voyage ? { avant: direVoyage(g, voyage) } : besoin && file.length ? { avant: `${besoin[0]}, puis il reprend tes ordres.` } : devant ? { avant: 'Cela presse : il le fait d’abord, puis il suit tes ordres.' } : aide ? { avant: aide.unique ? `${aide.nom} est ${aide.femme ? 'ta seule ouvrière' : 'ton seul ouvrier'} : il l’aide aux champs.` : `${aide.nom} est ${aide.femme ? 'seule' : 'seul'} pour ce champ : il l’aide.` } : {}),
  };
  const pris = new Set([...file.map((l) => l.cle), ...enCours]);
  const marques = tachesMarquees(etat);
  const tout = [
    ...chantiers(etat).filter((c) => c.priorite > 1).sort((x, y) => y.priorite - x.priorite).map((c) => ligneChantier(etat, c.id)),
    ...champs(etat).filter((c) => c.travail).map((c) => ligneChamp(etat, c.id)),
    ...marques.map((m) => ({ ...ligneTache(etat, m.tache, m.avancement), ...(m.raison && { detail: m.raison }) })),
  ].filter((l): l is LigneFile => !!l && !pris.has(l.cle));
  // Rien en main, et pourtant la liste n'est pas vide : on dit pourquoi, jamais « Attend du travail ».
  const attente = a.genre === 'oisif' && !voyage && (file.length || (p.autonome && etat.simulation!.travailSeul !== false && tout.length)) ? pourquoiAttend(etat) : null;
  if (attente && prochain) {
    if (attente.dit) maintenant.avant = attente.dit;
  } else if (attente) {
    const cle = attente.cle?.replace(/^s:/, 'p:');
    const bloque = tout.find((l) => l.detail);
    maintenant.nom = attente.cle ? 'Reprend dans un instant' : 'Attend';
    maintenant.avant = attente.dit ?? (attente.cle ? tout.find((l) => l.cle === cle)?.nom ?? 'Ce qu’il fait de lui-même' : bloque ? `${bloque.nom} : ${bloque.detail}` : 'Tes gens s’en occupent déjà.');
  }
  return {
    maintenant, ensuite: file.filter((l) => l !== suivi && l !== prochain), apres: p.autonome && etat.simulation!.travailSeul !== false ? tout.slice(0, APRES_MAX) : [], ...(p.autonome && recolteActive(etat) && { range: etat.simulation!.rangeSeul !== false, fabrique: veutFabriquer(etat, ID_JOUEUR), travaille: etat.simulation!.travailSeul !== false }), ordres: file.length, voyage: !!voyage,
    mobile: file.length > 1 && ordresDe(etat).every((o) => refaire(etat, o) !== null),
  };
}

/** La demande d'où vient cet ordre ; null si on ne sait pas la refaire. */
function refaire(etat: EtatJeu, o: Ordre): Demande | null {
  const id = o.cle?.slice(2) ?? '';
  const plat = o.cle?.[0] === 'u' ? etat.simulation?.cuisine?.commandes.find((c) => c.id === id) : undefined;
  if (plat) return { genre: 'cuisiner', ...(!plat.menu && { recette: plat.recette }), tous: plat.rations > 1.01 };
  const planches = lireSciage(o.cle);
  if (planches) return { genre: 'scier', ...(planches.voulues !== null && { quantite: Math.max(1, planches.voulues - planches.faites) }), ...(o.de !== undefined && { de: o.de }) };
  const charrette = o.charrette !== undefined ? { charretteId: o.charrette } : {};
  if (o.quoi === 'decharger') return { genre: 'decharger', ...charrette, ...(o.lieu && { point: o.lieu }), ...(o.vers !== undefined && { vers: o.vers }) };
  if (o.quoi) return o.lieu ? { genre: o.quoi, point: o.lieu, ...charrette } : null;
  switch (o.genre) {
    case 'travailler': return o.cle![0] === 'd' ? { genre: 'reprendre', cle: o.cle! } : o.cle![0] === 't' ? { genre: 'tache', tacheId: id } : o.cle![0] === 'c' || o.cle![0] === 'a' ? { genre: 'chantier', chantierId: id } : o.cle![0] === 'p' || o.cle![0] === 's' ? { genre: 'champ', parcelleId: id, risque: true } : arbreDeLaCle(o.cle) !== undefined ? { genre: 'arroser_arbre', exterieurId: arbreDeLaCle(o.cle)! } : o.cle![0] === 'w' ? { genre: 'arroser', parcelleId: id } : o.cle === 'g:*' ? { genre: 'ranger' } : o.cle![0] === 'm' ? { genre: 'remplir', entrepotId: entrepotDe(o.cle!) } : o.cle![0] === 'e' ? { genre: 'terrasser', projetId: id } : o.cle!.startsWith('x:k:') ? { genre: 'conserver', objetId: o.cle!.slice(4) } : null;
    case 'porter': if (o.lieu && o.de !== undefined) return { genre: 'deplacer_sac', sacId: o.de, point: o.lieu };
      return o.ressource && o.de !== undefined ? { genre: 'porter', ressource: o.ressource, de: o.de, ...(o.vers !== undefined && { vers: o.vers }) } : null;
    case 'aller': return o.lieu ? { genre: 'aller', vers: o.lieu } : null;
    case 'manger': return { genre: 'manger' };
    case 'dormir': return { genre: 'dormir' };
    default: return null;
  }
}
const PERDU: Rendu = { ok: false, raison: 'Cet ordre est déjà fini.' };
/** Redonne ces ordres, dans ce nouvel ordre. Ce qui est entamé garde son avancement. */
function redonner(etat: EtatJeu, liste: readonly Ordre[]): Rendu {
  let r: Rendu = annulerOrdres(etat, ID_JOUEUR);
  for (const o of liste) {
    const d = refaire(etat, o);
    if (!r.ok) return r;
    if (!d) return { ok: false, raison: 'Celui-là ne se déplace pas : laisse-le finir.' };
    const s: Rendu = ordonner(r.etat, ID_JOUEUR, d, { file: true });
    // Un ordre devenu inutile (plus sommeil, plus rien à porter) s'oublie.
    if (s.ok) r = s;
  }
  return r.ok ? { ok: true, etat: r.etat } : r;
}
/** Ses ordres, moins ceux dont le travail n'existe plus : il les oubliera de lui-même. */
const ordresDe = (etat: EtatJeu): readonly Ordre[] => (etat.simulation?.personnes.find((p) => p.id === ID_JOUEUR)?.ordres ?? []).filter((o) => o.cle?.[0] !== 't' || etat.simulation!.taches.some((t) => t.id === o.cle!.slice(2)));
/** Monte (-1) ou descend (1) un ordre d'un rang. */
export function deplacerOrdre(etat: EtatJeu, ordreId: string, sens: -1 | 1): Rendu {
  const l = [...ordresDe(etat)];
  const i = l.findIndex((o) => o.id === ordreId);
  if (i < 0 || !l[i + sens]) return PERDU;
  [l[i], l[i + sens]] = [l[i + sens]!, l[i]!];
  return redonner(etat, l);
}
/** Avant tout le reste, même un champ qui presse. */
export function ordreDAbord(etat: EtatJeu, ordreId: string): Rendu {
  const o = ordresDe(etat).find((x) => x.id === ordreId);
  const d = o && refaire(etat, o);
  return d ? ordonner(etat, ID_JOUEUR, d, { devant: true }) : PERDU;
}
/** Oublie cet ordre, et lui seul ; un travail désigné n'est plus demandé non plus. */
export function oublierOrdre(etat: EtatJeu, ordreId: string): Rendu {
  const l = ordresDe(etat);
  const o = l.find((x) => x.id === ordreId);
  if (!o) return PERDU;
  const r = redonner(etat, l.filter((x) => x !== o));
  return r.ok && o.cle?.[0] === 't' ? annulerTache(r.etat, o.cle.slice(2)) : r;
}
/** Il oublie tous ses ordres ; les arbres, les rochers… désignés pour lui, ou déjà commencés, ne sont plus demandés non plus, sinon il les reprendrait de lui-même. Ce qu'un autre fait déjà reste demandé. */
export function toutArreter(etat: EtatJeu): Rendu {
  const gens_ = etat.simulation?.personnes ?? [];
  const lui = gens_.find((p) => p.id === ID_JOUEUR);
  const ailleurs = new Set(gens_.filter((p) => p !== lui).flatMap((p) => [p.activite.cle, ...p.ordres.map((o) => o.cle)]));
  const cles = new Set([lui?.activite.cle, ...(lui?.ordres ?? []).map((o) => o.cle)]
    .concat((etat.simulation?.taches ?? []).filter((t) => t.pour === ID_JOUEUR || (t.pour === undefined && t.fait > 0)).map((t) => `t:${t.id}`))
    .filter((c): c is string => c?.[0] === 't' && !ailleurs.has(c)));
  let r: Rendu = annulerOrdres(etat, ID_JOUEUR);
  for (const cle of cles) {
    const s: Rendu = r.ok ? annulerTache(r.etat, cle.slice(2)) : r;
    if (s.ok) r = s;
  }
  return r;
}
