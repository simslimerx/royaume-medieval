import { ficheExterieur } from '../../donnees/exterieur';
import { MEUBLES } from '../../donnees/meubles';
import { MURS, SOLS, TOITS } from '../../donnees/materiaux';
import { OUVERTURES } from '../../donnees/ouvertures';
import {
  changerExterieur, changerMeuble, changerTrace, couperCoin, dupliquerExterieur, dupliquerMaison, dupliquerMeuble, dupliquerPiece, dupliquerTrace, insererSommet, maisonDe, pieceDe, poseMonde,
  porteUnTexte, poserOuverture, supprimerExterieur, supprimerMaison, supprimerMeuble, supprimerOuverture, supprimerPiece, supprimerSommet, supprimerTrace, tournerExterieur, tournerMaison, tournerMeuble,
} from '../../modele';
import type { Cible } from '../contrat';
import type { NomIcone } from './icones';
import type { Main } from './outils/types';
import type { Session } from './session';

/** Boutons de la barre contextuelle : ce qu'on peut faire de la chose choisie. Aucun élément de page ici. */
export interface Action {
  id: string;
  libelle: string;
  icone: NomIcone;
  faire(): void;
  /** Bouton à deux états. */
  actif?: boolean;
  danger?: boolean;
}

const QUART = Math.PI / 2;

/** Nom de ce qui est choisi, et ses boutons. */
export function contexte(s: Session): { titre: string; actions: Action[] } {
  const { etat } = s.partie;
  const c = s.selection.cible;
  const a = (id: string, libelle: string, icone: NomIcone, faire: () => void, plus: Partial<Action> = {}): Action => ({ id, libelle, icone, faire, ...plus });
  const tiroir = (nom: 'sol' | 'mur' | 'toit' | 'ouverture' | 'teinte', libelle: string, icone: NomIcone): Action =>
    a(nom, libelle, icone, () => s.ouvrir(s.tiroir === nom ? null : nom), { actif: s.tiroir === nom });

  if (!c) {
    if (s.outil !== 'batir') return { titre: '', actions: [] };
    const arme = (type: 'porte' | 'fenetre', libelle: string): Action =>
      a(type, libelle, type, () => s.prendre(s.main?.genre === 'ouverture' && s.main.type === type ? null : { genre: 'ouverture', type }), { actif: s.main?.genre === 'ouverture' && s.main.type === type });
    return {
      titre: '',
      actions: [
        a('tracer', 'Tracer', 'tracer', () => {
          s.tracer = s.maisonEntiere || !!s.main || !s.tracer;
          s.maisonEntiere = false;
          s.prendre(null);
        }, { actif: s.tracer && !s.maisonEntiere && !s.main }),
        a('entiere', 'Maison entière', 'maison', () => {
          s.prendre(null);
          s.maisonEntiere = !s.maisonEntiere;
        }, { actif: s.maisonEntiere }),
        ...(etat.maisons.length ? [arme('porte', 'Porte'), arme('fenetre', 'Fenêtre')] : []),
      ],
    };
  }

  const plume = (x: Cible): Action[] => (porteUnTexte(etat, x) ? [a('ecrire', 'Écrire', 'plume', () => s.ecrire(c))] : []);
  const suivant = (n: number, m: number): number => (m + 1) % n;

  switch (c.genre) {
    case 'meuble': {
      const m = etat.meubles.find((x) => x.id === c.meubleId);
      const f = m && MEUBLES[m.type];
      if (!m || !f) return { titre: '', actions: [] };
      return {
        titre: `${f.nom} · ${f.modeles[m.modele] ?? ''}`,
        actions: [
          a('modele', 'Modèle suivant', 'modele', () => s.appliquer(changerMeuble(etat, m.id, { modele: suivant(f.modeles.length, m.modele) }))),
          a('tourner', 'Tourner', 'tourner', () => s.appliquer(tournerMeuble(etat, m.id, poseMonde(etat, m).angle + QUART))),
          ...(m.type === 'tapis' ? [tiroir('teinte', 'Couleur', 'teinte')] : []),
          a('dupliquer', 'Dupliquer', 'dupliquer', () => s.appliquer(dupliquerMeuble(etat, m.id))),
          a('supprimer', 'Supprimer', 'supprimer', () => s.appliquer(supprimerMeuble(etat, m.id)), { danger: true }),
        ],
      };
    }
    case 'exterieur': {
      const e = etat.exterieurs.find((x) => x.id === c.exterieurId);
      const f = e && ficheExterieur(e.type);
      if (!e || !f) return { titre: '', actions: [] };
      return {
        titre: f.modeles[e.modele]?.nom ?? f.nom,
        actions: [
          ...plume(c),
          a('modele', 'Modèle suivant', 'modele', () => s.appliquer(changerExterieur(etat, e.id, { modele: suivant(f.modeles.length, e.modele) }))),
          a('tourner', 'Tourner', 'tourner', () => s.appliquer(tournerExterieur(etat, e.id, e.angle + QUART))),
          a('dupliquer', 'Dupliquer', 'dupliquer', () => s.appliquer(dupliquerExterieur(etat, e.id))),
          a('supprimer', 'Supprimer', 'supprimer', () => s.appliquer(supprimerExterieur(etat, e.id)), { danger: true }),
        ],
      };
    }
    case 'trace': {
      const t = etat.traces.find((x) => x.id === c.traceId);
      const f = t && ficheExterieur(t.type);
      if (!t || !f) return { titre: '', actions: [] };
      return {
        titre: f.modeles[t.modele]?.nom ?? f.nom,
        actions: [
          ...plume(c),
          a('modele', 'Modèle suivant', 'modele', () => s.appliquer(changerTrace(etat, t.id, { modele: suivant(f.modeles.length, t.modele) }))),
          a('dupliquer', 'Dupliquer', 'dupliquer', () => s.appliquer(dupliquerTrace(etat, t.id))),
          a('supprimer', 'Supprimer', 'supprimer', () => s.appliquer(supprimerTrace(etat, t.id)), { danger: true }),
        ],
      };
    }
    case 'ouverture': {
      const o = maisonDe(etat, c.maisonId)?.ouvertures.find((x) => x.id === c.ouvertureId);
      if (!o) return { titre: '', actions: [] };
      const nom = o.type === 'porte' ? 'Porte' : 'Fenêtre';
      return {
        titre: (o.style && OUVERTURES[o.style]?.nom) || nom,
        actions: [
          tiroir('ouverture', 'Modèle', 'modele'),
          a('autre', o.type === 'porte' ? 'Autre porte' : 'Autre fenêtre', o.type, () => s.prendre({ genre: 'ouverture', type: o.type, ...(o.style && { style: o.style }) })),
          a('supprimer', 'Supprimer', 'supprimer', () => s.appliquer(supprimerOuverture(etat, c.maisonId, c.ouvertureId)), { danger: true }),
        ],
      };
    }
    case 'maison': {
      const m = maisonDe(etat, c.maisonId);
      if (!m) return { titre: '', actions: [] };
      return {
        titre: `Maison, ${m.pieces.length} pièce${m.pieces.length > 1 ? 's' : ''}`,
        actions: [
          s.maisonEntiere || s.outil !== 'batir'
            ? a('modifier', 'Modifier', 'tracer', () => {
              const seule = m.pieces.length === 1 ? m.pieces[0]! : null;
              s.changerOutil('batir');
              s.selection.choisir(seule && { genre: 'piece', maisonId: m.id, pieceId: seule.id });
            })
            : a('entiere', 'Maison entière', 'maison', () => s.passerEnMaison()),
          tiroir('toit', 'Toit', 'toit'),
          a('tourner', 'Tourner', 'tourner', () => s.appliquer(tournerMaison(etat, m.id, QUART))),
          a('dupliquer', 'Dupliquer', 'dupliquer', () => s.appliquer(dupliquerMaison(etat, m.id))),
          a('supprimer', 'Supprimer', 'supprimer', () => s.appliquer(supprimerMaison(etat, m.id)), { danger: true }),
        ],
      };
    }
    case 'piece': {
      const m = maisonDe(etat, c.maisonId);
      const p = pieceDe(etat, c.maisonId, c.pieceId);
      if (!m || !p) return { titre: '', actions: [] };
      const { partie } = s.selection;
      const poser = (type: 'porte' | 'fenetre', libelle: string): Action =>
        a(type, libelle, type, () => {
          // Un mur est déjà touché : on pose tout de suite, au milieu.
          if (partie?.genre === 'mur') s.appliquer(poserOuverture(etat, { type, maisonId: m.id, pieceId: partie.pieceId, cote: partie.cote, ou: 0.5 }));
          else s.prendre({ genre: 'ouverture', type });
        });
      return {
        titre: partie?.genre === 'sommet' ? 'Coin choisi' : partie?.genre === 'mur' ? 'Mur choisi' : 'Pièce',
        actions: [
          ...(partie?.genre === 'mur' ? [] : [a('coin', 'Pan coupé', 'coin', () => {
            if (partie?.genre === 'sommet') s.appliquer(couperCoin(etat, m.id, p.id, partie.index));
            else s.prendre({ genre: 'coin' });
          })]),
          ...(partie?.genre === 'sommet' && p.contour.length > 3 ? [a('enlever', 'Enlever ce coin', 'enlever', () => s.appliquer(supprimerSommet(etat, m.id, p.id, partie.index)))] : []),
          ...(partie?.genre === 'mur' ? [a('ajouter', 'Ajouter un coin', 'ajouter', () => s.appliquer(insererSommet(etat, m.id, p.id, partie.cote)))] : []),
          poser('porte', 'Porte'), poser('fenetre', 'Fenêtre'),
          tiroir('sol', 'Sol', 'sol'), tiroir('mur', 'Murs', 'mur'), tiroir('toit', 'Toit', 'toit'),
          a('entiere', 'Maison entière', 'maison', () => {
            s.passerEnMaison();
            s.selection.choisir({ genre: 'maison', maisonId: m.id });
          }),
          a('dupliquer', 'Dupliquer', 'dupliquer', () => s.appliquer(dupliquerPiece(etat, m.id, p.id))),
          a('supprimer', 'Supprimer', 'supprimer', () => s.appliquer(supprimerPiece(etat, m.id, p.id)), { danger: true }),
        ],
      };
    }
  }
}

/** Consigne montrée tant qu'un objet est en main. */
export function consigne(m: Main): string {
  switch (m.genre) {
    case 'meuble': return `Touche la carte pour poser : ${MEUBLES[m.type]?.nom ?? 'meuble'}`;
    case 'exterieur': return `Touche la carte pour poser : ${ficheExterieur(m.type)?.nom ?? 'objet'}`;
    case 'trace': return `Glisse le doigt pour tracer : ${ficheExterieur(m.type)?.nom ?? 'tracé'}`;
    case 'ouverture': return `Touche un mur pour poser une ${m.type === 'porte' ? 'porte' : 'fenêtre'}`;
    case 'materiau': return m.source === 'toit' ? `Touche une maison : ${TOITS[m.id]?.nom ?? 'toit'}` : `Touche une pièce : ${(m.source === 'sol' ? SOLS : MURS)[m.id]?.nom ?? 'matériau'}`;
    case 'plan': return `Touche le terrain pour poser : ${m.plan.nom}`;
    case 'coin': return 'Touche le coin à couper';
  }
}
