import { GRENIER } from '../../modele/etages-maison';
import { nomDuNiveau } from '../../modele/chantier-etages';
import { choixDuDessus, menuCommence, menuHaut, oterNiveau, repondreDessus } from './construire/hauts';
import { ficheExterieur } from '../../donnees/exterieur';
import { MEUBLES } from '../../donnees/meubles';
import { MURS, SOLS, TOITS } from '../../donnees/materiaux';
import { OUVERTURES } from '../../donnees/ouvertures';
import {
  type GenreMur, LARGEUR_PORTAIL, type PortailPlace, type ResultatDetaille, type ResultatMur, acceptePortail, batiDe, battantDe, centreCible, changerGenreMur, changerOuverture, changerPortail, contourMur, dupliquerExterieur, dupliquerMaison, dupliquerMeuble,
  dupliquerTrace, estPortillon, porteUnTexte, poserPortail, supprimerExterieur, supprimerMaison, supprimerMeuble, supprimerMur, supprimerOuverture, supprimerPortail, supprimerTrace,
} from '../../modele';
import { aire } from '../../modele/geometrie';
import type { PlanMaison } from '../../modele/plan';
import { longueurTrace } from '../../modele/trace';
import type { Vec } from '../../rendu/contrat';
import type { Cible, CibleMur, CibleNature, EtatJeu } from '../contrat';
import { resteCaravane } from './caravane';
import { type Ouvre, ouvrirMur } from './construire/changer';
import { QUART, tournerDe } from './edition';
import { ficheDe } from './fiches';
import type { NomIcone } from './icones';
import { estCouverte, lireRang, peutDeplacerMaison, pourDessin } from './lectures';
import { lireMeublePose, versionsOffertes } from './meubler/donnees';
import { type Sorte, sorteDehors, sorteDuMeuble } from './meubler/rubriques';
import { direNature } from './nature';
import type { ModeSol } from './outils/brosse';
import { estMural } from './outils/mural';
import type { Travail } from './outils/pinceau';
import { dupliquer, estEnSerie, milieuDe, nouvelle } from './outils/poser';
import { enMetres } from './outils/suivi';
import { enChaine } from './outils/tracer';
import { type Main, enSerie } from './outils/types';
import { type Choisie, nombreHalles, nombrePieces, portailDe, seTourne } from './selection';
import type { Session } from './session';
import { offre } from './tiroirs/offre';
import { nomCulture } from './vivres';

/** Boutons de la barre contextuelle : ce qu'on peut faire de la chose choisie. Aucun élément de page ici. */
export interface Action {
  id: string;
  libelle: string;
  icone: NomIcone;
  faire(): unknown;
  /** Bouton à deux états. */
  actif?: boolean;
  danger?: boolean;
  /** Mis en avant : c'est par lui qu'on sort. */
  principal?: boolean;
  /** Éteint : rien à faire pour le moment. */
  inactif?: boolean;
  /** Grisé, mais se touche : il dit pourquoi. */
  eteint?: boolean;
  /** Pour la voix, quand le bouton ne montre qu'un nombre. */
  dit?: string;
  /** Commande dont le bouton montre la touche ; par défaut, celle qui porte le même nom. */
  commande?: string;
}

/** Partout le même nom : celui de la fiche, puis celui du modèle. */
/** « Pommier aux pommes rouges » dit déjà que c'est un pommier. */
export const nomComplet = (fiche: string, modele?: string): string => (!modele || modele === fiche ? fiche : modele.toLowerCase().startsWith(`${fiche.toLowerCase()} `) ? modele : `${fiche} · ${modele}`);

/** `halles` : parmi ces pièces, celles qui sont ouvertes sur le dehors. */
const direPieces = (n: number, halles: number): string => {
  const fermees = n - halles;
  if (!fermees) return 'Halle';
  return `Maison, ${fermees} pièce${fermees > 1 ? 's' : ''}${halles ? ` et ${halles > 1 ? `${halles} abris` : 'un abri'}` : ''}`;
};

/** « Copier » : la copie se montre là où il y a de la place, et la vue la cherche. */
function copier(s: Session, de: Choisie): void {
  const r = dupliquer(s.partie.etat, de);
  const c = nouvelle(r);
  const ou = r.ok && c && milieuDe(s, r.etat, c);
  if (!ou) return s.avis(r.ok ? '' : r.raison, 'limite');
  s.construire.copier(de, ou);
  const b = s.boiteDe(c, r.etat);
  if (!b) return;
  const { camera } = s;
  const marge = camera.metres(24);
  const large = { x0: b.x0 - marge, y0: b.y0 - marge, x1: b.x1 + marge, y1: b.y1 + marge };
  const z = camera.zone;
  const tient = (large.x1 - large.x0) * camera.vue.echelle <= z.x1 - z.x0 - 24 && (large.y1 - large.y0) * camera.vue.echelle <= z.y1 - z.y0 - 24;
  if (tient) camera.montrer(large);
  else camera.recadrer(b, { marge: 1 });
}

type Faire = (id: string, libelle: string, icone: NomIcone, faire: () => void, plus?: Partial<Action>) => Action;
const a: Faire = (id, libelle, icone, faire, plus = {}) => ({ id, libelle, icone, faire, ...plus });

/** Une chose bâtie que l'on vient de toucher : son nom, sa taille, et ses cases. Ce qui enlève est le dernier. */
export interface PetitMenu {
  titre: string;
  /** Dessous : « 5 × 5 m, une pièce ». */
  sous?: string;
  actions: Action[];
  /** Le petit « i » : à quoi elle sert, ce qu'elle garde. */
  details?(): void;
}
/** Ce qui est choisi dans Construire ; null : rien. */
export function petitMenu(s: Session): PetitMenu | null {
  const m = composer(s);
  return m && { ...m, actions: [...m.actions.filter((x) => !x.danger), ...m.actions.filter((x) => x.danger)] };
}
/** Tout ce qu'un bouton ou une touche peut faire maintenant : la barre, ou le petit menu de ce qui est choisi. */
export function contexte(s: Session): { titre: string; actions: Action[] } {
  const barre = barreOutil(s);
  if (barre) return { titre: s.trace.questions.length ? 'Ajouter une porte ici ?' : choixDuDessus(s) ? 'Étage ou grenier ?' : '', actions: barre };
  return (!s.visite && petitMenu(s)) || { titre: '', actions: [] };
}

// ───────────────────────────── La barre, pendant qu'on place, peint, trace ou déplace ─────────────────────────────

/** Effacer ou renoncer à gauche, les réglages au milieu, l'action en rouge à droite. Null : la barre de tous les jours. */
export function barreOutil(s: Session): Action[] | null {
  if (s.trace.questions.length) return [
    a('sans-porte', 'Plus tard', 'croix', () => s.trace.repondre(false), { commande: 'echapper' }),
    a('oui-porte', 'Ajouter', 'porte', () => s.trace.repondre(true), { principal: true, commande: 'valider' }),
  ];
  if (choixDuDessus(s)) return [a('choix-grenier', 'Grenier', 'toit', () => repondreDessus(s, 'grenier')), a('choix-etage', 'Étage', 'mur', () => repondreDessus(s, 'etage'), { principal: true })];
  const { main, construire: k } = s;
  // « Annuler », en haut, ne reprend que le dernier geste : celui-ci a un autre nom, parce qu'il efface tout.
  const trace = s.pont ? !!s.pont.a : s.outil === 'terrain' && !main ? !s.pinceau.vide : k.retouche === 'rebatir' || (main?.genre === 'sol' || enChaine(main)) && (k.entame || s.trace.coins > 0);
  const annuler = a('annuler-ouvrage', trace ? 'Effacer le tracé' : 'Retour', 'croix', () => k.renoncer(), { commande: 'echapper' });
  const batir = (possible: boolean, faire: () => void, mot = 'Bâtir', id = 'batir'): Action => a(id, mot, 'valider', faire, { principal: true, inactif: !possible, ...(id === 'valider-zone' && { commande: 'valider-zone' }) });
  if (s.placement) {
    const { placement: p } = s;
    const tourne = p.main.genre === 'copie' ? seTourne(s.partie.etat, p.main.de) : p.main.genre === 'haut' ? p.main.quoi === 'liaison' : (p.main.genre === 'meuble' || p.main.genre === 'exterieur') && !estMural(p.main);
    const sens = p.main.genre === 'haut' && p.main.quoi === 'liaison' ? [
      a('sens-monte', 'Monte', 'monter', () => {}, { actif: true }),
      a('sens-descend', 'Descend', 'descendre', () => s.avis('Un escalier qui descend viendra avec les caves et les sous-sols.'), { actif: false, eteint: true }),
    ] : [];
    return [annuler, ...sens, ...(tourne ? [a('tourner', 'Tourner', 'tourner', () => tournerDe(s, QUART))] : []), batir(p.bon, () => s.batirIci())];
  }
  if (s.pont) {
    const { pont } = s;
    return [annuler, a('largeur-pont', `Largeur ${pont.largeur}\u00a0m`, 'largeur', () => pont.largeurSuivante()), batir(pont.bon, () => s.batirIci())];
  }
  if (main?.genre === 'sol') {
    const { brosse: b } = s;
    const mode = (m: ModeSol, libelle: string, icone: NomIcone): Action => a(m, libelle, icone, () => s.choisirTravailSol(b.mode === m ? 'peindre' : m), { actif: b.mode === m });
    return [annuler, a('largeur-sol', `${String(b.largeur).replace('.', ',')}\u00a0m`, 'pinceau', () => b.largeurSuivante(), { dit: 'Largeur du pinceau' }), mode('gommer', 'Gomme', 'gomme'), mode('remplir', 'Remplir', 'remplir'), batir(k.entame, () => k.terminer())];
  }
  if (enSerie(main)) {
    const tourne = main.genre !== 'ouverture' && !estMural(main);
    return [...(k.entame ? [] : [annuler]), ...(tourne ? [a('tourner', 'Tourner', 'tourner', () => tournerDe(s, QUART))] : []), batir(k.entame, () => k.terminer(), 'Terminer', 'terminer')];
  }
  if (main) return [annuler, batir(k.entame, () => { if (enChaine(main)) s.trace.terminer(); k.terminer(); }, main.genre === 'materiau' ? 'Garder' : 'Bâtir')];
  if (s.outil === 'terrain') return barreTerrain(s, annuler);
  if (k.retouche) {
    const { cible } = s.selection;
    const bouge = k.retouche === 'deplacer';
    return [annuler, ...(bouge && k.tournable && cible && seTourne(s.partie.etat, cible) ? [a('tourner', 'Tourner', 'tourner', () => tournerDe(s, QUART))] : []), batir(k.entame, () => k.terminer(), k.retouche === 'deplacer' ? 'Poser' : 'Bâtir')];
  }
  return null;
}
const MOTS_TERRAIN: Readonly<Record<Travail, string>> = { champ: 'Semer', pre: 'Garder', agrandir: 'Acheter', rendre: 'Rendre', debroussailler: 'Couper', creuser: 'Creuser', remblayer: 'Combler', galerie: 'Creuser', carriere: 'Creuser', salle: 'Creuser' };
function barreTerrain(s: Session, annuler: Action): Action[] {
  const { pinceau: p } = s;
  const n = p.apercu.aAcheter?.length ?? 0;
  const mot = p.travail === 'agrandir' && !s.vit ? 'Agrandir' : MOTS_TERRAIN[p.travail];
  return [
    annuler,
    // Une galerie fait toujours un mètre de large.
    ...(p.travail === 'galerie' ? [] : [a('largeur', `${p.largeur}\u00a0m`, 'pinceau', () => p.largeurSuivante(), { dit: 'Largeur du pinceau' })]),
    a('gomme', 'Gomme', 'gomme', () => { p.gomme = !p.gomme; }, { actif: p.gomme }),
    ...(n ? [a('acheter-creuser', 'Acheter', 'agrandir', () => s.acheterPourCreuser(), { dit: `Acheter ${n}\u00a0m² pour y creuser` })] : []),
    a('valider-zone', mot, 'valider', () => s.validerPinceau(), { principal: true, inactif: p.vide || !p.apercu.possible }),
  ];
}

// ───────────────────────────── Le petit menu de ce qui est bâti ─────────────────────────────

const metres = (v: number): string => String(Math.round(v * 10) / 10).replace('.', ',');
function composer(s: Session): PetitMenu | null {
  const { etat } = s.partie;
  const c = s.selection.cible;
  const { construire: k } = s;
  if (!c) {
    if (s.nature) return { titre: direNature(etat, s.nature, false)?.titre ?? '', actions: actionsNature(s, s.nature) };
    const { solChoisi: q } = s;
    if (q) return { titre: q.pont ? 'Pont' : (SOLS[q.sol]?.nom ?? 'Sol'), ...(q.pont && { sous: SOLS[q.sol]?.nom ?? '' }), actions: [
      a('continuer', 'Continuer', 'pinceau', () => (q.pont ? s.prendrePont(q.sol) : s.prendreSol(q.sol))),
      a('supprimer', 'Enlever', 'supprimer', () => { s.enleverSol(); s.ouvrirConstruire(); }, { danger: true }),
    ] };
    const haut = s.hautChoisi && menuHaut(s);
    if (haut) return { titre: haut.titre, ...(haut.sous && { sous: haut.sous }), actions: [
      ...(haut.richesse ? [a('ameliorer', 'Améliorer', 'monter', haut.richesse)] : []),
      ...(haut.modele ? [a('modele', 'Modèle', 'modele', haut.modele)] : []),
      ...(haut.remettre ? [a('remettre', 'Remettre', 'valider', haut.remettre)] : []),
      ...(haut.enlever ? [a('supprimer', haut.modele ? 'Enlever ce bout' : 'Enlever', 'supprimer', haut.enlever, { danger: true })] : []),
    ] };
    if (s.champChoisi) return menuChamp(s, s.champChoisi);
    const neuf = menuCommence(s);
    return neuf && { titre: neuf.titre, sous: neuf.sous, actions: [
      ...(neuf.copier ? [a('comme-en-bas', 'Comme en bas', 'dupliquer', neuf.copier)] : []),
      a('commencer-sol', 'Sol', 'sol', neuf.sol), ...(neuf.mur ? [a('commencer-mur', 'Mur', 'mur', neuf.mur)] : []),
      a('supprimer', 'Ôter', 'supprimer', neuf.oter, { danger: true, dit: 'Ôter ce niveau' }),
    ] };
  }
  const tiroir = (nom: 'teinte' | 'battants' | 'portail', libelle: string, icone: NomIcone): Action => a(nom, libelle, icone, () => s.ouvrir(nom));
  const enlever = (r: () => ResultatDetaille, mot = 'Enlever'): Action => a('supprimer', mot, 'supprimer', () => { if (s.appliquer(r())) s.ouvrirConstruire(); }, { danger: true });
  const deplacer = a('entiere', 'Déplacer', 'main', () => k.retoucher('deplacer'));
  const copie = (de: Choisie = c): Action => a('dupliquer', 'Copier', 'dupliquer', () => copier(s, de));
  const plume = (x: Cible): Action[] => (porteUnTexte(etat, x) ? [a('ecrire', 'Écrire', 'plume', () => s.ecrire(c))] : []);
  const changer = (quoi: Ouvre, libelle: string, icone: NomIcone): Action => a(quoi, libelle, icone, () => k.changer(quoi));
  const details = (): void => s.ouvrir('meuble');
  /** Y a-t-il un autre modèle, ou un autre dessin ? */
  const autres = (sorte: Sorte | undefined, looks: number): boolean => looks > 1 || (!!sorte && !sorte.melange && versionsOffertes(etat, sorte).length > 1);

  switch (c.genre) {
    case 'meuble': {
      const m = etat.meubles.find((x) => x.id === c.meubleId);
      const f = m && MEUBLES[m.type];
      if (!m || !f) return null;
      const mieux = lireMeublePose(etat, m.id)?.amelioration;
      return {
        titre: nomComplet(f.nom, f.modeles[m.modele]), details,
        actions: [
          deplacer, ...(autres(sorteDuMeuble(m.type), f.modeles.length) ? [changer('modele', 'Modèle', 'modele')] : []),
          ...(mieux && typeof mieux !== 'string' ? [changer('ameliorer', 'Améliorer', 'monter')] : []),
          ...(m.type === 'tapis' ? [tiroir('teinte', 'Couleur', 'teinte')] : []),
          ...(offre(etat, { source: 'meuble', id: m.type }).permis ? [copie()] : []),
          enlever(() => supprimerMeuble(etat, m.id)),
        ],
      };
    }
    case 'exterieur': {
      const e = etat.exterieurs.find((x) => x.id === c.exterieurId);
      const f = e && ficheExterieur(e.type);
      if (!e || !f) return null;
      if (s.vit && e.id === etat.simulation?.caravane?.objetId) return { titre: 'Ma caravane', actions: [
        deplacer,
        a('supprimer', 'Enlever', 'supprimer', () => {
          if (!s.appliquer(supprimerExterieur(etat, e.id))) return;
          s.avis(resteCaravane(etat) ? 'La caravane est enlevée. Ses pièces restent à toi : elles serviront quand même.' : 'La caravane est enlevée.');
          s.ouvrirConstruire();
        }, { danger: true }),
      ] };
      return {
        titre: nomComplet(f.nom, f.modeles[e.modele]?.nom), details,
        actions: [
          deplacer, ...(autres(sorteDehors(e.type), f.modeles.length) ? [changer('modele', 'Modèle', 'modele')] : []), ...plume(c),
          ...(offre(etat, { source: 'exterieur', id: e.type }).permis ? [copie()] : []),
          enlever(() => supprimerExterieur(etat, e.id)),
        ],
      };
    }
    case 'trace': {
      const t = etat.traces.find((x) => x.id === c.traceId);
      const f = t && ficheExterieur(t.type);
      if (!t || !f) return null;
      const portail = portailDe(etat, s.selection.portail);
      if (portail) return menuPortail(s, t.id, portail, changer('modele', 'Modèle', 'modele'), tiroir('portail', 'Ouverture', 'heure'));
      return {
        titre: nomComplet(f.nom, f.modeles[t.modele]?.nom), sous: `${metres(longueurTrace(t.trace, t.ferme))}\u00a0m`, details,
        actions: [
          ...(autres(sorteDehors(t.type), f.modeles.length) ? [changer('modele', 'Modèle', 'modele')] : []), ...plume(c),
          ...(acceptePortail(t.type) ? [a('portail', 'Portail', 'portail', () => {
            const ou = s.selection.ici ?? centreCible(etat, c) ?? t.trace[0]!;
            const r = poserPortail(etat, { traceId: t.id, ou });
            if (!s.appliquer(r, false) || !r.portailId) return;
            s.selection.choisirPortail({ traceId: t.id, portailId: r.portailId });
            s.avis('Tire le portail pour le faire glisser.');
          })] : []),
          // Une vigne a son âge et ses racines : elle ne se déplace pas, et l'arracher la perd.
          ...(t.type === 'rang_vigne' ? [] : [deplacer]), ...(offre(etat, { source: 'exterieur', id: t.type }).permis ? [copie()] : []),
          t.type === 'rang_vigne' && s.vit && lireRang(etat, t.id) ? a('supprimer', 'Arracher', 'supprimer', () => k.demander({ titre: 'Arracher cette vigne ?', texte: 'Dans six heures de jeu, ses ceps sont perdus : replantée, elle se paie et attend de nouveau un hiver. D’ici là, Annuler la rend.', faire: () => { if (s.appliquer(supprimerTrace(s.partie.etat, t.id))) s.ouvrirConstruire(); } }), { danger: true })
            : enlever(() => supprimerTrace(etat, t.id)),
        ],
      };
    }
    case 'ouverture': {
      const o = batiDe(etat, c.maisonId)?.ouvertures.find((x) => x.id === c.ouvertureId);
      if (!o) return null;
      const portillon = estPortillon(o.style);
      const nom = o.libre ? 'Passage' : portillon ? 'Portillon' : o.type === 'porte' ? 'Porte' : 'Fenêtre';
      return {
        titre: (o.style && OUVERTURES[o.style]?.nom) || nom, sous: `${enMetres(o.largeur)} de large`,
        actions: [
          ...(o.libre ? [] : [changer('modele', 'Modèle', 'modele')]),
          ...(o.type === 'porte' ? [a('libre', o.libre ? 'Une porte' : 'Sans porte', o.libre ? 'porte' : 'passage', () => s.appliquer(changerOuverture(etat, c.maisonId, o.id, { libre: !o.libre })))] : []),
          // Barrer est un ordre : dans un pays, cela se fait en Agir, en tenant le doigt sur la porte.
          ...(o.type === 'porte' && !o.libre && !s.surLaCarte ? [verrou(s, o.id)] : []),
          enlever(() => supprimerOuverture(etat, c.maisonId, c.ouvertureId)),
        ],
      };
    }
    case 'maison': case 'piece': {
      const { partie } = s.selection;
      if (c.genre === 'maison' && partie) return partie.genre === 'coin' ? menuCoin(s, partie) : menuMur(s, partie, changer);
      const m = batiDe(etat, c.maisonId);
      return m ? menuMaison(s, m, c.genre === 'piece' ? c.pieceId : undefined, { changer, deplacer, copie, volets: tiroir('battants', 'Volets', 'fenetre') }) : null;
    }
  }
}

/** Rebâtir la même : seulement si chaque matière, porte, fenêtre et meuble qu'elle contient se pose encore à ce niveau. */
const copiable = (etat: EtatJeu, m: PlanMaison): boolean => [
  ...(m.toit ? [{ source: 'toit' as const, id: m.toit }] : []),
  ...m.pieces.flatMap((p) => [{ source: 'sol' as const, id: p.sol }, ...(p.mur ? [{ source: 'mur' as const, id: p.mur }] : [])]),
  ...(m.murs ?? []).map((x) => ({ source: 'mur' as const, id: x.materiau })),
  ...m.ouvertures.flatMap((o) => (o.style ? [{ source: 'ouverture' as const, id: o.style }] : [])),
  ...etat.meubles.flatMap((x) => (x.maisonId === m.id ? [{ source: 'meuble' as const, id: x.type }] : [])),
].every((x) => offre(etat, x).permis);
interface Communs {
  changer(quoi: Ouvre, libelle: string, icone: NomIcone): Action;
  deplacer: Action;
  copie(de?: Choisie): Action;
  volets: Action;
}
/** Ce que rend un ouvrage bâti que l'on démolit : la règle de la simulation (`DELAI_DEMOLITION`). */
const MOITIE = (le: 'le' | 'la'): string => `Dans six heures de jeu, la moitié de ses matériaux te revient. D’ici là, Annuler ${le} rend.`;
/** La même question dit aussi le nom que l'on perdrait : jamais deux de suite. */
const avecPerte = (s: Session, texte: string, r: ResultatDetaille): { texte: string; perte?: string } => { const p = s.nommer.perte(r); return p ? { texte: `${texte} ${p.phrase}`, perte: p.perte } : { texte }; };
/** Une maison, une de ses pièces, ou des murs libres : toujours le même menu. */
function menuMaison(s: Session, m: PlanMaison, pieceId: string | undefined, o: Communs): PetitMenu {
  const { etat } = s.partie;
  const { id } = m;
  const libres = !m.pieces.length;
  const n = libres ? 0 : nombrePieces(etat, id);
  const dans = pieceId ?? (n === 1 ? m.pieces[0]!.id.split('~')[0] : undefined);
  // Bâtie, elle ne se déplace ni ne tourne : on ne le propose pas.
  const mobile = !s.vit || libres || peutDeplacerMaison(etat, id).possible;
  const surface = m.pieces.reduce((x, p) => x + Math.abs(aire(p.contour)), 0);
  // Là-haut, on change ce qu'il y a à ce niveau ; la maison, elle, se déplace et se copie d'en bas.
  const la = s.partie.niveau;
  if (la) return {
    titre: nomDuNiveau(la), sous: `${metres(surface)}\u00a0m², ${n > 1 ? `${n} pièces` : 'une pièce'}`,
    actions: [
      ...(la === GRENIER ? [] : [o.changer('mur', 'Murs', 'mur')]),
      ...(dans ? [a('sol', 'Sol', 'sol', () => {
        if (!pieceId) s.selection.choisir({ genre: 'piece', maisonId: id, pieceId: dans });
        s.construire.changer('sol');
      })] : []),
      a('agrandir', 'Retoucher', 'agrandir', () => s.construire.retoucher('agrandir')),
      a('supprimer', 'Ôter', 'supprimer', () => s.construire.demander({ titre: la === GRENIER ? 'Ôter ce grenier ?' : 'Ôter cet étage ?', texte: MOITIE('le'), faire: () => void oterNiveau(s, id) }), { danger: true, dit: 'Ôter tout ce niveau' }),
    ],
  };
  return {
    titre: libres ? (m.souvenirs?.length ? 'Maison ouverte' : 'Murs libres') : direPieces(n, nombreHalles(etat, id)).replace(/, une? pièce$|, 1 pièce$/, ''),
    ...(!libres && { sous: `${metres(surface)}\u00a0m², ${n > 1 ? `${n} pièces` : 'une pièce'}` }),
    actions: [
      o.changer('mur', 'Murs', 'mur'),
      ...(dans ? [a('sol', 'Sol', 'sol', () => {
        if (!pieceId) s.selection.choisir({ genre: 'piece', maisonId: id, pieceId: dans });
        s.construire.changer('sol');
      })] : []),
      ...(libres ? [] : [o.changer('toit', 'Toit', 'toit'), o.volets]),
      a('agrandir', libres ? 'Retoucher' : 'Agrandir', 'agrandir', () => s.construire.retoucher('agrandir')),
      ...(mobile ? [o.deplacer] : []),
      ...(copiable(etat, m) ? [o.copie({ genre: 'maison', maisonId: id })] : []),
      a('garder', 'Plan', 'enregistrer', () => s.garderPlan(id)),
      // Une pièce parmi d'autres s'enlève en démolissant ses murs : ici, c'est toute la maison.
      a('supprimer', 'Démolir', 'supprimer', () => {
        const faire = (): void => { if (s.appliquer(supprimerMaison(s.partie.etat, id))) s.ouvrirConstruire(); };
        // Bâtie, elle ne rend que la moitié de ce qu'elle a coûté : on demande. Pas pour un tracé ni un chantier.
        if (s.vit && !libres && estCouverte(etat, m)) s.construire.demander({ titre: 'Démolir cette maison ?', ...avecPerte(s, MOITIE('la'), supprimerMaison(etat, id)), faire });
        else faire();
      }, { danger: true }),
    ],
  };
}

const LARGEURS_PORTAIL = [1, LARGEUR_PORTAIL.defaut, 2.4, 3.2, LARGEUR_PORTAIL.max];
/** Un portail choisi dans une clôture ou une haie. */
function menuPortail(s: Session, traceId: string, { portail: p }: PortailPlace, modele: Action, quand: Action): PetitMenu {
  const { etat } = s.partie;
  return {
    titre: 'Portail', sous: `${enMetres(p.largeur)} de large`,
    actions: [
      modele,
      a('largeur-portail', 'Largeur', 'largeur', () => {
        const suivante = LARGEURS_PORTAIL.find((x) => x > p.largeur + 0.05) ?? LARGEURS_PORTAIL[0]!;
        const r = changerPortail(etat, p.id, { largeur: suivante });
        // Pas la place d'être plus large : on repart de la plus étroite.
        s.appliquer(r.ok && r.etat !== etat ? r : changerPortail(etat, p.id, { largeur: LARGEURS_PORTAIL[0]! }), false);
      }),
      quand, ...(s.surLaCarte ? [] : [verrou(s, p.id)]),
      a('supprimer', 'Enlever', 'supprimer', () => {
        if (s.appliquer(supprimerPortail(etat, p.id), false)) s.selection.choisir({ genre: 'trace', traceId });
      }, { danger: true }),
    ],
  };
}

/** Un mur choisi : l'ouvrir, le plier, changer sa matière ou sa hauteur, le démolir. */
function menuMur(s: Session, c: Extract<CibleMur, { genre: 'pan' }>, changer: Communs['changer']): PetitMenu | null {
  const { etat } = s.partie;
  const m = batiDe(etat, c.maisonId);
  const mur = m?.murs?.find((x) => x.id === c.murId);
  const trait = contourMur(etat, c);
  if (!m || !mur || !trait) return null;
  const [p, q] = trait.points as [Vec, Vec];
  const milieu = { x: (p.x + q.x) / 2, y: (p.y + q.y) / 2 };
  const muret = mur.genre === 'muret';
  const poteaux = mur.genre === 'poteaux';
  const garder = (r: ResultatMur): void => { if (s.appliquer(r, false)) s.selection.revalider(s.partie.etat); };
  const enGenre = (id: string, libelle: string, genre: GenreMur | null): Action[] =>
    ((mur.genre ?? null) === genre ? [] : [a(id, libelle, genre === 'poteaux' ? 'poteaux' : 'mur', () => garder(changerGenreMur(etat, m.id, c.murId, genre)))]);
  return {
    titre: poteaux ? 'Poteaux' : muret ? 'Muret' : (MURS[mur.materiau]?.nom ?? 'Mur'), sous: enMetres(trait.longueur ?? 0),
    actions: [
      ...(poteaux ? [] : [changer('porte', muret ? 'Portillon' : 'Porte', 'porte')]),
      ...(muret || poteaux ? [] : [changer('fenetre', 'Fenêtre', 'fenetre')]),
      ...(poteaux ? [] : [a('passage', 'Passage', 'passage', () => { const r = ouvrirMur(s, c, 'porte', null, s.selection.ici); if (r) s.appliquer(r); })]),
      // Là où le joueur a touché le mur ; sur une porte, le modèle coupe juste à côté.
      a('couper', 'Plier', 'couper', () => s.construire.plier(s.selection.ici ?? milieu)),
      changer('mur', 'Matière', 'sol'),
      // Changer la hauteur d'un mur d'une maison bâtie l'ouvrirait : c'est pour les murs libres.
      ...(s.vit && m.pieces.length ? [] : [...enGenre('en-plein', 'Mur plein', null), ...enGenre('en-muret', 'Muret', 'muret'), ...enGenre('en-poteaux', 'Poteaux', 'poteaux')]),
      ...(m.pieces.length ? [] : [a('continuer', 'Continuer', 'tracer', () => {
        const l = s.selection.ici ?? milieu;
        s.prendreMur();
        s.trace.partirDe(Math.hypot(l.x - p.x, l.y - p.y) < Math.hypot(l.x - q.x, l.y - q.y) ? p : q);
      }), a('tous-murs', 'Tous', 'maison', () => s.selection.choisir({ genre: 'maison', maisonId: m.id }))]),
      a('supprimer', 'Démolir', 'supprimer', () => {
        // Ce qui tient debout, et non un mur seulement tracé, qui ne coûte rien à enlever.
        const debout = s.vit && estCouverte(etat, m) && !!pourDessin(etat).maisons.find((h) => h.id === m.id)?.murs?.some((x) => x.id === c.murId);
        const faire = (): void => {
          const r = supprimerMur(s.partie.etat, m.id, c.murId);
          if (!s.appliquer(r, false)) return;
          s.ouvrirConstruire();
          if (r.ok && r.avis) s.avis(r.avis);
          if (debout && r.ok) s.avis(`${r.avis ? `${r.avis} ` : ''}Mur démoli dans six heures de jeu : d’ici là, Annuler ne coûte rien. Ensuite, la moitié de ses matériaux te revient.`);
        };
        // Une pièce y perd un mur : elle s'ouvre, ou n'en fait plus qu'une avec sa voisine.
        if (debout) s.construire.demander({ titre: 'Démolir ce mur ?', ...avecPerte(s, MOITIE('le'), supprimerMur(etat, m.id, c.murId)), faire });
        else faire();
      }, { danger: true }),
    ],
  };
}

/** Un coin choisi : on le tire, ou un nouveau mur en part. */
function menuCoin(s: Session, c: Extract<CibleMur, { genre: 'coin' }>): PetitMenu | null {
  const point = contourMur(s.partie.etat, c)?.points[0];
  if (!point) return null;
  return { titre: 'Coin', sous: 'Tire-le pour le déplacer', actions: [
    a('mur', 'Mur d’ici', 'mur', () => {
      s.prendreMur();
      s.trace.partirDe(point);
    }),
    a('agrandir', 'Agrandir', 'agrandir', () => { s.construire.retoucher('agrandir'); }),
  ] };
}

/** Un champ ou un pré : le pinceau se rouvre, ou l'herbe reprend sa place. */
function menuChamp(s: Session, c: NonNullable<Session['champChoisi']>): PetitMenu | null {
  const { etat } = s.partie;
  const f = ficheDe(etat, c);
  if (!f) return null;
  const pre = 'preId' in c;
  const culture = pre ? undefined : etat.simulation?.parcelles.find((p) => p.id === c.parcelleId)?.culture;
  const l = f.lignes.find((x) => x.ordre && (x.id === 'supprimer' || x.id === 'pre-enlever'));
  return { titre: f.titre, actions: [
    a('continuer', 'Continuer', 'pinceau', () => (culture ? s.prendreChamp(culture) : s.prendreTerre('pre'))),
    ...(l ? [a('supprimer', 'Enlever', 'supprimer', () => {
      const faire = (): void => { if (s.recolte.appliquer(l.ordre!(s.partie.etat))) { s.ouvrirConstruire(); if (!s.message) s.avis(l.question?.fait ?? 'L’herbe reprend sa place.'); } };
      // Un champ ne revient pas avec Annuler : on demande, comme sur la carte.
      if (l.question) s.construire.demander({ titre: l.question.titre, texte: l.question.texte, faire });
      else faire();
    }, { danger: true })] : []),
  ] };
}

/** Ce que Construire peut faire de cet arbre, de ce rocher ou de ce buisson sauvage ; vide : rien, et c'est de l'herbe pour lui. */
export function actionsNature(s: Session, n: CibleNature): Action[] {
  const dit = direNature(s.partie.etat, n, false);
  if (dit?.buisson) return [a('couper', 'Couper', 'serpe', () => { s.nature = n; s.couperBuisson(); s.ouvrirConstruire(); })];
  return s.vit ? enleverNature(s, n) : [];
}
/** Un arbre ou un rocher qui gêne : le personnage peut l'enlever. */
function enleverNature(s: Session, n: CibleNature): Action[] {
  const l = n.genre === 'sauvage' ? ficheDe(s.partie.etat, { sauvageId: n.sauvageId })?.lignes.find((x) => (x.id === 'couper' || x.id === 'casser') && x.sorte === 'proposee') : undefined;
  return l ? [a('couper', l.id === 'couper' ? 'Couper' : 'Casser', l.id === 'couper' ? 'serpe' : 'construire', () => {
    if (!l.ordre || !s.recolte.appliquer(l.ordre(s.partie.etat))) return;
    s.ouvrirConstruire();
    s.avis('Ton personnage s’en occupera quand tu quitteras Construire.');
  })] : [];
}

/** Barrer ou débarrer la porte choisie : comme l'ouvrir, ce n'est pas construire, donc « Annuler » n'y touche pas. */
function verrou(s: Session, id: string): Action {
  const barree = !!battantDe(s.partie.etat, id)?.barree;
  return a('barrer', barree ? 'Débarrer' : 'Barrer', barree ? 'debarrer' : 'barrer', () => {
    s.barrer(id);
  }, { actif: barree });
}

const CONSIGNES: Record<Travail, string> = {
  creuser: 'Peins un canal ou un fossé, sur ta terre.',
  remblayer: 'Peins ce qu’il faut combler, depuis ta rive.',
  galerie: 'Trace ta mine en partant du pied de la montagne.',
  carriere: 'Peins ta carrière en partant du pied de la montagne.',
  pre: 'Peins de l’herbe sur ta terre : on la fauchera deux fois l’an.',
  salle: 'Peins ta demeure dans la roche : quatre cases au moins.',
  agrandir: 'Peins les cases à ajouter, en partant de ton terrain.',
  rendre: 'Peins les cases de ton terrain que tu veux rendre.',
  debroussailler: 'Peins les buissons à couper sur ton terrain.',
  champ: 'Peins ton champ sur ta terre : 100 m² de légumes par personne, ressemés en été.',
};
/** Ce que dit le bandeau du pinceau : quoi faire ; puis ce que la ligne du bas ne dit pas. Vide : rien à ajouter. */
export const consignePinceau = (s: Session): string => (s.pinceau.vide ? (s.pinceau.gomme ? 'La gomme efface ce que tu as peint.' : s.pinceau.travail === 'champ' ? `Peins ton champ sur ta terre : ${nomCulture(s.partie.etat, s.pinceau.culture).toLowerCase()}.` : s.pinceau.travail === 'galerie' && s.etages.n < -1 ? `Trace ta galerie à l’étage −${-s.etages.n}, depuis l’échelle ou une galerie.` : CONSIGNES[s.pinceau.travail]) : s.pinceau.apercu.suite ?? '');

/** Consigne montrée tant qu'un objet est en main. `coins` : ceux de la chaîne en cours, pour ce qui se trace. */
export function consigne(m: Main, coins = 0): string {
  if (enChaine(m) && coins) return coins > 2 ? 'Coin suivant, ou le premier pour fermer.' : 'Touche le coin suivant.';
  if (estEnSerie(m) && estMural(m)) return `${(m.genre === 'meuble' ? MEUBLES[m.type] : ficheExterieur(m.type))?.nom ?? 'Objet'} : glisse-le contre un mur, puis Bâtir.`;
  switch (m.genre) {
    case 'meuble': case 'exterieur': return `${(m.genre === 'meuble' ? MEUBLES[m.type] : ficheExterieur(m.type))?.nom ?? 'Objet'} : glisse, ou touche sa place, puis Bâtir.`;
    case 'mur': return 'Touche le premier coin.';
    case 'sol': return '';
    case 'trace': return `${ficheExterieur(m.type)?.nom ?? 'Tracé'} : touche chaque coin, ou glisse.`;
    case 'pont': return 'Glisse d’une rive à l’autre, au-dessus de l’eau.';
    case 'ouverture': return `${m.libre ? 'Passage' : estPortillon(m.style) ? 'Portillon' : m.type === 'porte' ? 'Porte' : 'Fenêtre'} : glisse sur un ${estPortillon(m.style) ? 'muret' : 'mur'}, puis Bâtir.`;
    case 'materiau': return m.source === 'toit' ? `${TOITS[m.id]?.nom ?? 'Toit'} : touche une maison.` : `${MURS[m.id]?.nom ?? 'Matériau'} : touche une pièce.`;
    case 'copie': return 'La copie : glisse, ou touche sa place, puis Bâtir.';
    case 'plan': return `${m.plan.nom} : glisse, ou touche sa place, puis Bâtir.`;
    case 'haut': return m.quoi === 'lucarne' ? 'Lucarne : touche le toit, puis Bâtir.' : `${m.forme === 'echelle' ? 'Échelle' : 'Escalier'} : touche sa place, puis Bâtir.`;
  }
}
