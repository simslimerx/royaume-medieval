import type { Peintre } from '../../../catalogue/peintre';
import type { PlanTout } from '../../../modele';
import type { EtatJeu } from '../../contrat';
import { type Trouvable, aChercher, chercher } from '../chercher';
import { indiquerSuite } from '../defilement';
import { bouton, boutonIcone, h, presser } from '../dom';
import { glisserDeCote, mouvementReduit, arriver, tournerLesPages } from '../glissement';
import { icone } from '../icones';
import { peindreOuNeutre } from '../incidents';
import { derniereCulture } from '../lectures';
import { insecables } from '../mode';
import { corpsInfos } from '../meubler/panneau';
import { lireMeuble } from '../meubler/lecture';
import { RELIRE, image as imageMeuble } from '../meubler/outils';
import { enMain } from '../outils/main';
import { imageCulture, imageRessource } from '../royaume/images';
import { iconeRoyaume } from '../royaume/icones';
import { creerStandard, direQuantite } from '../royaume/standard';
import { RESSOURCES } from '../../../donnees/ressources';
import type { Session } from '../session';
import { type Contenu } from '../tiroirs/contenus';
import { type Extraire, carte, vignette } from '../tiroirs/etagere';
import { dessinerPlan } from '../tiroirs/plans';
import { imageHaute } from './hauts';
import { lireAFaire } from './aFaire';
import { dessinTerrain } from './dessins';
import { compterGardes, enMainDepuisLaReserve } from './enReserve';
import { type Detail, type Modele, compterModeles, detailDe, modelesDe, motDe, signeDe, vignettesDe, viseDe } from './modeles';
import { type Case, type IdSection, type Section, nomSection } from './sections';
import { cleTenue, rendreLeClavier } from '../tenirClavier';
import './construire.css';

/**
 * Le tiroir de Construire : « À faire » et la loupe, une rangée de sections, de grandes cases. Une case ouvre la liste de ses modèles à la
 * même place, avec le prix de celui que l'on regarde et le bouton rouge ; « i » dit ce que la chose change.
 */

const ICONES: Readonly<Record<IdSection, () => SVGElement>> = {
  recents: () => icone('heure'), maison: () => icone('maison'), zones: () => icone('zone'), dormir: () => icone('meubler'), manger: () => iconeRoyaume('repas'), ranger: () => icone('reserve'), cuisiner: () => iconeRoyaume('chaleur'),
  etablis: () => icone('etabli'), decorer: () => icone('vase'), ateliers: () => icone('atelier'), champs: () => icone('ble'), betes: () => icone('sabot'), arbres: () => icone('jardin'), vegetation: () => icone('fleur'), clotures: () => icone('enclos'),
  village: () => icone('lieux'), terrain: () => icone('terrain'),
};
/** Relire ce qui presse demande de regarder tout le royaume : pas à chaque image (ms). */
const RELIRE_PRESSE = 4000;
/** Au-delà, on précise son mot plutôt que de défiler. */
const TROUVES_MAX = 40;

export interface TiroirConstruire extends Contenu {
  /** Le Retour du téléphone referme la loupe d'abord. */
  fermerRecherche(): void;
}
export function creerTiroirConstruire(s: Session, peintre: Peintre, o: { tirer: Extraire; supprimerPlan(p: PlanTout): void }): TiroirConstruire {
  const { construire: k } = s;
  let lu = -Infinity;
  let presseLue = -Infinity;
  let trouvables: Trouvable[] | null = null;
  const std = creerStandard({ peindre: () => { vuHaut = ''; dessinerHaut(); s.version++; }, voir: () => () => {} });

  // ───────────── En haut : « À faire », la loupe, les sections ─────────────
  const champ = h('input', 'champ-k');
  Object.assign(champ, { type: 'text', inputMode: 'search', enterKeyHint: 'search', autocomplete: 'off', spellcheck: false, placeholder: 'Chercher', hidden: true });
  champ.setAttribute('autocapitalize', 'off');
  champ.setAttribute('aria-label', 'Chercher dans Construire');
  const presse = h('div', 'presse-k hors-r std-r');
  const loupe = bouton('loupe-k', () => (s.cherche ? fermerRecherche() : ouvrirRecherche()));
  const haut = h('div', 'haut-k', presse, champ, loupe);
  const rangee = h('div', 'sections-k');
  rangee.setAttribute('role', 'group');
  rangee.setAttribute('aria-label', 'Sections');
  indiquerSuite(rangee);
  const place = h('div', 'place-k');
  const accueil = h('div', 'accueil-k', haut, rangee, place);
  const liste = h('div', 'liste-k');
  const corps = h('div', 'construire', accueil, liste);
  liste.hidden = true;

  let vuHaut = '';
  let lignes: ReturnType<typeof lireAFaire> = [];
  function dessinerHaut(): void {
    const cle = JSON.stringify([lignes.map((l) => [l.cle, l.titre, l.sous]), s.cherche]);
    if (cle !== vuHaut) {
      vuHaut = cle;
      peintre.oublier(presse);
      const cadre = std.aFaire(lignes.map((l) => std.ligne({
        dessin: imageCase(l.case, l.vise), titre: l.titre, ...(l.sous !== undefined && { sous: l.sous }),
        boutons: [std.bouton({ texte: 'Poser', cle: `presse/${l.cle}`, dit: `Poser : ${l.titre}`, faire: () => s.ouvrirCase(l.case, l.vise) })],
      })));
      presse.replaceChildren(...(cadre ? [cadre] : []));
      loupe.replaceChildren(icone(s.cherche ? 'croix' : 'loupe'));
      loupe.setAttribute('aria-label', s.cherche ? 'Fermer la recherche' : 'Chercher');
    }
    champ.hidden = !s.cherche;
    presse.hidden = s.cherche || !lignes.length;
    haut.classList.toggle('sans-presse', !s.cherche && !lignes.length);
  }

  // ───────────── La loupe ─────────────
  function ouvrirRecherche(): void {
    s.cherche = true;
    trouvables = aChercher(s);
    champ.value = '';
    champ.hidden = false;
    presse.hidden = true;
    // Tout de suite, pendant le toucher : le téléphone n'ouvre son clavier qu'à cette condition.
    champ.focus({ preventScroll: true });
    vuCases = '';
    s.version++;
  }
  function fermerRecherche(): void {
    if (!s.cherche) return;
    s.cherche = false;
    trouvables = null;
    champ.value = '';
    champ.blur();
    vuCases = '';
    s.version++;
  }
  champ.addEventListener('input', () => { vuCases = ''; dessinerCases(); });
  champ.addEventListener('compositionend', () => { vuCases = ''; dessinerCases(); });
  champ.addEventListener('keydown', (e) => {
    e.stopPropagation();
    if (e.isComposing) return;
    if (e.key === 'Escape') fermerRecherche();
    // Le clavier se range : on voit tout ce qui a été trouvé.
    if (e.key === 'Enter') champ.blur();
  });

  // ───────────── Les cases ─────────────
  function image(m: Modele, c: Case | null, look = m.dessin ?? 0): HTMLElement {
    if (m.finition && m.entree) return imageMeuble(peintre, m.entree, look, m.finition);
    if (m.haut || m.balustrade) return imageHaute(peintre, m, look);
    if (m.entree && c?.quoi.genre !== 'pont') return vignette(peintre, m.entree, look);
    if (m.plan) {
      const { plan } = m;
      const t = h('canvas', 'vignette');
      t.setAttribute('aria-hidden', 'true');
      peintre.poser(t, (canevas) => peindreOuNeutre(canevas, plan.nom, () => dessinerPlan(canevas, plan)), { nom: plan.nom });
      return t;
    }
    if (m.culture) return h('div', 'vignette champ-vignette', imageCulture(peintre, m.culture));
    if (m.cle === 'travail/pre') return h('div', 'vignette icone-vignette', imageRessource(peintre, 'fourrage'));
    if (c?.quoi.genre === 'pont') return dessinTerrain(peintre, m.entree!.id === 'paves' ? 'pont_pierre' : 'pont_bois');
    if (m.cle === 'sol/sans' || m.cle.startsWith('sol/')) return h('div', 'vignette herbe');
    return dessinTerrain(peintre, (m.cle === 'commun' ? 'commun' : /^(perso|louer|vendre)\//.test(m.cle) ? m.cle.split('/')[0] : m.cle.split('/')[1]) as Parameters<typeof dessinTerrain>[1]);
  }
  /** L'image d'une case : le modèle sur lequel elle s'ouvre. */
  function imageCase(c: Case, vise?: string): HTMLElement {
    if (c.quoi.genre === 'champ' && !vise) return h('div', 'vignette champ-vignette', imageCulture(peintre, derniereCulture(s.partie.etat)));
    const l = modelesDe(s, c.quoi);
    const m = l.find((x) => x.cle === vise) ?? viseDe(s.partie.etat, l);
    return m ? image(m, c) : h('div', 'vignette');
  }
  function faireCase(c: Case, nom = c.nom, vise?: string): HTMLElement {
    const n = compterModeles(s, c.quoi);
    const ouvrir = (): void => {
      champ.blur();
      if (s.cherche) {
        s.cherche = false;
        trouvables = null;
        s.construire.ouvrir(c.section);
      }
      s.construire.ouvrirCase(c, vise);
    };
    // Une case se tire aussi vers la carte : c'est le modèle qu'elle montre que l'on place.
    const l = c.quoi.genre === 'sorte' ? modelesDe(s, c.quoi) : [];
    const m = l.find((x) => x.cle === vise) ?? viseDe(s.partie.etat, l);
    const e = m && !m.acquis && m.entree?.taille?.forme !== 'trace' ? m.entree : undefined;
    const { element } = carte({
      cle: c.id, nom, dessin: h('div', 'cadre-vignette', imageCase(c, vise)), choisir: ouvrir,
      ...(e && { sorti: (x: number) => x < place.getBoundingClientRect().left, tirer: (ev: PointerEvent, d: { x: number; y: number }) => {
        neTournePas();
        champ.blur();
        s.cherche = false;
        s.placer(m!.garde ? enMainDepuisLaReserve(m!.garde) : enMain(e));
        o.tirer(ev, d);
        s.duTiroirAuDoigt = true;
      } }),
    });
    element.classList.add('case-k');
    element.dataset.cle = c.id;
    const gardes = compterGardes(l.flatMap((x) => x.garde ?? []));
    element.setAttribute('aria-label', `${n > 1 ? `${nom}, ${n} modèles` : nom}${gardes ? `, ${gardes} en réserve` : ''}`);
    if (gardes) element.append(h('span', 'gardes-k', `${gardes} en réserve`));
    if (n > 1) element.append(h('span', 'combien', String(n)));
    return element;
  }
  function faireTrouve(x: Trouvable): HTMLElement {
    const { quoi: q } = x;
    if (q.quoi === 'outil') {
      const { element } = carte({ cle: x.cle, nom: x.nom, dessin: h('div', 'cadre-vignette', h('div', 'vignette icone-vignette', icone(q.icone))), choisir: () => { fermerRecherche(); q.faire(s); } });
      element.classList.add('case-k');
      element.dataset.cle = x.cle;
      return element;
    }
    const e = faireCase(q.case, x.nom, q.quoi === 'entree' || q.e ? `${(q.e!).source}/${q.e!.id}` : q.vise);
    if (q.quoi === 'entree') e.querySelector('.combien')?.remove();
    e.dataset.cle = x.cle;
    return e;
  }
  let vuSections = '';
  let vuCases = '';
  let defils = new Map<IdSection, number>();
  function dessinerSections(l: readonly Section[]): void {
    const cle = l.map((x) => x.id).join();
    if (cle !== vuSections) {
      vuSections = cle;
      rangee.replaceChildren(...l.map((x) => {
        const b = bouton('', () => {
          if (s.cherche) fermerRecherche();
          s.ouvrirConstruire(x.id);
        }, ICONES[x.id](), h('span', '', nomSection(x.id)));
        b.dataset.section = x.id;
        return b;
      }));
    }
    for (const b of rangee.children as HTMLCollectionOf<HTMLButtonElement>) {
      const actif = !s.cherche && b.dataset.section === k.section;
      const avant = b.getAttribute('aria-pressed') === 'true';
      presser(b, actif);
      // La section ouverte reste au milieu.
      if (actif && !avant) requestAnimationFrame(() => { rangee.scrollLeft = b.offsetLeft - (rangee.clientWidth - b.offsetWidth) / 2; });
    }
  }
  let montree: IdSection | null = null;
  function dessinerCases(force = false): void {
    const texte = champ.value.trim();
    const etagere = place.firstElementChild as HTMLElement | null;
    if (s.cherche) {
      const cle = `?${texte}`;
      if (cle === vuCases) return;
      vuCases = cle;
      montree = null;
      peintre.oublier(place);
      const trouves = chercher(trouvables ?? [], texte).slice(0, TROUVES_MAX);
      place.replaceChildren(!texte ? h('p', 'rien-k', 'Écris un mot : lit, eau, mur…') : trouves.length ? h('div', 'cases-k', ...trouves.map(faireTrouve)) : h('p', 'rien-k', 'Rien de ce nom'));
      s.version++;
      return;
    }
    const sections = k.sections();
    const section = sections.find((x) => x.id === k.section) ?? sections[1]!;
    const { etat } = s.partie;
    const cle = JSON.stringify([section.id, section.cases.map((c) => { const l = c.quoi.genre === 'sorte' || 'sorte' in c.quoi ? modelesDe(s, c.quoi) : []; return [c.id, l.length || compterModeles(s, c.quoi), viseDe(etat, l)?.cle, compterGardes(l.flatMap((m) => m.garde ?? []))]; })]);
    if (cle === vuCases && !force) return;
    if (montree && etagere) defils.set(montree, etagere.scrollLeft);
    vuCases = cle;
    peintre.oublier(place);
    const grille = h('div', 'cases-k', ...section.cases.map((c) => faireCase(c)));
    place.replaceChildren(section.cases.length ? grille : h('p', 'rien-k', 'Rien encore : ce que tu bâtis se retrouve ici.'));
    grille.scrollLeft = montree === section.id && etagere ? etagere.scrollLeft : (defils.get(section.id) ?? 0);
    montree = section.id;
    // Venue du côté : elle arrive de là.
    if (arrive) arriver(place.firstElementChild, arrive, 170, true);
    arrive = 0;
  }
  let arrive: -1 | 0 | 1 = 0;
  /** La section d'à côté, dans l'ordre de la rangée. */
  const voisine = (sens: 1 | -1): IdSection | undefined => { const l = k.sections(); return l[l.findIndex((x) => x.id === k.section) + sens]?.id; };
  const pousser = (dx: number): void => { const e = place.firstElementChild as HTMLElement | null; if (e && !mouvementReduit()) e.style.transform = dx ? `translateX(${dx}px)` : ''; };
  // Glisser les cases de côté passe à la section voisine ; quand il y en a plus que l'écran n'en montre, elles défilent d'abord.
  const neTournePas = tournerLesPages(place, {
    permis: () => !s.cherche && !k.liste, voisin: (sens) => voisine(sens) !== undefined, suivre: pousser,
    revenir(dx) {
      pousser(0);
      arriver(place.firstElementChild, dx, 140);
    },
    tourner(sens) {
      pousser(0);
      arrive = sens;
      s.ouvrirConstruire(voisine(sens)!);
    },
  });

  // ───────────── La liste d'une case ─────────────
  /** Le modèle que l'on regarde, et son dessin : null, il change à chaque pose. */
  let vu: string | null = null;
  let look: number | null = null;
  let ouverte: unknown = null;
  let signature = '';
  const modeles = (): Modele[] => (k.liste?.change ? k.liste.change.modeles() : k.liste?.case ? modelesDe(s, k.liste.case.quoi) : []);
  const detail = (m: Modele): Detail => (k.liste!.change ? k.liste!.change.detail(m) : detailDe(s, k.liste!.case!.quoi, m));
  const motBouton = (m: Modele): string => k.liste!.change?.mot ?? motDe(k.liste!.case!.quoi, m);
  const lookDe = (m: Modele): number | null => (k.liste?.change ? (k.liste.change.courant()?.cle === m.cle ? k.liste.change.courant()!.look : 0) : vignettesDe(m)[0]!);
  function regarder(m: Modele): void {
    vu = m.cle;
    look = lookDe(m);
  }
  function quantites(d: Detail): HTMLElement | null {
    if (!d.lignes.length) return null;
    const e = std.cases('prix', d.lignes.map((l) => { const q = { a: l.manque ? l.la : l.voulu, ...(l.manque && { faut: l.voulu }) }; const { nom } = RESSOURCES[l.ressource]; return { cle: `prix/${l.ressource}`, dit: direQuantite(nom, { a: l.la, faut: l.voulu }), dessin: imageRessource(peintre, l.ressource), quantite: q, petit: nom }; }), 'prix-k');
    e.classList.toggle('serre-k', d.lignes.length > 4);
    // Cinq ou six : des cases plus larges, trois par rangée, deux dans un tiroir étroit. Aucun nom n'y est coupé.
    e.classList.toggle('trois-k', d.lignes.length === 5 || d.lignes.length === 6);
    return e;
  }
  const segments = (nom: string, l: readonly { nom: string; actif: boolean; choisir(): void }[], ...plus: (HTMLElement | null)[]): HTMLElement => {
    const e = h('div', 'segments portees-k', ...l.map((x) => { const b = bouton('', () => { x.choisir(); signature = ''; s.version++; }, x.nom); presser(b, x.actif); return b; }));
    e.setAttribute('role', 'group');
    e.setAttribute('aria-label', nom);
    return h('div', 'reglages-k', e, ...plus);
  };
  /** Ce qui se règle avant de tracer un mur, ou avant d'en changer la matière. */
  function reglages(): HTMLElement | null {
    const { change, case: c } = k.liste!;
    if (change?.portees) return segments('Quels murs', change.portees.map((p) => ({ nom: p.nom, actif: p.actif(), choisir: p.choisir })));
    if (c?.quoi.genre !== 'mur') return null;
    const aimant = boutonIcone('aimant', 'aimant', 'Aimant', () => { s.aimant = !s.aimant; signature = ''; s.version++; });
    presser(aimant, s.aimant);
    return segments('Hauteur', ([['Mur plein', null], ['Muret', 'muret'], ['Poteaux', 'poteaux']] as const).map(([nom, genre]) => ({ nom, actif: s.hauteur === genre, choisir: () => { s.hauteur = genre; } })), aimant);
  }
  const bas = (m: Modele): HTMLElement => {
    const retour = bouton('retour-k', () => void k.reculer(), icone('retour'));
    retour.setAttribute('aria-label', 'Retour');
    retour.dataset.cle = 'retour';
    const fort = bouton('fort-k', () => {
      k.prendre(m, m.looks.length > 1 ? look : k.liste?.change ? look : null);
    }, motBouton(m));
    fort.dataset.cle = 'faire';
    // Le même modèle, le même dessin : il n'y a rien à changer.
    const la = k.liste!.change?.mot === 'Changer' ? k.liste!.change.courant() : null;
    fort.disabled = !!m.acquis || (la?.cle === m.cle && (m.looks.length < 2 || look === la.look));
    fort.setAttribute('aria-label', `${motBouton(m)} : ${m.nom}`);
    return h('div', 'gestes-k', retour, m.perso ? (() => { const b = bouton('retour-k oter-k', () => o.supprimerPlan(m.plan!), icone('supprimer')); b.setAttribute('aria-label', `Supprimer le plan ${m.nom}`); b.dataset.cle = 'jeter'; return b; })() : null, fort);
  };
  k.presser = () => {
    const b = k.liste && !k.infos ? liste.querySelector<HTMLButtonElement>('.fort-k') : null;
    if (!b?.offsetParent || b.disabled) return false;
    b.click();
    return true;
  };
  /** « Niv. » et son nombre, chacun dans sa colonne : « 2 » sous « 12 ». */
  const etat = (mot: string, bon: boolean): HTMLElement => { const n = /^(Niv\.\u00a0)(\d+)$/.exec(mot); return n ? h('span', 'etat-k niv-k', h('span', '', n[1]!), h('span', '', n[2]!)) : h('span', `etat-k${bon ? ' bon' : ''}`, mot); };
  function dessinerListe(): void {
    // Une ligne pressée au moment où la liste se referme.
    if (!k.liste) return;
    const l = modeles();
    if (k.liste !== ouverte) {
      ouverte = k.liste;
      signature = '';
      const courant = k.liste!.change?.courant();
      const m = l.find((x) => x.cle === (k.liste!.vise ?? courant?.cle)) ?? viseDe(s.partie.etat, l);
      if (m) regarder(m);
      if (m && k.liste!.look !== undefined && m.cle === k.liste!.vise) look = k.liste!.look;
      liste.replaceChildren();
    }
    const m = l.find((x) => x.cle === vu) ?? l[0];
    if (!m) return void k.reculer();
    const d = detail(m);
    const lue = k.infos === null ? undefined : l.find((x) => x.cle === k.infos);
    const signes = l.map((x) => signeDe(s.partie.etat, x, x === m ? d : detail(x)));
    const cle = JSON.stringify([l.map((x, i) => [x.cle, x.acquis, signes[i]]), m.cle, look, d, k.infos, s.hauteur, s.aimant, k.liste!.change?.portees?.map((p) => p.actif())]);
    if (cle === signature) return;
    const neuve = !signature;
    signature = cle;
    const avant = liste.querySelector('.lignes-k')?.scrollTop ?? 0;
    const tenue = cleTenue(liste);
    const c = k.liste!.case ?? null;
    peintre.oublier(liste);
    liste.setAttribute('role', 'group');
    liste.setAttribute('aria-label', k.liste!.change?.titre ?? c!.nom);
    if (lue) {
      const e = lue.entree;
      const corpsI = e && !lue.infos ? corpsInfos(peintre, lireMeuble(s.partie.etat, e)) : h('div', 'infos-meuble', ...(lue.infos ?? []).map(([t, x]) => h('section', '', h('h3', '', t), h('p', '', insecables(x)))));
      const zone = h('div', 'lignes-k infos-k', h('b', 'nom-k', lue.nom), corpsI);
      liste.replaceChildren(zone, h('div', 'pied-k', bas(lue)));
      return;
    }
    const zone = h('div', 'lignes-k', ...l.map((x, n) => {
      const { mot, point, dit } = signes[n]!;
      const b = bouton('ligne-k', () => {
        // Retoucher la même ligne ne change rien.
        if (x.cle !== vu) regarder(x);
        signature = signature || ' ';
        dessinerListe();
      }, image(x, c), h('b', '', x.nom), etat(mot, !point), h('i', point ? `point-k p-${point}` : 'point-k'));
      b.dataset.cle = x.cle;
      b.setAttribute('aria-pressed', String(x.cle === m.cle));
      b.setAttribute('aria-label', `${x.nom} : ${dit}`);
      const i = bouton('info-k', () => { k.infos = x.cle; s.version++; }, h('i', '', 'i'));
      i.dataset.cle = `infos/${x.cle}`;
      i.setAttribute('aria-label', `À quoi sert : ${x.nom}`);
      return h('div', `rang-k${x.cle === m.cle ? ' vise-k' : ''}`, b, i);
    }));
    indiquerSuite(zone);
    const looks = m.looks.length > 1 ? h('div', 'looks-k', ...vignettesDe(m, !!k.liste!.change).map((i) => {
      const b = bouton('look-k', () => { look = i; dessinerListe(); }, ...(i === null ? [h('span', 'varie-k', ...[0, 1, 2, 3].map((j) => vignette(peintre, m.entree!, j % m.looks.length)))] : [m.haut ? imageHaute(peintre, m, i) : vignette(peintre, m.entree!, i)]));
      b.dataset.cle = `look/${i}`;
      b.setAttribute('aria-label', i === null ? 'Varié : un autre à chaque fois' : m.looks[i]!);
      presser(b, i === look);
      return b;
    })) : null;
    const pied = h('div', 'pied-k',
      reglages(),
      h('div', 'titre-k', h('p', '', h('b', '', m.nom), h('span', d.note ? 'manque' : '', insecables(d.note ?? d.temps))), looks),
      quantites(d), bas(m));
    liste.replaceChildren(zone, pied);
    const ligne = zone.querySelector<HTMLElement>('.vise-k');
    const voir = (): void => {
      zone.scrollTop = neuve ? 0 : avant;
      if (!ligne) return;
      if (ligne.offsetTop < zone.scrollTop) zone.scrollTop = ligne.offsetTop;
      else if (ligne.offsetTop + ligne.offsetHeight > zone.scrollTop + zone.clientHeight) zone.scrollTop = ligne.offsetTop - (zone.clientHeight - ligne.offsetHeight) / 2;
    };
    voir();
    if (neuve) requestAnimationFrame(voir);
    rendreLeClavier(liste, tenue);
  }
  // De gauche à droite : du « i » à la liste, de la liste aux cases ou au petit menu.
  glisserDeCote(liste, {
    permis: () => true, voisin: (sens) => sens === -1,
    suivre(dx) { liste.style.transform = `translateX(${dx}px)`; },
    revenir() { liste.style.transform = ''; },
    tourner() { liste.style.transform = ''; k.reculer(); },
  });

  let presseEtat: EtatJeu | null = null;
  /** Ce que le tiroir a lu la dernière fois. `etat` : null si les cases ou « À faire » attendent encore d'être relus. */
  let luAvant: { liste: typeof k.liste; section: IdSection; version: number; gestes: number; etat: EtatJeu | null; t: number } | null = null;
  const contenu: TiroirConstruire = {
    titre: 'Construire', corps, fermerRecherche,
    rafraichir() {
      // Appelé à chaque image. On ne relit que si le joueur a fait quelque chose ; le temps qui passe, lui, attend `RELIRE`.
      const t = performance.now();
      const { etat, gestes } = s.partie;
      const { liste: l, section } = k;
      const { version } = s;
      if (luAvant && luAvant.liste === l && luAvant.section === section && luAvant.version === version && luAvant.gestes === gestes && (l || vuCases) && (luAvant.etat === etat || t - luAvant.t < RELIRE)) return;
      const relire = t - lu > RELIRE;
      if (relire) lu = t;
      accueil.hidden = !!l;
      liste.hidden = !l;
      luAvant = { liste: l, section, version, gestes, etat, t };
      if (l) return dessinerListe();
      ouverte = null;
      if (t - presseLue > RELIRE_PRESSE) {
        presseLue = t;
        presseEtat = etat;
        lignes = lireAFaire(s);
      }
      dessinerHaut();
      dessinerSections(k.sections());
      if (relire || montree !== section || !place.childElementCount || !vuCases || s.cherche || section === 'recents') dessinerCases();
      else luAvant.etat = null;
      if (presseEtat !== etat) luAvant.etat = null;
    },
  };
  return contenu;
}
