import { creerVignettes } from './fiche';
import { entreesDe, filtrerCatalogue, listerCatalogue, niveauxPresents } from './index';
import { habiller, momentAffiche, retenirMoment } from './moment';

/** Page « Catalogue du royaume ». Options d'adresse, pour les captures : ?nuit ou ?jour (moment de départ) et ?tout (tout dessiner d'emblée). */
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

let nuit = momentAffiche() === 'nuit';
const vignettes = creerVignettes(nuit, signaler);
const pluriel = (n: number, mot: string): string => `${n} ${mot}${n > 1 ? 's' : ''}`;

/** Ce que le filtre montre ou cache : fiches, groupes et sections, chacun avec les fiches qu'il contient. */
const blocs: { element: HTMLElement; cles: string[] }[] = [];

for (const section of catalogue.sections) {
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
    for (const e of groupe.entrees) {
      const fiche = vignettes.creerFiche(e);
      blocs.push({ element: fiche, cles: [e.cle] });
      fiches.append(fiche);
    }
    blocs.push({ element: partie, cles: groupe.entrees.map((e) => e.cle) });
    partie.append(fiches);
    bloc.append(partie);
  }
  blocs.push({ element: bloc, cles: entreesDe(section).map((e) => e.cle) });
  $('sections').append(bloc);
}

/** N'affiche que les éléments d'un niveau (tous si absent) ; le sommaire et les nombres suivent. */
function filtrer(niveau?: number): void {
  const visible = filtrerCatalogue(catalogue, niveau);
  const cles = new Set(visible.sections.flatMap(entreesDe).map((e) => e.cle));
  for (const b of blocs) b.element.hidden = !b.cles.some((c) => cles.has(c));
  $('compte').textContent = `${pluriel(visible.nbElements, 'élément')} à construire, ${pluriel(visible.nbModeles, 'modèle')} ${visible.nbModeles > 1 ? 'dessinés' : 'dessiné'}`;
  $('sommaire').replaceChildren(...visible.sections.map((section) => {
    const lien = document.createElement('a');
    lien.href = `#${section.id}`;
    // Défilement fait ici : une page hébergée dans un cadre ne suit pas toujours les liens internes.
    lien.addEventListener('click', (clic) => {
      clic.preventDefault();
      $(section.id).scrollIntoView();
    });
    const compte = document.createElement('span');
    compte.textContent = String(entreesDe(section).length);
    lien.append(section.titre, compte);
    return lien;
  }));
}

const boutonsNiveau = [undefined, ...niveauxPresents(catalogue)].map((n) => {
  const b = document.createElement('button');
  b.type = 'button';
  b.textContent = n ? `${n.numero} · ${n.nom}` : 'Tous';
  b.setAttribute('aria-pressed', String(!n));
  b.addEventListener('click', () => {
    for (const autre of boutonsNiveau) autre.setAttribute('aria-pressed', String(autre === b));
    filtrer(n?.numero);
  });
  return b;
});
$('niveaux').append(...boutonsNiveau);
filtrer();

const boutons = [...document.querySelectorAll<HTMLButtonElement>('#moment button')];
const afficherMoment = (): void => {
  for (const b of boutons) b.setAttribute('aria-pressed', String((b.value === 'nuit') === nuit));
};
for (const b of boutons) {
  b.addEventListener('click', () => {
    const moment = b.value === 'nuit' ? 'nuit' : 'jour';
    nuit = moment === 'nuit';
    habiller(moment);
    retenirMoment(moment);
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
