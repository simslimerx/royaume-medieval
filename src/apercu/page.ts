import { type Climat, JOURS_ANNEE, type Saison, type TailleCarte, climatPour } from '../carte';
import { Faune, Z_ANIMAUX } from './animaux';
import { type Vue, Z_MAX, ecouterGestes, voyage } from './camera';
import { type Equipe, reunirEquipe } from './equipe';
import { NUIT, pleineNuit, poserHeure } from './heure';
import type { Pays, Raccourci } from './messages';
import { Mosaique, type Moment } from './mosaique';
import { Compteur } from './compteur';
import { cadreDepart, reperes } from './reperes';

/**
 * Aperçu de la carte : on glisse, on zoome, on change de pays, de saison et d'heure.
 * Rien n'est enregistré, rien ne vient du réseau.
 */

const NOMS_SAISONS: Record<Saison, string> = { printemps: 'Printemps', ete: 'Été', automne: 'Automne', hiver: 'Hiver' };
const TAILLES: Record<TailleCarte, string> = { petite: 'Petite', moyenne: 'Moyenne', grande: 'Grande', immense: 'Très grande' };
const COTES: Record<TailleCarte, string> = { petite: '200 m', moyenne: '500 m', grande: '1 km', immense: '2 km' };
const GROUPES: Record<Raccourci['groupe'], string> = { village: 'Le village d’essai', reperes: 'Repères', forets: 'Forêts', montagnes: 'Montagnes', lieux: 'Lieux à découvrir' };

function creer<K extends keyof HTMLElementTagNameMap>(balise: K, classe = '', ...enfants: (Node | string)[]): HTMLElementTagNameMap[K] {
  const n = document.createElement(balise);
  if (classe) n.className = classe;
  n.append(...enfants);
  return n;
}
function bouton(classe: string, texte: string, action: () => void): HTMLButtonElement {
  const b = creer('button', classe, texte);
  b.type = 'button';
  b.onclick = action;
  return b;
}

// ───────────── État ─────────────

const depart = new URLSearchParams(location.hash.slice(1));
const choisie = depart.get('taille');
const etat = {
  graine: Math.max(1, Math.floor(Number(depart.get('graine')) || 3)),
  taille: (choisie && choisie in TAILLES ? choisie : 'petite') as TailleCarte,
  /** Jour de l'année, 0 à 48. On montre la deuxième année, pour que l'hiver précède le printemps. */
  jour: depart.has('jour') ? Number(depart.get('jour')) || 0 : 6,
  heure: depart.has('heure') ? Number(depart.get('heure')) || 0 : 15,
  ouverts: depart.has('toits'),
  compteur: depart.has('compteur'),
};
const calme = matchMedia('(prefers-reduced-motion: reduce)').matches;
const fige = depart.has('fige');
/** Au-delà de deux pixels par point, l'œil ne gagne rien et tout coûte plus. */
const ratio = Math.min(2, Math.max(1, devicePixelRatio || 1));

let vue: Vue = { x: 100, y: 100, z: 2 };
let pays: Pays | null = null;
let mosaique: Mosaique | null = null;
let faune: Faune | null = null;
let equipe: Equipe | null = null;
/** Un doigt glisse ou un voyage est en cours. */
let enGeste = false;
let reglette = false;
let dernierGeste = -Infinity;
let voyageEnCours = 0;

const canevas = creer('canvas', 'carte');
canevas.tabIndex = 0;
canevas.setAttribute('role', 'application');
canevas.setAttribute('aria-label', 'Carte du pays. Glisser pour se déplacer, pincer ou tourner la molette pour zoomer, flèches et touches plus et moins au clavier.');
const ctx = canevas.getContext('2d', { alpha: false })!;
let [large, haut] = [390, 844];

const quantifier = (c: Climat, n: number): Climat => {
  const q = (v: number): number => Math.round(v * n) / n;
  return { ...c, poids: { printemps: q(c.poids.printemps), ete: q(c.poids.ete), automne: q(c.poids.automne), hiver: q(c.poids.hiver) }, neige: q(c.neige), gel: q(c.gel) };
};
/** Le climat du jour choisi ; pendant qu'on glisse la réglette, par pas un peu plus larges. */
const climat = (): Climat => quantifier(climatPour(JOURS_ANNEE + etat.jour), reglette ? 10 : 40);
/** La nuit, la lune ne bouge pas : une seule ombre, et la nuit elle-même est dans les tuiles. */
const heureOmbre = (): number => (pleineNuit(etat.heure) ? NUIT : Math.max(5, Math.min(21, Math.round(etat.heure))));
const moment = (): Moment => ({ climat: climat(), heure: heureOmbre(), ouverts: etat.ouverts });

// ───────────── Image ─────────────

let demande = 0;
let derniereAnimation = 0;
let vie = false;
const debutPage = performance.now();
const reveiller = (): void => {
  if (!demande) demande = requestAnimationFrame(image);
};
const borner = (v: Vue): Vue => {
  const cote = pays?.carte.cote ?? 200;
  const z = Math.max(Math.min(large, haut) / cote / 1.06, Math.min(Z_MAX, v.z));
  // La carte reste sous la main : son bord ne va jamais plus loin que le milieu de l'écran, ou elle se centre.
  const axe = (p: number, l: number): number => {
    const demi = Math.min(cote / 2, (l / z) * 0.42);
    return Math.max(demi, Math.min(cote - demi, p));
  };
  return { x: axe(v.x, large), y: axe(v.y, haut), z };
};

function image(t: number): void {
  demande = 0;
  if (!pays || !mosaique) return;
  const s = vue.z * ratio;
  const [ox, oy] = [canevas.width / 2 - vue.x * s, canevas.height / 2 - vue.y * s];
  const X = (x: number): number => ox + x * s;
  const Y = (y: number): number => oy + y * s;
  const cote = pays.carte.cote;
  ctx.globalAlpha = 1;
  ctx.fillStyle = pleineNuit(etat.heure) ? '#4d4a63' : '#cdb888';
  ctx.fillRect(0, 0, canevas.width, canevas.height);
  // La dernière rangée de tuiles déborde de la carte : on la coupe au bord.
  ctx.save();
  ctx.beginPath();
  ctx.rect(Math.round(X(0)), Math.round(Y(0)), Math.round(cote * s), Math.round(cote * s));
  ctx.clip();
  const fondu = mosaique.dessiner(ctx, vue, large, haut, t);
  const vivant = vue.z >= Z_ANIMAUX;
  if (faune && vivant) {
    if (!enGeste && t - derniereAnimation > 95) {
      derniereAnimation = t;
      vie = faune.animer({ x0: vue.x - large / 2 / vue.z, y0: vue.y - haut / 2 / vue.z, x1: vue.x + large / 2 / vue.z, y1: vue.y + haut / 2 / vue.z }, s, fige ? 12 : (t - debutPage) / 1000, climat(), etat.heure);
    }
    faune.poser(ctx, X, Y, s);
  } else faune?.vider();
  ctx.restore();
  // Bord de la carte : un double filet, comme sur une vieille carte.
  ctx.strokeStyle = '#2a1a16';
  for (const [ecart, l] of [[3, 3], [8, 1]] as const) {
    ctx.lineWidth = l * ratio;
    ctx.strokeRect(X(0) - ecart * ratio, Y(0) - ecart * ratio, cote * s + 2 * ecart * ratio, cote * s + 2 * ecart * ratio);
  }
  if (!pleineNuit(etat.heure)) poserHeure(ctx, etat.heure, etat.ouverts ? pays.lumieres.ouverts : pays.lumieres.fermes, X, Y, s);
  cadreDepart(ctx, pays.carte, X, Y, s, ratio);
  reperes(ctx, pays.carte, X, Y, vue.z, ratio);
  mesurer();

  const repos = !enGeste && !reglette && t - dernierGeste > (equipe?.surPlace ? 260 : 0);
  mosaique.commander(vue, large, haut, reglette, repos);
  const nette = mosaique.nette(vue, large, haut);
  compteur.image(t, enGeste, nette);
  afficherCompteur(t);
  if (document.body.dataset.nette !== String(nette)) document.body.dataset.nette = String(nette);
  if (!attente.hidden && mosaique.couverte(vue, large, haut)) attente.hidden = true;
  if (fondu || enGeste || !repos) reveiller();
  else if (vivant && !fige && vie) setTimeout(reveiller, 90);
}

// ───────────── Déplacements ─────────────

const bouger = (v: Vue): void => {
  vue = borner(v);
  dernierGeste = performance.now();
  reveiller();
};
function arreter(): void {
  cancelAnimationFrame(voyageEnCours);
  voyageEnCours = 0;
}
function aller(vers: Vue): void {
  arreter();
  const but = borner(vers);
  if (calme) return bouger(but);
  const v = voyage(vue, but, large);
  const t0 = performance.now();
  enGeste = true;
  const pas = (t: number): void => {
    const u = Math.max(0, Math.min(1, (t - t0) / v.duree));
    bouger(v.a(u));
    if (u < 1) voyageEnCours = requestAnimationFrame(pas);
    else {
      voyageEnCours = 0;
      enGeste = false;
    }
  };
  voyageEnCours = requestAnimationFrame(pas);
}
/** Zoome d'un cran autour d'un point de l'écran. */
function zoomer(k: number, x = large / 2, y = haut / 2): void {
  const z = Math.min(Z_MAX, vue.z * k);
  aller({ x: vue.x + (x - large / 2) * (1 / vue.z - 1 / z), y: vue.y + (y - haut / 2) * (1 / vue.z - 1 / z), z });
}
ecouterGestes(canevas, {
  vue: () => vue,
  bouger,
  debut() {
    arreter();
    enGeste = true;
    legende.classList.remove('vue');
  },
  poser() {
    enGeste = false;
    dernierGeste = performance.now();
    reveiller();
  },
  doubleToucher(x, y) {
    zoomer(2.4, x, y);
  },
});
canevas.addEventListener('keydown', (e) => {
  const d = 90 / vue.z;
  const touches: Record<string, () => void> = {
    ArrowLeft: () => bouger({ ...vue, x: vue.x - d }),
    ArrowRight: () => bouger({ ...vue, x: vue.x + d }),
    ArrowUp: () => bouger({ ...vue, y: vue.y - d }),
    ArrowDown: () => bouger({ ...vue, y: vue.y + d }),
    '+': () => zoomer(1.6),
    '=': () => zoomer(1.6),
    '-': () => zoomer(1 / 1.6),
  };
  const f = touches[e.key];
  if (!f) return;
  e.preventDefault();
  f();
});

// ───────────── Habillage ─────────────

const legende = creer('p', 'legende');
legende.setAttribute('aria-live', 'polite');
let finLegende = 0;
function dire(texte: string): void {
  legende.textContent = texte;
  legende.classList.add('vue');
  clearTimeout(finLegende);
  finLegende = window.setTimeout(() => legende.classList.remove('vue'), 4200);
}

const regleTexte = creer('span');
const regleTrait = creer('i');
const regle = creer('div', 'regle', regleTexte, regleTrait);
let derniereRegle = '';
/** Échelle graphique : une longueur ronde qui tient en 140 pixels. */
function mesurer(): void {
  const m = [500, 200, 100, 50, 20, 10, 5, 2, 1].find((q) => q * vue.z <= 140) ?? 1;
  const cle = `${m}|${Math.round(m * vue.z)}`;
  if (cle === derniereRegle) return;
  derniereRegle = cle;
  regleTexte.textContent = `${m} m`;
  regleTrait.style.width = `${m * vue.z}px`;
}

const compteur = new Compteur();
const tableau = creer('div', 'compteur');
let dernierAffichage = 0;
let rappel = 0;
function afficherCompteur(t: number): void {
  if (!etat.compteur || t - dernierAffichage < 250) return;
  dernierAffichage = t;
  const { avis, lignes } = compteur.texte();
  tableau.replaceChildren(...(avis ? [creer('b', avis === 'Fluide' ? 'bon' : avis === 'Correct' ? 'moyen' : 'mauvais', avis)] : []), ...lignes.map((l) => creer('span', '', l)));
  // Une dernière mise à jour quand tout s'est arrêté.
  clearTimeout(rappel);
  rappel = window.setTimeout(() => {
    dernierAffichage = 0;
    afficherCompteur(performance.now());
  }, 700);
}

const attente = creer('div', 'attente', creer('div', 'plume'), creer('p', '', 'Le pays se dessine…'));
attente.setAttribute('role', 'status');
const alerte = creer('p', 'alerte');
alerte.hidden = true;
function signaler(message: string): void {
  console.error(message);
  alerte.hidden = false;
  alerte.textContent = 'Un morceau de la carte n’a pas pu être dessiné.';
}

const moments = creer('p', 'moments');
let finReglette = 0;
function glissiere(nom: string, max: number, valeur: number, change: (v: number) => void): { champ: HTMLInputElement; sortie: HTMLOutputElement; bloc: HTMLElement } {
  const champ = creer('input');
  Object.assign(champ, { type: 'range', min: '0', max: String(max), step: '0.25', value: String(valeur) });
  const sortie = creer('output');
  champ.oninput = () => {
    change(Number(champ.value));
    reglette = true;
    clearTimeout(finReglette);
    finReglette = window.setTimeout(() => {
      reglette = false;
      mosaique?.changer(moment());
      reveiller();
    }, 220);
    mosaique?.changer(moment());
    afficherMoment();
    reveiller();
  };
  return { champ, sortie, bloc: creer('label', 'glissiere', creer('span', '', nom), sortie, champ) };
}
const glisseJour = glissiere('L’année', JOURS_ANNEE - 0.25, etat.jour, (v) => (etat.jour = v));
const glisseHeure = glissiere('L’heure', 23.75, etat.heure, (v) => (etat.heure = v));
function afficherMoment(): void {
  const c = climatPour(JOURS_ANNEE + Math.min(JOURS_ANNEE - 0.01, etat.jour));
  const jour = `${NOMS_SAISONS[c.saison]}, jour ${c.jourDeSaison}`;
  const heure = `${Math.floor(etat.heure) % 24} h ${String(Math.round((etat.heure % 1) * 60)).padStart(2, '0')}`;
  moments.textContent = `${jour} · ${heure}`;
  for (const [g, texte] of [[glisseJour, jour], [glisseHeure, heure]] as const) {
    g.sortie.textContent = texte;
    g.champ.setAttribute('aria-valuetext', texte);
  }
}
// Sous la réglette de l'année, les saisons à leur vraie longueur ; toucher un nom y mène.
const saisons = creer('div', 'saisons', ...([['printemps', 12, 6], ['ete', 14, 19], ['automne', 12, 32], ['hiver', 10, 43]] as const).map(([s, jours, milieu]) => {
  const b = bouton('', NOMS_SAISONS[s], () => {
    glisseJour.champ.value = String(milieu);
    glisseJour.champ.dispatchEvent(new Event('input'));
  });
  b.style.flex = `${jours} 1 0`;
  return b;
}));

/** Interrupteur : son nom, une explication courte, et ce qu'il change. */
function interrupteur(nom: string, detail: string, cle: 'ouverts' | 'compteur', apres: () => void): HTMLButtonElement {
  const b = bouton('interrupteur', '', () => {
    etat[cle] = !etat[cle];
    b.setAttribute('aria-pressed', String(etat[cle]));
    apres();
  });
  b.setAttribute('aria-pressed', String(etat[cle]));
  b.append(creer('span', '', creer('b', '', nom), creer('small', '', detail)), creer('i'));
  return b;
}
const toits = interrupteur('Toits ouverts', 'Voir l’intérieur des quinze bâtiments', 'ouverts', () => {
  mosaique?.changer(moment());
  reveiller();
});
const voirCompteur = interrupteur('Compteur', 'Dire si la carte est fluide', 'compteur', () => {
  tableau.hidden = !etat.compteur;
  dernierAffichage = 0;
  afficherCompteur(performance.now());
});
tableau.hidden = !etat.compteur;

const numero = creer('p', 'note');
const choixTaille = (Object.keys(TAILLES) as TailleCarte[]).map((t) => {
  const b = bouton('choix', '', () => {
    if (t === etat.taille) return;
    etat.taille = t;
    void ouvrir();
  });
  b.append(creer('b', '', TAILLES[t]), creer('small', '', COTES[t]));
  return { t, b };
});
const volets = {
  voir: creer('div', 'volet voir'),
  temps: creer('div', 'volet', glisseJour.bloc, saisons, glisseHeure.bloc),
  pays: creer('div', 'volet', toits, voirCompteur, creer('p', 'titre', 'Taille du pays'), creer('div', 'tailles', ...choixTaille.map((c) => c.b)), bouton('grand', 'Autre pays', () => {
    etat.graine++;
    void ouvrir();
  }), numero),
};
let ouvert: keyof typeof volets | null = null;
const onglets = ([['voir', 'Aller voir'], ['temps', 'Saison et heure'], ['pays', 'Réglages']] as const).map(([v, nom]) => ({ v, b: bouton('onglet', nom, () => deplier(ouvert === v ? null : v)) }));
const panneau = creer('div', 'panneau', ...Object.values(volets));
function deplier(v: keyof typeof volets | null): void {
  ouvert = v;
  panneau.hidden = !v;
  for (const [n, e] of Object.entries(volets)) e.hidden = n !== v;
  for (const o of onglets) o.b.setAttribute('aria-expanded', String(o.v === v));
}
function remplirRaccourcis(liste: readonly Raccourci[]): void {
  volets.voir.replaceChildren(...(Object.keys(GROUPES) as Raccourci['groupe'][]).flatMap((g) => {
    const siens = liste.filter((r) => r.groupe === g);
    return siens.length ? [creer('p', 'titre', GROUPES[g]), creer('div', 'choisir', ...siens.map((r) => bouton('puce', r.nom, () => visiter(r))))] : [];
  }));
}
const zoomPour = (r: Raccourci): number => Math.min(Z_MAX, Math.min(large, haut * 0.8) / r.large);
function visiter(r: Raccourci): void {
  if (large < 700) deplier(null);
  dire(r.nom);
  aller({ x: r.x, y: r.y, z: zoomPour(r) });
}

const zoom = creer('div', 'zoom', bouton('', '+', () => zoomer(1.8)), bouton('', '−', () => zoomer(1 / 1.8)), bouton('', '⤢', () => aller({ x: (pays?.carte.cote ?? 0) / 2, y: (pays?.carte.cote ?? 0) / 2, z: 0.01 })));
['Zoomer', 'Reculer', 'Voir le pays entier'].forEach((n, i) => zoom.children[i]!.setAttribute('aria-label', n));
document.body.append(canevas, creer('div', 'haut', moments, regle, tableau), legende, creer('div', 'bas', panneau, creer('nav', 'barre', ...onglets.map((o) => o.b))), zoom, attente, alerte);
deplier(null);

// ───────────── Pays ─────────────

function dimensionner(): void {
  const r = canevas.getBoundingClientRect();
  if (!r.width || !r.height) return;
  [large, haut] = [r.width, r.height];
  const [l, h] = [Math.round(large * ratio), Math.round(haut * ratio)];
  if (canevas.width !== l || canevas.height !== h) {
    canevas.width = l;
    canevas.height = h;
  }
  vue = borner(vue);
  reveiller();
}
new ResizeObserver(dimensionner).observe(canevas);

let ouverture = 0;
async function ouvrir(): Promise<void> {
  const n = ++ouverture;
  arreter();
  enGeste = false;
  attente.hidden = false;
  document.body.dataset.nette = 'false';
  for (const { t, b } of choixTaille) b.setAttribute('aria-pressed', String(t === etat.taille));
  numero.textContent = `Pays n° ${etat.graine}`;
  try {
    equipe ??= await reunirEquipe();
    document.body.dataset.equipe = equipe.surPlace ? 'page' : 'ouvriers';
    const p = await equipe.creer(etat.graine, etat.taille);
    // Un autre pays a été demandé entre-temps.
    if (n !== ouverture) return;
    mosaique?.jeter();
    pays = p;
    faune = new Faune(p.carte);
    mosaique = new Mosaique(equipe, p.carte.cote, p.village, ratio, moment(), signaler, reveiller);
    remplirRaccourcis(p.raccourcis);
    vue = { x: p.carte.cote / 2, y: p.carte.cote / 2, z: 0.01 };
    dimensionner();
    // Réglages de départ dans l'adresse, pour les captures : #graine=3&taille=grande&vers=pont&jour=43&heure=22
    const vers = p.raccourcis.find((r) => r.id === depart.get('vers') || r.groupe === depart.get('vers'));
    const z = Number(depart.get('z')) || (vers ? zoomPour(vers) : vue.z);
    vue = borner({ x: vers?.x ?? (Number(depart.get('x')) || vue.x), y: vers?.y ?? (Number(depart.get('y')) || vue.y), z });
    reveiller();
  } catch (e) {
    signaler(String((e as Error).message));
    attente.hidden = true;
  }
}

afficherMoment();
dimensionner();
void ouvrir();
