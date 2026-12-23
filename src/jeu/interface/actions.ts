import { ficheExterieur } from '../../donnees/exterieur';
import { MEUBLES } from '../../donnees/meubles';
import { MURS, SOLS, TOITS } from '../../donnees/materiaux';
import { OUVERTURES } from '../../donnees/ouvertures';
import {
  couperCoin, dupliquerExterieur, dupliquerMaison, dupliquerMeuble, dupliquerPiece, dupliquerTrace, insererSommet, maisonDe, pieceDe,
  porteUnTexte, poserOuverture, supprimerExterieur, supprimerMaison, supprimerMeuble, supprimerOuverture, supprimerPiece, supprimerSommet, supprimerTrace,
} from '../../modele';
import type { Cible } from '../contrat';
import { QUART, changerModele, modelesDe, tournerDe } from './edition';
import type { NomIcone } from './icones';
import { direNature } from './nature';
import { estAccroche, estMural } from './outils/mural';
import { estEnSerie } from './outils/poser';
import type { Travail } from './outils/pinceau';
import type { Main } from './outils/types';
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

/** Nom de ce qui est choisi, et ses boutons. */
export function contexte(s: Session): { titre: string; actions: Action[] } {
  const { etat } = s.partie;
  const c = s.selection.cible;
  const a = (id: string, libelle: string, icone: NomIcone, faire: () => void, plus: Partial<Action> = {}): Action => ({ id, libelle, icone, faire, ...plus });
  const tiroir = (nom: 'sol' | 'mur' | 'toit' | 'ouverture' | 'teinte', libelle: string, icone: NomIcone): Action =>
    a(nom, libelle, icone, () => s.ouvrir(s.tiroir === nom ? null : nom), { actif: s.tiroir === nom });

  const arme = (type: 'porte' | 'fenetre', libelle: string): Action =>
    a(type, libelle, type, () => s.prendre(s.main?.genre === 'ouverture' && s.main.type === type ? null : { genre: 'ouverture', type, style: s.styles[type] }), { actif: s.main?.genre === 'ouverture' && s.main.type === type });

  const { main } = s;
  if (main) {
    const nb = estEnSerie(main) ? modelesDe(main).length : 0;
    return {
      titre: '',
      actions: [
        a('terminer', 'Terminer', 'valider', () => s.prendre(null, true), { principal: true }),
        ...(estEnSerie(main) && nb > 1 ? [a('modeles', main.fixe ? 'Modèle choisi' : 'Modèle varié', 'modele', () => s.ouvrir(s.tiroir === 'modele' ? null : 'modele'), { actif: s.tiroir === 'modele' })] : []),
        ...((main.genre === 'meuble' || main.genre === 'exterieur') && !estMural(main) ? [a('tourner', 'Tourner', 'tourner', () => tournerDe(s, QUART))] : []),
        ...(main.genre === 'ouverture' ? [arme('porte', 'Porte'), arme('fenetre', 'Fenêtre')] : []),
      ],
    };
  }
  if (!c) {
    const dit = s.nature && direNature(etat, s.nature, s.outil === 'regarder');
    if (dit) return { titre: dit.titre, actions: dit.buisson ? [a('couper', 'Couper', 'serpe', () => s.couperBuisson())] : [] };
    if (s.outil === 'terrain') return { titre: '', actions: outilTerrain(s, a) };
    if (s.outil !== 'batir') return { titre: '', actions: [] };
    return {
      titre: '',
      actions: [
        ...(s.maisonEntiere ? [] : [
          a('tracer', 'Tracer', 'tracer', () => { s.tracer = true; }, { actif: s.tracer, commande: 'basculerTracer' }),
          a('bouger', 'Bouger', 'main', () => { s.tracer = false; }, { actif: !s.tracer, commande: 'basculerTracer' }),
        ]),
        ...(etat.maisons.length ? [arme('porte', 'Porte'), arme('fenetre', 'Fenêtre'), a('entiere', 'Maison entière', 'maison', () => {
          s.maisonEntiere = !s.maisonEntiere;
        }, { actif: s.maisonEntiere })] : []),
        a('aimant', 'Aimant', 'aimant', () => { s.aimant = !s.aimant; }, { actif: s.aimant }),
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
        titre: nomComplet(f.nom, f.modeles[e.modele]?.nom),
        actions: [
          ...plume(c),
          a('modele', 'Modèle suivant', 'modele', () => changerModele(s, 1)),
          ...(estAccroche(etat, c) ? [] : [a('tourner', 'Tourner', 'tourner', () => tournerDe(s, QUART))]),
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
        titre: nomComplet(f.nom, f.modeles[t.modele]?.nom),
        actions: [
          ...plume(c),
          a('modele', 'Modèle suivant', 'modele', () => changerModele(s, 1)),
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
        titre: nomComplet(nom, o.style && OUVERTURES[o.style]?.nom),
        actions: [
          tiroir('ouverture', 'Modèle', 'modele'),
...(['porte', 'fenetre'] as const).map((type) => {
            const [seul, autre] = type === 'porte' ? ['Porte', 'Autre porte'] : ['Fenêtre', 'Autre fenêtre'];
            return a(type, type === o.type ? autre! : seul!, type, () => s.prendre({ genre: 'ouverture', type, style: (type === o.type && o.style) || s.styles[type] }));
          }),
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
          a('tourner', 'Tourner', 'tourner', () => tournerDe(s, QUART)),
          a('dupliquer', 'Dupliquer', 'dupliquer', () => s.appliquer(dupliquerMaison(etat, m.id))),
          a('garder', 'Garder le plan', 'enregistrer', () => s.garderPlan(m.id)),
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
          if (partie?.genre === 'mur') s.appliquer(poserOuverture(etat, { type, maisonId: m.id, pieceId: partie.pieceId, cote: partie.cote, ou: 0.5, style: s.styles[type] }));
          else s.prendre({ genre: 'ouverture', type, style: s.styles[type] });
        });
      const coin = (plus: Partial<Action>): Action => a('coin', 'Pan coupé', 'coin', () => {
        if (partie?.genre === 'sommet') s.appliquer(couperCoin(etat, m.id, p.id, partie.index));
        else s.prendre({ genre: 'coin' });
      }, plus);
      return {
        titre: partie?.genre === 'sommet' ? 'Coin choisi' : partie?.genre === 'mur' ? 'Mur choisi' : 'Pièce',
        actions: [
          ...(partie?.genre === 'sommet' ? [coin({}), ...(p.contour.length > 3 ? [a('enlever', 'Enlever ce coin', 'enlever', () => s.appliquer(supprimerSommet(etat, m.id, p.id, partie.index)))] : [])] : []),
          ...(partie?.genre === 'mur' ? [a('ajouter', 'Ajouter un coin', 'ajouter', () => s.appliquer(insererSommet(etat, m.id, p.id, partie.cote)))] : []),
          poser('porte', 'Porte'), poser('fenetre', 'Fenêtre'),
          { ...tiroir('sol', 'Sol', 'sol'), second: !!partie }, tiroir('mur', 'Murs', 'mur'), { ...tiroir('toit', 'Toit', 'toit'), second: !!partie },
          ...(partie ? [] : [coin({ second: true })]),
          a('entiere', 'Maison entière', 'maison', () => {
            s.passerEnMaison();
            s.selection.choisir({ genre: 'maison', maisonId: m.id });
          }, { second: true }),
          a('dupliquer', 'Dupliquer', 'dupliquer', () => s.appliquer(dupliquerPiece(etat, m.id, p.id)), { second: true }),
          a('garder', 'Garder le plan', 'enregistrer', () => s.garderPlan(m.id), { second: true }),
          a('supprimer', 'Supprimer', 'supprimer', () => s.appliquer(supprimerPiece(etat, m.id, p.id)), { danger: true, second: true }),
        ],
      };
    }
  }
}

type Faire = (id: string, libelle: string, icone: NomIcone, faire: () => void, plus?: Partial<Action>) => Action;
/** Le pinceau du terrain : ce qu'on fait des cases peintes, sa largeur, la gomme, et Valider dès qu'il y a de quoi. */
function outilTerrain(s: Session, a: Faire): Action[] {
  const { pinceau: p } = s;
  const travail = (t: Travail, libelle: string, icone: NomIcone): Action => a(t, libelle, icone, () => p.choisirTravail(t), { actif: p.travail === t });
  return [
    ...(p.vide ? [] : [a('valider-zone', 'Valider', 'valider', () => s.validerPinceau(), { principal: true })]),
    travail('agrandir', 'Agrandir', 'agrandir'), travail('rendre', 'Rendre', 'rendre'), travail('debroussailler', 'Buissons', 'serpe'),
    a('largeur', `Pinceau ${p.largeur}\u00a0m`, 'pinceau', () => p.largeurSuivante()),
    a('gomme', 'Gomme', 'gomme', () => { p.gomme = !p.gomme; }, { actif: p.gomme }),
  ];
}

const CONSIGNES: Record<Travail, string> = {
  agrandir: 'Peins les cases à ajouter, en partant de ton terrain.',
  rendre: 'Peins les cases de ton terrain que tu veux rendre.',
  debroussailler: 'Peins les buissons à couper sur ton terrain.',
};
/** Ce que dit le bandeau du pinceau : quoi faire, puis ce que donnerait la zone peinte. */
export const consignePinceau = (s: Session): string => (s.pinceau.vide ? (s.pinceau.gomme ? 'La gomme efface ce que tu as peint.' : CONSIGNES[s.pinceau.travail]) : s.pinceau.apercu.resume);

/** Consigne montrée tant qu'un objet est en main. */
export function consigne(m: Main): string {
  if (estEnSerie(m) && estMural(m)) return `${(m.genre === 'meuble' ? MEUBLES[m.type] : ficheExterieur(m.type))?.nom ?? 'Objet'} en main : touche un mur pour l’accrocher.`;
  switch (m.genre) {
    case 'meuble': return `${MEUBLES[m.type]?.nom ?? 'Meuble'} en main : touche la carte pour poser.`;
    case 'exterieur': {
      const f = ficheExterieur(m.type);
      const plante = f && ['arbre', 'vegetation', 'fleurs'].includes(f.categorie) && !['rocher', 'bac_fleurs'].includes(m.type);
      return `${f?.nom ?? 'Objet'} en main : touche le terrain pour ${plante ? 'planter' : 'poser'}.`;
    }
    case 'trace': return `${ficheExterieur(m.type)?.nom ?? 'Tracé'} en main : glisse le doigt pour tracer.`;
    case 'ouverture': return `${m.type === 'porte' ? 'Porte' : 'Fenêtre'} en main : touche un mur.`;
    case 'materiau': return m.source === 'toit' ? `${TOITS[m.id]?.nom ?? 'Toit'} : touche une maison.` : `${(m.source === 'sol' ? SOLS : MURS)[m.id]?.nom ?? 'Matériau'} : touche une pièce.`;
    case 'plan': return `${m.plan.nom} : touche le terrain pour la poser.`;
    case 'coin': return 'Touche le coin à couper.';
  }
}
