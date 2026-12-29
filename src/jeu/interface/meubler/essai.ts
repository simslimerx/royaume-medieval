import '../styles/jeu.css';
import { habiller } from '../../../catalogue/moment';
import { creerPeintre } from '../../../catalogue/peintre';
import { FINITIONS } from '../../../donnees/finitions';
import { boutonIcone, h, presser } from '../dom';
import { incidents } from '../incidents';
import { activerRoles } from '../../../simulation';
import { ameliorer, niveauDuMarchand, richesseDe } from '../lectures';
import { suivreMode } from '../mode';
import { creerTiroir } from '../tiroirs/tiroir';
import { type Exemple, avecMeuble, creerExemple } from './exemple';
import type { Choix } from './outils';
import { type EvenementsMeubler, type IdRubrique, creerMenuMeubler, creerTiroirMeubler } from '.';

/**
 * Essai hors du jeu. `npm run dev`, puis /src/jeu/interface/meubler/essai.html
 *   ?exemple=atelier, caravane, installe (par défaut) ou menuisier   &nuit=1   &rubrique=decorer   &sorte=lit (menu ouvert)
 *   &niveau=5 (richesse du joueur ; sinon celle de la partie)   &meuble=lit_bois (un meuble posé, au milieu ; on le touche)   &chantier=1 (pas encore fini)   &page=ameliorer, remplacer ou modeles
 */
const adresse = new URLSearchParams(location.search);
const racine = document.querySelector<HTMLElement>('#jeu')!;
const nuit = adresse.get('nuit') === '1';
habiller(nuit ? 'nuit' : 'jour');
document.documentElement.style.transitionDuration = '0s';
suivreMode(() => {});
let etat = creerExemple((adresse.get('exemple') ?? 'installe') as Exemple);
// Comme dans le jeu : chaque meuble y a son rôle.
const avecRoles = activerRoles(etat);
if (avecRoles.ok) etat = avecRoles.etat;
const pose = adresse.get('meuble');
if (pose) etat = avecMeuble(etat, pose, 'essai', !adresse.has('chantier'));
const peintre = creerPeintre(nuit, (m) => console.error(m));

let main: Choix | null = null;
const journal: [string, unknown][] = [];
const noter = (quoi: string) => (x: unknown): void => void journal.push([quoi, x]);
const changer = (id: string, m: { type?: string; modele?: number }): void => { etat = { ...etat, meubles: etat.meubles.map((x) => (x.id === id ? { ...x, ...m } : x)) }; };
const evenements: EvenementsMeubler = {
  choisi: (x) => { main = x; noter('choisi')(x); },
  ameliorer: (x) => { const r = ameliorer(etat, x.meubleId, x.vers); if (r.ok) etat = r.etat; noter('ameliorer')(x); },
  remplacer: (x) => { changer(x.meubleId, { type: x.type, modele: x.modele ?? 0 }); noter('remplacer')(x); },
  modele: (x) => { changer(x.meubleId, { modele: x.modele }); noter('modele')(x); },
  enlever: (x) => { etat = { ...etat, meubles: etat.meubles.filter((m) => m.id !== x.meubleId) }; noter('enlever')(x); },
  deplacer: noter('deplacer'), tourner: noter('tourner'), couleur: noter('couleur'),
};
const niveau = (): number => Number(adresse.get('niveau') ?? (etat.simulation ? niveauDuMarchand(richesseDe(etat)) : 1));
const source = { etat: () => etat, main: () => main, niveau };
const menu = creerMenuMeubler(peintre, source, evenements);
const contenu = creerTiroirMeubler(peintre, source, menu, (x) => noter('tire')(x));
const tiroir = creerTiroir(() => { menu.fermer(); tiroir.montrer(null); }, () => {});

const haut = h('header', 'haut', h('div', 'espace'), boutonIcone('', 'annuler', 'Annuler', () => {}), boutonIcone('', 'refaire', 'Refaire', () => {}));
const outils = h('nav', 'outils', h('div', 'rangee', ...(['fleche', 'batir', 'meubler', 'jardin', 'terrain'] as const).map((ic, i) => {
  const b = boutonIcone('', ic, ['Retour', 'Bâtir', 'Meubler', 'Jardin', 'Terrain'][i]!, () => {});
  presser(b, ic === 'meubler');
  return b;
})));
const fond = h('div', 'scene');
fond.style.background = nuit ? '#27382c' : '#76a83f';
racine.append(fond, haut, h('div', 'bas', tiroir.element, outils), menu.element);

/** La place des tiroirs, comme dans `application.ts`. */
function mesurer(): void {
  const paysage = matchMedia('(orientation: landscape)').matches;
  const carte = paysage ? racine.clientWidth : racine.clientHeight - 58 - 64;
  racine.style.setProperty('--tiroir-max', `${Math.floor(carte * 0.395)}px`);
  menu.replacer();
}
addEventListener('resize', mesurer);
mesurer();
if (!pose) tiroir.montrer(contenu);
if (adresse.has('rubrique')) contenu.ouvrirRubrique(adresse.get('rubrique') as IdRubrique);
mesurer();
const toucher = { x: racine.clientWidth / 2, y: racine.clientHeight / 2 };
if (pose) {
  const c = h('div', 'pose-essai');
  c.style.cssText = `position:absolute;left:${toucher.x - 24}px;top:${toucher.y - 24}px;width:48px;height:48px;border:2px solid #fff6e0;border-radius:8px`;
  fond.append(c);
  menu.pose('essai', toucher);
  const p = adresse.get('page');
  if (p) menu.element.querySelector<HTMLElement>(`[data-cle="${p}"]`)!.click();
}
const image = (t: number): void => {
  if (!tiroir.element.hidden) contenu.rafraichir();
  menu.suivre(t);
  requestAnimationFrame(image);
};
requestAnimationFrame((t) => {
  if (adresse.has('sorte')) contenu.corps.querySelector<HTMLElement>(`[data-cle="${adresse.get('sorte')}"]`)!.click();
  image(t);
  setTimeout(() => {
    peintre.toutPeindre();
    document.body.dataset.pret = 'oui';
  }, 80);
});
Object.assign(window, { essai: { menu, contenu, journal, incidents, peintre, finitions: FINITIONS, get etat() { return etat; }, set etat(e) { etat = e; } } });
