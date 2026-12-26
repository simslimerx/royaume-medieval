import { creerAlea } from '../../rendu/alea';
import { envDuJeu } from '../moteur/heure';
import { rendreScene } from '../../rendu/pipeline';
import { type Affichage, type Camera, DUREE_JOUR_S, type EtatJeu } from '../contrat';
import { ETE } from '../moteur/scene';
import { type TailleCarte, climatPour } from '../../carte';
import { carteDe } from '../../modele';
import { chargerCarte, creerMoteur, preparerOuvriers } from '../moteur';
import { sceneVillage } from './scene-carte';
import { scenePonts } from './scene-ponts';
import { avecSols } from './scene-sols';
import { zoneVisible } from '../moteur/camera';
import { sceneReference } from '../moteur/scene';
import { ETAT_MURS, halles, murs } from './scene-murs';
import type { PlanMurs } from '../../modele/plan';
import { basculerBattant } from '../../modele';
import { ETAT_ESSAI, ETAT_FETE, ETAT_PANCARTES, ETAT_RICHE, MARQUES_ESSAI } from './scene-essai';

/**
 * Banc d'essai du moteur. Options d'adresse :
 *   ?heure=23 &toits=1 (ouverts) &grille=1 &marques=1 &nu=1 (sans commandes) &fixe=1 (densité constante)
 *   ?scene=fete (beaucoup de lumières) riche (toits d'or et de cuivre), pancartes (quarante, écrites), murs (enclos, muret, maison rouverte ; aussi avec ?carte), sols (peints dehors ; aussi avec ?carte), ponts (avec ?carte : rivière, clôtures et portails)
 *   ?etiquettes=toujours, jamais ou auto
 *   ?carte=grande (ou moyenne, petite) &graine=12 &maisons=30 &jour=20 &tout=1 (sans brouillard) : un village sur la carte ; cx et cy en mètres depuis le départ
 *   ?cx=10&cy=10&echelle=40   ?reference=1 (dessine avec rendreScene)   ?local=1 (sans ouvrier)
 */
const adresse = new URLSearchParams(location.search);
const nombre = (cle: string, defaut: number): number => (adresse.has(cle) ? Number(adresse.get(cle)) : defaut);
const canvas = document.querySelector<HTMLCanvasElement>('#scene')!;
const bouton = (id: string): HTMLButtonElement => document.querySelector<HTMLButtonElement>(`#${id}`)!;

const SCENES: Readonly<Record<string, EtatJeu>> = { fete: ETAT_FETE, riche: ETAT_RICHE, pancartes: ETAT_PANCARTES, murs: ETAT_MURS, halles: { ...ETAT_MURS, ...halles() } };
const surCarte = adresse.get('carte') as TailleCarte | null;
/** ?accueil=4 : secondes passées sur l'écran d'accueil avant de lancer la partie. */
if (adresse.has('accueil')) {
  preparerOuvriers();
  await new Promise((r) => setTimeout(r, nombre('accueil', 4) * 1000));
}
if (surCarte) await chargerCarte({ graine: nombre('graine', 12), taille: surCarte }, (p) => { document.body.dataset.progres = p.toFixed(2); });
let etat: EtatJeu = surCarte
  ? ((e) => ({ ...e, horloge: { heure: nombre('heure', 13), vitesse: 0 as const, jour: nombre('jour', 20) } }))(sceneVillage(surCarte, nombre('graine', 12), nombre('maisons', 30), adresse.get('tout') === '1'))
  : { ...(SCENES[adresse.get('scene') ?? ''] ?? ETAT_ESSAI), horloge: { heure: nombre('heure', 15), vitesse: 0 } };
if (surCarte && adresse.get('scene') === 'murs') {
  const { x, y } = carteDe(etat)!.depart;
  etat = { ...etat, traces: [], ...murs(x, y) };
}
if (surCarte && adresse.get('scene') === 'halles') etat = { ...etat, traces: [], ...halles(carteDe(etat)!.depart.x, carteDe(etat)!.depart.y) };
if (adresse.get('scene') === 'sols') etat = avecSols(etat, (carteDe(etat)?.depart.x ?? 10) + 20, (carteDe(etat)?.depart.y ?? 10) + 13);
let depart = carteDe(etat)?.depart;
if (surCarte && adresse.get('scene') === 'ponts') {
  const p = scenePonts(surCarte, nombre('graine', 12));
  etat = { ...p.etat, horloge: etat.horloge };
  depart = { x: p.centre.x - 10, y: p.centre.y - 10 };
}
const camera: Camera = { cx: nombre('cx', 10) + (depart ? depart.x + 10 : 0), cy: nombre('cy', 10) + (depart ? depart.y + 10 : 0), echelle: nombre('echelle', Math.min(innerWidth, innerHeight) / 21) };
let affichage: Affichage = { etiquettes: (adresse.get('etiquettes') as 'auto' | null) ?? 'auto', grille: adresse.get('grille') === '1', toitsOuverts: adresse.get('toits') === '1' ? etat.maisons.map((m) => m.id) : [], marques: adresse.get('marques') === '1' ? MARQUES_ESSAI : [] };
document.body.classList.toggle('nu', adresse.get('nu') === '1');

/** glisser : la carte seule ; zoom : le zoom seul ; heure : l'horloge seule ; repos : le temps passe à la vitesse du jeu, le joueur ne touche à rien ; hasard : gestes au hasard, à graine fixe (chasse aux objets graphiques oubliés) ; camera : les trois ; maison : un mur tiré ; tout : tout à la fois. */
type Mode = 'aucun' | 'glisser' | 'zoom' | 'heure' | 'repos' | 'hasard' | 'camera' | 'maison' | 'tout';
let torture: { mode: Mode; debut: number; base: EtatJeu; camera: Camera } | null = null;

/** Tire un angle de la salle d'artisan : son plan change à chaque appel. */
function tirerMur(base: EtatJeu, t: number): EtatJeu {
  const dx = Math.sin(t * 1.7) * 0.9;
  return {
    ...base,
    maisons: base.maisons.map((m) =>
      m.id !== 'artisan' ? m : { ...m, pieces: m.pieces.map((p) => (p.id !== 'chambre' ? p : { ...p, contour: p.contour.map((q, i) => (i === 3 ? { x: q.x + dx, y: q.y } : i === 2 ? { x: q.x + dx, y: q.y } : q)) })) },
    ),
  };
}

/** Un geste au hasard : presque toujours une image nouvelle, pour faire déborder les caches. */
let des = creerAlea(20260);
let gestes = 0;
let durant: ((e: EtatJeu) => EtatJeu) | null = null;
function gesteAuHasard(): void {
  gestes++;
  const a = des;
  const { maisons, meubles, exterieurs, traces } = etat;
  const change = <T extends { id: string }>(l: readonly T[], f: (x: T) => T): readonly T[] => {
    const id = a.choix(l).id;
    return l.map((x) => (x.id === id ? f(x) : x));
  };
  const dx = a.entre(-0.5, 0.5);
  durant = null;
  switch (a.entier(0, 9)) {
    case 0:
      afficher({ toitsOuverts: maisons.filter(() => a.chance(0.5)).map((m) => m.id) });
      break;
    case 1:
      reglerHeure(a.entre(0, 24));
      break;
    case 2:
      Object.assign(camera, { cx: a.entre(3, 17), cy: a.entre(3, 17), echelle: a.entre(14, 120) });
      break;
    case 3:
      etat = { ...etat, meubles: change(meubles, (m) => ({ ...m, graine: a.entier(1, 1e6), modele: a.entier(0, 2) })) };
      break;
    case 4:
      etat = { ...etat, exterieurs: change(exterieurs, (e) => ({ ...e, graine: a.entier(1, 1e6), angle: a.entre(0, 6) })) };
      break;
    case 5:
      etat = { ...etat, traces: change(traces, (q) => ({ ...q, graine: a.entier(1, 1e6) })) };
      break;
    case 6:
      durant = (e) => ({ ...e, meubles: e.meubles.map((m) => (m.id === meubles[0]!.id ? { ...m, angle: m.angle + 0.2 } : m)) });
      break;
    case 7:
      etat = { ...etat, maisons: change(maisons, (m) => ({ ...m, graine: a.entier(1, 1e6), angle: a.entre(-0.4, 0.4) })) };
      break;
    default: {
      // Un angle tiré : le plan change à chaque image.
      const id = a.choix(maisons).id;
      durant = (e) => ({ ...e, maisons: e.maisons.map((m) => (m.id !== id ? m : { ...m, pieces: m.pieces.map((p, i) => (i !== m.pieces.length - 1 ? p : { ...p, contour: p.contour.map((q, k) => (k === 2 || k === 3 ? { x: q.x + dx * 0.05, y: q.y } : q)) })) })) });
    }
  }
}

let prochainGeste = 0;
function tortiller(t: number): void {
  if (!torture) return;
  if (torture.mode === 'hasard') {
    if (t >= prochainGeste) {
      prochainGeste = t + 0.22;
      gesteAuHasard();
    }
    if (durant) etat = durant(etat);
    return;
  }
  const { mode, base } = torture;
  const ensemble = mode === 'camera' || mode === 'tout';
  if (ensemble || mode === 'zoom') camera.echelle = torture.camera.echelle * Math.exp(Math.sin(t * 0.9) * 0.85 + 0.75);
  if (mode === 'glisser') camera.echelle = torture.camera.echelle * 2.2;
  if (ensemble || mode === 'glisser') {
    camera.cx = 10 + Math.cos(t * 0.8) * 4.5;
    camera.cy = 10 + Math.sin(t * 1.1) * 5;
  }
  if (mode === 'repos') etat = { ...etat, horloge: { ...etat.horloge, heure: (base.horloge.heure + t * (24 / DUREE_JOUR_S)) % 24 } };
  if (ensemble || mode === 'heure') {
    const h = base.horloge.heure + t * 0.1;
    etat = { ...etat, horloge: { ...etat.horloge, heure: h % 24 } };
  }
  if (mode === 'maison' || mode === 'tout') etat = { ...tirerMur(base, t), horloge: etat.horloge };
}

// ---------------------------------------------------------------- Boucle

const moteur = adresse.get('reference') === '1' ? null : creerMoteur(canvas, { ouvriers: adresse.has('ouvriers') ? nombre('ouvriers', 2) : undefined, finesseAuto: adresse.get('fixe') !== '1', sansOuvrier: adresse.get('local') === '1' });
const tailler = (): void => moteur?.redimensionner(innerWidth, innerHeight, devicePixelRatio);
tailler();
addEventListener('resize', tailler);

function reference(): void {
  const k = Math.min(2, devicePixelRatio);
  canvas.width = Math.round(innerWidth * k);
  canvas.height = Math.round(innerHeight * k);
  canvas.style.width = `${innerWidth}px`;
  canvas.style.height = `${innerHeight}px`;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = etat.horloge.heure > 21 || etat.horloge.heure < 5 ? '#15141f' : '#2b2420';
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  const echelle = camera.echelle * k;
  const climat = etat.carte ? climatPour((etat.horloge.jour ?? 0) + etat.horloge.heure / 24) : ETE;
  const debut = performance.now();
  rendreScene(ctx, sceneReference(etat, (id) => (affichage.toitsOuverts.includes(id) ? 0 : 1), carteDe(etat) ? { carte: carteDe(etat)!, zone: zoneVisible(camera, innerWidth, innerHeight), options: { echelle, climat } } : undefined), envDuJeu(etat.horloge.heure, { pxParM: echelle, temps: 1.3, climat: etat.carte && climat.poids.ete < 1 ? climat : undefined }), { ...camera, echelle, px: 0, py: 0, largeur: canvas.width, hauteur: canvas.height });
  console.info(`référence : ${Math.round(performance.now() - debut)} ms`);
  document.body.dataset.pret = 'oui';
}

let premiere = 0;
let complete = 0;
let releve: number[] | null = null;
let avant = 0;
const temps = nombre('temps', NaN);

function image(t: number): void {
  requestAnimationFrame(image);
  if (releve && avant) releve.push(t - avant);
  avant = t;
  if (torture) tortiller((t - torture.debut) / 1000);
  moteur!.rendre(etat, camera, affichage, Number.isNaN(temps) ? t / 1000 : temps);
  premiere ||= performance.now();
  if (moteur!.pret()) {
    complete ||= performance.now();
    document.body.dataset.pret = 'oui';
  } else delete document.body.dataset.pret;
}
if (moteur) requestAnimationFrame(image);
else reference();

setInterval(() => {
  if (!moteur) return;
  const d = moteur.diagnostic();
  document.querySelector('#diagnostic')!.textContent = [
    `${d.ips.toFixed(0)} images/s   pire écart ${d.ecartPire.toFixed(0)} ms`,
    `moteur ${d.msMoyen.toFixed(1)} ms, pire ${d.msPire.toFixed(1)} ms`,
    `${d.images} images, ${d.memoireMo.toFixed(0)} Mo, densité ${d.densite.toFixed(2)}`,
    `${d.objets} objets, ${d.appels} appels`,
    `${d.ouvriers} ouvriers, ${d.enAttente} en attente, ${d.fabricationMs.toFixed(0)} ms/pièce`,
    `retard du geste ${d.retardGesteMs.toFixed(0)} ms   ${d.mode}`,
    ...d.erreurs.slice(0, 2),
  ].join('\n');
}, 500);

// ---------------------------------------------------------------- Commandes

const doigts = new Map<number, { x: number; y: number }>();
canvas.addEventListener('pointerdown', (e) => {
  canvas.setPointerCapture(e.pointerId);
  doigts.set(e.pointerId, { x: e.clientX, y: e.clientY });
});
for (const nom of ['pointerup', 'pointercancel'] as const) canvas.addEventListener(nom, (e) => doigts.delete(e.pointerId));
const zoomer = (x: number, y: number, k: number): void => {
  if (!moteur) return;
  const p = moteur.ecranVersMonde(camera, { x, y });
  camera.echelle = Math.max(10, Math.min(160, camera.echelle * k));
  const q = moteur.ecranVersMonde(camera, { x, y });
  camera.cx += p.x - q.x;
  camera.cy += p.y - q.y;
};
canvas.addEventListener('pointermove', (e) => {
  const d = doigts.get(e.pointerId);
  if (!d) return;
  const [a, b] = [...doigts.values()];
  const ecart = b ? Math.hypot(a!.x - b.x, a!.y - b.y) : 0;
  const part = 1 / doigts.size;
  camera.cx -= ((e.clientX - d.x) * part) / camera.echelle;
  camera.cy -= ((e.clientY - d.y) * part) / camera.echelle;
  d.x = e.clientX;
  d.y = e.clientY;
  if (b && ecart > 0) zoomer((a!.x + b.x) / 2, (a!.y + b.y) / 2, Math.hypot(a!.x - b.x, a!.y - b.y) / ecart);
});
canvas.addEventListener('wheel', (e) => {
  e.preventDefault();
  zoomer(e.clientX, e.clientY, Math.exp(-e.deltaY * 0.0012));
}, { passive: false });

const heure = document.querySelector<HTMLInputElement>('#heure')!;
const direHeure = (): void => {
  const h = etat.horloge.heure;
  heure.value = String(h);
  document.querySelector('#heure-texte')!.textContent = `${Math.floor(h)} h ${String(Math.floor((h % 1) * 60)).padStart(2, '0')}`;
};
const reglerHeure = (h: number): void => {
  etat = { ...etat, horloge: { ...etat.horloge, heure: h % 24 } };
  direHeure();
};
heure.addEventListener('input', () => reglerHeure(Number(heure.value)));
const presser = (): void => {
  bouton('toits').ariaPressed = String(affichage.toitsOuverts.length > 0);
  bouton('grille').ariaPressed = String(affichage.grille);
  bouton('marques').ariaPressed = String(affichage.marques.length > 0);
  bouton('torture').ariaPressed = String(!!torture);
};
const afficher = (a: Partial<Affichage>): void => {
  affichage = { ...affichage, ...a };
  presser();
};
const torturer = (mode: Mode): void => {
  if (torture) {
    Object.assign(camera, torture.camera);
    etat = torture.base;
  }
  prochainGeste = 0;
  des = creerAlea(20260);
  torture = mode === 'aucun' ? null : { mode, debut: performance.now(), base: etat, camera: { ...camera } };
  presser();
};
bouton('toits').onclick = () => afficher({ toitsOuverts: affichage.toitsOuverts.length ? [] : ['chaumiere', 'artisan'] });
bouton('grille').onclick = () => afficher({ grille: !affichage.grille });
bouton('marques').onclick = () => afficher({ marques: affichage.marques.length ? [] : MARQUES_ESSAI });
bouton('torture').onclick = () => torturer(torture ? 'aucun' : 'tout');
direHeure();
presser();

/** Prises pour `scripts/mesure-moteur.mjs` et les captures. */
const banc = {
  heure: reglerHeure,
  afficher,
  torturer,
  camera: (c: Partial<Camera>) => Object.assign(camera, c),
  lire: () => ({ etat, camera, moteur }),
  etat: (f: (e: EtatJeu) => EtatJeu) => { etat = f(etat); },
  /** Déplace un coin de murs libres, ou retire un mur. */
  retoucher: (id: string, f: (m: PlanMurs) => PlanMurs) => { etat = { ...etat, enceintes: etat.enceintes!.map((m) => (m.id === id ? f(m as PlanMurs) : m)) }; },
  /** Touche une porte ou des volets. */
  basculer: (id: string) => { const r = basculerBattant(etat, id); if (r.ok) etat = r.etat; return r.ok; },
  diagnostic: () => moteur!.diagnostic(),
  gestes: () => gestes,
  demarrage: () => ({ premiere, complete }),
  releverDebut: () => { releve = []; avant = 0; },
  releverFin: () => { const r = releve ?? []; releve = null; return r; },
};
export type Banc = typeof banc;
Object.assign(window, { banc });
