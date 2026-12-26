import type { Peintre } from '../../../catalogue/peintre';
import { bouton, h, presser } from '../dom';
import { type Carte, type Extraire, carte, etagere } from '../tiroirs/etagere';
import { type VueSorte, compter, lireSorte } from './donnees';
import type { MenuMeubler } from './menu';
import { type Choix, RELIRE, type SourceMeubler, iconeRubrique, image } from './outils';
import { type IdRubrique, RUBRIQUES, type Rubrique, type Sorte, rubriqueDe, sorteDehors, sorteDuMeuble, sortesDe } from './rubriques';

/** Le tiroir « Meubles » : six rubriques toujours visibles, une carte par sorte de meuble. Même forme que les autres contenus de tiroir. */
export interface TiroirMeubler {
  titre: string;
  corps: HTMLElement;
  /** À appeler aussi souvent que l'on veut : ce que l'on a en réserve n'est relu que de temps en temps. */
  rafraichir(): void;
  ouvrirRubrique(id: IdRubrique): void;
}
interface Montree {
  sorte: Sorte;
  carte: Carte;
  vue: VueSorte;
}

/** Une carte à part, dans une rubrique : « Champ » ouvre « Que semer ? ». */
export interface CarteAPart {
  rubrique: IdRubrique;
  carte: Carte;
}
/** Quel tiroir : ses rubriques, et ce qu'il ajoute. Les meubles par défaut. */
export interface Rayonnage {
  titre: string;
  rubriques: readonly Rubrique[];
  aPart?: readonly CarteAPart[];
}
const MEUBLES_RANGES: Rayonnage = { titre: 'Meubles', rubriques: RUBRIQUES };
/** `tirer` : une carte sort du tiroir au doigt ; c'est son meilleur modèle que l'on pose. */
export function creerTiroirMeubler(peintre: Peintre, source: SourceMeubler, menu: MenuMeubler, tirer?: (x: Choix, ...e: Parameters<Extraire>) => void, rayonnage: Rayonnage = MEUBLES_RANGES): TiroirMeubler {
  const { rubriques } = rayonnage;
  /** Ce que l'on a en main, si cela vient de ce tiroir-ci. */
  const enMain = (): Sorte | undefined => { const m = source.main?.(); return m ? (m.dehors ? sorteDehors(m.type) : sorteDuMeuble(m.type)) : undefined; };
  const pretes = new Map<IdRubrique, { element: HTMLElement; cartes: Montree[] }>();
  const place = h('div', 'rayon');
  const onglets = rubriques.map((r) => {
    const b = bouton('', () => ouvrirRubrique(r.id), iconeRubrique(r.id), h('span', '', r.nom));
    b.dataset.cle = r.id;
    return b;
  });
  let ouverte: IdRubrique = rubriques[0]!.id;
  let lu = -Infinity;

  function faire(s: Sorte): Montree {
    const vue = lireSorte(source.etat(), s);
    const m: Montree = { sorte: s, vue, carte: carte({
      cle: s.id, nom: s.nom, cout: '', dessin: h('div', 'cadre-vignette'),
      choisir: () => menu.versions(s.id, m.carte.element),
      ...(tirer && { tirer: (e, d) => {
        menu.fermer();
        tirer({ type: m.vue.meilleur.type, ...(s.dehors && { dehors: true as const }) }, e, d);
      } }),
    }) };
    m.carte.element.dataset.cle = s.id;
    m.carte.element.setAttribute('aria-haspopup', 'dialog');
    if (vue.versions.length > 1) m.carte.element.append(h('span', 'combien', String(vue.versions.length)));
    dessiner(m);
    return m;
  }
  /** L'image, le nom et l'état du meilleur modèle. */
  function dessiner({ carte: { element, etat }, vue: { meilleur, versions }, sorte: s }: Montree): void {
    const cadre = element.querySelector<HTMLElement>('.cadre-vignette')!;
    if (cadre.dataset.type !== meilleur.type) {
      peintre.oublier(cadre);
      cadre.replaceChildren(image(peintre, meilleur.entree));
      cadre.dataset.type = meilleur.type;
      // Le nom de la version, sauf quand il ne dirait rien de plus que la carte.
      element.querySelector('.prix-carte')!.textContent = versions.length > 1 && meilleur.entree.nom !== s.nom ? meilleur.entree.nom : '';
    }
    // Seul sous une image, « Peaux » ne dirait pas que c'est ce qui manque.
    const { mot, texte } = meilleur.dispo;
    etat!.textContent = texte.startsWith('Il manque') ? `Manque ${mot.charAt(0).toLowerCase()}${mot.slice(1)}` : mot;
    etat!.className = `dispo ${meilleur.dispo.ton}`;
    element.setAttribute('aria-label', `${s.nom}, ${compter(s, versions.length)}. ${meilleur.entree.nom} : ${meilleur.dispo.texte}`);
  }
  function marquer(): void {
    const id = enMain()?.id;
    for (const m of pretes.get(ouverte)!.cartes) presser(m.carte.element, m.sorte.id === id);
  }
  function relire(): void {
    lu = performance.now();
    for (const m of pretes.get(ouverte)!.cartes) {
      m.vue = lireSorte(source.etat(), m.sorte);
      dessiner(m);
    }
  }
  function ouvrirRubrique(id: IdRubrique): void {
    ouverte = id;
    menu.fermer();
    onglets.forEach((b) => presser(b, b.dataset.cle === id));
    let p = pretes.get(id);
    if (p) relire();
    else {
      const cartes = sortesDe(rubriques.find((r) => r.id === id)!).map(faire);
      pretes.set(id, (p = { element: etagere([...(rayonnage.aPart ?? []).filter((x) => x.rubrique === id).map((x) => x.carte), ...cartes.map((m) => m.carte)]), cartes }));
    }
    place.replaceChildren(p.element);
    marquer();
  }
  // On rouvre là où est rangé ce que l'on a en main.
  const rangee = rubriqueDe(enMain()?.id ?? '');
  ouvrirRubrique(rangee && rubriques.includes(rangee) ? rangee.id : rubriques[0]!.id);
  return {
    titre: rayonnage.titre, corps: h('div', 'meubler', h('div', 'six', ...onglets), place), ouvrirRubrique,
    rafraichir() {
      marquer();
      if (performance.now() - lu > RELIRE) relire();
    },
  };
}
