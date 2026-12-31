import { enBureau } from './bureau';
import type { EtatJeu } from '../contrat';
import { type EntreeCatalogue, type SectionCatalogue, allureMaison, chercher, entreesDe, filtrerCatalogue, texteNiveau, texteTaille } from '../../catalogue/index';
import { encadreCout, mentionPrix } from '../../catalogue/encadres';
import type { Peintre } from '../../catalogue/peintre';
import { NIVEAUX } from '../../donnees/niveaux';
import { indiquerSuite } from './defilement';
import { bouton, h, presser } from './dom';
import { icone } from './icones';
import { prixDe } from './prix';
import { catalogue as entier } from './tiroirs/contenus';
import { auxNiveaux, offre, tamiser } from './tiroirs/offre';
import { niveauDe, vignette } from './tiroirs/etagere';
import { entrerDans } from './tenirClavier';

/** Le catalogue dans le jeu : mêmes sections et mêmes fiches que la page du catalogue, avec un bouton « Poser ». */
export interface VueCatalogue {
  element: HTMLElement;
  ouvrir(): void;
  fermer(): void;
  /** Revient d'une page ; faux si on était déjà à la première. */
  reculer(): boolean;
}

export function creerCatalogue(peintre: Peintre, o: { poser(e: EntreeCatalogue, modele: number): void; ferme(): void; etat(): EtatJeu }): VueCatalogue {
  const contenu = h('div', 'contenu');
  indiquerSuite(contenu);
  contenu.tabIndex = -1;
  const { etat } = o;
  /** Le niveau d'une fiche ; tu quand les trente niveaux comptent : ils ne se lisent que dans Royaume. */
  const direNiveau = (e: EntreeCatalogue): string => ((x) => (auxNiveaux(x) ? '' : niveauDe(e)))(etat());
  /** Ce que le joueur peut voir aujourd'hui : tout, tant que les niveaux sont éteints. */
  let catalogue = entier;
  const titre = h('h1', '', 'Catalogue');
  const champ = h('input');
  Object.assign(champ, { type: 'search', placeholder: 'Chercher', autocomplete: 'off', spellcheck: false, enterKeyHint: 'search' });
  champ.setAttribute('aria-label', 'Chercher dans le catalogue');
  const retour = bouton('retour', () => reculer() || o.ferme(), icone('retour'), h('span', '', 'Retour'));
  const onglets = entier.sections.map((s, i) => bouton('', () => aller({ section: catalogue.sections[i]! }), s.titre));
  const ongletNiveaux = bouton('', () => aller({ section: page.section, niveau: 1 }), 'Niveaux');
  const barre = h('nav', 'onglets', ...onglets, ongletNiveaux);
  indiquerSuite(barre);
  barre.setAttribute('aria-label', 'Catégories');
  const element = h('div', 'plein catalogue', h('header', '', retour, titre, h('label', 'recherche', icone('loupe'), champ)), barre, contenu);
  element.hidden = true;

  type Page = { section: SectionCatalogue; fiche?: EntreeCatalogue; niveau?: number; haut?: number };
  const pile: Page[] = [];
  let page: Page = { section: catalogue.sections[0]! };
  const sections = new Map<SectionCatalogue, HTMLElement>();
  let passagere: HTMLElement | null = null;

  const sectionDe = (e: EntreeCatalogue): SectionCatalogue => catalogue.sections.find((s) => entreesDe(s).includes(e))!;
  const tuile = (e: EntreeCatalogue, modele = 0): HTMLElement =>
    bouton('tuile', () => aller({ section: sectionDe(e), fiche: e }, modele), vignette(peintre, e, modele), h('b', '', e.nom), h('span', 'sous', direNiveau(e)));
  const grille = (l: readonly EntreeCatalogue[]): HTMLElement => h('div', 'grille', ...l.map((e) => tuile(e)));

  const vueSection = (s: SectionCatalogue): HTMLElement =>
    h('div', '', h('p', 'phrase', s.phrase), ...s.groupes.flatMap((g) => [g.titre ? h('h2', '', g.titre) : null, grille([...g.entrees, ...(g.rappels ?? [])])]).filter((x): x is HTMLElement => !!x));

  function vueFiche(e: EntreeCatalogue, depart: number): HTMLElement {
    let modele = depart;
    const cadre = h('div', 'grand');
    const legende = h('p', 'legende');
    const modeles = e.modeles.length > 1 ? e.modeles.map((nom, i) => bouton('tuile', () => choisir(i), vignette(peintre, e, i), h('span', '', nom))) : [];
    const choisir = (i: number): void => {
      modele = i;
      peintre.oublier(cadre);
      cadre.replaceChildren(vignette(peintre, e, i));
      legende.textContent = e.modeles.length > 1 ? e.modeles[i]! : '';
      modeles.forEach((b, j) => presser(b, i === j));
    };
    choisir(depart);
    const groupe = catalogue.sections.flatMap((s) => s.groupes).find((g) => g.entrees.includes(e));
    const parents = groupe?.entrees.filter((x) => x !== e) ?? [];
    const poser = bouton('principal poser', () => o.poser(e, modele), 'Poser');
    const partie = etat();
    poser.disabled = !!partie && !offre(partie, e).permis;
    return h('article', 'fiche',
      h('div', 'image', cadre, legende),
      h('div', 'texte', h('h1', '', e.nom),
        h('p', 'faits', [e.niveau === undefined || !direNiveau(e) ? '' : texteNiveau(e.niveau), e.taille ? texteTaille(e.taille) : '', e.eclaireLaNuit ? 'éclaire la nuit' : ''].filter(Boolean).join(' · ')), poser,
        ...couts(e),
        ...(modeles.length ? [h('h2', '', 'Ses modèles'), h('div', 'grille', ...modeles)] : []),
        ...(parents.length ? [h('h2', '', 'Même famille'), grille(parents)] : [])));
  }

  /** « Ce que ça coûte », comme dans le catalogue ; les ressources n'ont pas encore de fiche dans le jeu, leurs liens deviennent du texte. */
  function couts(e: EntreeCatalogue): HTMLElement[] {
    const encadres = prixDe(e).map((a) => encadreCout(a));
    for (const x of encadres) for (const a of x.querySelectorAll('a')) a.replaceWith(h('span', '', ...a.childNodes));
    return encadres.length ? [h('h2', '', 'Ce que ça coûte'), ...encadres, mentionPrix()] : [];
  }

  /** Ce que débloque un niveau de richesse. */
  function vueNiveau(numero: number): HTMLElement {
    const puces = h('div', 'puces', ...NIVEAUX.map((n) => {
      const b = bouton('', () => aller({ section: page.section, niveau: n.numero }), `${n.numero} · ${n.nom}`);
      presser(b, n.numero === numero);
      return b;
    }));
    indiquerSuite(puces);
    requestAnimationFrame(() => {
      const b = puces.children[numero - 1] as HTMLElement | undefined;
      if (b) puces.scrollLeft = b.offsetLeft - (puces.clientWidth - b.offsetWidth) / 2;
    });
    const { sections: utiles, nbElements } = filtrerCatalogue(catalogue, numero);
    const allure = allureMaison(numero);
    return h('div', '', puces,
      h('p', 'phrase', `${allure ? `${allure} ` : ''}${nbElements} fiche${nbElements > 1 ? 's' : ''} à ce niveau. Dans ce prototype, tout est déjà débloqué.`),
      ...utiles.flatMap((x) => [h('h2', '', x.titre), grille(entreesDe(x))]));
  }

  function vueRecherche(): HTMLElement {
    const res = chercher(catalogue, champ.value);
    if (!res.length) return h('div', '', h('p', 'phrase', 'Rien trouvé. Essaie un autre mot, par exemple : lit, chêne, tuiles.'));
    return h('div', '', ...res.flatMap((r) => [h('h2', '', r.section.titre), h('div', 'grille', ...r.trouvailles.map((t) => tuile(t.e, t.modele)))]));
  }

  /** Relit ce qui est offert : le niveau a pu changer depuis la dernière fois. */
  function actualiser(): void {
    const x = etat();
    const niveaux = !!x && auxNiveaux(x);
    ongletNiveaux.hidden = niveaux;
    if (!niveaux && catalogue === entier) return;
    for (const v of sections.values()) peintre.oublier(v);
    sections.clear();
    pile.length = 0;
    catalogue = niveaux ? tamiser(entier, (e) => offre(x, e).visible) : entier;
    // Même ordre et mêmes sections : seules leurs fiches changent.
    page = { section: catalogue.sections[Math.max(0, entier.sections.findIndex((s) => s.id === page.section.id))]! };
    onglets.forEach((b, i) => { b.hidden = !entreesDe(catalogue.sections[i]!).length; });
  }
  function montrer(modele = 0): void {
    const cherche = !page.fiche && !page.niveau && !!champ.value.trim();
    if (passagere) peintre.oublier(passagere);
    passagere = null;
    let vue: HTMLElement;
    if (page.fiche) vue = passagere = vueFiche(page.fiche, modele);
    else if (page.niveau) vue = passagere = vueNiveau(page.niveau);
    else if (cherche) vue = passagere = vueRecherche();
    else {
      vue = sections.get(page.section) ?? vueSection(page.section);
      sections.set(page.section, vue);
    }
    contenu.replaceChildren(vue);
    contenu.scrollTop = page.haut ?? 0;
    element.classList.toggle('en-fiche', !!page.fiche);
    retour.lastElementChild!.textContent = 'Retour';
    presser(ongletNiveaux, !!page.niveau);
    if (page.niveau) barre.scrollTo({ left: barre.scrollWidth });
    onglets.forEach((b, i) => {
      const actif = !cherche && !page.niveau && catalogue.sections[i] === page.section;
      presser(b, actif);
      if (actif) barre.scrollTo({ left: b.offsetLeft - (barre.clientWidth - b.offsetWidth) / 2 });
    });
  }
  function aller(p: Page, modele = 0): void {
    page.haut = contenu.scrollTop;
    // Changer de catégorie n'empile rien : « retour » ramène à la carte.
    if (p.fiche) pile.push(page);
    else {
      pile.length = 0;
      champ.value = '';
    }
    page = p;
    montrer(modele);
  }
  function reculer(): boolean {
    const avant = pile.pop();
    if (!avant) return false;
    page = avant;
    montrer();
    return true;
  }
  champ.addEventListener('input', () => {
    pile.length = 0;
    page = { section: page.section };
    montrer();
  });
  champ.addEventListener('keydown', (t) => {
    if (t.key === 'Enter' || t.key === 'Escape') champ.blur();
  });

  return {
    element,
    ouvrir() {
      element.hidden = false;
      actualiser();
      montrer();
      if (enBureau()) contenu.focus({ preventScroll: true });
      else entrerDans(element, retour);
    },
    fermer() {
      page.haut = contenu.scrollTop;
      element.hidden = true;
    },
    reculer,
  };
}
