import { enSerie } from '../outils/types';
import { SOLS } from '../../../donnees/materiaux';
import { ficheExterieur } from '../../../donnees/exterieur';
import { RESSOURCES } from '../../../donnees/ressources';
import { nombre } from '../../../economie';
import { nombreCases } from '../../../modele/masque';
import { aire } from '../../../modele/geometrie';
import { batiDe } from '../../../modele';
import { longueurTrace } from '../../../modele/trace';
import { COTE_DALLE, type EtatJeu } from '../../contrat';
import { MEUBLES } from '../../../donnees/meubles';
import { type Devis, type LigneDevis, comparer, devisDeMaison, devisDuMoment, devisObjet } from '../devis';
import { CONSEIL_VIGNE, VIGNE, culturesActives, estCouverte, metresAPlanter, metresDeVigne, metresPourPresser, prendraLeVent } from '../lectures';
import { mesuresSol } from '../outils/brosse';
import type { Morceau } from '../outils/pinceau';
import type { Choisie } from '../selection';
import type { Session } from '../session';
import { RIEN_A_PAYER } from './enReserve';
import { nomCulture } from '../vivres';
import { prixAuMetre, prixEnsemble } from './modeles';
import { ligneHaute, prixDIci } from './hauts';

/** La ligne au-dessus de la barre, pendant qu'on place, peint, trace ou retouche : le nom, la mesure, le prix. Sans DOM. */
export interface Ligne {
  nom: string;
  morceaux: readonly Morceau[];
  /** La phrase entière, pour la voix. */
  dit?: string;
}
const metres = (n: number): string => `${String(Math.round(n * 10) / 10).replace('.', ',')}\u00a0m`;
const carres = (n: number): string => `${metres(n)}²`;
export const enMorceaux = (l: readonly LigneDevis[]): Morceau[] => l.map((x) => (x.manque ? { texte: `${nombre(x.la)}\u00a0/\u00a0${nombre(x.voulu)}`, ressource: x.ressource, ton: 'manque', la: x.la, faut: x.voulu } : { texte: nombre(x.voulu), ressource: x.ressource }));
/** En quelques mots : la raison, sans ce qui l'explique. */
export const enBref = (t: string): string => t.split(/ ?[:.;] ?/)[0]!;

function prixDe(d: Devis | null, vit: boolean): Morceau[] {
  if (!d) return vit ? [{ texte: 'Gratuit' }] : [];
  const pieces = (d.pieces ?? []).map((p): Morceau => ({ texte: p.texte.replace(' sur ', '/'), icone: p.icone, ...(p.depasse && { ton: 'manque' as const }) }));
  return [...pieces, ...(d.lignes.length ? enMorceaux(d.lignes) : pieces.length ? [] : [{ texte: /caravane|monté/.test(d.duree) ? 'Dans ta caravane' : 'Rien à payer' }])];
}
/** Pour la voix, chaque pièce de la caravane par son nom. */
const direPieces = (nom: string, d: Devis | null): { dit?: string } => (d?.pieces?.length ? { dit: `${nom} : ${[...d.pieces.map((p) => p.dit), ...d.lignes.map((l) => `${RESSOURCES[l.ressource].nom} : ${nombre(l.voulu)}${l.manque ? `, tu en as ${nombre(l.la)}` : ''}`)].join(', ')}` } : {});
/** Mètres de clôture ou de haie tracés depuis le début de l'ouvrage, celui que l'on vise compris. */
function tour(s: Session, avant: EtatJeu, type: string): number {
  const long = (e: EtatJeu): number => e.traces.filter((t) => t.type === type).reduce((n, t) => n + longueurTrace(t.trace, t.ferme), 0);
  return Math.max(0, long(s.guides.apercu ?? s.partie.etat) - long(avant)) + (s.guides.apercu ? 0 : s.trace.visee?.r.ok ? s.trace.visee.trait.longueur : 0);
}
/** De ces mètres de vigne, ce qu'il faut vraiment planter : un rang que l'on vient d'effacer, retracé au même endroit, est encore en terre et ne coûte rien. */
const aPlanter = (s: Session, avant: EtatJeu, l: number): number => Math.min(l, Math.max(0, metresAPlanter(s.guides.apercu ?? s.partie.etat) - metresAPlanter(avant)) + (s.guides.apercu ? 0 : s.trace.visee?.r.ok ? s.trace.visee.trait.longueur : 0));
/**
 * Trop peu de vigne posée, dans tout le pays, pour une cuvée par an ? Le trait que l'on vise ne compte pas : à la souris, il s'allonge en allant vers le
 * bouton, la phrase partirait, et « Bâtir » changerait de place sous le clic.
 */
const vigneCourte = (s: Session): boolean => { const e = s.guides.apercu ?? s.partie.etat; return metresDeVigne(e) < metresPourPresser(e) - 0.3; };
/** Avant « Bâtir », sans l'empêcher : ce qu'il en faut pour faire du vin. */
function avecConseil(s: Session, nom: string, l: number, morceaux: Morceau[], lignes: readonly LigneDevis[]): Ligne {
  if (!vigneCourte(s)) return { nom, morceaux };
  const noms = lignes.length ? lignes.map((x) => `${RESSOURCES[x.ressource].nom} : ${nombre(x.voulu)}${x.manque ? `, tu en as ${nombre(x.la)}` : ''}`) : ['rien à payer'];
  return { nom, morceaux: [...morceaux, { texte: `Pour presser : ${VIGNE.metresPourPresser}\u00a0m au moins, ${VIGNE.metresSeul}\u00a0m si tu vendanges seul` }], dit: `${nom} : ${[metres(l), ...noms].join(', ')}. ${CONSEIL_VIGNE}` };
}
/** Mètres carrés de sol peint depuis le début de l'ouvrage. */
function peint(etat: EtatJeu, avant: EtatJeu): number {
  const cases = (e: EtatJeu): number => (e.dallages ?? []).reduce((n, d) => n + nombreCases(d.cases), 0);
  return Math.max(0, cases(etat) - cases(avant)) * COTE_DALLE * COTE_DALLE;
}
/** Ce que coûtera la copie que l'on tient. */
function prixCopie(s: Session, de: Choisie): Morceau[] {
  const { etat } = s.partie;
  const { apercu, cible } = s.guides;
  if (de.genre === 'trace') {
    const t = etat.traces.find((x) => x.id === de.traceId);
    const d = t && prixAuMetre(etat, { genre: 'trace', type: t.type }, longueurTrace(t.trace, t.ferme));
    return d?.lignes.length ? enMorceaux(d.lignes) : [{ texte: 'Gratuit' }];
  }
  if (de.genre === 'meuble' || de.genre === 'exterieur') {
    const type = de.genre === 'meuble' ? etat.meubles.find((x) => x.id === de.meubleId)?.type : etat.exterieurs.find((x) => x.id === de.exterieurId)?.type;
    return prixDe(type ? devisObjet(etat, de.genre, type) : null, true);
  }
  const m = apercu && cible && 'maisonId' in cible && apercu.maisons.find((x) => x.id === cible.maisonId);
  return m ? prixDe(devisDeMaison(apercu, m), true) : [{ texte: 'Glisse où tu veux' }];
}
const surface = (etat: EtatJeu, id: string): number => batiDe(etat, id)?.pieces.reduce((n, p) => n + Math.abs(aire(p.contour)), 0) ?? 0;

/** Un arbre près d'un moulin à vent : rien ne se verrait avant deux ans. */
const MOULIN_ARRETE = 'Ton moulin s’arrêtera quand l’arbre aura grandi';
export function lireLigne(s: Session): Ligne | null {
  const { main, construire: k } = s;
  const { etat } = s.partie;
  if (s.trace.questions.length) return null;
  if (s.familles.trace?.zone) { const z = s.familles.trace.zone.tri; return { nom: 'Zone commune', morceaux: z ? [{ texte: `${z.surface}\u00a0m²` }, ...(z.raison ? [{ texte: enBref(z.raison), ton: 'manque' as const }] : [])] : [{ texte: 'Glisse d’un coin à l’autre' }] }; }
  if (s.outil === 'terrain') {
    const { pinceau: p } = s;
    const { apercu: a } = p;
    const nom = { agrandir: 'Agrandir', rendre: 'Rendre', debroussailler: 'Défricher', champ: culturesActives(etat) ? nomCulture(etat, p.culture) : 'Champ', creuser: 'Creuser', remblayer: 'Combler', galerie: s.etages.n < -1 ? `Galerie, étage −${-s.etages.n}` : 'Mine', carriere: 'Carrière', salle: 'Demeure', pre: 'Pré à foin' }[p.travail];
    if (p.vide) return { nom, morceaux: [{ texte: p.gomme ? 'La gomme efface' : 'Glisse le doigt pour peindre' }] };
    return { nom, dit: a.resume, morceaux: a.possible || (a.morceaux?.some((m) => m.ton === 'manque')) ? (a.morceaux ?? []) : [{ texte: enBref(a.raison ?? a.resume), ton: 'manque' }] };
  }
  if (main?.genre === 'copie') return { nom: 'Copie', morceaux: s.vit ? prixCopie(s, main.de) : [{ texte: 'Gratuit ici' }] };
  if (main?.genre === 'meuble' && main.reserve !== undefined) return { nom: MEUBLES[main.type]?.nom ?? 'Meuble', morceaux: [{ texte: RIEN_A_PAYER }] };
  if (main?.genre === 'haut') return ligneHaute(s, main);
  if (s.placement || enSerie(main)) {
    const d = devisDuMoment(s);
    const nom = main?.genre === 'ouverture' && main.libre ? 'Passage' : d?.nom ?? (main?.genre === 'plan' ? main.plan.nom : main && 'type' in main ? ficheExterieur(main.type)?.nom : '') ?? '';
    // Toute la maison sort peut-être de la caravane : son nom est déjà dans le bandeau.
    const vent = s.vit && main?.genre === 'exterieur' && !!s.placement?.ou && prendraLeVent(etat, main.type, s.placement.ou);
    return { nom: d?.pieces?.length ? 'Maison' : nom, morceaux: [...(s.vit ? prixDe(d, true) : [{ texte: 'Gratuit ici' }]), ...(vent ? [{ texte: MOULIN_ARRETE }] : [])], ...direPieces(nom, d) };
  }
  if (s.pont) {
    const nom = SOLS[s.pont.sol]?.nom ?? 'Pont';
    const l = s.pont.longueur;
    if (!s.pont.bon) return { nom: 'Pont', morceaux: [{ texte: s.pont.r && !s.pont.r.ok ? enBref(s.pont.r.raison) : s.pont.a ? 'Touche l’autre rive' : 'Glisse d’une rive à l’autre', ...(s.pont.r && !s.pont.r.ok && { ton: 'manque' as const }) }] };
    // Le pont, et le sol peint à ses deux bouts.
    const apercu = s.pont.r?.ok ? s.pont.r.etat : etat;
    const d = prixEnsemble(etat, [[{ genre: 'pont', type: s.pont.sol, largeur: s.pont.largeur }, l], [{ genre: 'chemin', type: s.pont.sol }, peint(apercu, etat)]]);
    return { nom: `Pont, ${nom.toLowerCase()}`, morceaux: [{ texte: metres(l) }, ...(d.lignes.length ? enMorceaux(d.lignes) : [{ texte: 'Gratuit' }])] };
  }
  const dIci = prixDIci(s);
  if (main?.genre === 'sol') {
    const { brosse: b } = s;
    const nom = b.mode === 'gommer' ? 'Gomme' : (SOLS[b.sol]?.nom ?? 'Sol');
    const fait = k.avant ? peint(etat, k.avant) : 0;
    const texte = b.devis ? mesuresSol(b.devis).join(', ') : fait ? carres(fait) : b.mode === 'remplir' ? 'Touche une pièce ou une cour' : b.mode === 'gommer' ? 'Glisse pour effacer' : 'Glisse, ou touche chaque point';
    const d = fait || b.devis ? prixAuMetre(etat, { genre: 'chemin', type: b.sol }, fait + (b.devis?.surface ?? 0)) : null;
    // Sous la terre, le prix d'une zone est long : la consigne est déjà en haut.
    const redit = s.partie.niveau < 0 && !!dIci && !b.devis && !fait;
    return { nom, morceaux: [...(redit ? [] : [{ texte }]), ...(b.champ ? [{ texte: `${carres(b.champ)} de champ`, ton: 'manque' as const }] : []), ...(dIci && b.mode !== 'gommer' ? dIci : d && b.mode !== 'gommer' && !s.partie.niveau ? (d.lignes.length ? enMorceaux(d.lignes) : [{ texte: 'Gratuit' }]) : [])] };
  }
  if (main?.genre === 'mur') {
    const d = devisDuMoment(s);
    if (dIci) return { nom: 'Mur', morceaux: dIci.length ? dIci : [{ texte: 'Rien à payer' }] };
    if (d) return { nom: d.nom, morceaux: prixDe(d, true), ...direPieces(d.nom, d) };
    return { nom: s.hauteur === 'muret' ? 'Muret' : s.hauteur === 'poteaux' ? 'Poteaux' : 'Mur', morceaux: [{ texte: s.trace.coins ? 'Touche le coin suivant' : 'Glisse, ou touche chaque coin' }] };
  }
  if (main?.genre === 'trace') {
    const nom = ficheExterieur(main.type)?.nom ?? 'Tracé';
    const l = k.avant ? tour(s, k.avant, main.type) : 0;
    if (l < 0.05) return { nom, morceaux: [{ texte: 'Glisse, ou touche chaque coin' }] };
    const vigne = main.type === 'rang_vigne' && s.vit;
    const paye = vigne ? aPlanter(s, k.avant!, l) : l;
    const d = prixAuMetre(etat, { genre: 'trace', type: main.type }, paye);
    const prix: Morceau[] = [{ texte: metres(l) }, ...(paye > 0.05 && d.lignes.length ? enMorceaux(d.lignes) : [{ texte: vigne && paye <= 0.05 ? 'Encore en terre : rien à payer' : 'Gratuit' }])];
    return vigne ? avecConseil(s, nom, l, prix, paye > 0.05 ? d.lignes : []) : { nom, morceaux: prix };
  }
  if (main?.genre === 'materiau') return { nom: 'Toit', morceaux: [{ texte: 'Touche une maison' }] };
  if (!k.retouche) {
    // Un chantier que l'on touche : ce qu'il lui faut encore.
    const d = main || s.visite || s.tiroir ? null : devisDuMoment(s);
    return d && { nom: d.nom.replace('Cette maison', 'Maison'), morceaux: prixDe(d, true), ...direPieces(d.nom, d) };
  }
  const c = s.selection.cible;
  if (k.retouche === 'rebatir' && s.partie.rendUneVigne) {
    // Une vigne perdue se lit comme celle que l'on trace.
    const [l, lignes] = [metresAPlanter(etat) - metresAPlanter(s.partie.monde), comparer(etat, k.aRebatir)];
    return avecConseil(s, ficheExterieur('rang_vigne')?.nom ?? 'Vigne', l, [{ texte: metres(l) }, ...enMorceaux(lignes)], lignes);
  }
  if (k.retouche === 'rebatir') { const l = comparer(etat, k.aRebatir); return { nom: 'À rebâtir', morceaux: l.length ? enMorceaux(l) : [{ texte: 'Du travail, rien à payer' }] }; }
  if (k.retouche === 'deplacer') return { nom: 'Déplacer', morceaux: [{ texte: 'Glisse où tu veux' }] };
  const id = c && 'maisonId' in c ? c.maisonId : null;
  const maintenant = s.guides.apercu ?? etat;
  const m = id === null ? undefined : maintenant.maisons.find((x) => x.id === id);
  const nom = k.retouche === 'plier' ? 'Plier' : 'Agrandir';
  const change = !!k.avant && !!id && batiDe(maintenant, id) !== batiDe(k.avant, id);
  if (!m || !id || !change) return { nom, morceaux: [{ texte: k.retouche === 'plier' ? 'Tire le coin neuf' : 'Tire un coin ou un mur' }] };
  const [s1, s0] = [surface(maintenant, id), k.avant ? surface(k.avant, id) : 0];
  // Les murs, le sol et le toit : la simulation compte tout ce qui change, sur une maison bâtie.
  if (dIci) return { nom, morceaux: [{ texte: carres(s1) }, ...dIci] };
  const d = s.vit ? devisDeMaison(maintenant, m) : null;
  const neuve = d && !estCouverte(etat, m) ? 'En tout' : '';
  return { nom, morceaux: [{ texte: carres(s1) }, ...(s1 < s0 - 0.05 ? [{ texte: 'Plus petite' }] : []), ...(neuve && d?.lignes.length ? [{ texte: neuve }] : []), ...(d ? prixDe(d, true) : [])] };
}
