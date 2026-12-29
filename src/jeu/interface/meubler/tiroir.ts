import type { Peintre } from '../../../catalogue/peintre';
import { bouton, h, presser } from '../dom';
import { type Carte, type Extraire, carte, etagere } from '../tiroirs/etagere';
import { auxNiveaux } from '../tiroirs/offre';
import { type Version, type VueSorte, compter, sortesOffertes } from './donnees';
import { type Emploi, type MenuMeubler, lirePour } from './menu';
import { type Choix, RELIRE, type SourceMeubler, iconeRubrique, image } from './outils';
import { type IdRubrique, RUBRIQUES, type Rubrique, type Sorte, rubriqueDe, sorteDehors, sorteDuMeuble } from './rubriques';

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
  /** À la place des onglets, quand il n'y a qu'une rubrique : « Mur plein, Muret, Poteaux ». */
  barre?: HTMLElement;
  /** Bâtir : une version change ce qui est choisi, au lieu de venir en main. */
  emploi?: Emploi;
  /** Une carte qui n'a de sens qu'ici et maintenant : le portillon, dans un muret. */
  montrable?(s: Sorte): boolean;
}
const MEUBLES_RANGES: Rayonnage = { titre: 'Meubles', rubriques: RUBRIQUES };
/** `tirer` : une carte sort du tiroir au doigt ; c'est son meilleur modèle que l'on pose. */
export function creerTiroirMeubler(peintre: Peintre, source: SourceMeubler, menu: MenuMeubler, tirer?: (x: Choix, ...e: Parameters<Extraire>) => void, rayonnage: Rayonnage = MEUBLES_RANGES): TiroirMeubler {
  const { rubriques, emploi } = rayonnage;
  /** Ce que l'on a en main, si cela vient de ce tiroir-ci. */
  const enMain = (): Sorte | undefined => { if (emploi) return rubriques.flatMap((r) => r.sortes).find((s) => s.types.includes(emploi.courant() ?? '')); const m = source.main?.(); return m ? (m.dehors ? sorteDehors(m.type) : sorteDuMeuble(m.type)) : undefined; };
  const pretes = new Map<IdRubrique, { element: HTMLElement; cartes: Montree[]; cle: string }>();
  const place = h('div', 'rayon');
  const onglets = rubriques.map((r) => {
    const b = bouton('', () => ouvrirRubrique(r.id), iconeRubrique(r.id), h('span', '', r.nom));
    b.dataset.cle = r.id;
    return b;
  });
  // Une seule rubrique n'a pas d'onglets : la barre de l'outil, s'il en a une.
  const corps = rubriques.length > 1 ? h('div', 'meubler', h('div', 'six', ...onglets), place) : rayonnage.barre ? h('div', 'meubler avec-onglets', rayonnage.barre, place) : h('div', 'meubler', place);
  corps.classList.toggle('batir', !!emploi);
  let ouverte: IdRubrique = rubriques[0]!.id;
  let lu = -Infinity;
  let vu = '';

  const sortes = (id: IdRubrique): Sorte[] => sortesOffertes(source.etat(), rubriques.find((r) => r.id === id)!).filter((s) => rayonnage.montrable?.(s) ?? true);
  const cleDe = (l: readonly Sorte[]): string => l.map((s) => s.id).join();
  /** La version que montre la carte : celle que l'on a déjà, dans Bâtir ; sinon la meilleure. */
  const montree = ({ sorte: s, vue }: Pick<Montree, 'sorte' | 'vue'>): Version => (s.batir && vue.versions.find((v) => v.type === emploi?.courant())) || vue.meilleur;

  /** Dans Bâtir, une carte qui n'a qu'une version se choisit d'un seul toucher ; la retoucher ouvre son petit menu, pour ses détails. */
  function toucher(m: Montree): void {
    const v = montree(m);
    const seule = m.vue.versions.length < 2;
    const prend = !!emploi && !v.acquis && emploi.courant() !== v.type && (seule || !!emploi.direct);
    if (prend) {
      menu.fermer();
      emploi.prendre(v.entree);
    }
    if (!prend || !seule) menu.versions(m.sorte.id, m.carte.element, emploi);
  }
  function faire(s: Sorte): Montree {
    const vue = lirePour(source.etat(), s, emploi);
    const m: Montree = { sorte: s, vue, carte: carte({
      cle: s.id, nom: s.nom, cout: '', dessin: h('div', 'cadre-vignette'),
      choisir: () => toucher(m),
      ...(tirer && { tirer: (e, d) => {
        menu.fermer();
        if (m.vue.meilleur.acquis) return;
        tirer({ type: m.vue.meilleur.type, ...(s.dehors && { dehors: true as const }) }, e, d);
      } }),
    }) };
    m.carte.element.dataset.cle = s.id;
    dessiner(m);
    return m;
  }
  /** L'image, le nom et l'état du meilleur modèle. */
  function dessiner(m: Montree): void {
    const { carte: { element, etat }, vue: { versions }, sorte: s } = m;
    const meilleur = montree(m);
    if (emploi && versions.length < 2) element.removeAttribute('aria-haspopup');
    else element.setAttribute('aria-haspopup', 'dialog');
    const compte = element.querySelector('.combien');
    if (versions.length > 1 && !compte) element.append(h('span', 'combien', String(versions.length)));
    else if (versions.length < 2) compte?.remove();
    else if (compte!.textContent !== String(versions.length)) compte!.textContent = String(versions.length);
    const cadre = element.querySelector<HTMLElement>('.cadre-vignette')!;
    // Le nombre de versions compte aussi : seule, une version n'a pas à dire son nom.
    if (cadre.dataset.type !== meilleur.type || (versions.length > 1) !== !!compte) {
      peintre.oublier(cadre);
      cadre.replaceChildren(image(peintre, meilleur.entree));
      cadre.dataset.type = meilleur.type;
      // Le nom de la version, sauf quand il ne dirait rien de plus que la carte.
      element.querySelector('.prix-carte')!.textContent = versions.length > 1 && meilleur.entree.nom !== s.nom ? meilleur.entree.nom : '';
    }
    // Seul sous une image, « Peaux » ne dirait pas que c'est ce qui manque.
    const { mot, texte } = meilleur.dispo;
    const dit = texte.startsWith('Il manque') ? `Manque ${mot.charAt(0).toLowerCase()}${mot.slice(1)}` : mot;
    // Une carte étroite coupe après les deux-points, jamais au milieu d'un nombre.
    etat!.textContent = emploi || auxNiveaux(source.etat()) ? dit.replace('\u00a0:\u00a0', '\u00a0: ').replace(/(\d) (m²?)$/, '$1\u00a0$2') : dit;
    etat!.className = `dispo ${meilleur.dispo.ton}`;
    element.setAttribute('aria-label', `${s.nom}, ${compter(s, versions.length)}. ${meilleur.entree.nom} : ${meilleur.dispo.texte}`);
  }
  function marquer(): void {
    const id = enMain()?.id;
    for (const m of pretes.get(ouverte)!.cartes) presser(m.carte.element, m.sorte.id === id);
  }
  /** Les cartes de cette rubrique ; refaites si le niveau, ou ce qui est choisi, en montre d'autres. */
  function preparer(id: IdRubrique): void {
    const l = sortes(id);
    const cle = cleDe(l);
    const avant = pretes.get(id);
    if (avant?.cle === cle) return;
    for (const m of avant?.cartes ?? []) if (!l.includes(m.sorte)) peintre.oublier(m.carte.element);
    const cartes = l.map((s) => avant?.cartes.find((m) => m.sorte === s) ?? faire(s));
    pretes.set(id, { cle, cartes, element: etagere([...(rayonnage.aPart ?? []).filter((x) => x.rubrique === id).map((x) => x.carte), ...cartes.map((m) => m.carte)]) });
  }
  function relire(): void {
    lu = performance.now();
    corps.classList.toggle('court', auxNiveaux(source.etat()));
    const { cle } = pretes.get(ouverte)!;
    preparer(ouverte);
    if (pretes.get(ouverte)!.cle !== cle) place.replaceChildren(pretes.get(ouverte)!.element);
    for (const m of pretes.get(ouverte)!.cartes) {
      m.vue = lirePour(source.etat(), m.sorte, emploi);
      dessiner(m);
    }
  }
  function ouvrirRubrique(id: IdRubrique): void {
    ouverte = id;
    menu.fermer();
    onglets.forEach((b) => presser(b, b.dataset.cle === id));
    if (pretes.has(id)) relire();
    else {
      preparer(id);
      corps.classList.toggle('court', auxNiveaux(source.etat()));
    }
    place.replaceChildren(pretes.get(id)!.element);
    marquer();
  }
  // On rouvre là où est rangé ce que l'on a en main.
  const rangee = rubriqueDe(enMain()?.id ?? '');
  ouvrirRubrique(rangee && rubriques.includes(rangee) ? rangee.id : rubriques[0]!.id);
  return {
    titre: rayonnage.titre, corps, ouvrirRubrique,
    rafraichir() {
      // Dans Bâtir, ce qui vient d'être choisi se voit tout de suite sur sa carte.
      const choisi = emploi ? String(emploi.courant()) : '';
      if (performance.now() - lu > RELIRE || choisi !== vu || (rayonnage.montrable && cleDe(sortes(ouverte)) !== pretes.get(ouverte)!.cle)) relire();
      vu = choisi;
      marquer();
    },
  };
}
