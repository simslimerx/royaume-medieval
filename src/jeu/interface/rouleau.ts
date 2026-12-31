import type { Peintre } from '../../catalogue/peintre';
import { bouton, h } from './dom';
import { icone } from './icones';
import { creerChampNom } from './champNom';
import { nomDonne } from './lectures';
import { nouer } from './mode';
import { enCase, lireMateriau } from './materiaux';
import { type Cran, type Ecrit, RESTE } from './roulette';
import { SAISONS } from './vivres';
import { poserLeFil } from './defilement';
import { imageCulture, imageDe, imageRessource } from './royaume/images';
import { ignorerLeClicDuDoigtLeve } from './construire/rebond';
import type { Session } from './session';

/** Ce qu'il faut mesurer comme l'écran l'écrira : les mêmes tailles que dans `carte.css`. */
const ECRITS: Readonly<Record<Ecrit, string>> = { titre: '700 15.5px', nom: '600 14px', sous: '400 12.5px' };
const LEGENDE = SAISONS.map(([s, lettre], i) => [s, lettre, ['printemps', 'été', 'automne'][i]!] as const);
/** Dessine le petit menu d'Agir (`roulette.ts`) : le titre avec Détails, deux lignes par action, « Le reste » à déplier, une rangée de gestes. */
export function creerRouleau(s: Session, peintre: Peintre): { element: HTMLElement; suivre(): void } {
  const r = s.roulette;
  const titre = h('b', '');
  // Un lieu qui a sa pancarte : son titre se touche, et l'on écrit son nom.
  const [nomTitre, plume] = [h('span', ''), icone('plume')];
  const boutonTitre = bouton('titre-lieu', () => r.nommer(), nomTitre, plume);
  boutonTitre.setAttribute('aria-label', 'Lui donner un nom');
  const champ = creerChampNom(s, { change: (avis) => r.dire(avis), garder: (cle, v) => { if (s.nommer.garder(cle, v)) { r.relire(); boutonTitre.focus({ preventScroll: true }); } }, fermer: () => r.fermer() });
  const dits = h('div', 'dits-crans');
  const [avant, boutons] = [h('div', 'boutons-crans'), h('div', 'boutons-crans')];
  const tete = h('div', 'tete-roulette', avant, h('div', 'mots-tete', titre, boutonTitre, dits), boutons);
  // Un chantier : ce qui est sur place, ce qui manque, et une autre raison qui le retient.
  const materiaux = h('div', 'cases-crans');
  const attente = h('p', '');
  // Les saisons se lisent en pastilles : leurs noms restent sous le titre.
  const legende = h('p', 'legende-crans saisons-cran', ...LEGENDE.map(([s, lettre, nom]) => h('span', '', h('i', s, lettre), nom)));
  const suite = h('div', 'sous-tete', legende, materiaux, attente);
  const liste = h('div', 'crans');
  liste.setAttribute('role', 'menu');
  const fil = h('i', 'fil-suite');
  const fenetre = h('div', 'fenetre-crans', liste);
  // Plus haut que l'écran, sa liste s'efface du côté où il reste des choses à voir.
  fenetre.dataset.sens = 'y';
  const gestes = h('div', 'gestes-crans');
  // Sans croix à l'œil, on touche à côté ; un lecteur d'écran, lui, ne voit pas « à côté » : ce bouton n'est que pour lui. Au clavier, Échap.
  const quitter = bouton('fermer-voix', () => r.fermer());
  quitter.setAttribute('aria-label', 'Fermer');
  quitter.tabIndex = -1;
  const element = h('div', 'roulette', tete, suite, fenetre, champ.element, gestes, fil, quitter);
  element.setAttribute('role', 'group');
  element.hidden = true;
  const crayon = h('canvas').getContext('2d');
  if (crayon) r.mesurer = (texte, ecrit) => {
    const { fontFamily } = getComputedStyle(ecrit === 'titre' ? titre : element);
    crayon.font = `${ECRITS[ecrit]} ${fontFamily || 'sans-serif'}`;
    return crayon.measureText(texte).width;
  };
  let vu = -1;
  let signature = '';
  let vusMateriaux = '';
  let tetes = '';
  /** Les lignes viennent de changer sous le doigt : ce toucher-là visait l'ancienne. */
  let changee = -Infinity;
  let lignes: { b: HTMLElement; /** Ce que lit la voix. */ dit: HTMLElement; nom: HTMLElement; sous: HTMLElement; note: HTMLElement; part: HTMLElement; jauge: HTMLElement }[] = [];
  // Trop long et resté ouvert, il se tire directement.
  let tire: { id: number; y: number; depuis: number; bouge: boolean } | null = null;
  fenetre.addEventListener('pointerdown', (e) => { tire = { id: e.pointerId, y: e.clientY, depuis: r.defil, bouge: false }; });
  fenetre.addEventListener('pointermove', (e) => {
    if (tire?.id !== e.pointerId || (!tire.bouge && Math.abs(e.clientY - tire.y) < 8)) return;
    if (!tire.bouge) {
      tire.bouge = true;
      try { fenetre.setPointerCapture(e.pointerId); } catch { /* doigt déjà levé */ }
    }
    r.tirer(tire.depuis, e.clientY - tire.y);
  });
  let vientDeTirer = false;
  for (const nom of ['pointerup', 'pointercancel'] as const) fenetre.addEventListener(nom, () => {
    vientDeTirer = !!tire?.bouge && (r.suites.avant || r.suites.apres);
    tire = null;
  });
  element.addEventListener('wheel', (e) => {
    e.preventDefault();
    r.tourner(Math.sign(e.deltaY));
  }, { passive: false });
  element.addEventListener('contextmenu', (e) => e.preventDefault());
  const parait = ignorerLeClicDuDoigtLeve(element);

  /** Sur un petit écran, le menu s'ouvre parfois sous le doigt qui le demande : en se levant, ce doigt-là ne choisit rien. */
  let pose = false;
  element.addEventListener('pointerdown', () => { pose = true; }, true);
  element.addEventListener('click', (e) => { if (e.detail && !pose) e.stopPropagation(); }, true);
  const faire = (c: Cran): HTMLElement => {
    const nom = h('b', '');
    const sous = h('span', 'sous-cran');
    const note = h('span', 'etat-cran');
    const part = h('i', '');
    const jauge = h('span', 'jauge-recolte', part);
    const image = c.culture ? imageCulture(peintre, c.culture) : c.dessin ? imageDe(peintre, c.dessin) : c.donne ? imageRessource(peintre, c.donne) : icone(c.icone);
    const dedans = c.ou === 'titre' ? [image] : c.ou === 'geste' ? [image, nom] : c.section ? [nom, note] : c.reste ? [nom, note, h('span', 'suite-cran')]
      : [image, h('span', 'mots-cran', c.saisons || c.pastille ? h('span', 'nom-cran', nom, c.pastille ? h('em', 'pastille-cran', c.pastille) : null, c.saisons ? h('span', 'saisons-cran', ...SAISONS.filter(([s]) => c.saisons!.includes(s)).map(([s, lettre]) => h('i', s, lettre))) : null) : nom, sous, jauge), ...(c.vers || c.suite ? [h('span', 'suite-cran')] : [])];
    if (c.question) {
      const b = bouton('oui-cran', () => r.lancer(c.id), 'Oui');
      const boite = h('div', 'cran question-cran', nom, sous, b);
      lignes.push({ b: boite, dit: b, nom, sous, note, part, jauge });
      return boite;
    }
    const genre = c.ou === 'titre' ? 'titre-cran' : c.ou === 'geste' ? 'geste-cran' : c.section ? 'section-cran' : c.reste ? 'reste-cran' : 'action-cran';
    const b = bouton(`cran ${genre}${c.trait ? ' sous-trait' : ''}`, () => {
      if (vientDeTirer) return void (vientDeTirer = false);
      if (performance.now() - changee > 350) r.lancer(c.id);
    }, ...dedans);
    b.setAttribute('role', 'menuitem');
    b.dataset.cran = c.id;
    // La souris vise en passant.
    b.addEventListener('pointermove', (e) => { if (e.pointerType === 'mouse' && r.visee?.id !== c.id) r.survoler(c.id); });
    lignes.push({ b, dit: b, nom, sous, note, part, jauge });
    return b;
  };
  return {
    element,
    suivre() {
      if (r.version === vu) return;
      vu = r.version;
      if (element.hidden && r.ouverte) parait();
      element.hidden = !r.ouverte;
      if (!r.ouverte) {
        signature = '';
        pose = false;
        return;
      }
      const { place, crans, index } = r;
      titre.textContent = nomTitre.textContent = nouer(r.titre);
      const { edition, lieu, sansTete } = r;
      [titre.hidden, boutonTitre.hidden, tete.hidden] = [!!lieu, !lieu, sansTete];
      boutonTitre.setAttribute('aria-label', `${r.titre}. ${lieu && nomDonne(s.partie.etat, lieu.cle) !== undefined ? 'Changer son nom' : 'Lui donner un nom'}`);
      boutonTitre.setAttribute('aria-expanded', String(!!edition));
      // Même sans titre à l'écran, la voix sait quel menu c'est.
      element.setAttribute('aria-label', sansTete ? `${r.titre}, petit menu` : r.titre);
      liste.setAttribute('aria-label', r.titre);
      champ.montrer(edition?.cle ?? null, r.avis);
      fenetre.hidden = !!edition;
      const lu = JSON.stringify(r.dits);
      if (lu !== tetes) {
        tetes = lu;
        dits.replaceChildren(...r.dits.map((d) => h('span', '', nouer(d))));
      }
      fenetre.style.height = `${place.vue}px`;
      gestes.hidden = !place.gestes;
      gestes.style.height = `${place.gestes}px`;
      tete.style.height = `${place.tete - place.suite}px`;
      suite.hidden = !place.suite;
      suite.style.height = `${place.suite}px`;
      materiaux.classList.toggle('serre', r.serre);
      legende.hidden = !r.legende;
      materiaux.hidden = !r.materiaux.length;
      attente.hidden = !r.retient;
      attente.textContent = nouer(r.retient);
      const vus = JSON.stringify(r.materiaux);
      if (vus !== vusMateriaux) {
        vusMateriaux = vus;
        peintre.oublier(materiaux);
        materiaux.replaceChildren(...r.materiaux.map((m) => {
          const { la, sur } = enCase(m);
          const plein = h('i', '');
          plein.style.width = `${Math.round((100 * m.apporte) / m.requis)}%`;
          const x = h('span', m.manque ? 'manque' : '', imageRessource(peintre, m.ressource), h('b', (la + (sur ?? '')).length > 7 ? 'long' : '', la, sur ? h('small', '', ` / ${sur}`) : null), sur ? h('span', 'jauge-recolte', plein) : h('em', '', 'Sur place'));
          x.setAttribute('role', 'img');
          x.setAttribute('aria-label', lireMateriau(m));
          return x;
        }));
      }
      const sig = crans.map((c) => `${c.id}|${c.donne ?? ''}|${JSON.stringify(c.dessin) ?? ''}|${c.saisons?.join() ?? ''}|${c.pastille ?? ''}|${c.trait ?? ''}`).join();
      if (sig !== signature) {
        if (signature) changee = performance.now();
        signature = sig;
        peintre.oublier(liste);
        lignes = [];
        const faits = crans.map((c) => [c.ou, faire(c)] as const);
        for (const [ou, dans] of [['ligne', liste], ['geste', gestes]] as const) dans.replaceChildren(...faits.filter(([x]) => x === ou).map(([, b]) => b));
        // « Revenir » est à gauche du titre ; la loupe, à droite.
        const titres = faits.filter(([x]) => x === 'titre').map(([, b]) => b);
        avant.replaceChildren(...titres.filter((b) => b.dataset.cran === '+retour'));
        boutons.replaceChildren(...titres.filter((b) => b.dataset.cran !== '+retour'));
      }
      crans.forEach((c, i) => {
        const x = lignes[i]!;
        x.nom.textContent = nouer(c.bref);
        x.sous.textContent = nouer(c.sous);
        x.sous.hidden = !c.sous;
        x.note.textContent = c.note;
        if (c.ou === 'ligne') x.b.style.height = `${r.haut(i)}px`;
        if (c.id === RESTE) x.b.setAttribute('aria-expanded', String(c.reste === 'ouvert'));
        // La voix, et la souris qui s'arrête, ont le nom entier et l'effet.
        const dit = `${c.nom}${c.detail ? ` : ${nouer(c.detail)}` : ''}`;
        x.dit.setAttribute('aria-label', c.question ? `Oui : ${c.bref} ${nouer(c.sous)}` : dit);
        if (!c.question) x.b.title = dit;
        x.b.dataset.sorte = c.sorte;
        x.b.classList.toggle('vise', i === index && !edition);
        x.b.classList.toggle('pale', !!c.pale);
        x.jauge.hidden = c.avancement === undefined || !!c.fine;
        x.part.style.width = `${Math.round((c.avancement ?? 0) * 100)}%`;
      });
      Object.assign(element.style, { left: `${place.x}px`, top: `${place.y}px`, width: `${place.l}px`, height: `${place.h}px` });
      element.classList.toggle('dehors', r.dehors);
      liste.style.transform = `translateY(${-r.defil}px)`;
      const { avant: au, apres: ap } = r.suites;
      fenetre.classList.toggle('suite-avant', au);
      fenetre.classList.toggle('suite-apres', ap);
      poserLeFil(fil, { haut: place.tete, vue: place.vue, total: r.debut(r.crans.length), defil: r.defil });
    },
  };
}
