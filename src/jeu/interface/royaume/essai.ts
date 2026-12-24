import '../styles/jeu.css';
import { habiller } from '../../../catalogue/moment';
import { creerPeintre } from '../../../catalogue/peintre';
import { climatDe, etatInitial } from '../../../modele';
import { avancer, lireLettre } from '../../../simulation';
import { texteHeure, texteJour } from '../barre';
import { bouton, boutonIcone, h } from '../dom';
import { incidents } from '../incidents';
import { suivreMode } from '../mode';
import { type Exemple, creerExemple } from './exemple';
import { type OngletRoyaume, creerBande, creerPageRoyaume, creerVueLettre, iconeRoyaume } from '.';

/**
 * Essai hors du jeu. `npm run dev`, puis /src/jeu/interface/royaume/essai.html
 *   ?exemple=debut, campement (par défaut), hameau ou atelier   &nuit=1   &page=Réserves   &construire=1 (Annuler et Refaire)   &lettre=1 (ouverte)   &bon=0 à 400 (ce qu'il en reste)   &vivre=1 (une minute par image)
 */
const adresse = new URLSearchParams(location.search);
const racine = document.querySelector<HTMLElement>('#jeu')!;
const nuit = adresse.get('nuit') === '1';
habiller(nuit ? 'nuit' : 'jour');
document.documentElement.style.transitionDuration = '0s';
suivreMode(() => {});
const nom = adresse.get('exemple') ?? 'campement';
let etat = nom === 'atelier' ? etatInitial() : creerExemple(nom as Exemple);
if (adresse.has('bon') && etat.simulation) etat = { ...etat, simulation: { ...etat.simulation, terrainOffert: Number(adresse.get('bon')) } };
const peintre = creerPeintre(nuit, (m) => console.error(m));

let montre: { x: number; y: number } | null = null;
const page = creerPageRoyaume(peintre, { ferme: () => page.fermer(), montrer: (ou) => { montre = ou; }, lire: (id) => void lettre.ouvrir(etat, id) });
let terrain = false;
const lettre = creerVueLettre({ lue: (id) => { etat = lireLettre(etat, id); }, choisirTerrain: () => { terrain = true; page.fermer(); }, ferme: () => lettre.fermer() });
const bande = creerBande(peintre, { ouvrir: () => page.ouvrir(etat, 'Réserves') });

// Une barre du haut et du bas comme celles du jeu, pour juger de la place.
const heure = h('button', 'heure', h('span', 'cadran', h('span', 'aiguille')), h('span', 'moment', h('span', '', texteHeure(etat.horloge.heure)), etat.carte ? h('span', 'date', texteJour(climatDe(etat))) : null));
const haut = h('header', `haut avec-bande${adresse.has('construire') ? '' : ' sans-annuler'}`, heure, boutonIcone('vitesse', 'lecture', '×1', () => {}), bande.element,
  h('div', 'espace', adresse.has('construire') ? h('div', 'consigne', h('span', '', 'Touche le premier coin du mur.')) : null), boutonIcone('', 'annuler', 'Annuler', () => {}), boutonIcone('', 'refaire', 'Refaire', () => {}));
const royaume = bouton('bi', () => page.ouvrir(etat), iconeRoyaume('royaume'), h('span', '', 'Royaume'));
const bas = h('div', 'bas', h('nav', 'outils', h('div', 'rangee', boutonIcone('', 'regarder', 'Regarder', () => {}), boutonIcone('', 'construire', 'Construire', () => {}), royaume, boutonIcone('', 'mini', 'Carte', () => {}), boutonIcone('', 'menu', 'Menu', () => {}))));
const fond = h('div', 'scene');
fond.style.background = nuit ? '#27382c' : '#76a83f';
racine.append(fond, haut, bas, page.element, lettre.element);
if (adresse.has('page')) page.ouvrir(etat, (adresse.get('page') || undefined) as OngletRoyaume | undefined);

if (adresse.has('lettre')) lettre.ouvrir(etat);

const vivre = adresse.has('vivre');
const image = (t: number): void => {
  if (vivre && etat.simulation) etat = avancer(etat, 1 / 60);
  bande.suivre(etat, t);
  page.suivre(etat, t);
  requestAnimationFrame(image);
};
requestAnimationFrame((t) => {
  image(t);
  setTimeout(() => {
    peintre.toutPeindre();
    document.body.dataset.pret = 'oui';
  }, 60);
});
Object.assign(window, { essai: { page, bande, lettre, incidents, get terrain() { return terrain; }, get montre() { return montre; }, get etat() { return etat; } } });
