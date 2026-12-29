import type { Peintre } from '../../catalogue/peintre';
import { bouton, h } from './dom';
import { icone } from './icones';
import { insecables } from './mode';
import { compte, lireMateriau, tonDe } from './materiaux';
import { type Cran, LIGNE } from './roulette';
import { SAISONS } from './vivres';
import { imageCulture, imageDe, imageRessource } from './royaume/images';
import type { Session } from './session';

/** Dessine le petit menu d'Agir (`roulette.ts`) : un titre mince avec Détails et Fermer, une ligne par travail, une rangée de gestes. Même gabarit que le menu des meubles (`meubler/`). */
export function creerRouleau(s: Session, peintre: Peintre): { element: HTMLElement; suivre(): void } {
  const r = s.roulette;
  const titre = h('b', '');
  const sous = h('span', '');
  const marque = h('span', 'marque-crans');
  const boutons = h('div', 'boutons-crans');
  const tete = h('div', 'tete-crans', h('p', '', titre, sous), marque, boutons);
  // Un chantier : ce qui est sur place, ce qui manque, et la première chose à faire.
  const materiaux = h('div', 'materiaux-crans');
  const attente = h('p', '');
  const suite = h('div', 'suite-tete', materiaux, attente);
  const liste = h('div', 'crans');
  liste.setAttribute('role', 'menu');
  const fenetre = h('div', 'fenetre-crans', liste);
  const curseur = h('i', 'curseur-crans');
  const gestes = h('div', 'actions-meuble');
  const element = h('div', 'roulette', tete, suite, fenetre, gestes, curseur);
  element.hidden = true;
  const crayon = h('canvas').getContext('2d');
  if (crayon) r.mesurer = (texte, petit) => {
    crayon.font = `${petit ? '600 11px' : '600 13.5px'} ${getComputedStyle(element).fontFamily || 'sans-serif'}`;
    return crayon.measureText(texte).width;
  };
  let vu = -1;
  let signature = '';
  let dits = '';
  /** Les lignes viennent de changer sous le doigt : ce toucher-là visait l'ancienne. */
  let changee = -Infinity;
  let lignes: { b: HTMLButtonElement; nom: HTMLElement; note: HTMLElement; part: HTMLElement; jauge: HTMLElement }[] = [];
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
    vientDeTirer = !!tire?.bouge && r.crans.filter((c) => c.ou === 'ligne').length > r.place.lignes;
    tire = null;
  });
  element.addEventListener('wheel', (e) => {
    e.preventDefault();
    r.tourner(Math.sign(e.deltaY));
  }, { passive: false });
  element.addEventListener('contextmenu', (e) => e.preventDefault());

  const faire = (c: Cran): HTMLElement => {
    const nom = h('b', '');
    const note = h('span', 'etat-cran');
    const part = h('i', '');
    const jauge = h('span', 'jauge-recolte', part);
    const b = bouton(c.ou === 'ligne' ? `cran${c.section ? ' section-cran' : ''}` : c.ou === 'geste' ? 'cran action-meuble' : 'cran titre-cran', () => {
      if (vientDeTirer) return void (vientDeTirer = false);
      if (performance.now() - changee > 350) r.lancer(c.id);
    }, c.culture ? imageCulture(peintre, c.culture) : c.dessin ? imageDe(peintre, c.dessin) : c.donne ? imageRessource(peintre, c.donne) : c.section ? '' : icone(c.icone), ...(c.ou === 'titre' ? [] : [c.petit ? h('span', 'nom-cran', nom, h('small', '', c.petit)) : nom]),
      ...(c.saisons ? [h('span', 'saisons-cran', ...SAISONS.map(([s, lettre]) => h('i', c.saisons!.includes(s) ? s : 'non', c.saisons!.includes(s) ? lettre : '')))] : []), ...(c.ou === 'ligne' ? [note, jauge] : []), ...(c.vers ? [h('span', 'suite-cran', '›')] : []));
    b.setAttribute('role', 'menuitem');
    b.dataset.cran = c.id;
    // La souris vise en passant.
    b.addEventListener('pointermove', (e) => { if (e.pointerType === 'mouse' && r.visee?.id !== c.id) r.viserId(c.id); });
    lignes.push({ b, nom, note, part, jauge });
    return b;
  };
  return {
    element,
    suivre() {
      if (r.version === vu) return;
      vu = r.version;
      element.hidden = !r.ouverte;
      if (!r.ouverte) {
        signature = '';
        return;
      }
      const { place, crans, index } = r;
      titre.textContent = r.titre;
      sous.textContent = insecables(r.sous);
      sous.className = r.plis > 1 ? 'plie' : '';
      marque.textContent = r.marque;
      fenetre.style.height = `${place.lignes * LIGNE}px`;
      gestes.hidden = !place.gestes;
      tete.style.height = `${place.tete - place.suite}px`;
      suite.hidden = !place.suite;
      suite.style.height = `${place.suite}px`;
      attente.textContent = insecables(r.retient);
      const vus = JSON.stringify(r.materiaux);
      if (vus !== dits) {
        dits = vus;
        peintre.oublier(materiaux);
        materiaux.replaceChildren(...r.materiaux.map((m) => {
          const x = h('span', tonDe(m), imageRessource(peintre, m.ressource), h('b', '', compte(m)), m.sorte === 'route' ? h('span', '', 'en route') : null);
          x.setAttribute('role', 'img');
          x.setAttribute('aria-label', lireMateriau(m));
          return x;
        }));
      }
      const sig = crans.map((c) => `${c.id}|${c.donne ?? ''}|${c.petit ?? ''}|${JSON.stringify(c.dessin) ?? ''}|${c.saisons?.join() ?? ''}`).join();
      if (sig !== signature) {
        if (signature) changee = performance.now();
        signature = sig;
        peintre.oublier(liste);
        lignes = [];
        const faits = crans.map((c) => [c.ou, faire(c)] as const);
        for (const [ou, dans] of [['ligne', liste], ['geste', gestes], ['titre', boutons]] as const) dans.replaceChildren(...faits.filter(([x]) => x === ou).map(([, b]) => b));
      }
      crans.forEach((c, i) => {
        const x = lignes[i]!;
        x.nom.textContent = c.bref;
        x.note.textContent = c.note;
        x.note.className = `etat-cran${c.sorte === 'refusee' ? ' manque' : ''}`;
        // La voix, et la souris qui s'arrête, ont le nom entier et l'effet.
        const dit = `${c.nom}${c.detail ? ` : ${insecables(c.detail)}` : ''}`;
        x.b.setAttribute('aria-label', dit);
        x.b.title = dit;
        x.b.dataset.sorte = c.sorte;
        x.b.classList.toggle('vise', i === index);
        x.b.classList.toggle('pale', !!c.pale);
        x.jauge.hidden = c.avancement === undefined;
        x.part.style.width = `${Math.round((c.avancement ?? 0) * 100)}%`;
      });
      Object.assign(element.style, { left: `${place.x}px`, top: `${place.y}px`, width: `${place.l}px`, height: `${place.h}px` });
      element.classList.toggle('dehors', r.dehors);
      liste.style.transform = `translateY(${-r.defil}px)`;
      const total = crans.filter((c) => c.ou === 'ligne').length * LIGNE;
      const vue = place.lignes * LIGNE;
      curseur.hidden = total <= vue;
      Object.assign(curseur.style, { height: `${(vue * vue) / total - 6}px`, top: `${place.tete + 3 + (r.defil * vue) / total}px` });
    },
  };
}
