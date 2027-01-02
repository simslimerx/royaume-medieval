import { ETAT_ESSAI } from '../../../src/jeu/banc/scene-essai';
import type { Affichage, Camera, EtatJeu } from '../../../src/jeu/contrat';
import { creerMoteur } from '../../../src/jeu/moteur';
import { type Montre, creerVue } from './vue';

const $ = <T extends HTMLElement>(s: string): T => document.querySelector<T>(s)!;
const gauche = $<HTMLCanvasElement>('#gauche'), droite = $<HTMLCanvasElement>('#droite');
const TOUR = -0.5;
const VERSIONS = [
  { nom: 'A. En biais, sans déformer', pente: 0.93, tour: TOUR, perspective: false },
  { nom: 'B. En biais, avec profondeur', pente: 0.93, tour: TOUR, perspective: true },
  { nom: 'C. Face à toi, sans tourner', pente: 0.93, tour: 0, perspective: false },
];
const QUESTIONS = [
  { cle: 'murs', texte: 'Toit ouvert, les murs :', reponses: ['À mi-hauteur : on voit bien dedans', 'Hauts, comme dans ton image', 'Très bas'] },
  { cle: 'tourner', texte: 'Le joueur peut-il tourner la vue ?', reponses: ['Oui, avec deux boutons', 'Non, toujours le même angle'] },
  { cle: 'ancienne', texte: 'La vue du dessus d’aujourd’hui :', reponses: ['On garde les deux, le joueur choisit', 'On la remplace'] },
];
const STYLES = ['Comme aujourd’hui', 'Plus réaliste', 'Plus cartoon'];
const MURS = [1.35, 2.1, 0.7];
let choix = { version: 0, style: 0, rep: [0, 0, 0], note: '' };
try { choix = { ...choix, ...JSON.parse(localStorage.getItem('vue-en-biais-1') ?? '{}') }; } catch { /* rien de gardé */ }
const camera: Camera = { cx: 11.4, cy: 8.2, echelle: 20 };
let tourne = 0;
let [toits, nuit] = [false, false];
let sale = true;
const garder = (): void => { try { localStorage.setItem('vue-en-biais-1', JSON.stringify(choix)); } catch { /* tant pis */ } };

const moteur = creerMoteur(gauche, { memoireMo: 64 });
let vue: ReturnType<typeof creerVue> | null = null;
const etats = [15, 23].map((heure): EtatJeu => ({ ...ETAT_ESSAI, horloge: { heure, vitesse: 0 } }));
const affichages = [ETAT_ESSAI.maisons.map((m) => m.id), []].map((toitsOuverts): Affichage => ({ grille: false, marques: [], toitsOuverts }));
let grand: HTMLElement | null = null;
const taille = { l: 0, h: 0 };
function mesurer(): void {
  const avant = taille.l;
  for (const c of [gauche, droite]) {
    const tel = c.parentElement!, [l, h] = [tel.clientWidth, tel.clientHeight], k = Math.min(2, devicePixelRatio);
    if (!l) continue;
    c.style.width = `${l}px`; c.style.height = `${h}px`;
    if (c === gauche) moteur.redimensionner(l, h, k); else vue?.tailler(l, h, k);
    if (!grand || tel.parentElement === grand) Object.assign(taille, { l, h });
  }
  if (avant) camera.echelle *= taille.l / avant; else camera.echelle = taille.l / 13;
  sale = true;
}
const v = (): { tour: number; pente: number; perspective: boolean } => { const q = VERSIONS[choix.version]!; return { ...q, tour: q.tour + tourne }; };
function image(t: number): void {
  requestAnimationFrame(image);
  moteur.rendre(etats[+nuit]!, camera, affichages[+toits]!, t / 1000);
  if (!vue || !sale) return;
  sale = false;
  const m: Montre = { toits, nuit, murs: MURS[choix.rep[0]!]!, style: choix.style };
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
  const zoomer = (k: number): void => { camera.echelle = Math.max(taille.l / 26, Math.min(130, camera.echelle * k)); sale = true; };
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

function peindre(): void {
  document.querySelectorAll<HTMLButtonElement>('#versions button').forEach((b, i) => b.setAttribute('aria-pressed', String(i === choix.version)));
  document.querySelectorAll<HTMLButtonElement>('#styles button').forEach((b, i) => b.setAttribute('aria-pressed', String(i === choix.style)));
  $('#toits').textContent = toits ? 'Ouvrir les toits' : 'Fermer les toits';
  $('#nuit').textContent = nuit ? 'Voir le jour' : 'Voir la nuit';
  const lignes = [`Vue : ${VERSIONS[choix.version]!.nom}`, `Style : ${STYLES[choix.style]}`, ...QUESTIONS.map((q, i) => `${q.texte} ${q.reponses[choix.rep[i]!]}`)];
  $('#liste').replaceChildren(...lignes.map((t) => Object.assign(document.createElement('li'), { textContent: t })));
  for (const b of document.querySelectorAll<HTMLElement>('.tourner')) b.hidden = choix.rep[1] === 1;
  sale = true;
  garder();
}
$('#versions').append(...VERSIONS.map((q, i) => {
  const b = document.createElement('button');
  b.append(q.nom);
  if (!i) b.append(Object.assign(document.createElement('span'), { className: 'rec', textContent: 'Recommandé' }));
  b.onclick = () => { choix.version = i; tourne = 0; peindre(); };
  return b;
}));
$('#styles').append(...STYLES.map((nom, i) => {
  const b = Object.assign(document.createElement('button'), { textContent: nom });
  b.onclick = () => { choix.style = i; peindre(); };
  return b;
}));
$('#questions').append(...QUESTIONS.map((q, i) => {
  const f = document.createElement('fieldset');
  f.append(Object.assign(document.createElement('legend'), { textContent: q.texte }), ...q.reponses.map((r, j) => {
    const l = document.createElement('label'), c = Object.assign(document.createElement('input'), { type: 'radio', name: q.cle, checked: choix.rep[i] === j });
    c.onchange = () => { choix.rep[i] = j; if (i === 1) tourne = 0; if (!i) toits = false; peindre(); };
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
  const t = ['Mes choix, la vue en biais', `Vue : ${VERSIONS[choix.version]!.nom}`, `Style : ${STYLES[choix.style]}`, ...QUESTIONS.map((q, i) => `${q.texte} ${q.reponses[choix.rep[i]!]}`), ...(choix.note.trim() ? [`Remarque : ${choix.note.trim()}`] : [])].join('\n'), b = $('#copier');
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
Object.assign(window, { maquette: { camera, redessiner: () => { sale = true; }, moteur } });
