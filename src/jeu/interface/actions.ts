import { ficheExterieur } from '../../donnees/exterieur';
import { MEUBLES } from '../../donnees/meubles';
import { MURS, SOLS, TOITS } from '../../donnees/materiaux';
import { OUVERTURES } from '../../donnees/ouvertures';
import {
  type GenreMur, type PortailPlace, type ResultatDetaille, type ResultatMur, barrerPorte, batiDe, batis, battantDe, changerGenreMur, changerOuverture, contourMur, couperMur, debarrerPorte, dupliquerExterieur, estHalle, estPortillon, dupliquerMaison, dupliquerMeuble, dupliquerTrace, maisonDe,
  LARGEUR_PORTAIL, acceptePortail, changerPortail, centreCible, poserPortail, porteUnTexte, poserOuverture, supprimerPortail, supprimerExterieur, supprimerMaison, supprimerMeuble, supprimerMur, supprimerOuverture, supprimerTrace,
} from '../../modele';
import type { Vec } from '../../rendu/contrat';
import type { PlanMaison } from '../../modele/plan';
import type { Cible, CibleMur, EtatJeu } from '../contrat';
import { QUART, changerModele, modelesDe, tournerDe } from './edition';
import type { NomIcone } from './icones';
import { resteCaravane } from './caravane';
import { culturesActives, estCouverte, pourDessin, peutDeplacerMaison, terrassementActif } from './lectures';
import { ficheDe } from './fiches';
import { offre } from './tiroirs/offre';
import { nomCulture } from './vivres';
import { direNature } from './nature';
import type { ModeSol } from './outils/brosse';
import { estAccroche, estMural } from './outils/mural';
import { estEnSerie } from './outils/poser';
import { CREUSER, type Travail } from './outils/pinceau';
import { enChaine } from './outils/tracer';
import type { Main } from './outils/types';
import { enMetres } from './outils/suivi';
import { nombreHalles, nombrePieces, portailDe } from './selection';
import type { Session } from './session';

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
  /** Au doigt, rangée derrière le bouton « Plus ». */
  second?: boolean;
  /** Commande dont le bouton montre la touche ; par défaut, celle qui porte le même nom. */
  commande?: string;
}

/** Partout le même nom : celui de la fiche, puis celui du modèle. */
export const nomComplet = (fiche: string, modele?: string): string => (modele && modele !== fiche ? `${fiche} · ${modele}` : fiche);

/** `halles` : parmi ces pièces, celles qui sont ouvertes sur le dehors. */
const direPieces = (n: number, halles: number): string => {
  const fermees = n - halles;
  if (!fermees) return 'Halle';
  return `Maison, ${fermees} pièce${fermees > 1 ? 's' : ''}${halles ? ` et ${halles > 1 ? `${halles} abris` : 'un abri'}` : ''}`;
};

/** Applique une copie, et la montre en entier : elle naît à côté, parfois hors de l'écran. */
function copier(s: Session, r: ResultatDetaille): void {
  const b = s.appliquer(r) && s.boiteDe(s.selection.cible);
  if (!b) return;
  const { camera } = s;
  const marge = camera.metres(24);
  const large = { x0: b.x0 - marge, y0: b.y0 - marge, x1: b.x1 + marge, y1: b.y1 + marge };
  const z = camera.zone;
  const tient = (large.x1 - large.x0) * camera.vue.echelle <= z.x1 - z.x0 - 24 && (large.y1 - large.y0) * camera.vue.echelle <= z.y1 - z.y0 - 24;
  if (tient) camera.montrer(large);
  else camera.recadrer(b, { marge: 1 });
}

/** Sur un téléphone, au plus cinq boutons, Retour et Plus compris : le reste passe derrière « Plus », ce qui sert le moins d'abord. */
const BOUTONS_MAX = 5;
const MOINS_UTILES = ['dupliquer', 'toit', 'mur', 'couper', 'libre', 'plans', 'fenetre', 'largeur-sol', 'largeur', 'gomme', 'debroussailler', 'remblayer', 'salle', 'carriere', 'galerie'];
function alleger(actions: readonly Action[]): Action[] {
  const l = [...actions];
  const cacher = (i: number): void => { l[i] = { ...l[i]!, second: true }; };
  // Terminer tient lieu de Retour.
  const retour = l.some((x) => x.id === 'terminer') ? 0 : 1;
  while (retour + l.filter((x) => !x.second).length + Number(l.some((x) => x.second)) > BOUTONS_MAX) {
    const utile = MOINS_UTILES.map((id) => l.findIndex((x) => x.id === id && !x.second && !x.actif)).find((i) => i >= 0) ?? l.map((x) => !x.second && !x.danger && !x.principal && !x.actif).lastIndexOf(true);
    if (utile < 0) break;
    cacher(utile);
  }
  return l;
}
/** À la souris, la place ne manque pas : tout se voit, sans « Plus ». Ce qui efface se range en dernier. */
const deployer = (actions: readonly Action[]): Action[] => [...actions.filter((x) => !x.danger), ...actions.filter((x) => x.danger)].map(({ second: _, ...x }) => x);
/** Nom de ce qui est choisi, et ses boutons. Au doigt, cinq au plus : le reste derrière « Plus ». */
export function contexte(s: Session): { titre: string; actions: Action[] } {
  const c = composer(s);
  if (s.souris) return { ...c, actions: deployer(c.actions) };
  return !s.trace.questions.length ? { ...c, actions: alleger(c.actions) } : c;
}
function composer(s: Session): { titre: string; actions: Action[] } {
  const { etat } = s.partie;
  const c = s.selection.cible;
  const a = (id: string, libelle: string, icone: NomIcone, faire: () => void, plus: Partial<Action> = {}): Action => ({ id, libelle, icone, faire, ...plus });
  const tiroir = (nom: 'sol' | 'mur' | 'toit' | 'ouverture' | 'teinte' | 'battants' | 'portail' | 'outilMur' | 'outilSol', libelle: string, icone: NomIcone): Action =>
    a(nom, libelle, icone, () => s.ouvrir(s.tiroir === nom ? null : nom), { actif: s.tiroir === nom });

  const passage = (): Action => a('passage', 'Passage', 'passage', () => s.prendre(s.main?.genre === 'ouverture' && s.main.libre ? null : { genre: 'ouverture', type: 'porte', libre: true }), { actif: s.main?.genre === 'ouverture' && !!s.main.libre });
  const arme = (type: 'porte' | 'fenetre', libelle: string): Action =>
    a(type, libelle, type, () => s.prendre(s.main?.genre === 'ouverture' && s.main.type === type && !s.main.libre ? null : { genre: 'ouverture', type, style: s.styles[type] }), { actif: s.main?.genre === 'ouverture' && s.main.type === type && !s.main.libre });

  const { main } = s;
  if (s.trace.questions.length) return {
    titre: 'Ajouter une porte ici ?',
    actions: [
      a('oui-porte', 'Ajouter', 'porte', () => s.trace.repondre(true), { principal: true, commande: 'valider' }),
      a('sans-porte', 'Plus tard', 'croix', () => s.trace.repondre(false), { commande: 'echapper' }),
    ],
  };
  if (main?.genre === 'sol') return { titre: '', actions: outilSol(s, a, tiroir('outilSol', 'Matière', 'sol')) };
  if (main) {
    const nb = estEnSerie(main) ? modelesDe(main).length : 0;
    return {
      titre: '',
      actions: [
        a('terminer', 'Terminer', 'valider', () => s.terminer(), { principal: true }),
        ...(main.genre === 'mur' ? [tiroir('outilMur', 'Type de mur', 'mur')] : []),
        ...(estEnSerie(main) && nb > 1 ? [a('modeles', 'Modèle', 'modele', () => s.ouvrir(s.tiroir === 'modele' ? null : 'modele'), { actif: s.tiroir === 'modele' })] : []),
        ...((main.genre === 'meuble' || main.genre === 'exterieur') && !estMural(main) ? [a('tourner', 'Tourner', 'tourner', () => tournerDe(s, QUART))] : []),
        ...(main.genre === 'ouverture' ? [arme('porte', 'Porte'), arme('fenetre', 'Fenêtre'), passage()] : []),
      ],
    };
  }
  if (!c) {
    const dit = s.nature && direNature(etat, s.nature, s.visite);
    if (dit) return { titre: dit.titre, actions: dit.buisson ? [a('couper', 'Couper', 'serpe', () => s.couperBuisson())] : s.vit && !s.visite ? enleverNature(s, a) : [] };
    const { solChoisi: q } = s;
    if (q) return { titre: `${q.pont ? 'Pont' : 'Sol'} : ${(SOLS[q.sol]?.nom ?? 'sol').toLowerCase()}`, actions: [
      a('repeindre', 'Matière', 'sol', () => s.prendreSol(q.sol)),
      a('supprimer', q.pont ? 'Enlever le pont' : 'Enlever ce sol', 'supprimer', () => s.enleverSol(), { danger: true }),
    ] };
    if (s.outil === 'terrain') return { titre: '', actions: outilTerrain(s, a) };
    if (s.outil !== 'batir') return { titre: '', actions: [] };
    return {
      titre: '',
      actions: [
        a('tracer', 'Mur', 'mur', () => s.prendreMur(), { commande: 'outil.mur' }),
        a('sol-dehors', 'Sol', 'sol', () => s.prendreSol(), { commande: 'outil.sol' }),
        ...(batis(etat).length ? [arme('porte', 'Porte'), arme('fenetre', 'Fenêtre')] : []),
        a('plans', 'Plans', 'plans', () => s.ouvrir('plans')),
      ],
    };
  }

  const plume = (x: Cible): Action[] => (porteUnTexte(etat, x) ? [a('ecrire', 'Écrire', 'plume', () => s.ecrire(c))] : []);

  switch (c.genre) {
    case 'meuble': {
      const m = etat.meubles.find((x) => x.id === c.meubleId);
      const f = m && MEUBLES[m.type];
      if (!m || !f) return { titre: '', actions: [] };
      return {
        titre: nomComplet(f.nom, f.modeles[m.modele]),
        actions: [
          // Tout le reste est dans son petit menu, qui s'ouvre en le touchant.
          a('menu-meuble', 'Actions', 'construire', () => s.ouvrirMeuble()),
          ...(estAccroche(etat, c) ? [] : [a('tourner', 'Tourner', 'tourner', () => tournerDe(s, QUART))]),
          ...(offre(etat, { source: 'meuble', id: m.type }).permis ? [a('dupliquer', 'Dupliquer', 'dupliquer', () => copier(s, dupliquerMeuble(etat, m.id)), { second: true })] : []),
          a('supprimer', 'Enlever', 'supprimer', () => s.appliquer(supprimerMeuble(etat, m.id)), { danger: true }),
        ],
      };
    }
    case 'exterieur': {
      const e = etat.exterieurs.find((x) => x.id === c.exterieurId);
      const f = e && ficheExterieur(e.type);
      if (!e || !f) return { titre: '', actions: [] };
      const chariot = s.vit && e.id === etat.simulation?.caravane?.objetId;
      return {
        titre: chariot ? 'Ma caravane' : nomComplet(f.nom, f.modeles[e.modele]?.nom),
        actions: chariot ? [
          a('tourner', 'Tourner', 'tourner', () => tournerDe(s, QUART)),
          a('supprimer', 'Enlever', 'supprimer', () => { if (s.appliquer(supprimerExterieur(etat, e.id))) s.avis(resteCaravane(etat) ? 'La caravane est enlevée. Ses pièces restent à toi : elles serviront quand même.' : 'La caravane est enlevée.'); }, { danger: true }),
        ] : [
          ...plume(c),
          a('modele', 'Modèle', 'modele', () => changerModele(s, 1)),
          ...(estAccroche(etat, c) || f.categorie === 'arbre' ? [] : [a('tourner', 'Tourner', 'tourner', () => tournerDe(s, QUART))]),
          a('details', 'Détails', 'loupe', () => s.ouvrir('meuble'), { second: true }),
          ...(offre(etat, { source: 'exterieur', id: e.type }).permis ? [a('dupliquer', 'Dupliquer', 'dupliquer', () => copier(s, dupliquerExterieur(etat, e.id)), { second: true })] : []),
          a('supprimer', 'Supprimer', 'supprimer', () => s.appliquer(supprimerExterieur(etat, e.id)), { danger: true }),
        ],
      };
    }
    case 'trace': {
      const t = etat.traces.find((x) => x.id === c.traceId);
      const f = t && ficheExterieur(t.type);
      if (!t || !f) return { titre: '', actions: [] };
      const portail = portailDe(etat, s.selection.portail);
      if (portail) return menuPortail(s, a, t.id, portail, tiroir('portail', 'Quand l’ouvrir', 'heure'));
      return {
        titre: nomComplet(f.nom, f.modeles[t.modele]?.nom),
        actions: [
          ...plume(c),
          a('modele', 'Modèle', 'modele', () => changerModele(s, 1)),
          ...(acceptePortail(t.type) ? [a('portail', 'Un portail', 'portail', () => {
            const ou = s.selection.ici ?? centreCible(etat, c) ?? t.trace[0]!;
            const r = poserPortail(etat, { traceId: t.id, ou });
            if (!s.appliquer(r, false) || !r.portailId) return;
            s.selection.choisirPortail({ traceId: t.id, portailId: r.portailId });
            s.avis('Tire le portail pour le faire glisser.');
          })] : []),
          a('details', 'Détails', 'loupe', () => s.ouvrir('meuble'), { second: true }),
          ...(offre(etat, { source: 'exterieur', id: t.type }).permis ? [a('dupliquer', 'Dupliquer', 'dupliquer', () => copier(s, dupliquerTrace(etat, t.id)), { second: true })] : []),
          a('supprimer', 'Supprimer', 'supprimer', () => s.appliquer(supprimerTrace(etat, t.id)), { danger: true }),
        ],
      };
    }
    case 'ouverture': {
      const o = batiDe(etat, c.maisonId)?.ouvertures.find((x) => x.id === c.ouvertureId);
      if (!o) return { titre: '', actions: [] };
      const portillon = estPortillon(o.style);
      const nom = o.libre ? 'Passage' : portillon ? 'Portillon' : o.type === 'porte' ? 'Porte' : 'Fenêtre';
      const { largeur } = o;
      return {
        titre: `${portillon ? OUVERTURES[o.style!]!.nom : nomComplet(nom, o.style && OUVERTURES[o.style]?.nom)}, ${enMetres(largeur)}`,
        actions: [
          tiroir('ouverture', 'Modèle', 'modele'),
          ...(o.type === 'porte' ? [a('libre', o.libre ? 'Remettre la porte' : 'Sans porte', o.libre ? 'porte' : 'passage', () => s.appliquer(changerOuverture(etat, c.maisonId, o.id, { libre: !o.libre })))] : []),
          // Barrer est un ordre : dans un pays, cela se fait en Agir, en tenant le doigt sur la porte.
          ...(o.type === 'porte' && !o.libre && !s.surLaCarte ? [verrou(s, a, o.id)] : []),
          a('supprimer', 'Supprimer', 'supprimer', () => s.appliquer(supprimerOuverture(etat, c.maisonId, c.ouvertureId)), { danger: true }),
        ],
      };
    }
    case 'maison': case 'piece': {
      const { partie } = s.selection;
      if (c.genre === 'maison' && partie) return partie.genre === 'coin' ? menuCoin(s, a, partie) : menuMur(s, a, partie, tiroir('mur', 'Matériau', 'mur'));
      const m = batiDe(etat, c.maisonId);
      return m ? menuMaison(s, a, tiroir, m.id, c.genre === 'piece' ? c.pieceId : undefined) : { titre: '', actions: [] };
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
type Tiroir = (nom: 'sol' | 'mur' | 'toit' | 'battants', libelle: string, icone: NomIcone) => Action;
/** Une maison, une de ses pièces, ou des murs libres : toujours la même barre. */
function menuMaison(s: Session, a: Faire, tiroir: Tiroir, id: string, pieceId?: string): { titre: string; actions: Action[] } {
  const { etat } = s.partie;
  const m = batiDe(etat, id)!;
  const libres = !m.pieces.length;
  const n = libres ? 0 : nombrePieces(etat, id);
  const dans = pieceId ?? (n === 1 ? m.pieces[0]!.id.split('~')[0] : undefined);
  // Bâtie, elle ne se déplace ni ne tourne : on ne le propose pas.
  const mobile = !s.vit || libres || peutDeplacerMaison(etat, id).possible;
  const rare = (x: Action): Action => ({ ...x, second: true });
  const plein = (x: Action): Action => (s.vit ? rare(x) : x);
  return {
    titre: libres ? (m.souvenirs?.length ? 'Maison ouverte' : 'Murs libres') : pieceId && n > 1 ? (estHalle(maisonDe(etat, id)!, pieceId) ? 'Halle' : 'Pièce') : direPieces(n, nombreHalles(etat, id)),
    actions: [
      ...(dans ? [pieceId ? tiroir('sol', 'Sol', 'sol') : a('sol', 'Sol', 'sol', () => {
        s.maisonEntiere = false;
        s.selection.choisir({ genre: 'piece', maisonId: id, pieceId: dans });
        s.ouvrir('sol');
      })] : []),
      tiroir('mur', libres ? 'Matériau' : 'Murs', 'mur'),
      ...(libres ? [] : [plein(tiroir('toit', 'Toit', 'toit'))]),
      ...(mobile ? [rare(a('tourner', 'Tourner', 'tourner', () => {
        // Une pièce parmi d'autres ne tourne pas seule : c'est toute la maison.
        if (pieceId && n > 1) s.selection.choisir({ genre: 'maison', maisonId: id });
        tournerDe(s, QUART);
      })), rare(a('entiere', 'Déplacer', 'main', () => {
        s.passerEnMaison();
        s.selection.choisir({ genre: 'maison', maisonId: id });
        s.avis(libres ? 'Tire ces murs où tu veux.' : 'Tire la maison où tu veux.');
      }))] : []),
      ...(libres ? [] : [rare(tiroir('battants', 'Portes et volets', 'porte'))]),
      rare(a('garder', 'Garder le plan', 'enregistrer', () => s.garderPlan(id))),
      ...(copiable(etat, m) ? [rare(a('dupliquer', s.vit && !libres ? 'Rebâtir la même ailleurs' : 'Dupliquer', 'dupliquer', () => copier(s, dupliquerMaison(etat, id))))] : []),
      // Une pièce parmi d'autres s'enlève en démolissant ses murs : le bouton parle alors de toute la maison.
      { ...a('supprimer', !s.vit ? 'Supprimer' : pieceId && n > 1 ? 'Démolir la maison' : 'Démolir', 'supprimer', () => s.appliquer(supprimerMaison(etat, id)), { danger: true }), ...(pieceId && n > 1 && { second: true }) },
    ],
  };
}

/** Un arbre ou un rocher qui gêne : le personnage peut l'enlever. */
function enleverNature(s: Session, a: Faire): Action[] {
  const n = s.nature;
  const l = n?.genre === 'sauvage' ? ficheDe(s.partie.etat, { sauvageId: n.sauvageId })?.lignes.find((x) => (x.id === 'couper' || x.id === 'casser') && x.sorte === 'proposee') : undefined;
  return l ? [a('couper', `Faire ${l.bouton.toLowerCase()}`, l.id === 'couper' ? 'serpe' : 'construire', () => {
    if (l.ordre && s.recolte.appliquer(l.ordre(s.partie.etat))) s.avis('Ton personnage s’en occupera quand tu quitteras Construire.');
  })] : [];
}

const LARGEURS_PORTAIL = [1, LARGEUR_PORTAIL.defaut, 2.4, 3.2, LARGEUR_PORTAIL.max];
/** Un portail choisi dans une clôture ou une haie. */
function menuPortail(s: Session, a: Faire, traceId: string, { portail: p }: PortailPlace, quand: Action): { titre: string; actions: Action[] } {
  const { etat } = s.partie;
  return {
    titre: `Portail, ${enMetres(p.largeur)}`,
    actions: [
      a('modele', 'Modèle', 'modele', () => changerModele(s, 1)),
      a('largeur-portail', 'Largeur', 'largeur', () => {
        const suivante = LARGEURS_PORTAIL.find((x) => x > p.largeur + 0.05) ?? LARGEURS_PORTAIL[0]!;
        const r = changerPortail(etat, p.id, { largeur: suivante });
        // Pas la place d'être plus large : on repart de la plus étroite.
        s.appliquer(r.ok && r.etat !== etat ? r : changerPortail(etat, p.id, { largeur: LARGEURS_PORTAIL[0]! }), false);
      }),
      quand, ...(s.surLaCarte ? [] : [verrou(s, a, p.id)]),
      a('supprimer', 'Supprimer', 'supprimer', () => {
        if (s.appliquer(supprimerPortail(etat, p.id), false)) s.selection.choisir({ genre: 'trace', traceId });
      }, { danger: true }),
    ],
  };
}

/** Un mur choisi : le couper, l'ouvrir, changer son matériau ou sa hauteur, le supprimer. */
function menuMur(s: Session, a: Faire, c: Extract<CibleMur, { genre: 'pan' }>, materiau: Action): { titre: string; actions: Action[] } {
  const { etat } = s.partie;
  const m = batiDe(etat, c.maisonId);
  const mur = m?.murs?.find((x) => x.id === c.murId);
  const trait = contourMur(etat, c);
  if (!m || !mur || !trait) return { titre: '', actions: [] };
  const [p, q] = trait.points as [Vec, Vec];
  const milieu = { x: (p.x + q.x) / 2, y: (p.y + q.y) / 2 };
  const muret = mur.genre === 'muret';
  const poteaux = mur.genre === 'poteaux';
  const enGenre = (id: string, libelle: string, genre: GenreMur | null): Action[] =>
    ((mur.genre ?? null) === genre ? [] : [a(id, libelle, genre === 'poteaux' ? 'poteaux' : 'mur', () => garder(changerGenreMur(etat, m.id, c.murId, genre)), { second: true })]);
  const poser = (type: 'porte' | 'fenetre', libre = false) => (): unknown =>
    s.appliquer(poserOuverture(etat, { type, maisonId: m.id, murId: c.murId, ou: milieu, ...(libre ? { libre } : { style: muret && type === 'porte' ? s.portillon : s.styles[type] }) }));
  const couper = (): void => {
    // Là où le joueur a touché le mur ; sur une porte, le modèle coupe juste à côté.
    const r = couperMur(etat, m.id, c.murId, s.selection.ici ?? milieu);
    // Le coin neuf est choisi : il n'y a plus qu'à le tirer.
    if (s.appliquer(r, false) && r.ok && r.arrivee) {
      s.selection.choisir({ genre: 'coin', maisonId: r.maisonId ?? m.id, coinId: r.arrivee.coinId });
      s.avis('Tire le coin neuf pour plier le mur.');
    }
  };
  const garder = (r: ResultatMur): void => {
    if (!s.appliquer(r, false)) return;
    s.selection.revalider(s.partie.etat);
  };
  return {
    titre: `${poteaux ? 'Poteaux' : muret ? 'Muret' : 'Mur'}, ${enMetres(trait.longueur ?? 0)}`,
    actions: [
      a('couper', 'Plier', 'couper', couper),
      ...(poteaux ? [] : [a('porte', muret ? 'Portillon' : 'Porte', 'porte', poser('porte'))]),
      ...(muret || poteaux ? [] : [a('fenetre', 'Fenêtre', 'fenetre', poser('fenetre'))]),
      materiau,
      a('supprimer', s.vit ? 'Démolir' : 'Supprimer', 'supprimer', () => {
        // Rien ne reste choisi : « Démolir la maison » viendrait sinon sous le doigt, au même endroit.
        const r = supprimerMur(etat, m.id, c.murId);
        // Ce qui tient debout, et non un mur seulement tracé, qui ne coûte rien à enlever.
        const debout = s.vit && estCouverte(etat, m) && !!pourDessin(etat).maisons.find((h) => h.id === m.id)?.murs?.some((x) => x.id === c.murId);
        if (!s.appliquer(r, !s.vit) || !s.vit) return;
        s.selection.choisir(null);
        if (debout && r.ok) s.avis(`${r.avis ? `${r.avis} ` : ''}Mur démoli dans six heures de jeu : d’ici là, Annuler ne coûte rien. Ensuite, la moitié de ses matériaux te revient.`);
      }, { danger: true }),
      ...(poteaux ? [] : [a('passage', 'Passage', 'passage', poser('porte', true), { second: true })]),
      // Changer la hauteur d'un mur d'une maison bâtie l'ouvrirait : c'est pour les murs libres.
      ...(s.vit && m.pieces.length ? [] : [...enGenre('en-plein', 'En mur plein', null), ...enGenre('en-muret', 'En muret', 'muret'), ...enGenre('en-poteaux', 'En poteaux', 'poteaux')]),
      ...(m.pieces.length ? [] : [a('entiere', 'Tous ces murs', 'maison', () => {
        s.passerEnMaison();
        s.selection.choisir({ genre: 'maison', maisonId: m.id });
      }, { second: true })]),
    ],
  };
}

/** Un coin choisi : on le tire, ou un nouveau mur en part. */
function menuCoin(s: Session, a: Faire, c: Extract<CibleMur, { genre: 'coin' }>): { titre: string; actions: Action[] } {
  const point = contourMur(s.partie.etat, c)?.points[0];
  if (!point) return { titre: '', actions: [] };
  return {
    titre: 'Coin : tire-le pour le déplacer',
    actions: [
      a('mur', 'Mur d’ici', 'mur', () => {
        s.prendreMur();
        s.ouvrir(null);
        s.trace.partirDe(point);
      }),
    ],
  };
}

/** Barrer ou débarrer la porte choisie : comme l'ouvrir, ce n'est pas construire, donc « Annuler » n'y touche pas. */
function verrou(s: Session, a: Faire, id: string): Action {
  const barree = !!battantDe(s.partie.etat, id)?.barree;
  return a('barrer', barree ? 'Débarrer' : 'Barrer', barree ? 'debarrer' : 'barrer', () => {
    s.barrer(id);
  }, { actif: barree });
}

type Faire = (id: string, libelle: string, icone: NomIcone, faire: () => void, plus?: Partial<Action>) => Action;
/** L'outil Sol : matière, travail, et largeur du pinceau. */
function outilSol(s: Session, a: Faire, matiere: Action): Action[] {
  const { brosse: b } = s;
  const mode = (m: ModeSol, libelle: string, icone: NomIcone): Action => a(m, libelle, icone, () => s.choisirTravailSol(m), { actif: b.mode === m });
  return [
    a('terminer', 'Terminer', 'valider', () => s.terminer(), { principal: true }), matiere,
    mode('peindre', 'Peindre', 'pinceau'), mode('gommer', 'Gommer', 'gomme'), { ...mode('remplir', 'Remplir', 'remplir'), second: b.mode !== 'remplir' },
    a('largeur-sol', `Largeur ${String(b.largeur).replace('.', ',')}\u00a0m`, 'largeur', () => b.largeurSuivante()),
  ];
}
/** Le pinceau du terrain : ce qu'on fait des cases peintes, sa largeur, la gomme, et Valider dès qu'il y a de quoi. */
function outilTerrain(s: Session, a: Faire): Action[] {
  const { pinceau: p } = s;
  const travail = (t: Travail, libelle: string, icone: NomIcone): Action => a(t, libelle, icone, () => p.choisirTravail(t), { actif: p.travail === t });
  const nouveau = culturesActives(s.partie.etat);
  const semer = (c: 'ble' | 'legumes', libelle: string): Action => a(c, libelle, c, () => p.choisirCulture(c), { actif: p.culture === c });
  const [terre, montagne] = [terrassementActif(s.partie.etat), !!s.partie.etat.simulation?.montagne];
  if (terre || montagne) return barreTerrain(s, a, travail, nouveau, { terre, montagne });
  return [
    ...(p.vide ? [] : [a('valider-zone', 'Valider', 'valider', () => s.validerPinceau(), { principal: true })]),
    ...(p.travail === 'champ' && nouveau ? [a('culture', nomCulture(s.partie.etat, p.culture), 'jardin', () => s.choisirChamp())] : p.travail === 'champ' ? [semer('legumes', 'Légumes'), semer('ble', 'Blé')] : [
      travail('agrandir', 'Agrandir', 'agrandir'), { ...travail('rendre', 'Rendre de la terre', 'rendre'), second: p.travail !== 'rendre' }, travail('debroussailler', 'Défricher', 'serpe'),
      ...(p.vide && s.recolte.active ? [nouveau ? a('champ', 'Champ', 'ble', () => s.choisirChamp()) : travail('champ', 'Champ', 'ble')] : []),
    ]),
    a('largeur', `Pinceau ${p.largeur}\u00a0m`, 'pinceau', () => p.largeurSuivante()),
    a('gomme', 'Gomme', 'gomme', () => { p.gomme = !p.gomme; }, { actif: p.gomme }),
  ];
}

/** Avec la terre et la roche à creuser : ce que l'on fait d'abord, ses réglages ensuite ; jamais plus de cinq boutons et « Plus ». */
function barreTerrain(s: Session, a: Faire, travail: (t: Travail, libelle: string, icone: NomIcone) => Action, champs: boolean, o: { terre: boolean; montagne: boolean }): Action[] {
  const { pinceau: p } = s;
  const rare = (x: Action): Action => ({ ...x, second: true });
  const valider = p.vide || (CREUSER.has(p.travail) && !p.apercu.possible) ? [] : [a('valider-zone', 'Valider', 'valider', () => s.validerPinceau(), { principal: true })];
  const reglages = [...(p.travail === 'galerie' ? [] : [a('largeur', `Pinceau ${p.largeur}\u00a0m`, 'pinceau', () => p.largeurSuivante())]), a('gomme', 'Gomme', 'gomme', () => { p.gomme = !p.gomme; }, { actif: p.gomme })];
  const n = p.apercu.aAcheter?.length ?? 0;
  if (p.travail === 'champ') return [...valider, a('culture', nomCulture(s.partie.etat, p.culture), 'jardin', () => s.choisirChamp()), ...reglages];
  if (p.travail === 'pre') return [...valider, travail('pre', 'Pré à foin', 'foin'), ...reglages];
  if (p.travail === 'creuser' || p.travail === 'remblayer') return [...valider, travail('creuser', 'Creuser', 'pelle'), travail('remblayer', 'Combler', 'combler'), ...(n ? [a('acheter-creuser', `Acheter ${n}\u00a0m²`, 'agrandir', () => s.acheterPourCreuser())] : []), ...(n && valider.length ? reglages.map(rare) : reglages)];
  // Sous le premier étage, on ne creuse que des galeries.
  if (p.travail === 'galerie' && s.etages.n < -1) return [...valider, travail('galerie', 'Galerie', 'galerie'), ...reglages];
  if (p.travail === 'galerie' || p.travail === 'carriere' || p.travail === 'salle') return [...valider, travail('galerie', 'Mine', 'galerie'), travail('carriere', 'Carrière', 'carriere'), travail('salle', 'Demeure', 'maison'), ...reglages.map(rare)];
  if (!p.vide) return [...valider, travail(p.travail, { agrandir: 'Agrandir', rendre: 'Rendre', debroussailler: 'Défricher' }[p.travail], p.travail === 'debroussailler' ? 'serpe' : p.travail), ...reglages];
  return [
    travail('agrandir', 'Agrandir', 'agrandir'), travail('debroussailler', 'Défricher', 'serpe'), ...(s.recolte.active ? [champs ? a('champ', 'Champ', 'ble', () => s.choisirChamp()) : travail('champ', 'Champ', 'ble')] : []),
    ...(o.terre ? [travail('creuser', 'Creuser', 'pelle')] : []), ...(o.montagne ? [rare(travail('galerie', 'Mine et carrière', 'galerie'))] : []), ...(s.partie.etat.simulation?.elevage ? [rare(travail('pre', 'Pré à foin', 'foin'))] : []), ...(s.partie.etat.simulation?.familles ? [rare(a('commun', 'Zone commune', 'lieux', () => s.familles.tracerCommun()))] : []), rare(travail('rendre', 'Rendre de la terre', 'rendre')), ...reglages.map(rare),
  ];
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
/** Ce que dit le bandeau du pinceau : quoi faire, puis ce que donnerait la zone peinte. */
export const consignePinceau = (s: Session): string => (s.pinceau.vide ? (s.pinceau.gomme ? 'La gomme efface ce que tu as peint.' : s.pinceau.travail === 'champ' && culturesActives(s.partie.etat) ? `Peins ton champ sur ta terre : ${nomCulture(s.partie.etat, s.pinceau.culture).toLowerCase()}.` : s.pinceau.travail === 'galerie' && s.etages.n < -1 ? `Trace ta galerie à l’étage −${-s.etages.n}, depuis l’échelle ou une galerie.` : CONSIGNES[s.pinceau.travail]) : s.pinceau.apercu.resume);

/** Consigne montrée tant qu'un objet est en main. `coins` : ceux de la chaîne en cours, pour ce qui se trace. */
export function consigne(m: Main, coins = 0): string {
  if (enChaine(m) && coins) return coins > 2 ? 'Coin suivant, ou le premier pour fermer.' : 'Touche le coin suivant.';
  if (estEnSerie(m) && estMural(m)) return `${(m.genre === 'meuble' ? MEUBLES[m.type] : ficheExterieur(m.type))?.nom ?? 'Objet'} en main : touche un mur pour l’accrocher.`;
  switch (m.genre) {
    case 'meuble': return `${MEUBLES[m.type]?.nom ?? 'Meuble'} en main : touche la carte pour poser.`;
    case 'exterieur': {
      const f = ficheExterieur(m.type);
      const plante = f && ['arbre', 'vegetation', 'fleurs'].includes(f.categorie) && !['rocher', 'bac_fleurs'].includes(m.type);
      return `${f?.nom ?? 'Objet'} en main : touche le terrain pour ${plante ? 'planter' : 'poser'}.`;
    }
    case 'mur': return 'Touche le premier coin.';
    case 'sol': return '';
    case 'trace': return `${ficheExterieur(m.type)?.nom ?? 'Tracé'} : touche chaque coin, ou glisse.`;
    case 'ouverture': return `${m.libre ? 'Passage' : estPortillon(m.style) ? 'Portillon' : m.type === 'porte' ? 'Porte' : 'Fenêtre'} en main : touche un ${estPortillon(m.style) ? 'muret' : 'mur'}.`;
    case 'materiau': return m.source === 'toit' ? `${TOITS[m.id]?.nom ?? 'Toit'} : touche une maison.` : `${MURS[m.id]?.nom ?? 'Matériau'} : touche une pièce.`;
    case 'plan': return `${m.plan.nom} : touche le terrain pour la poser.`;
  }
}
