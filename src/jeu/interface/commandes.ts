import { VITESSES } from '../../modele/horloge';
import { batis } from '../../modele';
import type { Vec } from '../../rendu/contrat';
import { contexte } from './actions';
import { changerModele, decalerDe, tournerDe } from './edition';
import { MODES_SOL } from './outils/brosse';
import { TRAVAUX } from './outils/pinceau';
import type { IdSection } from './construire/sections';
import { enChaine } from './outils/tracer';
import { seTourne } from './selection';
import type { Session } from './session';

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
  /** Une question « Oui » est à l'écran : y répond, comme son bouton ; faux s'il n'y en a pas. */
  repondre(oui: boolean): boolean;
  /** Va voir ce qui presse. */
  alerte(): void;
  /** Le joueur vient de changer la vitesse avec le bouton : la première fois, on lui dit comment mettre en pause. */
  vitesseChangee?(): void;
  /** Arrête le geste en cours sans rien garder ; faux s'il n'y en a pas. */
  abandonnerGeste(): boolean;
}

const CRAN = Math.PI / 12;
const PAS = 0.5;

export function creerCommandes(s: Session, o: Exterieur): Commandes {
  /** Une touche par famille de sections ; la même encore passe à la suivante de la famille. */
  const famille = (...ids: IdSection[]) => (): void => {
    const la = s.construire.sections().map((x) => x.id).filter((id) => ids.includes(id));
    if (!la.length) return;
    const i = !s.visite && s.tiroir === 'construire' && !s.construire.liste ? la.indexOf(s.construire.section) : -1;
    s.ouvrirConstruire(la[(i + 1) % la.length]);
  };
  const construire = (): void => {
    if (s.visite) return s.ouvrirConstruire();
    // Déjà en train de construire : le tiroir revient ; s'il est là, on retourne agir.
    if (s.tiroir === 'construire') return s.quitterConstruire();
    s.prendre(null);
    s.ouvrirConstruire();
  };
  /** Bouton de la barre contextuelle, s'il est là en ce moment. */
  const action = (id: string) => (): boolean => {
    s.arreterGeste();
    const lire = () => contexte(s).actions.find((x) => x.id === id);
    const a = lire();
    if (a) s.nommer.avec(() => lire()?.faire());
    s.version++;
    return !!a;
  };
  const ouverture = (type: 'porte' | 'fenetre') => (): void => {
    if (action(type)()) return;
    if (batis(s.partie.etat).length) s.placer({ genre: 'ouverture', type, style: s.styles[type] });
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
    'onglet.batir': famille('maison'), 'onglet.meubler': famille('dormir', 'manger', 'ranger', 'cuisiner', 'travailler', 'decorer', 'etablis'),
    'onglet.jardin': famille('abris', 'ateliers', 'champs', 'arbres', 'vegetation', 'clotures', 'village'), 'onglet.terrain': famille('terrain', 'zones'),
    catalogue: o.catalogue,
    menu: () => (s.tiroir === 'menu' ? s.quitterMenu() : s.ouvrir('menu')),
    aide: o.aide, royaume: o.royaume,
    diagnostic: o.diagnostic,
    heure: o.heure,
    echapper: () => {
      if (o.repondre(false) || o.fermerCouche() || o.abandonnerGeste()) return;
      if (!s.revenir()) s.ouvrir('menu');
    },
    'carte.haut': vers(0, -1), 'carte.bas': vers(0, 1), 'carte.gauche': vers(-1, 0), 'carte.droite': vers(1, 0),
    'zoom.plus': () => s.zoomerDoux(0.25), 'zoom.moins': () => s.zoomerDoux(-0.25),
    moi: () => s.promeneur.retrouver(),
    alerte: o.alerte,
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
      if (s.construire.question) return s.construire.repondre();
      if (o.repondre(true)) return;
      // « Ajouter une porte ici ? » : Entrée dit oui, Échap dit non.
      if (s.trace.questions.length) return void action('oui-porte')();
      if (s.tiroir === 'construire' && s.construire.presser()) return;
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
      if (!s.main) return void (s.construire.retouche ? s.construire.terminer() : action('ecrire')());
      // Ce qui se montre se bâtit ; ce qui se trace prend un coin sous la souris.
      if (s.placement?.bon || s.pont?.bon) return s.batirIci();
      const z = s.camera.zone;
      s.toucher(o.pointeur() ?? { x: (z.x0 + z.x1) / 2, y: (z.y0 + z.y1) / 2 }, { double: false });
    },
    // En train de tracer, elle recule d'un coin.
    supprimer: () => { if (enChaine(s.main)) s.annuler(); else if (s.main?.genre === 'copie') s.construire.renoncer(); else action('supprimer')(); },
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
    largeur: action('largeur'), gomme: action('gomme'), 'valider-zone': () => { if (!o.repondre(true)) s.validerPinceau(); },
    voirToit: () => s.basculerToit(),
    pause: (appui = true) => s.tenirEspace(appui),
    // En pause, le temps reprend comme avant ; sinon, la vitesse suivante, et ×1 après la dernière. La pause se fait en tenant le bouton, ou avec Espace.
    basculerVitesse: () => {
      const { vitesse: v } = s.partie.etat.horloge;
      if (!v) return s.partie.basculerPause();
      s.partie.reglerVitesse(VITESSES[VITESSES.indexOf(v) + 1] ?? VITESSES.find((x) => x)!);
      o.vitesseChangee?.();
    },
    arreterTemps: () => { if (s.partie.etat.horloge.vitesse) s.partie.basculerPause(); },
    ...Object.fromEntries(VITESSES.filter((v) => v).map((v) => [`vitesse.${v}`, () => s.partie.reglerVitesse(v)])),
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
