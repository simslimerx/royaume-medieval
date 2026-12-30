import { VITESSES } from '../../modele/horloge';
import { batis } from '../../modele';
import type { Vec } from '../../rendu/contrat';
import { contexte } from './actions';
import { changerModele, decalerDe, tournerDe } from './edition';
import { MODES_SOL } from './outils/brosse';
import { TRAVAUX } from './outils/pinceau';
import { enChaine } from './outils/tracer';
import type { Onglet } from './outils/types';
import { seTourne } from './selection';
import { type Session, TIROIRS } from './session';

/** Tout ce qu'un bouton ou une touche peut demander. Un bouton et son raccourci appellent la même fonction. */
export type Commandes = Readonly<Record<string, (appui?: boolean) => void>>;

export interface Exterieur {
  catalogue(): void;
  aide(): void;
  /** La page du royaume. */
  royaume(): void;
  /** Panneau de mesures, pour qui sait qu'il existe. */
  diagnostic(): void;
  /** Ouvre le menu avec le curseur d'heure sous la main. */
  heure(): void;
  /** Dernière position de la souris sur la carte (px), si elle y est. */
  pointeur(): Vec | null;
  /** Referme une vue ou une question ouverte par-dessus la carte ; faux s'il n'y en a pas. */
  fermerCouche(): boolean;
  /** Arrête le geste en cours sans rien garder ; faux s'il n'y en a pas. */
  abandonnerGeste(): boolean;
}

const CRAN = Math.PI / 12;
const PAS = 0.5;

export function creerCommandes(s: Session, o: Exterieur): Commandes {
  const onglet = (nom: Onglet) => (): void => {
    if (nom === 'terrain' && !s.surLaCarte) return;
    const t = TIROIRS[nom];
    // Redemander le même onglet ouvre ou ferme son tiroir.
    if (!s.visite && s.onglet === nom && t) {
      s.prendre(null);
      s.ouvrir(s.tiroir === t ? null : t);
      return;
    }
    s.changerOnglet(nom);
    // Bâtir et Terrain ont leurs propres actions : elles prennent la place des onglets.
    s.actionsOutil = !t;
  };
  /** Sur ordinateur, Construire ouvre et referme son panneau, sur le dernier onglet. */
  const construireAuBureau = (): void => {
    const libre = !s.main && !s.selection.cible && !s.nature && !s.solChoisi;
    const ouvert = !s.visite && libre && (s.tiroir ? s.tiroir !== 'menu' : s.actionsOutil);
    if (s.visite) s.changerOnglet();
    else {
      s.prendre(null);
      s.selection.choisir(null);
      s.nature = s.solChoisi = null;
    }
    const t = TIROIRS[s.onglet] ?? null;
    s.actionsOutil = !ouvert && !t;
    s.ouvrir(ouvert ? null : t);
  };
  const construire = (): void => {
    if (s.bureau) return construireAuBureau();
    if (s.visite) return s.changerOnglet();
    // Déjà en train de construire : on retrouve les onglets.
    s.prendre(null);
    s.selection.choisir(null);
    s.actionsOutil = false;
    s.ouvrir(null);
  };
  /** Bouton de la barre contextuelle, s'il est là en ce moment. */
  const action = (id: string) => (): boolean => {
    s.arreterGeste();
    const a = contexte(s).actions.find((x) => x.id === id);
    a?.faire();
    s.version++;
    return !!a;
  };
  const ouverture = (type: 'porte' | 'fenetre') => (): void => {
    if (action(type)()) return;
    if (batis(s.partie.etat).length) s.prendre({ genre: 'ouverture', type, style: s.styles[type] });
    else s.avis('Trace d’abord des murs.');
  };
  const vers = (x: number, y: number) => (appui = true): void => s.pousser(`${x},${y}`, appui ? { x, y } : null);
  const decaler = (k: number): Record<string, () => void> => {
    const nom = k === 1 ? 'decaler' : 'decalerFin';
    const d = PAS * k;
    return { [`${nom}.Up`]: () => decalerDe(s, { x: 0, y: -d }), [`${nom}.Down`]: () => decalerDe(s, { x: 0, y: d }), [`${nom}.Left`]: () => decalerDe(s, { x: -d, y: 0 }), [`${nom}.Right`]: () => decalerDe(s, { x: d, y: 0 }) };
  };
  /** Un cran de vitesse de plus ou de moins. */
  const vitesse = (crans: number): void => s.partie.reglerVitesse(VITESSES[Math.max(0, Math.min(VITESSES.length - 1, VITESSES.indexOf(s.partie.etat.horloge.vitesse) + crans))]!);
  const tourner = (delta: number) => (): void => {
    s.nouvelleAction();
    if (!tournerDe(s, delta) && !s.message) s.avis('Choisis d’abord une chose à tourner.');
  };

  return {
    'outil.regarder': () => s.changerOutil('regarder'),
    'outil.agir': () => { if (s.surLaCarte) s.changerOutil('agir'); },
    construire,
    'onglet.batir': onglet('batir'), 'onglet.meubler': onglet('meubler'), 'onglet.jardin': onglet('jardin'), 'onglet.terrain': onglet('terrain'),
    catalogue: o.catalogue,
    menu: () => (s.tiroir === 'menu' ? s.quitterMenu() : s.ouvrir('menu')),
    aide: o.aide, royaume: o.royaume,
    diagnostic: o.diagnostic,
    heure: o.heure,
    echapper: () => {
      if (o.fermerCouche() || o.abandonnerGeste()) return;
      if (!s.revenir()) s.ouvrir('menu');
    },
    'carte.haut': vers(0, -1), 'carte.bas': vers(0, 1), 'carte.gauche': vers(-1, 0), 'carte.droite': vers(1, 0),
    'zoom.plus': () => s.zoomerDoux(0.25), 'zoom.moins': () => s.zoomerDoux(-0.25),
    moi: () => s.promeneur.retrouver(),
    'cadrer.terrain': () => s.camera.recadrerTerrain(),
    'cadrer.selection': () => {
      const b = s.boiteDe(s.selection.cible);
      if (b) s.camera.recadrer(b, { marge: 1.2, echelleMax: 90 });
      else s.avis('Choisis d’abord une chose à cadrer.');
    },
    annuler: () => s.annuler(),
    refaire: () => s.refaire(),
    valider: () => {
      if (s.familles.trace) return s.familles.donner();
      // « Ajouter une porte ici ? » : Entrée dit oui, Échap dit non.
      if (s.trace.questions.length) return void action('oui-porte')();
      if (!s.main && s.visite) {
        const p = o.pointeur();
        if (s.outil === 'agir') {
          const z = s.camera.zone;
          s.derouler(p ?? { x: (z.x0 + z.x1) / 2, y: (z.y0 + z.y1) / 2 });
          return;
        }
        if (!p || !s.modifier(p)) s.avis('Mets la souris sur ce que tu veux modifier, puis Entrée.');
        return;
      }
      if (!s.main) return void action('ecrire')();
      const z = s.camera.zone;
      s.toucher(o.pointeur() ?? { x: (z.x0 + z.x1) / 2, y: (z.y0 + z.y1) / 2 }, { double: false });
    },
    // En train de tracer, elle recule d'un coin.
    supprimer: () => { if (enChaine(s.main)) s.annuler(); else action('supprimer')(); },
     dupliquer: action('dupliquer'),
    tourner: tourner(Math.PI / 2), 'tourner.cran': tourner(CRAN), 'tourner.cranInverse': tourner(-CRAN),
    modele: () => { changerModele(s, 1); }, modelePrecedent: () => { changerModele(s, -1); },
    ...decaler(1), ...decaler(0.1),
    porte: ouverture('porte'), fenetre: ouverture('fenetre'),
    couper: () => {
      if (!action('couper')()) s.avis('Choisis d’abord un mur à couper.');
    },
    entiere: action('entiere'),
    'outil.sol': () => {
      s.arreterGeste();
      s.prendreSol();
    },
    'sol.travail': () => {
      if (s.main?.genre !== 'sol') return;
      const { brosse: b } = s;
      s.choisirTravailSol(MODES_SOL[(MODES_SOL.indexOf(b.mode) + 1) % MODES_SOL.length]!);
    },
    'largeur-sol': action('largeur-sol'), gommer: action('gommer'),
    'outil.mur': () => {
      s.arreterGeste();
      s.prendreMur();
    },
    carte: () => s.ouvrir(s.tiroir === 'carte' ? null : 'carte'),
    travail: () => {
      s.pinceau.choisirTravail(TRAVAUX[(TRAVAUX.indexOf(s.pinceau.travail) + 1) % TRAVAUX.length]!);
      s.version++;
    },
    largeur: action('largeur'), gomme: action('gomme'), 'valider-zone': () => s.validerPinceau(),
    voirToit: () => s.basculerToit(),
    pause: (appui = true) => s.tenirEspace(appui),
    basculerVitesse: () => s.partie.reglerVitesse(VITESSES[(VITESSES.indexOf(s.partie.etat.horloge.vitesse) + 1) % VITESSES.length]!),
    ralentir: () => vitesse(-1), accelerer: () => vitesse(1),
    aimant: () => {
      s.aimant = !s.aimant;
      s.nouvelleAction();
      s.avis(s.aimant ? 'Aimant activé : murs et meubles s’alignent.' : 'Aimant coupé : tout se place librement.');
      s.version++;
    },
  };
}

/** `Tab` sert au jeu seulement s'il y a un modèle à changer ; sinon il garde son rôle dans la page. */
export const aUnModele = (s: Session): boolean => {
  if (s.main) return ['meuble', 'exterieur', 'trace'].includes(s.main.genre);
  const c = s.selection.cible;
  return !!c && ['meuble', 'exterieur', 'trace'].includes(c.genre);
};
export const peutTourner = (s: Session): boolean => (s.main ? s.main.genre === 'meuble' || s.main.genre === 'exterieur' : seTourne(s.partie.etat, s.selection.cible));
