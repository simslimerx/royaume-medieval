import { creerVignettes } from './fiche';
import { entreesDe, listerCatalogue } from './index';

/** Page « Catalogue du royaume ». Options d'adresse, pour les captures : ?nuit et ?tout (tout dessiner d'emblée). */
const adresse = new URLSearchParams(location.search);
const $ = (id: string): HTMLElement => document.getElementById(id)!;
const catalogue = listerCatalogue();

function signaler(message: string): void {
  console.error(message);
  const p = document.createElement('p');
  p.textContent = message;
  $('a-completer').hidden = false;
  $('a-completer').append(p);
}
catalogue.signalements.forEach(signaler);

let nuit = adresse.has('nuit');
const vignettes = creerVignettes(nuit, signaler);
const pluriel = (n: number, mot: string): string => `${n} ${mot}${n > 1 ? 's' : ''}`;
$('compte').textContent = `${pluriel(catalogue.nbElements, 'élément')} à construire, ${pluriel(catalogue.nbModeles, 'modèle')} dessinés`;

for (const section of catalogue.sections) {
  const nb = entreesDe(section).length;
  if (!nb) continue;
  const lien = document.createElement('a');
  lien.href = `#${section.id}`;
  const compte = document.createElement('span');
  compte.textContent = String(nb);
  lien.append(section.titre, compte);
  $('sommaire').append(lien);

  const bloc = document.createElement('section');
  bloc.id = section.id;
  const titre = document.createElement('h2');
  titre.textContent = section.titre;
  bloc.append(titre);
  for (const groupe of section.groupes) {
    const partie = document.createElement('div');
    partie.className = 'groupe';
    if (groupe.titre) {
      const h = document.createElement('h3');
      h.textContent = groupe.titre;
      partie.append(h);
    }
    const fiches = document.createElement('div');
    fiches.className = 'fiches';
    fiches.append(...groupe.entrees.map((e) => vignettes.creerFiche(e)));
    partie.append(fiches);
    bloc.append(partie);
  }
  $('sections').append(bloc);
}

const boutons = [...document.querySelectorAll<HTMLButtonElement>('#moment button')];
const afficherMoment = (): void => {
  for (const b of boutons) b.setAttribute('aria-pressed', String((b.value === 'nuit') === nuit));
};
for (const b of boutons) {
  b.addEventListener('click', () => {
    nuit = b.value === 'nuit';
    afficherMoment();
    vignettes.changerNuit(nuit);
  });
}
afficherMoment();

if (adresse.has('tout')) {
  document.body.classList.add('capture');
  vignettes.toutDessiner();
  document.body.dataset.pret = 'oui';
} else if (location.hash) {
  // Les sections viennent d'être créées : le navigateur n'a pas pu y aller seul.
  document.getElementById(location.hash.slice(1))?.scrollIntoView();
}
