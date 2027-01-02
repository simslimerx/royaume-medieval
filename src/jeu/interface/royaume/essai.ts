import '../styles/jeu.css';
import { habiller } from '../../../catalogue/moment';
import { creerPeintre } from '../../../catalogue/peintre';
import { climatDe, etatInitial } from '../../../modele';
import { METIERS_BRANCHES, NIVEAUX_BRANCHES } from '../ajouts';
import { activerMetiers, activerNiveaux, activerOutils, avancer, avoirDe, echanger, lireCommerce, lettres, lireLettre, nourritureApres } from '../lectures';
import { texteDate, texteHeure } from '../barre';
import { bouton, boutonIcone, h } from '../dom';
import { incidents } from '../incidents';
import { suivreMode } from '../mode';
import { type Exemple, avecMarchand, avecMineraux, creerExemple } from './exemple';
import { type EcranRoyaume, creerBande, creerPageRoyaume, creerVueLettre } from '.';

/**
 * Essai hors du jeu. `npm run dev`, puis /src/jeu/interface/royaume/essai.html
 *   ?exemple=debut, campement (par défaut), hameau, village ou atelier   &marchand=la (à son étal)   &nuit=1   &page=Réserves   &construire=1 (Annuler et Refaire)   &lettre=1 (ouverte)   &recit=1 (l'arrivée)   &outils=1 (comptés un à un)   &bon=0 à 400 (ce qu'il en reste)   &vivre=1 (une minute par image)
 *   #allume=niveaux,metiers : les cinq rubriques et la liste des métiers   &avoir=9200 (juste assez de pièces pour valoir tant, une heure plus tard)   &messager=1 (la lettre du rang suivant est là)   &mineraux=1 (les quatre rangements, garnis)   &avant=9200 (l'avoir d'abord, pour essayer une baisse)
 */
const adresse = new URLSearchParams(location.search);
const racine = document.querySelector<HTMLElement>('#jeu')!;
const nuit = adresse.get('nuit') === '1';
habiller(nuit ? 'nuit' : 'jour');
document.documentElement.style.transitionDuration = '0s';
suivreMode(() => {});
const nom = adresse.get('exemple') ?? 'campement';
let etat = nom === 'atelier' ? etatInitial() : creerExemple(nom as Exemple);
// Le messager ne vient qu'une fois le joueur installé : ces vues-là l'attendent.
if (nom === 'campement' || adresse.has('lettre')) for (let i = 0; i < 24 && !lettres(etat).length; i++) etat = avancer(etat, 12);
if (adresse.has('bon') && etat.simulation) etat = { ...etat, simulation: { ...etat.simulation, terrainOffert: Number(adresse.get('bon')) } };
if (adresse.get('marchand') === 'la') etat = avecMarchand(etat);
for (const [branche, activer] of [[METIERS_BRANCHES, activerMetiers], [NIVEAUX_BRANCHES, activerNiveaux]] as const) if (branche) {
  const r = activer(etat);
  if (r.ok) etat = r.etat;
}
for (const cle of ['avant', 'avoir']) if (adresse.has(cle)) {
  const s = etat.simulation!;
  etat = avancer({ ...etat, simulation: { ...s, pieces: s.pieces + Number(adresse.get(cle)) + 1 - avoirDe(etat).total } }, 1);
}
if (adresse.has('messager')) {
  const s = etat.simulation!;
  etat = { ...etat, simulation: { ...s, lettres: [...s.lettres, { id: 'lettre-rang', genre: 'rang', surface: 0, rang: s.richesse!.rang + 1, recue: s.pas }] } };
}
if (adresse.has('mineraux')) etat = avecMineraux(etat);
const peintre = creerPeintre(nuit, (m) => console.error(m));
if (adresse.has('outils')) { const r = activerOutils(etat); if (r.ok) etat = r.etat; }

let montre: { x: number; y: number } | null = null;
const page = creerPageRoyaume(peintre, { ferme: () => page.fermer(), montrer: (ou) => { montre = ou; }, lire: (id) => void lettre.ouvrir(etat, id),
  agir: (commande) => { const r = commande(etat); if (r.ok) etat = r.etat; return r; }, commerce: { lire: lireCommerce, echanger, nourriture: nourritureApres } });
let terrain = false;
const lettre = creerVueLettre({ lue: (id) => { etat = lireLettre(etat, id); }, choisirTerrain: () => { terrain = true; page.fermer(); }, ferme: () => lettre.fermer(),
  repondre: (commande, dit) => { const r = commande(etat); if (r.ok) etat = r.etat; console.info(r.ok ? dit : r.raison); return r; } });
const bande = creerBande(peintre, { ouvrir: () => page.ouvrir(etat, 'Réserves') });

// Une barre du haut et du bas comme celles du jeu, pour juger de la place.
const heure = h('button', 'heure', h('span', 'cadran', h('span', 'aiguille')), h('span', 'moment', h('span', '', texteHeure(etat.horloge.heure)), etat.carte ? h('span', 'date', texteDate(climatDe(etat))) : null));
const haut = h('header', `haut avec-bande${adresse.has('construire') ? '' : ' sans-annuler'}`, heure, boutonIcone('vitesse', 'lecture', '×1', () => {}), bande.element,
  h('div', 'espace', adresse.has('construire') ? h('div', 'consigne', h('span', '', 'Touche le premier coin du mur.')) : null), boutonIcone('', 'annuler', 'Annuler', () => {}), boutonIcone('', 'refaire', 'Refaire', () => {}));
const royaume = boutonIcone('', 'royaume', 'Royaume', () => page.ouvrir(etat));
const bas = h('div', 'bas', h('nav', 'outils', h('div', 'rangee', boutonIcone('', 'regarder', 'Regarder', () => {}), boutonIcone('', 'construire', 'Construire', () => {}), royaume, boutonIcone('', 'mini', 'Carte', () => {}), boutonIcone('', 'menu', 'Menu', () => {}))));
const fond = h('div', 'scene');
fond.style.background = nuit ? '#27382c' : '#76a83f';
racine.append(fond, haut, bas, page.element, lettre.element);
if (adresse.has('page')) page.ouvrir(etat, (adresse.get('page') || undefined) as EcranRoyaume | undefined);

if (adresse.has('lettre')) lettre.ouvrir(etat);
if (adresse.has('recit')) lettre.raconter('Décharger ma caravane');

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
