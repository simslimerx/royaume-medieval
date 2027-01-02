import { cloturePortail } from '../../../catalogue/chemins';
import { catalogueComplet } from '../../../catalogue/complet';
import { type EntreeCatalogue, entreesDe } from '../../../catalogue/index';
import { ficheExterieur } from '../../../donnees/exterieur';
import { MEUBLES } from '../../../donnees/meubles';
import { coutAmelioration, devisMaison } from '../../../economie';
import {
  type ResultatDetaille, SANS_SOL, acceptePortail, batiDe, changerExterieur, changerMateriauMur, changerMeuble, changerMur, changerPortail, changerSol, changerStyleOuverture, changerToit, changerTrace, contourMur, creerTraceObjet, estHalle, estPortillon,
  pieceDe, poserExterieur, poserOuverture, poserPortail, supprimerExterieur, supprimerTrace, typeDuStyle,
} from '../../../modele';
import { MODELES_PORTAIL } from '../../../modele';
import { longueurTrace } from '../../../modele/trace';
import type { EtatJeu } from '../../contrat';
import { comparer, devisDeMaison, essayer } from '../devis';
import { ameliorer, estCouverte } from '../lectures';
import { lireMeublePose, vit } from '../meubler/donnees';
import { type Sorte, entreeMeuble, sorteDehors, sorteDuMeuble } from '../meubler/rubriques';
import { portailDe } from '../selection';
import type { Session } from '../session';
import { type Detail, type Modele, detailDe, modelesDeSorte, prixAuMetre, prixMatiere } from './modeles';
import { MATIERES } from './sections';
import { changerLaBalustrade } from './hauts';

/** Changer une chose déjà bâtie : la même liste que pour bâtir, avec le prix pour toute la chose. Sans DOM. */

export type Ouvre = 'mur' | 'sol' | 'toit' | 'modele' | 'porte' | 'fenetre' | 'ameliorer' | 'balustrade';
export interface Changement {
  titre: string;
  /** « Changer » ce qui est là, ou « Poser » une porte dans un mur. */
  mot: 'Changer' | 'Poser' | 'Améliorer';
  modeles(): Modele[];
  /** Le modèle que la chose porte déjà, et son dessin. */
  courant(): { cle: string; look: number } | null;
  detail(m: Modele): Detail;
  faire(m: Modele, look: number | null): boolean;
  /** « Ce mur » ou « Toute la maison ». */
  portees?: readonly { nom: string; actif(): boolean; choisir(): void }[];
}

/** La fiche du portail de cette clôture : le nom et l'image de ses dessins. */
const fichePortail = (type: string): EntreeCatalogue | undefined => catalogueComplet().sections.flatMap(entreesDe).find((e) => cloturePortail(e) === type);
const metres = (q: number, unite: string): string => `${String(Math.round(q * 10) / 10).replace('.', ',')}\u00a0${unite}`;

/** Une matière de la maison choisie. */
function matiere(s: Session, source: 'mur' | 'sol' | 'toit'): Changement | null {
  const cible = (): { maisonId: string; pieceId?: string } | null => { const c = s.selection.cible; return c && 'maisonId' in c ? c : null; };
  const c0 = cible();
  if (!c0) return null;
  const pan = () => (s.selection.partie?.genre === 'pan' ? s.selection.partie : null);
  /** Tous les murs de la maison, plutôt que le seul mur ou la seule pièce choisis. */
  let partout = false;
  const essai = (etat: EtatJeu, id: string): ResultatDetaille | null => {
    const c = cible();
    if (!c) return null;
    if (source === 'toit') return changerToit(etat, c.maisonId, id);
    if (source === 'sol') return changerSol(etat, c.maisonId, c.pieceId ?? '', id);
    const p = pan();
    if (!partout && p) return changerMateriauMur(etat, p.maisonId, id, p.murId);
    return !partout && c.pieceId ? changerMur(etat, c.maisonId, c.pieceId, id) : changerMateriauMur(etat, c.maisonId, id);
  };
  const porte = (): string | null | undefined => {
    const c = cible();
    const m = c && batiDe(s.partie.etat, c.maisonId);
    const p = c?.pieceId ? pieceDe(s.partie.etat, c.maisonId, c.pieceId) : null;
    if (source !== 'mur') return source === 'toit' ? m?.toit : p?.sol;
    const un = pan();
    const murs = new Set((m?.murs ?? []).map((x) => x.materiau));
    return !partout && un ? m?.murs?.find((x) => x.id === un.murId)?.materiau : !partout && p ? p.mur : murs.size === 1 ? [...murs][0] : null;
  };
  /** Une halle n'a pas besoin de sol : on y marche sur l'herbe. */
  const sansSol = (): boolean => { const c = cible(); const m = c && batiDe(s.partie.etat, c.maisonId); return source === 'sol' && !!m && !!c?.pieceId && estHalle(m, c.pieceId); };
  const NU: Modele = { cle: `sol/${SANS_SOL}`, nom: 'Sans sol', dispo: { mot: 'Comme dehors', texte: 'Comme dehors', ton: 'bon' }, looks: [], infos: [['À quoi cela sert', 'L’herbe reste, sous le toit.']] };
  const idDe = (m: Modele): string => (m === NU || m.cle === NU.cle ? SANS_SOL : m.entree!.id);
  /** Combien de mètres, ou de mètres carrés, changeraient. */
  const mesure = (id: string): number => {
    const { etat } = s.partie;
    const p = pan();
    if (source === 'mur' && p && !partout) return contourMur(etat, p)?.longueur ?? 0;
    const compter = (e: EtatJeu, type: string): number => { const m = batiDe(e, c0.maisonId); return (m && essayer(() => devisMaison(m).postes.filter((x) => (x.poste === source || (source === 'mur' && x.poste === 'cloison')) && x.materiau === type).reduce((n, x) => n + x.quantite, 0))) || 0; };
    const r = essai(etat, id);
    const la = porte();
    if (la === id) return compter(etat, id);
    return r?.ok ? Math.max(0, compter(r.etat, id) - compter(etat, id)) : 0;
  };
  const c = c0;
  const m0 = batiDe(s.partie.etat, c.maisonId);
  const seul = pan() ? 'Ce mur' : c.pieceId ? 'Cette pièce' : '';
  return {
    titre: { mur: 'Murs', sol: 'Sol', toit: 'Toit' }[source], mot: 'Changer',
    modeles: () => [...(sansSol() ? [NU] : []), ...modelesDeSorte(s.partie.etat, MATIERES[source])],
    courant: () => { const id = porte(); return id ? { cle: `${source}/${id}`, look: 0 } : null; },
    detail(m) {
      const { etat } = s.partie;
      const id = idDe(m);
      if (id === SANS_SOL) return { temps: 'Gratuit', lignes: [] };
      const q = mesure(id);
      const quoi = `${metres(q, source === 'mur' ? 'm' : 'm²')} de ${source}`;
      if (!vit(etat)) return { temps: quoi, lignes: [] };
      if (porte() === id) return { temps: `Déjà là, ${quoi}`, lignes: [] };
      const r = essai(etat, id);
      const maison = r?.ok ? r.etat.maisons.find((x) => x.id === c.maisonId) : undefined;
      const note = m.dispo.raison && { note: m.dispo.raison };
      // Une maison bâtie ne paie que ce qui change : la simulation fait le compte exact.
      const bati = maison && estCouverte(etat, etat.maisons.find((x) => x.id === c.maisonId) ?? maison) ? devisDeMaison(r!.ok ? r!.etat : etat, maison) : null;
      if (bati) return { temps: [quoi, bati.duree && enCourt(bati.duree)].filter(Boolean).join(', '), lignes: bati.lignes, ...note };
      const d = prixMatiere(etat, m.entree!, q, true);
      return { ...d, temps: d.lignes.length ? quoi : `${quoi}, ${d.temps.toLowerCase() || 'gratuit'}` };
    },
    faire(m) {
      const id = idDe(m);
      const r = essai(s.partie.etat, id);
      if (!r || !s.appliquer(r, false)) return false;
      if (id !== SANS_SOL) s.materiaux = { ...s.materiaux, [source]: id };
      return true;
    },
    ...(source === 'mur' && seul && { portees: [
      { nom: seul, actif: () => !partout, choisir: () => { partout = false; } },
      { nom: m0?.pieces.length === 0 ? 'Tous ces murs' : 'Toute la maison', actif: () => partout, choisir: () => { partout = true; } },
    ] }),
  };
}
const enCourt = (duree: string): string => duree.replace(/^environ (.*) de travail$/, '$1 environ');

/** Le modèle d'une porte ou d'une fenêtre déjà posée. */
function ouverture(s: Session): Changement | null {
  const lue = () => {
    const c = s.selection.cible;
    if (c?.genre !== 'ouverture') return null;
    const m = batiDe(s.partie.etat, c.maisonId);
    const o = m?.ouvertures.find((x) => x.id === c.ouvertureId);
    return o ? { c, o, muret: m?.murs?.find((x) => x.id === o.murId)?.genre === 'muret' } : null;
  };
  const x0 = lue();
  if (!x0) return null;
  const { type } = x0.o;
  return {
    titre: type === 'fenetre' ? 'Fenêtre' : x0.muret ? 'Portillon' : 'Porte', mot: 'Changer',
    // Un portillon n'existe que dans un muret ; là, il vient en premier.
    modeles: () => { const { etat } = s.partie; return [...(x0.muret ? modelesDeSorte(etat, MATIERES.portillon) : []), ...modelesDeSorte(etat, MATIERES[type])]; },
    courant: () => { const id = lue()?.o.style; return id ? { cle: `ouverture/${id}`, look: 0 } : null; },
    detail: (m) => (m.entree!.id === lue()?.o.style ? { temps: type === 'porte' && x0.muret ? 'C’est celui-ci' : 'C’est celle-ci', lignes: [] } : prixMatiere(s.partie.etat, m.entree!, 1, true)),
    faire(m) {
      const x = lue();
      if (!x || !s.appliquer(changerStyleOuverture(s.partie.etat, x.c, m.entree!.id))) return false;
      retenirStyle(s, m.entree!.id);
      return true;
    },
  };
}
export function retenirStyle(s: Session, id: string): void {
  if (estPortillon(id)) s.portillon = id;
  else s.styles[typeDuStyle(id) ?? 'porte'] = id;
}
/** Une porte ou une fenêtre de plus dans le mur choisi, là où on l'a touché ; à défaut au milieu. */
function percer(s: Session, type: 'porte' | 'fenetre'): Changement | null {
  const p = s.selection.partie;
  if (p?.genre !== 'pan') return null;
  const muret = batiDe(s.partie.etat, p.maisonId)?.murs?.find((x) => x.id === p.murId)?.genre === 'muret';
  const { ici } = s.selection;
  return {
    titre: type === 'fenetre' ? 'Fenêtre' : muret ? 'Portillon' : 'Porte', mot: 'Poser',
    modeles: () => modelesDeSorte(s.partie.etat, muret ? MATIERES.portillon : MATIERES[type]),
    courant: () => ({ cle: `ouverture/${muret ? s.portillon : s.styles[type]}`, look: 0 }),
    detail: (m) => prixMatiere(s.partie.etat, m.entree!, 1, true),
    faire(m) {
      const r = ouvrirMur(s, { ...p, genre: 'pan' }, type, m.entree!.id, ici);
      if (!r || !s.appliquer(r)) return false;
      retenirStyle(s, m.entree!.id);
      return true;
    },
  };
}
type Pan = Extract<NonNullable<Session['selection']['partie']>, { genre: 'pan' }>;
/** `style` absent : un passage sans porte. */
export function ouvrirMur(s: Session, p: Pan, type: 'porte' | 'fenetre', style: string | null, ici: { x: number; y: number } | null): ResultatDetaille | null {
  const { etat } = s.partie;
  const points = contourMur(etat, p)?.points;
  if (!points || points.length < 2) return null;
  const milieu = { x: (points[0]!.x + points[1]!.x) / 2, y: (points[0]!.y + points[1]!.y) / 2 };
  const poser = (ou: { x: number; y: number }): ResultatDetaille => poserOuverture(etat, { type, maisonId: p.maisonId, murId: p.murId, ou, ...(style ? { style } : { libre: true }) });
  const la = ici && poser(ici);
  return la?.ok ? la : poser(milieu);
}

/** Un meuble, un objet du dehors ou une clôture : un autre dessin, ou un autre modèle à sa place. */
function modele(s: Session): Changement | null {
  const { etat: e0 } = s.partie;
  const c = s.selection.cible;
  const portail = portailDe(e0, s.selection.portail);
  if (portail) {
    const lu = () => portailDe(s.partie.etat, portail.portail.id)?.portail;
    const type = e0.traces.find((t) => t.portails?.some((p) => p.id === portail.portail.id))?.type ?? '';
    const fiche = fichePortail(type);
    return {
      titre: 'Portail', mot: 'Changer', courant: () => ({ cle: `portail/${lu()?.modele ?? 0}`, look: 0 }),
      modeles: () => Array.from({ length: MODELES_PORTAIL }, (_, i): Modele => ({ cle: `portail/${i}`, nom: fiche?.modeles[i] ?? `Dessin ${i + 1}`, ...(fiche && { entree: fiche, dessin: i }), dispo: { mot: 'Possible', texte: 'Possible', ton: 'bon' }, looks: [] })),
      detail: (m) => ((d) => (d.lignes.length ? d : { temps: 'Gratuit', lignes: [] }))(prixAuMetre(s.partie.etat, { genre: 'portail', type, modele: Number(m.cle.split('/')[1]) }, 1)),
      faire: (m) => { const p = lu(); return !!p && s.appliquer(changerPortail(s.partie.etat, p.id, { modele: Number(m.cle.split('/')[1]) }), false); },
    };
  }
  const id = c?.genre === 'meuble' ? c.meubleId : c?.genre === 'exterieur' ? c.exterieurId : c?.genre === 'trace' ? c.traceId : null;
  if (!c || !id) return null;
  const lu = (): { type: string; modele: number } | undefined => { const { etat } = s.partie; return c.genre === 'meuble' ? etat.meubles.find((x) => x.id === id) : c.genre === 'exterieur' ? etat.exterieurs.find((x) => x.id === id) : etat.traces.find((x) => x.id === id); };
  const la = lu();
  const sorte: Sorte | undefined = la && (c.genre === 'meuble' ? sorteDuMeuble(la.type) : sorteDehors(la.type));
  if (!la || !sorte) return null;
  // Un chat ne remplace pas un chien : là, seul le dessin se change.
  const types = sorte.melange ? [la.type] : sorte.types;
  return {
    titre: sorte.melange ? (c.genre === 'meuble' ? entreeMeuble(la.type)?.nom : ficheExterieur(la.type)?.nom) ?? sorte.nom : sorte.nom, mot: 'Changer',
    modeles: () => modelesDeSorte(s.partie.etat, { ...sorte, types }).map((m) => (m.entree!.id === la.type ? { ...m, acquis: false, dispo: { mot: 'Celui-ci', texte: 'Celui-ci', ton: 'bon', la: true } } : m)),
    courant: () => { const x = lu(); const m = x && modelesDeSorte(s.partie.etat, { ...sorte, types: [x.type] })[0]; return x && m ? { cle: m.cle, look: x.modele } : null; },
    detail(m) {
      const { etat } = s.partie;
      if (m.entree!.id === la.type) return { temps: m.looks.length > 1 ? 'Un autre dessin ne coûte rien' : 'C’est celui-ci', lignes: [] };
      if (c.genre !== 'trace') return detailDe(s, { genre: 'sorte', sorte }, m);
      const t = etat.traces.find((x) => x.id === id);
      const long = t ? longueurTrace(t.trace, t.ferme) : 0;
      const d = prixAuMetre(etat, { genre: 'trace', type: m.entree!.id }, long);
      return { ...d, temps: [`Pour tout le tour, ${metres(long, 'm')}`, d.temps === 'Gratuit' ? 'gratuit' : ''].filter(Boolean).join(', '), ...(m.dispo.raison && { note: m.dispo.raison }) };
    },
    faire(m, look) {
      const { etat } = s.partie;
      const type = m.entree!.id;
      const dessin = look ?? 0;
      if (type === la.type) return s.appliquer(c.genre === 'meuble' ? changerMeuble(etat, id, { modele: dessin }) : c.genre === 'exterieur' ? changerExterieur(etat, id, { modele: dessin }) : changerTrace(etat, id, { modele: dessin }), false);
      if (c.genre === 'meuble') return s.demanderAncien({ meubleId: id, type, ...(look !== null && { modele: look }) }), true;
      return s.appliquer(c.genre === 'exterieur' ? remplacerObjet(etat, id, type, dessin) : remplacerTrace(etat, id, type, dessin));
    },
  };
}
/** Le même endroit, le même angle, en un seul pas d'annulation. */
export function remplacerObjet(etat: EtatJeu, id: string, type: string, dessin: number): ResultatDetaille {
  const x = etat.exterieurs.find((e) => e.id === id);
  if (!x) return { ok: false, raison: 'Il n’est plus là.' };
  const sans = supprimerExterieur(etat, id);
  return sans.ok ? poserExterieur(sans.etat, { type, modele: dessin, point: { x: x.x, y: x.y }, angle: x.angle }) : sans;
}
/** Le même tour, avec ses portails. */
export function remplacerTrace(etat: EtatJeu, id: string, type: string, dessin: number): ResultatDetaille {
  const t = etat.traces.find((x) => x.id === id);
  if (!t) return { ok: false, raison: 'Elle n’est plus là.' };
  const sans = supprimerTrace(etat, id);
  if (!sans.ok) return sans;
  let r = creerTraceObjet(sans.etat, { type, modele: dessin, points: t.trace, ferme: t.ferme });
  if (!r.ok || !acceptePortail(type)) return r;
  const { cible } = r;
  const neuve = r.etat.traces.at(-1)!;
  for (const p of t.portails ?? []) {
    const avec: ResultatDetaille = poserPortail(r.etat, { traceId: neuve.id, ou: p.ou, largeur: p.largeur, modele: p.modele });
    if (avec.ok) r = avec;
  }
  return r.ok && cible ? { ...r, cible } : r;
}

/** Le même meuble, plus beau : ce qu'il est, ce qu'il deviendrait, et ce qu'il faut. */
function ameliorerMeuble(s: Session): Changement | null {
  const c = s.selection.cible;
  if (c?.genre !== 'meuble') return null;
  const lue = () => { const v = lireMeublePose(s.partie.etat, c.meubleId); return v && v.amelioration && typeof v.amelioration !== 'string' ? { ...v, a: v.amelioration } : null; };
  const x0 = lue();
  if (!x0) return null;
  const fiche = MEUBLES[x0.meuble.type]!;
  // Les meubles simples n'ont pas encore de dessin par finition : deux images pareilles tromperaient.
  const visible = !!fiche.finition || fiche.amelioration === 'garniture';
  return {
    titre: 'Améliorer', mot: 'Améliorer', courant: () => null,
    modeles() {
      const x = lue();
      if (!x) return [];
      const { entree, a, meuble } = x;
      const infos = [['Ce que l’on y gagne', a.atout], ['En ce moment', a.dispo.texte]] as const;
      return [
        ...(visible ? [{ cle: 'finition/avant', nom: 'Comme maintenant', entree, dessin: meuble.modele, finition: a.de, looks: [], acquis: true, dispo: { mot: 'Celui-ci', texte: 'Celui-ci', ton: 'bon' as const, la: true as const } }] : []),
        { cle: `finition/${a.vers}`, nom: a.nom, entree, dessin: meuble.modele, ...(visible && { finition: a.vers }), looks: [], ...(!a.permis && { acquis: true }), dispo: a.dispo, infos },
      ];
    },
    detail(m) {
      const x = lue();
      if (!x || m.cle === 'finition/avant') return { temps: 'Ton meuble, tel qu’il est', lignes: [] };
      return { temps: x.a.atout || 'Plus beau', lignes: comparer(s.partie.etat, coutAmelioration(x.meuble.type, x.a.de, x.a.vers).materiaux), ...(!x.a.permis && { note: x.a.dispo.raison ?? x.a.dispo.texte }) };
    },
    faire() {
      const x = lue();
      if (!x || !s.appliquer(ameliorer(s.partie.etat, c.meubleId, x.a.vers))) return false;
      if (!s.message) s.avis('C’est commandé : le chantier l’attend.');
      return true;
    },
  };
}

export function changement(s: Session, quoi: Ouvre): Changement | null {
  if (quoi === 'porte' || quoi === 'fenetre') return percer(s, quoi);
  if (quoi === 'ameliorer') return ameliorerMeuble(s);
  if (quoi === 'balustrade') return changerLaBalustrade(s);
  if (quoi === 'modele') return s.selection.cible?.genre === 'ouverture' ? ouverture(s) : modele(s);
  return matiere(s, quoi);
}

