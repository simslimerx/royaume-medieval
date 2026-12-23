import { ROCHES, type Roche } from '../../carte/contrat';
import { borner01 } from './bruit';
import { ROCHE } from './champs';
import { type Etat, type Solution, peindreScene } from './maquette/scene';
import { HAUTEUR, LARGEUR } from './maquette/terrain-temoin';
import { MATIERES } from './teintes';

/** Page « Creuser la montagne » : cinq façons de creuser, à comparer en faisant avancer le chantier. */

interface Fiche {
  titre: string;
  jeu: string;
  effort: 1 | 2 | 3;
  travail: string;
  interieur?: string;
  /** Précision de prix, sous ce que la solution apporte. */
  remarque?: string;
  /** Ce que montre l'image, selon l'avancement. */
  notes: readonly [string, string, string];
}
const EFFORTS = ['', 'peu', 'moyen', 'beaucoup'] as const;

const FICHES: Record<Solution, Fiche> = {
  mine: {
    titre: 'Entrée de mine',
    jeu: 'Des métaux, sans abîmer le paysage. On voit l’entrée, les wagonnets, et les tas de déblais qui grandissent.',
    effort: 1,
    travail: 'l’entrée se pose comme un bâtiment. Le reste se passe hors de la vue.',
    interieur: 'Touche l’entrée ou l’interrupteur pour montrer l’intérieur.',
    notes: ['La montagne est intacte.', 'L’entrée est étayée ; les wagonnets sortent les déblais.', 'La montagne n’a presque pas changé. Les tas racontent le travail.'],
  },
  galeries: {
    titre: 'Galeries visibles',
    jeu: 'La mine, vue de l’intérieur : tu suis les filons, tu vois les galeries, les étais et les wagonnets.',
    effort: 3,
    travail: 'il faut un second plan de jeu sous la montagne : creuser, étayer, éclairer, circuler.',
    interieur: 'Touche l’entrée ou l’interrupteur pour montrer l’intérieur.',
    notes: ['Les galeries partiront de l’entrée.', 'Les galeries avancent et rencontrent les premiers filons.', 'Cinq galeries, cinq filons, et des lanternes tout du long.'],
  },
  demeure: {
    titre: 'Demeure creusée',
    jeu: 'De vraies pièces à vivre dans la roche, avec tes sols et tes meubles, sans toit à construire. Chaque pièce donne aussi de la pierre.',
    effort: 3,
    travail: 'il faut une nouvelle façon de bâtir, dans la roche, à relier aux maisons, à la lumière et aux habitants.',
    interieur: 'Touche la porte ou l’interrupteur pour montrer l’intérieur.',
    notes: ['Tout commence par une porte dans la falaise.', 'Les pièces se creusent une à une, puis se meublent.', 'Grande salle, cuisine, chambre et cabinet, sous la montagne.'],
  },
  deux: {
    titre: 'Les deux',
    jeu: 'La carrière donne la pierre et de la place, la mine donne les métaux : deux métiers, deux raisons de vouloir une montagne.',
    effort: 2,
    travail: 'les deux solutions précédentes, qui ne se gênent pas. On peut commencer par l’une et ajouter l’autre.',
    notes: ['La montagne est intacte.', 'À gauche on taille la pierre, à droite on cherche le métal.', 'La carrière a dégagé du terrain ; la mine continue sous la roche.'],
  },
  carriere: {
    titre: 'Carrière',
    jeu: 'Beaucoup de pierre, et de la place : la montagne recule, le sol plat dégagé devient à toi et tu peux y bâtir.',
    remarque: 'Plus coûteuse que la mine.',
    effort: 2,
    travail: 'la taille en gradins est déjà dessinée. Il reste à la faire avancer mètre par mètre avec les carriers.',
    notes: ['La montagne est intacte.', 'Les carriers taillent la roche en gradins, de haut en bas.', 'Le sol est plat : on peut y bâtir, et l’herbe revient peu à peu.'],
  },
};
const NOMS_ROCHES: Record<Roche, string> = { granit: 'Granit', calcaire: 'Calcaire', ardoise: 'Ardoise', gres_rouge: 'Grès rouge' };

const etat: Etat = { solution: 'mine', roche: 'granit', avancement: 0.35, nuit: false, interieur: 0, temps: 0, brouillon: false };
/** L'intérieur est-il demandé ? `etat.interieur` y glisse en douceur. */
let voir = false;
let lecture = false;

function creer<K extends keyof HTMLElementTagNameMap>(balise: K, proprietes: Partial<HTMLElementTagNameMap[K]> & { classe?: string } = {}, ...enfants: (Node | string)[]): HTMLElementTagNameMap[K] {
  const n = document.createElement(balise);
  const { classe, ...reste } = proprietes;
  if (classe) n.className = classe;
  Object.assign(n, reste);
  n.append(...enfants);
  return n;
}
const bouton = (texte: string, action: () => void, classe = ''): HTMLButtonElement => creer('button', { type: 'button', classe: `bouton ${classe}`, onclick: action }, texte);

const canevas = creer('canvas');
canevas.setAttribute('role', 'img');
const note = creer('p', { classe: 'note' });
note.setAttribute('aria-live', 'polite');
const pourcent = creer('output');
const reglette = creer('input', { type: 'range', min: '0', max: '1000', step: '1', id: 'avancement' });
const lire = bouton('', () => {
  lecture = !lecture;
  if (lecture && etat.avancement >= 0.999) etat.avancement = 0;
  actualiser();
});
const boutonVoir = bouton('Montrer l’intérieur', () => {
  voir = !voir;
  actualiser();
}, 'voir');
const boutonNuit = bouton('', () => {
  etat.nuit = !etat.nuit;
  actualiser();
});
const solutions = (Object.keys(FICHES) as Solution[]).map((s) => ({ s, b: bouton(FICHES[s].titre, () => {
  etat.solution = s;
  etat.interieur = FICHES[s].interieur && voir ? 1 : 0;
  actualiser();
}) }));
const roches = ROCHES.map((r) => {
  const pastille = creer('i');
  pastille.style.background = MATIERES[ROCHE + ROCHES.indexOf(r)]![0][1];
  const b = bouton('', () => {
    etat.roche = r;
    actualiser();
  });
  b.append(pastille, NOMS_ROCHES[r]);
  return { r, b };
});
const [ddJeu, ddTravail] = [creer('dd'), creer('dd')];
const niveau = creer('span', { classe: 'niveau' });
niveau.setAttribute('aria-hidden', 'true');

const LECTURE = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M7 4l13 8-13 8z"/></svg>';
const PAUSE = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 4h4v16H6zM14 4h4v16h-4z"/></svg>';

function habiller(): void {
  const f = FICHES[etat.solution];
  const p = Math.round(etat.avancement * 100);
  document.documentElement.dataset.moment = etat.nuit ? 'nuit' : 'jour';
  for (const { s, b } of solutions) {
    b.setAttribute('aria-selected', String(s === etat.solution));
    b.tabIndex = s === etat.solution ? 0 : -1;
  }
  for (const { r, b } of roches) b.setAttribute('aria-pressed', String(r === etat.roche));
  boutonNuit.textContent = etat.nuit ? 'Voir de jour' : 'Voir de nuit';
  boutonVoir.hidden = !f.interieur;
  boutonVoir.setAttribute('aria-pressed', String(voir));
  lire.innerHTML = lecture ? PAUSE : LECTURE;
  lire.setAttribute('aria-label', lecture ? 'Mettre en pause' : 'Faire avancer le chantier tout seul');
  pourcent.textContent = `${p} %`;
  reglette.value = String(Math.round(etat.avancement * 1000));
  reglette.setAttribute('aria-valuetext', `${p} pour cent`);
  const texte = f.interieur && !voir ? f.interieur : f.notes[p < 3 ? 0 : p < 88 ? 1 : 2];
  if (note.textContent !== texte) note.textContent = texte;
  canevas.setAttribute('aria-label', `${f.titre}, ${NOMS_ROCHES[etat.roche]}, avancement ${p} %. ${texte}`);
  ddJeu.replaceChildren(f.jeu, ...(f.remarque ? [creer('strong', { classe: 'remarque' }, f.remarque)] : []));
  ddTravail.textContent = `${EFFORTS[f.effort][0]!.toUpperCase()}${EFFORTS[f.effort].slice(1)} : ${f.travail}`;
  niveau.replaceChildren(...[1, 2, 3].map((n) => creer('i', { classe: n <= f.effort ? 'plein' : '' })));
}

// ───────────── Images ─────────────

let demande = 0;
let dernier = 0;
let repos = 0;
/** Vrai tant que quelque chose bouge tout seul : lecture, ou roche qui s'efface. */
const vise = (): number => (FICHES[etat.solution].interieur && voir ? 1 : 0);

function image(t: number): void {
  demande = 0;
  const dt = Math.min(0.1, (t - dernier) / 1000);
  dernier = t;
  if (lecture) {
    etat.avancement = borner01(etat.avancement + dt / 14);
    etat.temps += dt;
    if (etat.avancement >= 1) lecture = false;
  }
  const but = vise();
  if (etat.interieur !== but) etat.interieur = but > etat.interieur ? Math.min(but, etat.interieur + dt * 2.6) : Math.max(but, etat.interieur - dt * 2.6);
  const bouge = lecture || etat.interieur !== but;
  habiller();
  const debut = performance.now();
  peindreScene(canevas, etat);
  document.body.dataset.duree = (performance.now() - debut).toFixed(0);
  document.body.dataset.pret = '';
  if (bouge) programmer();
  else if (etat.brouillon) finir();
}
function programmer(): void {
  if (!demande) demande = requestAnimationFrame(image);
}
/** Le geste est fini : une dernière image, en pleine finesse. */
function finir(): void {
  clearTimeout(repos);
  repos = setTimeout(() => {
    etat.brouillon = false;
    programmer();
  }, 160) as unknown as number;
}
function actualiser(): void {
  if (lecture) etat.brouillon = true;
  if (!demande) dernier = performance.now();
  habiller();
  programmer();
}

reglette.oninput = () => {
  lecture = false;
  etat.avancement = Number(reglette.value) / 1000;
  etat.brouillon = true;
  actualiser();
};
canevas.onclick = (ev) => {
  const c = canevas.getBoundingClientRect();
  const [x, y] = [((ev.clientX - c.left) / c.width) * LARGEUR, ((ev.clientY - c.top) / c.height) * HAUTEUR];
  // Toute la montagne répond, l'entrée comprise ; pas la prairie.
  if (FICHES[etat.solution].interieur && y < 23.5 && x > 0) {
    voir = !voir;
    actualiser();
  }
};

const liste = creer('div', { classe: 'solutions' }, ...solutions.map((s) => s.b));
liste.setAttribute('role', 'tablist');
liste.setAttribute('aria-label', 'Façons de creuser');
for (const { b } of solutions) b.setAttribute('role', 'tab');
liste.onkeydown = (ev) => {
  const pas = ev.key === 'ArrowRight' ? 1 : ev.key === 'ArrowLeft' ? -1 : 0;
  if (!pas) return;
  const i = (solutions.findIndex((s) => s.s === etat.solution) + pas + solutions.length) % solutions.length;
  solutions[i]!.b.click();
  solutions[i]!.b.focus();
};
const titreTravail = creer('dt', {}, 'Travail pour le construire', niveau);
document.body.append(
  creer('main', {},
    creer('div', { classe: 'tete' }, creer('h1', {}, 'Creuser la montagne'), boutonNuit),
    creer('p', { classe: 'sous-titre' }, 'Cinq façons de faire. Fais glisser l’avancement pour voir le chantier évoluer.'),
    liste,
    creer('div', { classe: 'plan' },
      creer('div', { classe: 'vue' }, canevas, note),
      creer('div', { classe: 'plan-reglages' },
        creer('div', { classe: 'reglage' }, lire, creer('label', { htmlFor: 'avancement' }, 'Avancement', reglette), pourcent),
        boutonVoir,
        creer('dl', { classe: 'avis' }, creer('div', {}, creer('dt', {}, 'Dans le jeu'), ddJeu), creer('div', {}, titreTravail, ddTravail)),
        creer('fieldset', {}, creer('legend', {}, 'Roche de la montagne'), creer('div', { classe: 'roches' }, ...roches.map((r) => r.b))),
      ),
    ),
  ),
);

/** Au plus 34 pixels par mètre : au-delà, l'œil ne gagne rien et le téléphone chauffe. */
function dimensionner(): void {
  const l = canevas.clientWidth;
  if (!l) return;
  const k = Math.max(12, Math.min(34, Math.round((l * Math.min(3, devicePixelRatio || 1)) / LARGEUR)));
  if (canevas.width === k * LARGEUR) return;
  canevas.width = k * LARGEUR;
  canevas.height = k * HAUTEUR;
  programmer();
}
new ResizeObserver(dimensionner).observe(canevas);

// Réglages de départ dans l'adresse, pour les captures : #solution=mine&avancement=70&roche=ardoise&nuit&cache
const depart = new URLSearchParams(location.hash.slice(1));
const demandee = depart.get('solution') as Solution | null;
if (demandee && demandee in FICHES) etat.solution = demandee;
const roche = depart.get('roche') as Roche | null;
if (roche && ROCHES.includes(roche)) etat.roche = roche;
if (depart.has('avancement')) etat.avancement = borner01(Number(depart.get('avancement')) / 100 || 0);
etat.nuit = depart.has('nuit');
voir = depart.has('interieur');
etat.interieur = vise();
etat.temps = 2.4;
dimensionner();
actualiser();
