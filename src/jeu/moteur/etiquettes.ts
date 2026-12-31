/**
 * Étiquettes des pancartes : quand on s'approche, le texte du joueur s'affiche dans une bulle au-dessus de l'objet,
 * et y reste tant qu'on est près. La pancarte elle-même ne porte que de fausses lignes d'écriture.
 * Calculs purs, en pixels CSS : aucun écran ici. Le dessin est dans `moteur.ts` et `peindreEtiquette`.
 */

export type ModeEtiquettes = 'auto' | 'toujours' | 'jamais';

/** Zoom (px CSS par mètre) entre lesquels l'étiquette apparaît : pleine un peu après 28. */
const APPROCHE = [25, 31] as const;
/** Le nom d'un lieu se lit de plus loin : il aide à se repérer. */
const APPROCHE_NOM = [7, 9.5] as const;
/** Une étiquette prend sa place à partir de `ENTREE`, et ne la rend qu'en dessous de `SORTIE`. */
const ENTREE = 0.12;
const SORTIE = 0.02;
const FONDU_MS = 170;

export const LARGEUR_MAX = 190;
export const TAILLE = 14;
export const INTERLIGNE = 18;
const MARGE_X = 10;
const MARGE_Y = 6;
/** Hauteur du petit pied. */
export const PIED = 7;
/** Écart entre deux étiquettes, et entre le pied et la pancarte. */
const ECART = 4;
export const DESSOUS = -1;
/** Ordre dans lequel on essaie les places. */
const PLACES = [0, 1, 2, DESSOUS] as const;
/** Le nom d'un lieu : au-dessus, dessous, d'un côté, de l'autre, puis plus haut ; sinon il se cache. */
export const [A_DROITE, A_GAUCHE] = [-2, -3];
const PLACES_NOM = [0, DESSOUS, A_DROITE, A_GAUCHE, 1, 2] as const;
/** Le pied ne descend pas dans l'arrondi des coins. */
const COIN = 13;

export interface MesureEtiquette {
  lignes: readonly string[];
  /** Taille du cadre, sans le pied. */
  l: number;
  h: number;
}

export interface Etiquette {
  id: string;
  texte: string;
  mesure: MesureEtiquette;
  /** Point du monde désigné, et marge au-dessus de lui (m). */
  x: number;
  y: number;
  haut: number;
  choisie: boolean;
  /** Le nom d'un lieu, en Regarder : il se voit de plus loin, et cherche une place tout autour de sa pancarte. */
  nom?: boolean;
  /** Prend part au rangement. */
  active: boolean;
  placee: boolean;
  /** 0 : juste au-dessus ; 1, 2 : plus haut ; `DESSOUS` : sous la pancarte ; `A_DROITE`, `A_GAUCHE` : au-dessus, tout d'un côté. */
  etage: number;
  /** Où le pied touche le cadre (px CSS), pour rester en face de la pancarte. */
  pied: number;
  /** Fondu dans le temps, 0..1. */
  presence: number;
  /** Opacité finale. */
  opacite: number;
  /** À l'écran (px CSS) : coin haut-gauche du cadre, point désigné. */
  gauche: number;
  sommet: number;
  px: number;
  py: number;
  distance: number;
}

const rampe = (v: number, a: number, b: number): number => {
  const t = Math.max(0, Math.min(1, (v - a) / (b - a)));
  return t * t * (3 - 2 * t);
};

/** Opacité voulue selon le zoom : continue, donc sans clignotement possible autour du seuil. */
export function opaciteZoom(mode: ModeEtiquettes, choisie: boolean, echelle: number, nom = false): number {
  if (mode === 'jamais') return 0;
  if (mode === 'toujours' || choisie) return 1;
  const [de, a] = nom ? APPROCHE_NOM : APPROCHE;
  return rampe(echelle, de, a);
}

/** Coupe un texte en `lignes` lignes au plus, de `max` de large au plus ; ce qui dépasse finit par des points de suspension. */
export function couperTexte(texte: string, mesurer: (t: string) => number, max = LARGEUR_MAX, lignes = 2): string[] {
  const mots = texte.replace(/\s+/g, ' ').trim().split(' ').filter(Boolean);
  if (!mots.length) return [];
  const abreger = (t: string): string => {
    const lettres = [...t];
    while (lettres.length > 1 && mesurer(`${lettres.join('').trimEnd()}…`) > max) lettres.pop();
    return `${lettres.join('').trimEnd()}…`;
  };
  const res: string[] = [];
  let i = 0;
  while (i < mots.length && res.length < lignes) {
    let ligne = mots[i++]!;
    while (i < mots.length && mesurer(`${ligne} ${mots[i]}`) <= max) ligne += ` ${mots[i++]}`;
    const derniere = res.length === lignes - 1;
    if (mesurer(ligne) > max || (derniere && i < mots.length)) {
      // Mot plus long que l'étiquette, ou texte trop long : on abrège, et l'on s'arrête là.
      res.push(abreger(derniere && i < mots.length ? `${ligne} ${mots.slice(i).join(' ')}` : ligne));
      if (derniere || i >= mots.length) break;
    } else res.push(ligne);
  }
  return res;
}

export function mesurerEtiquette(texte: string, mesurer: (t: string) => number): MesureEtiquette {
  const lignes = couperTexte(texte, mesurer);
  return { lignes, l: Math.ceil(Math.max(0, ...lignes.map(mesurer)) + 2 * MARGE_X), h: Math.max(1, lignes.length) * INTERLIGNE + 2 * MARGE_Y };
}

const seGenent = (a: Etiquette, b: Etiquette, marge: number): boolean =>
  a.gauche < b.gauche + b.mesure.l + marge && a.gauche + a.mesure.l + marge > b.gauche && a.sommet < b.sommet + b.mesure.h + PIED + marge && a.sommet + a.mesure.h + PIED + marge > b.sommet;

/** L'objet choisi d'abord ; puis celles déjà en place (elles gardent leur place) ; puis les plus proches du centre. */
function avant(a: Etiquette, b: Etiquette): boolean {
  if (a.choisie !== b.choisie) return a.choisie;
  if (a.placee !== b.placee) return a.placee;
  if (a.placee) return a.id < b.id;
  return a.distance < b.distance;
}

/** Marges de l'écran prises par l'interface, en px CSS. */
export interface Marges {
  haut: number;
  droite: number;
  bas: number;
  gauche: number;
}
/** Sans indication : de quoi passer sous une barre en haut et au-dessus d'une barre en bas. */
export const MARGES_DEFAUT: Marges = { haut: 60, droite: 6, bas: 72, gauche: 6 };

/** Pose l'étiquette à un étage, glissée de côté s'il le faut. Vrai si elle tient dans la zone libre. */
const poser = (e: Etiquette, v: VueEtiquettes, etage: number, jeu = 0): boolean => {
  const { l, h } = e.mesure;
  const { marges: m } = v;
  e.etage = etage;
  e.gauche = Math.max(m.gauche, Math.min(v.largeur - m.droite - l, etage === A_DROITE ? e.px - COIN : etage === A_GAUCHE ? e.px - l + COIN : e.px - l / 2));
  e.pied = Math.max(e.gauche + COIN, Math.min(e.gauche + l - COIN, e.px));
  const bord = e.haut * v.echelle + ECART + PIED;
  e.sommet = etage === DESSOUS ? e.py + bord : e.py - bord - h - Math.max(0, etage) * (INTERLIGNE + 2 * MARGE_Y + PIED + ECART);
  return etage === DESSOUS ? e.sommet + h <= v.hauteur - m.bas - jeu : e.sommet >= m.haut + jeu;
};

export interface VueEtiquettes {
  marges: Marges;
  cx: number;
  cy: number;
  echelle: number;
  largeur: number;
  hauteur: number;
}

/**
 * Met à jour toutes les étiquettes pour une image. Modifie `liste` sur place, sans rien allouer ; vrai si un fondu est en cours.
 * L'ordre ne dépend pas du déplacement de la carte : une étiquette en place y reste tant que rien ne la gêne.
 */
export function rangerEtiquettes(liste: Etiquette[], v: VueEtiquettes, mode: ModeEtiquettes, dt: number): boolean {
  for (const e of liste) {
    e.px = v.largeur / 2 + (e.x - v.cx) * v.echelle;
    e.py = v.hauteur / 2 + (e.y - v.cy) * v.echelle;
    e.distance = Math.hypot(e.px - v.largeur / 2, e.py - v.hauteur / 2);
    e.opacite = opaciteZoom(mode, e.choisie, v.echelle, e.nom);
    // Une pancarte cachée par une barre, ou hors de l'écran, n'a pas de bulle. L'objet choisi garde un peu de marge.
    const g = e.choisie ? 24 : e.active ? 4 : -4;
    const { marges: m } = v;
    const dehors = e.px < m.gauche - 6 - g || e.py < m.haut - g || e.px > v.largeur - m.droite + 6 + g || e.py > v.hauteur - m.bas + g;
    e.active = !dehors && e.mesure.lignes.length > 0 && e.opacite > (e.active ? SORTIE : ENTREE);
    if (!e.active) e.placee = false;
  }
  // Tri par insertion : presque trié d'une image à l'autre.
  for (let i = 1; i < liste.length; i++) {
    const e = liste[i]!;
    let j = i - 1;
    while (j >= 0 && avant(e, liste[j]!)) {
      liste[j + 1] = liste[j]!;
      j--;
    }
    liste[j + 1] = e;
  }
  let bouge = false;
  for (let i = 0; i < liste.length; i++) {
    const e = liste[i]!;
    const deja = e.placee;
    const ancien = e.etage;
    e.placee = false;
    if (e.active) {
      // D'abord là où elle est ; sinon l'étage libre le plus bas. Une nouvelle venue exige un peu plus de place.
      const places = e.nom ? PLACES_NOM : PLACES;
      for (let n = deja ? -1 : 0; n < places.length && !e.placee; n++) {
        const garde = n < 0;
        let libre = poser(e, v, garde ? ancien : places[n]!, garde ? 0 : 6);
        for (let k = 0; k < i && libre; k++) if (liste[k]!.placee && seGenent(e, liste[k]!, garde ? 0 : ECART)) libre = false;
        e.placee = libre;
      }
      if (!e.placee && e.choisie) {
        // L'objet choisi passe devant les autres, et tient toujours dans l'écran.
        if (!poser(e, v, 0) && !poser(e, v, DESSOUS)) e.sommet = Math.max(v.marges.haut, Math.min(v.hauteur - v.marges.bas - e.mesure.h, e.sommet));
        e.placee = true;
      }
    }
    if (!e.placee) poser(e, v, ancien);
    const but = e.placee ? 1 : 0;
    if (e.presence !== but) {
      e.presence = but ? Math.min(1, e.presence + dt / FONDU_MS) : Math.max(0, e.presence - dt / FONDU_MS);
      bouge ||= e.presence !== but;
    }
    e.opacite *= e.presence;
  }
  return bouge;
}

/** Peint le petit pied, à part : il glisse le long du cadre. Il déborde d'un trait sur le cadre, pour en effacer le filet. */
export function peindrePied(k: number, nuit: boolean, versLeHaut: boolean): HTMLCanvasElement {
  const c = document.createElement('canvas');
  c.width = Math.ceil(LARGEUR_PIED * k);
  c.height = Math.ceil(HAUTEUR_PIED * k);
  const x = c.getContext('2d')!;
  x.scale(k, k);
  if (versLeHaut) x.transform(1, 0, 0, -1, 0, HAUTEUR_PIED);
  const m = LARGEUR_PIED / 2;
  x.beginPath();
  x.moveTo(m - 6, 0);
  x.lineTo(m - 6, 1.6);
  x.lineTo(m, 1.6 + PIED);
  x.lineTo(m + 6, 1.6);
  x.lineTo(m + 6, 0);
  x.fillStyle = nuit ? '#1f1d2a' : '#f8eed3';
  x.fill();
  x.beginPath();
  x.moveTo(m - 6.4, 1);
  x.lineTo(m, 1.6 + PIED);
  x.lineTo(m + 6.4, 1);
  x.lineWidth = 1.4;
  x.strokeStyle = nuit ? '#b08a4e' : '#2a1a16';
  x.stroke();
  return c;
}
export const LARGEUR_PIED = 16;
export const HAUTEUR_PIED = PIED + 3;

/** Peint le cadre et son texte. `k` : pixels de canevas par pixel CSS. Parchemin le jour, bleu nuit la nuit. */
export function peindreEtiquette(m: MesureEtiquette, k: number, nuit: boolean): HTMLCanvasElement {
  const c = document.createElement('canvas');
  c.width = Math.ceil((m.l + 2) * k);
  c.height = Math.ceil((m.h + 2) * k);
  const x = c.getContext('2d')!;
  x.scale(k, k);
  x.translate(1, 1);
  const [l, h, r] = [m.l, m.h, 5];
  x.beginPath();
  x.moveTo(r, 0);
  x.arcTo(l, 0, l, h, r);
  x.arcTo(l, h, 0, h, r);
  x.arcTo(0, h, 0, 0, r);
  x.arcTo(0, 0, l, 0, r);
  x.closePath();
  x.fillStyle = nuit ? '#1f1d2a' : '#f8eed3';
  x.fill();
  x.lineWidth = 1.4;
  x.strokeStyle = nuit ? '#b08a4e' : '#2a1a16';
  x.stroke();
  x.font = POLICE;
  x.textAlign = 'center';
  x.textBaseline = 'middle';
  x.fillStyle = nuit ? '#ecd9ae' : '#2a1a16';
  m.lignes.forEach((t, i) => x.fillText(t, l / 2, MARGE_Y + (i + 0.5) * INTERLIGNE + 0.5));
  return c;
}

export const POLICE = `600 ${TAILLE}px "Palatino Linotype", Palatino, "Book Antiqua", Georgia, serif`;
