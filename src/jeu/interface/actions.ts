import { ficheExterieur } from '../../donnees/exterieur';
import { MEUBLES } from '../../donnees/meubles';
import { MURS, TOITS } from '../../donnees/materiaux';
import { OUVERTURES } from '../../donnees/ouvertures';
import {
  type GenreMur, type PortailPlace, type ResultatDetaille, type ResultatMur, barrerPorte, batiDe, batis, battantDe, changerGenreMur, changerOuverture, contourMur, couperMur, debarrerPorte, dupliquerExterieur, estHalle, estPortillon, dupliquerMaison, dupliquerMeuble, dupliquerTrace, maisonDe,
  LARGEUR_PORTAIL, acceptePortail, changerPortail, centreCible, poserPortail, porteUnTexte, poserOuverture, supprimerPortail, supprimerExterieur, supprimerMaison, supprimerMeuble, supprimerMur, supprimerOuverture, supprimerTrace,
} from '../../modele';
import type { Vec } from '../../rendu/contrat';
import type { Cible, CibleMur } from '../contrat';
import { QUART, changerModele, modelesDe, tournerDe } from './edition';
import type { NomIcone } from './icones';
import { resteCaravane } from './caravane';
import { peutDeplacerMaison } from './lectures';
import { direNature } from './nature';
import type { ModeSol } from './outils/brosse';
import { estAccroche, estMural } from './outils/mural';
import { estEnSerie } from './outils/poser';
import type { Travail } from './outils/pinceau';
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
  /** Rangée derrière le bouton « Plus » : la barre montre au plus six boutons. */
  second?: boolean;
  /** Commande dont le bouton montre la touche ; par défaut, celle qui porte le même nom. */
  commande?: string;
}

/** Partout le même nom : celui de la fiche, puis celui du modèle. */
export const nomComplet = (fiche: string, modele?: string): string => (modele && modele !== fiche ? `${fiche} · ${modele}` : fiche);

const NOMS_HAUTEUR = { plein: 'Mur plein', muret: 'Muret', poteaux: 'Poteaux' } as const;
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
const MOINS_UTILES = ['dupliquer', 'toit', 'mur', 'couper', 'libre'];
function alleger(actions: readonly Action[]): Action[] {
  const l = [...actions];
  const cacher = (i: number): void => { l[i] = { ...l[i]!, second: true }; };
  while (1 + l.filter((x) => !x.second).length + Number(l.some((x) => x.second)) > BOUTONS_MAX) {
    const utile = MOINS_UTILES.map((id) => l.findIndex((x) => x.id === id && !x.second)).find((i) => i >= 0) ?? l.map((x) => !x.second && !x.danger && !x.principal).lastIndexOf(true);
    if (utile < 0) break;
    cacher(utile);
  }
  return l;
}
/** Nom de ce qui est choisi, et ses boutons. L'Atelier les montre tous. */
export function contexte(s: Session): { titre: string; actions: Action[] } {
  const c = composer(s);
  return s.vit && s.selection.cible && !s.main && !s.trace.questions.length ? { ...c, actions: alleger(c.actions) } : c;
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
  const aimant = a('aimant', 'Aimant', 'aimant', () => { s.aimant = !s.aimant; }, { actif: s.aimant });
  if (main?.genre === 'sol') return { titre: '', actions: outilSol(s, a, tiroir('outilSol', 'Matière', 'sol')) };
  if (main) {
    const nb = estEnSerie(main) ? modelesDe(main).length : 0;
    return {
      titre: '',
      actions: [
        a('terminer', 'Terminer', 'valider', () => s.terminer(), { principal: true }),
        ...(main.genre === 'mur' ? [tiroir('outilMur', NOMS_HAUTEUR[s.hauteur ?? 'plein'], 'mur')] : []),
        ...(estEnSerie(main) && nb > 1 ? [a('modeles', main.fixe ? 'Modèle choisi' : 'Modèle varié', 'modele', () => s.ouvrir(s.tiroir === 'modele' ? null : 'modele'), { actif: s.tiroir === 'modele' })] : []),
        ...((main.genre === 'meuble' || main.genre === 'exterieur') && !estMural(main) ? [a('tourner', 'Tourner', 'tourner', () => tournerDe(s, QUART))] : []),
        ...(main.genre === 'ouverture' ? [arme('porte', 'Porte'), arme('fenetre', 'Fenêtre'), passage()] : []),
        ...(enChaine(main) ? [aimant] : []),
      ],
    };
  }
  if (!c) {
    const dit = s.nature && direNature(etat, s.nature, s.visite);
    if (dit) return { titre: dit.titre, actions: dit.buisson ? [a('couper', 'Couper', 'serpe', () => s.couperBuisson())] : [] };
    if (s.outil === 'terrain') return { titre: '', actions: outilTerrain(s, a) };
    if (s.outil !== 'batir') return { titre: '', actions: [] };
    return {
      titre: '',
      actions: [
        a('tracer', 'Mur', 'mur', () => s.prendreMur(), { commande: 'outil.mur' }),
        a('sol-dehors', 'Sol', 'sol', () => s.prendreSol(), { commande: 'outil.sol' }),
        ...(batis(etat).length ? [arme('porte', 'Porte'), arme('fenetre', 'Fenêtre')] : []),
        ...(batis(etat).length ? [a('entiere', 'Maison entière', 'maison', () => {
          s.maisonEntiere = !s.maisonEntiere;
        }, { actif: s.maisonEntiere })] : []),
        aimant,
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
          a('modele', 'Modèle suivant', 'modele', () => changerModele(s, 1)),
          ...(estAccroche(etat, c) ? [] : [a('tourner', 'Tourner', 'tourner', () => tournerDe(s, QUART))]),
          ...(m.type === 'tapis' ? [tiroir('teinte', 'Couleur', 'teinte')] : []),
          a('dupliquer', 'Dupliquer', 'dupliquer', () => copier(s, dupliquerMeuble(etat, m.id))),
          a('supprimer', 'Supprimer', 'supprimer', () => s.appliquer(supprimerMeuble(etat, m.id)), { danger: true }),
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
          a('modele', 'Modèle suivant', 'modele', () => changerModele(s, 1)),
          ...(estAccroche(etat, c) ? [] : [a('tourner', 'Tourner', 'tourner', () => tournerDe(s, QUART))]),
          a('dupliquer', 'Dupliquer', 'dupliquer', () => copier(s, dupliquerExterieur(etat, e.id))),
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
          a('modele', 'Modèle suivant', 'modele', () => changerModele(s, 1)),
          ...(acceptePortail(t.type) ? [a('portail', 'Portail', 'portail', () => {
            const ou = s.selection.ici ?? centreCible(etat, c) ?? t.trace[0]!;
            const r = poserPortail(etat, { traceId: t.id, ou });
            if (!s.appliquer(r, false) || !r.portailId) return;
            s.selection.choisirPortail({ traceId: t.id, portailId: r.portailId });
            s.avis('Tire le portail pour le faire glisser.');
          })] : []),
          a('dupliquer', 'Dupliquer', 'dupliquer', () => copier(s, dupliquerTrace(etat, t.id))),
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
          ...(['porte', 'fenetre'] as const).map((type) => {
            const [seul, autre] = type === 'porte' ? ['Porte', portillon ? 'Autre portillon' : 'Autre porte'] : ['Fenêtre', 'Autre fenêtre'];
            return a(type, type === o.type ? autre! : seul!, type, () => s.prendre({ genre: 'ouverture', type, style: (type === o.type && o.style) || s.styles[type] }), { second: type !== o.type });
          }),
          ...(o.type === 'porte' ? [a('libre', o.libre ? 'Remettre la porte' : 'Sans porte', o.libre ? 'porte' : 'passage', () => s.appliquer(changerOuverture(etat, c.maisonId, o.id, { libre: !o.libre })))] : []),
          ...(o.type === 'porte' && !o.libre ? [verrou(s, a, o.id)] : []),
          a('supprimer', 'Supprimer', 'supprimer', () => s.appliquer(supprimerOuverture(etat, c.maisonId, c.ouvertureId)), { danger: true }),
        ],
      };
    }
    case 'maison': {
      const m = batiDe(etat, c.maisonId);
      if (!m) return { titre: '', actions: [] };
      const { partie } = s.selection;
      if (partie) return partie.genre === 'coin' ? menuCoin(s, a, partie) : menuMur(s, a, partie, tiroir('mur', 'Matériau', 'mur'));
      const libres = !m.pieces.length;
      const modifier = a('modifier', 'Modifier', 'tracer', () => {
        s.changerOutil('batir');
        s.actionsOutil = true;
        s.selection.choisir({ genre: 'maison', maisonId: m.id });
      });
      // Bâtie, elle ne se déplace ni ne tourne : on ne propose que ce qui peut réussir.
      if (s.vit && !libres && !peutDeplacerMaison(etat, m.id).possible) return {
        titre: direPieces(nombrePieces(etat, m.id), nombreHalles(etat, m.id)),
        actions: [
          ...(s.maisonEntiere || s.outil !== 'batir' ? [modifier] : [arme('porte', 'Porte'), arme('fenetre', 'Fenêtre')]),
          a('supprimer', 'Démolir', 'supprimer', () => s.appliquer(supprimerMaison(etat, m.id)), { danger: true }),
          { ...tiroir('mur', 'Murs', 'mur'), second: true }, { ...tiroir('toit', 'Toit', 'toit'), second: true }, { ...tiroir('battants', 'Portes et volets', 'porte'), second: true },
          a('garder', 'Garder le plan', 'enregistrer', () => s.garderPlan(m.id), { second: true }),
          a('dupliquer', 'Rebâtir la même ailleurs', 'dupliquer', () => copier(s, dupliquerMaison(etat, m.id)), { second: true }),
        ],
      };
      return {
        titre: libres ? (m.souvenirs?.length ? 'Maison ouverte' : 'Murs libres') : direPieces(nombrePieces(etat, m.id), nombreHalles(etat, m.id)),
        actions: [
          s.maisonEntiere || s.outil !== 'batir'
            ? modifier
            : a('entiere', 'Déplacer', 'main', () => {
              const p = peutDeplacerMaison(etat, m.id);
              if (!p.possible) return s.avis(p.raison!, 'limite', true);
              s.passerEnMaison();
              s.selection.choisir({ genre: 'maison', maisonId: m.id });
            }),
          ...(libres ? [tiroir('mur', 'Matériau', 'mur')] : [tiroir('toit', 'Toit', 'toit')]),
          a('tourner', 'Tourner', 'tourner', () => tournerDe(s, QUART)),
          a('dupliquer', 'Dupliquer', 'dupliquer', () => copier(s, dupliquerMaison(etat, m.id))),
          ...(libres ? [] : [{ ...tiroir('mur', 'Murs', 'mur'), second: true }]),
          a('garder', 'Garder le plan', 'enregistrer', () => s.garderPlan(m.id), { second: true }),
          ...(libres ? [] : [{ ...tiroir('battants', 'Portes et volets', 'porte'), second: true }]),
          a('supprimer', 'Supprimer', 'supprimer', () => s.appliquer(supprimerMaison(etat, m.id)), { danger: true }),
        ],
      };
    }
    case 'piece': {
      const m = maisonDe(etat, c.maisonId);
      if (!m) return { titre: '', actions: [] };
      const seule = nombrePieces(etat, m.id) === 1;
      const poser = (type: 'porte' | 'fenetre', libelle: string): Action => a(type, libelle, type, () => s.prendre({ genre: 'ouverture', type, style: s.styles[type] }));
      // Une halle toute en poteaux n'a pas de mur où percer une porte.
      const murs = m.murs?.some((x) => x.genre !== 'poteaux') ?? true;
      return {
        titre: estHalle(m, c.pieceId) ? 'Halle' : 'Pièce',
        actions: [
          ...(murs ? [poser('porte', 'Porte'), poser('fenetre', 'Fenêtre')] : []), tiroir('sol', 'Sol', 'sol'), tiroir('mur', 'Murs', 'mur'), tiroir('toit', 'Toit', 'toit'),
          a('entiere', 'Maison entière', 'maison', () => {
            s.passerEnMaison();
            s.selection.choisir({ genre: 'maison', maisonId: m.id });
          }, { second: true }),
          a('garder', 'Garder le plan', 'enregistrer', () => s.garderPlan(m.id), { second: true }),
          { ...tiroir('battants', 'Portes et volets', 'porte'), second: true },
          // Une pièce parmi d'autres s'enlève en supprimant ses murs ; une maison d'une seule pièce, d'un bouton.
          ...(seule ? [
            a('dupliquer', s.vit ? 'Rebâtir la même ailleurs' : 'Dupliquer', 'dupliquer', () => copier(s, dupliquerMaison(etat, m.id)), { second: true }),
            a('supprimer', s.vit ? 'Démolir' : 'Supprimer', 'supprimer', () => s.appliquer(supprimerMaison(etat, m.id)), { danger: true, second: true }),
          ] : []),
        ],
      };
    }
  }
}

const LARGEURS_PORTAIL = [1, LARGEUR_PORTAIL.defaut, 2.4, 3.2, LARGEUR_PORTAIL.max];
/** Un portail choisi dans une clôture ou une haie. */
function menuPortail(s: Session, a: Faire, traceId: string, { portail: p }: PortailPlace, quand: Action): { titre: string; actions: Action[] } {
  const { etat } = s.partie;
  return {
    titre: `Portail, ${enMetres(p.largeur)}`,
    actions: [
      a('modele', 'Modèle suivant', 'modele', () => changerModele(s, 1)),
      a('largeur-portail', 'Largeur', 'largeur', () => {
        const suivante = LARGEURS_PORTAIL.find((x) => x > p.largeur + 0.05) ?? LARGEURS_PORTAIL[0]!;
        const r = changerPortail(etat, p.id, { largeur: suivante });
        // Pas la place d'être plus large : on repart de la plus étroite.
        s.appliquer(r.ok && r.etat !== etat ? r : changerPortail(etat, p.id, { largeur: LARGEURS_PORTAIL[0]! }), false);
      }),
      quand, verrou(s, a, p.id),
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
      a('couper', 'Couper', 'couper', couper),
      ...(poteaux ? [] : [a('porte', muret ? 'Portillon' : 'Porte', 'porte', poser('porte'))]),
      ...(muret || poteaux ? [] : [a('fenetre', 'Fenêtre', 'fenetre', poser('fenetre'))]),
      materiau,
      a('supprimer', 'Supprimer', 'supprimer', () => s.appliquer(supprimerMur(etat, m.id, c.murId)), { danger: true }),
      ...(poteaux ? [] : [a('passage', 'Passage', 'passage', poser('porte', true), { second: true })]),
      ...enGenre('en-plein', 'En mur plein', null), ...enGenre('en-muret', 'En muret', 'muret'), ...enGenre('en-poteaux', 'En poteaux', 'poteaux'),
      a('entiere', m.pieces.length ? 'Maison entière' : 'Tous ces murs', 'maison', () => {
        s.passerEnMaison();
        s.selection.choisir({ genre: 'maison', maisonId: m.id });
      }, { second: true }),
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
      a('entiere', maisonDe(s.partie.etat, c.maisonId) ? 'Maison entière' : 'Tous ces murs', 'maison', () => {
        s.passerEnMaison();
        s.selection.choisir({ genre: 'maison', maisonId: c.maisonId });
      }),
    ],
  };
}

/** Barrer ou débarrer la porte choisie : comme l'ouvrir, ce n'est pas construire, donc « Annuler » n'y touche pas. */
function verrou(s: Session, a: Faire, id: string): Action {
  const barree = !!battantDe(s.partie.etat, id)?.barree;
  return a('barrer', barree ? 'Débarrer' : 'Barrer', barree ? 'debarrer' : 'barrer', () => {
    const r = (barree ? debarrerPorte : barrerPorte)(s.partie.etat, id);
    if (!r.ok) return s.avis(r.raison, 'limite');
    s.partie.vivre(r.etat);
    s.vibrer(8);
  }, { actif: barree });
}

type Faire = (id: string, libelle: string, icone: NomIcone, faire: () => void, plus?: Partial<Action>) => Action;
/** L'outil Sol : matière, travail, et largeur du pinceau. */
function outilSol(s: Session, a: Faire, matiere: Action): Action[] {
  const { brosse: b } = s;
  const mode = (m: ModeSol, libelle: string, icone: NomIcone): Action => a(m, libelle, icone, () => s.choisirTravailSol(m), { actif: b.mode === m });
  return [
    a('terminer', 'Terminer', 'valider', () => s.terminer(), { principal: true }), matiere,
    mode('peindre', 'Peindre', 'pinceau'), mode('gommer', 'Gommer', 'gomme'), mode('remplir', 'Remplir', 'remplir'),
    a('largeur-sol', `${String(b.largeur).replace('.', ',')}\u00a0m`, 'largeur', () => b.largeurSuivante()),
  ];
}
/** Le pinceau du terrain : ce qu'on fait des cases peintes, sa largeur, la gomme, et Valider dès qu'il y a de quoi. */
function outilTerrain(s: Session, a: Faire): Action[] {
  const { pinceau: p } = s;
  const travail = (t: Travail, libelle: string, icone: NomIcone): Action => a(t, libelle, icone, () => p.choisirTravail(t), { actif: p.travail === t });
  const semer = (c: 'ble' | 'legumes', libelle: string): Action => a(c, libelle, c, () => p.choisirCulture(c), { actif: p.culture === c });
  return [
    ...(p.vide ? [] : [a('valider-zone', 'Valider', 'valider', () => s.validerPinceau(), { principal: true })]),
    ...(p.travail === 'champ' ? [semer('legumes', 'Légumes'), semer('ble', 'Blé')] : [
      travail('agrandir', 'Agrandir', 'agrandir'), travail('rendre', 'Rendre', 'rendre'), travail('debroussailler', 'Buissons', 'serpe'),
      ...(p.vide && s.recolte.active ? [travail('champ', 'Champ', 'ble')] : []),
    ]),
    a('largeur', `Pinceau ${p.largeur}\u00a0m`, 'pinceau', () => p.largeurSuivante()),
    a('gomme', 'Gomme', 'gomme', () => { p.gomme = !p.gomme; }, { actif: p.gomme }),
  ];
}

const CONSIGNES: Record<Travail, string> = {
  agrandir: 'Peins les cases à ajouter, en partant de ton terrain.',
  rendre: 'Peins les cases de ton terrain que tu veux rendre.',
  debroussailler: 'Peins les buissons à couper sur ton terrain.',
  champ: 'Peins ton champ sur ta terre : 100 m² de légumes par personne, ressemés en été.',
};
/** Ce que dit le bandeau du pinceau : quoi faire, puis ce que donnerait la zone peinte. */
export const consignePinceau = (s: Session): string => (s.pinceau.vide ? (s.pinceau.gomme ? 'La gomme efface ce que tu as peint.' : CONSIGNES[s.pinceau.travail]) : s.pinceau.apercu.resume);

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
