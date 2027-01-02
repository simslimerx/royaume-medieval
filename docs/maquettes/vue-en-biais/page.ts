import { ETAT_ESSAI } from '../../../src/jeu/banc/scene-essai';
import type { Affichage, Camera, EtatJeu } from '../../../src/jeu/contrat';
import { creerMoteur } from '../../../src/jeu/moteur';
import { peindreDuDessus } from './vivants';
import { envPourHeure } from '../../../src/rendu/env';
import { type Montre, creerVue } from './vue';

const $ = <T extends HTMLElement>(s: string): T => document.querySelector<T>(s)!;
const gauche = $<HTMLCanvasElement>('#gauche'), droite = $<HTMLCanvasElement>('#droite');
const VUE = { pente: 0.93, tour: -0.5, perspective: true };
/** Ce qui est refait, à revoir un par un ; « Voir » y mène la caméra. */
const REFAITS = [
  { cle: 'paysan', nom: 'Le paysan', dit: 'Ta demande : plus de détails, plus de courbes. Un visage, des mèches, des mains avec des doigts, un gilet à boutons, des bottes lacées.', cx: 13.9, cy: 11.8, echelle: 120, tour: Math.PI / 2 },
  { cle: 'paysanne', nom: 'La paysanne', dit: 'Une jupe à plis, un corsage lacé, un tablier noué dans le dos, un bonnet à volant et un panier tressé.', cx: 14.2, cy: 8.5, echelle: 190, tour: 0 },
];
const QUESTIONS = [
  { cle: 'volets', texte: 'Des volets verts aux fenêtres ?', reponses: ['Oui', 'Non, la vitre seule'] },
  { cle: 'betes', texte: 'Les bêtes, avec autant de détails ?', reponses: ['Oui, comme les gens', 'Non, elles sont bien comme ça'] },
  { cle: 'loin', texte: 'De loin, quand on ne voit plus les détails :', reponses: ['Des gens plus simples, pour garder le jeu fluide', 'Toujours tous les détails'] },
];
let choix = { rep: [0, 0, 0], avis: {} as Record<string, string>, notes: {} as Record<string, string>, note: '' };
try { choix = { ...choix, ...JSON.parse(localStorage.getItem('vue-en-biais-4') ?? '{}') }; } catch { /* rien de gardé */ }
const camera: Camera = { cx: 11.4, cy: 8.2, echelle: 20 };
let tourne = 0;
let [toits, nuit] = [false, false];
let sale = true;
const garder = (): void => { try { localStorage.setItem('vue-en-biais-4', JSON.stringify(choix)); } catch { /* tant pis */ } };

const moteur = creerMoteur(gauche, { memoireMo: 64 });
let vue: ReturnType<typeof creerVue> | null = null;
const etats = [15, 23].map((heure): EtatJeu => ({ ...ETAT_ESSAI, horloge: { heure, vitesse: 0 } }));
const affichages = [ETAT_ESSAI.maisons.map((m) => m.id), []].map((toitsOuverts): Affichage => ({ grille: false, marques: [], toitsOuverts }));
const calque = $<HTMLCanvasElement>('#calque');
const ENVS = [15, 23].map((h) => envPourHeure(h));
let grand: HTMLElement | null = null;
const taille = { l: 0, h: 0 };
function mesurer(): void {
  const avant = taille.l;
  for (const c of [gauche, droite]) {
    const tel = c.parentElement!, [l, h] = [tel.clientWidth, tel.clientHeight], k = Math.min(2, devicePixelRatio);
    if (!l) continue;
    c.style.width = `${l}px`; c.style.height = `${h}px`;
    if (c === gauche) { calque.width = Math.round(l * k); calque.height = Math.round(h * k); calque.style.width = `${l}px`; calque.style.height = `${h}px`; }
    if (c === gauche) moteur.redimensionner(l, h, k); else vue?.tailler(l, h, k);
    if (!grand || tel.parentElement === grand) Object.assign(taille, { l, h });
  }
  if (avant) camera.echelle *= taille.l / avant; else camera.echelle = taille.l / 13;
  sale = true;
}
const v = (): typeof VUE => ({ ...VUE, tour: VUE.tour + tourne });
let derniere = 0;
/** À gauche, les mêmes gens et les mêmes bêtes, avec les dessins du jeu. La nuit, la couleur du soir se pose sur eux seuls. */
function passants(t: number): void {
  const c = calque.getContext('2d')!, k = calque.width / (parseFloat(calque.style.width) || 1), e = camera.echelle * k, env = ENVS[+nuit]!;
  c.setTransform(1, 0, 0, 1, 0, 0); c.globalCompositeOperation = 'source-over'; c.globalAlpha = 1;
  c.clearRect(0, 0, calque.width, calque.height);
  c.setTransform(e, 0, 0, e, calque.width / 2 - camera.cx * e, calque.height / 2 - camera.cy * e);
  peindreDuDessus(c, { ...env, pxParM: e, temps: t }, t);
  if (!nuit) return;
  c.setTransform(1, 0, 0, 1, 0, 0); c.globalCompositeOperation = 'source-atop'; c.globalAlpha = 0.62; c.fillStyle = '#232a52';
  c.fillRect(0, 0, calque.width, calque.height);
}
function image(t: number): void {
  requestAnimationFrame(image);
  // Un téléphone agrandi cache l'autre : inutile de dessiner les deux.
  const [voirG, voirD] = [!grand || grand.contains(gauche), !grand || grand.contains(droite)];
  if (voirG) moteur.rendre(etats[+nuit]!, camera, affichages[+toits]!, t / 1000);
  // Trente images par seconde suffisent aux flammes et aux pas ; un geste du doigt est suivi tout de suite.
  if (!sale && t - derniere < 32) return;
  derniere = t;
  if (voirG) passants(t / 1000);
  if (!vue || !voirD) return;
  sale = false;
  const m: Montre = { toits, nuit, murs: 1.35, style: 0, volets: choix.rep[0] === 0, temps: t / 1000 };
  vue.rendre({ ...camera, ...v() }, m);
  document.body.dataset.pret = 'oui';
}

// Un doigt promène, deux doigts zooment ; les deux téléphones se suivent.
for (const c of [gauche, droite]) {
  const doigts = new Map<number, { x: number; y: number }>();
  const glisser = (dx: number, dy: number): void => {
    const q = c === droite ? v() : { tour: 0, pente: Math.PI / 2 }, [x, y] = [dx / camera.echelle, dy / camera.echelle / Math.sin(q.pente)];
    camera.cx = Math.max(0, Math.min(20, camera.cx - x * Math.cos(q.tour) + y * Math.sin(q.tour)));
    camera.cy = Math.max(0, Math.min(20, camera.cy - x * Math.sin(q.tour) - y * Math.cos(q.tour)));
  };
  const zoomer = (k: number): void => { camera.echelle = Math.max(taille.l / 26, Math.min(320, camera.echelle * k)); sale = true; };
  c.addEventListener('pointerdown', (e) => { try { c.setPointerCapture(e.pointerId); } catch { /* doigt déjà levé */ } doigts.set(e.pointerId, { x: e.clientX, y: e.clientY }); });
  for (const n of ['pointerup', 'pointercancel'] as const) c.addEventListener(n, (e) => doigts.delete(e.pointerId));
  c.addEventListener('pointermove', (e) => {
    const d = doigts.get(e.pointerId);
    if (!d) return;
    const [a, b] = [...doigts.values()], avant = b ? Math.hypot(a!.x - b.x, a!.y - b.y) : 0;
    glisser((e.clientX - d.x) / doigts.size, (e.clientY - d.y) / doigts.size);
    d.x = e.clientX; d.y = e.clientY;
    if (b && avant) zoomer(Math.hypot(a!.x - b.x, a!.y - b.y) / avant);
    sale = true;
  });
  c.addEventListener('wheel', (e) => { e.preventDefault(); zoomer(Math.exp(-e.deltaY * 0.0012)); }, { passive: false });
}

const resume = (): string[] => {
  const de = (a: string | undefined): typeof REFAITS => REFAITS.filter((q) => choix.avis[q.cle] === a), noms = (l: typeof REFAITS, f = (q: (typeof REFAITS)[number]): string => q.nom): string => l.map(f).join(' ; ') || 'rien';
  return [`J’accepte : ${noms(de('oui'))}`, `On change : ${noms(de('non'), (q) => q.nom + (choix.notes[q.cle]?.trim() ? ` (${choix.notes[q.cle]!.trim()})` : ''))}`, `Encore à revoir : ${noms(de(undefined))}`, ...QUESTIONS.map((q, i) => `${q.texte} ${q.reponses[choix.rep[i]!]}`)];
};
function peindre(): void {
  for (const q of REFAITS) for (const a of ['oui', 'non']) $(`#${q.cle}-${a}`).setAttribute('aria-pressed', String(choix.avis[q.cle] === a));
  for (const q of REFAITS) $(`#${q.cle}-note`).hidden = choix.avis[q.cle] !== 'non';
  $('#toits').textContent = toits ? 'Ouvrir les toits' : 'Fermer les toits';
  $('#nuit').textContent = nuit ? 'Voir le jour' : 'Voir la nuit';
  const lignes = resume();
  $('#liste').replaceChildren(...lignes.map((t) => Object.assign(document.createElement('li'), { textContent: t })));
  sale = true;
  garder();
}
$('#refaits').append(...REFAITS.map((q) => {
  const bloc = document.createElement('div'), e = (t: string, x: object): HTMLElement => Object.assign(document.createElement(t), x);
  bloc.className = 'refait';
  const bouton = (id: string, t: string, f: () => void): HTMLElement => e('button', { id: `${q.cle}-${id}`, textContent: t, onclick: f });
  const ligne = e('div', { className: 'rep' });
  ligne.append(
    bouton('voir', 'Voir', () => { agrandir($('.n')); Object.assign(camera, { cx: q.cx, cy: q.cy, echelle: (q.echelle * taille.l) / 390 }); tourne = q.tour; toits = false; peindre(); }),
    bouton('oui', 'J’accepte', () => { choix.avis[q.cle] = 'oui'; peindre(); }),
    bouton('non', 'On change', () => { choix.avis[q.cle] = 'non'; peindre(); }),
  );
  const n = e('textarea', { id: `${q.cle}-note`, value: choix.notes[q.cle] ?? '', placeholder: 'Ce qu’il faut changer', ariaLabel: `Ce qu’il faut changer : ${q.nom}` }) as HTMLTextAreaElement;
  n.oninput = () => { choix.notes[q.cle] = n.value; peindre(); };
  bloc.append(e('h3', { textContent: q.nom }), e('p', { textContent: q.dit }), ligne, n);
  return bloc;
}));
$('#questions').append(...QUESTIONS.map((q, i) => {
  const f = document.createElement('fieldset');
  f.append(Object.assign(document.createElement('legend'), { textContent: q.texte }), ...q.reponses.map((r, j) => {
    const l = document.createElement('label'), c = Object.assign(document.createElement('input'), { type: 'radio', name: q.cle, checked: choix.rep[i] === j });
    c.onchange = () => { choix.rep[i] = j; peindre(); };
    const s = Object.assign(document.createElement('span'), { textContent: `${r} ` });
    if (!j) s.append(Object.assign(document.createElement('span'), { className: 'rec', textContent: 'Recommandé' }));
    l.append(c, s);
    return l;
  }));
  return f;
}));
const note = $<HTMLTextAreaElement>('#note');
note.value = choix.note;
note.oninput = () => { choix.note = note.value; garder(); };
$('#toits').onclick = () => { toits = !toits; peindre(); };
$('#nuit').onclick = () => { nuit = !nuit; peindre(); };
document.querySelectorAll<HTMLButtonElement>('.tourner').forEach((b) => { b.onclick = () => { const de = tourne, a = de + Number(b.dataset.sens) * (Math.PI / 4), t0 = performance.now(); const pas = (): void => { const k = Math.min(1, (performance.now() - t0) / 260); tourne = de + (a - de) * (1 - (1 - k) ** 2); sale = true; if (k < 1) requestAnimationFrame(pas); }; pas(); }; });
const agrandir = (f: HTMLElement | null): void => { grand?.classList.remove('grand'); grand = f; f?.classList.add('grand'); document.body.classList.toggle('plein', !!f); $('#retour').hidden = !f; $('#commandes').classList.toggle('dessus', !!f); mesurer(); };
document.querySelectorAll<HTMLButtonElement>('.loupe').forEach((b) => { b.onclick = () => agrandir(b.closest('figure')); });
$('#retour').onclick = () => agrandir(null);
addEventListener('keydown', (e) => { if (e.key === 'Escape' && grand) agrandir(null); });
$('#copier').onclick = async () => {
  const t = ['Mes choix, la vue en biais, 4e tour', ...resume(), ...(choix.note.trim() ? [`Remarque : ${choix.note.trim()}`] : [])].join('\n'), b = $('#copier');
  try { await navigator.clipboard.writeText(t); b.textContent = 'Copié : colle-le dans la conversation'; } catch { const z = $<HTMLTextAreaElement>('#texte'); z.hidden = false; z.value = t; z.select(); b.textContent = 'Copie le texte ci-dessous'; }
  setTimeout(() => { b.textContent = 'Copier mes choix'; }, 4000);
};
addEventListener('resize', mesurer);
peindre();
mesurer();
requestAnimationFrame(image);
// La vue en biais se peint une fois l'écran affiché.
setTimeout(() => {
  try { vue = creerVue(droite, ETAT_ESSAI); mesurer(); } catch (e) { console.error(e); $('#voile').textContent = 'Ton téléphone n’arrive pas à ouvrir cette vue.'; return; }
  requestAnimationFrame(() => requestAnimationFrame(() => { $('#voile').hidden = true; }));
}, 300);
Object.assign(window, { maquette: { camera, vue: () => vue, redessiner: () => { sale = true; }, moteur } });
