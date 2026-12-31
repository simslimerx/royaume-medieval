/**
 * La page montrée au créateur : les arbres y sont peints par le vrai dessin du jeu, à l'âge et à la taille que calcule la vraie règle.
 * Assembler : node maquettes-arbres/assembler.mjs
 */
import { climatPour } from '../src/carte/saisons';
import { JOURS_ANNEE } from '../src/carte/contrat';
import { TAILLES_ARBRE } from '../src/donnees/croissance';
import { ficheExterieur } from '../src/donnees/exterieur';
import { croissanceAu, JOURS_TAILLE } from '../src/modele/croissance';
import { boisPlante } from '../src/simulation/designation';
import { ABATTAGE, FRUITIERS } from '../src/simulation/donnees/travaux';
import { enJournees } from '../src/jeu/interface/fiches';
import { chaumiere } from '../src/jeu/interface/dessinsAide';
import { creerExterieur } from '../src/rendu/exterieur';
import { creerMaison } from '../src/rendu/maison';
import { creerBranchesAuSol } from '../src/rendu/chantiers';
import { ovale, rectangle } from '../src/rendu/formes';
import { envPourHeure } from '../src/rendu/env';
import { rendreScene } from '../src/rendu/pipeline';
import { placer } from '../src/rendu/volume';
import { herbe } from '../src/rendu/textures';
import type { ObjetScene } from '../src/rendu/contrat';
import { mettreEnMurs } from '../src/modele';
import { dessinerRessource } from '../src/rendu/ressources';
import IMAGES from './images.json';

/** « 20 jours », « 1 an et demi » : à la demi-année près dès qu'il y a un an. */
function enAnnees(jours: number): string {
  if (jours < JOURS_ANNEE - 0.5) { const n = Math.round(jours); return `${n} jour${n > 1 ? 's' : ''}`; }
  const demis = Math.max(2, Math.round((jours / JOURS_ANNEE) * 2));
  const ans = Math.floor(demis / 2);
  return `${ans} an${ans > 1 ? 's' : ''}${demis % 2 ? ' et demi' : ''}`;
}

type Version = 'avant' | 'apres';
const $ = <T extends HTMLElement>(id: string): T => document.getElementById(id) as T;
const FIXE = (t: string): string => t.replace(/ ([:;?!»])/g, '\u00a0$1').replace(/« /g, '«\u00a0').replace(/(\d) (?=an|bûche|jour|h\b)/g, '$1\u00a0');

// ───────────── Les questions ─────────────
interface Question { id: string; titre: string; pourquoi: string; options: [string, string][] }
const NOMS: Record<string, string[]> = {
  simple: TAILLES_ARBRE.map((t) => t.nom),
  metier: ['Pousse', 'Plant', 'Baliveau', 'Jeune arbre', 'Grand arbre', 'Arbre adulte'],
};
const QUESTIONS: Question[] = [
  { id: 'calendrier', titre: 'Quand passe-t-il à la taille suivante ?', pourquoi: 'il grossit doucement, sans saut, et dort l’hiver comme un vrai arbre. Il est adulte au plus tard quatre ans après.', options: [['regulier', 'Peu à peu : une taille tous les 38 jours environ, rien l’hiver'], ['toujours', 'Peu à peu, l’hiver aussi'], ['printemps', 'D’un coup, au changement de saison']] },
  { id: 'fruits', titre: 'Un pommier encore jeune donne-t-il des fruits ?', pourquoi: 'on voit les premières pommes à la quatrième taille, un peu après deux ans, et la récolte grandit avec lui.', options: [['quatre', 'Rien avant la 4e taille, puis de plus en plus'], ['adulte', 'Rien avant qu’il soit adulte'], ['an', 'Toute la récolte dès un an, comme aujourd’hui']] },
  { id: 'batir', titre: 'Bâtir tout près d’un arbre qui va grossir ?', pourquoi: 'comme aujourd’hui, les branches passent au-dessus du toit. Le jeu garde libre la place du tronc adulte, moins d’un pas : l’arbre ne finit jamais dans un mur.', options: [['permis', 'Oui, seul le tronc garde sa place'], ['refus', 'Non, garder libre toute la place de l’arbre adulte'], ['arret', 'Oui, mais l’arbre s’arrête alors de grossir']] },
  { id: 'branches', titre: 'Combien de branches à ramasser la quatrième année ?', pourquoi: 'tu as dit 4 une fois adulte : la quatrième branche marque ce moment.', options: [['trois', 'Encore 3, puis 4 une fois adulte'], ['quatre', '4 dès le début de la quatrième année']] },
  { id: 'noms', titre: 'Le nom des six tailles ?', pourquoi: 'ces mots se comprennent sans connaître la forêt.', options: [['simple', NOMS['simple']!.join(', ')], ['metier', NOMS['metier']!.join(', ')], ['age', 'Pas de nom, seulement son âge']] },
];
const choix: Record<string, string> = Object.fromEntries(QUESTIONS.map((q) => [q.id, q.options[0]![0]]));

// ───────────── L'état de la page ─────────────
const TYPES = ['chene', 'pommier', 'sapin', 'bouleau', 'hetre', 'cerisier', 'saule', 'pin', 'olivier', 'arbre_bleu'];
const SAISONS = [['printemps', 'Printemps', 6], ['ete', 'Été', 19], ['automne', 'Automne', 34], ['hiver', 'Hiver', 43]] as const;
const s = { age: 1, type: 'chene', saison: 'ete', maison: false, vue: 'arbre', bulle: { avant: '', apres: '' } as Record<Version, string>, vise: '' };
const PLANTE = 6;
const nom = (): string => ficheExterieur(s.type)!.nom;

/** Bûches, branches et mots de chaque version, à cet âge. */
function lire(v: Version) {
  const jours = s.age * JOURS_ANNEE;
  let c = croissanceAu(PLANTE, PLANTE + jours);
  if (choix['calendrier'] === 'toujours' || choix['calendrier'] === 'printemps') {
    // Les mêmes tailles, réparties sur l'année entière : à égale distance, ou au premier changement de saison qui suit.
    const pas = (4 * JOURS_ANNEE) / 5;
    const paliers = choix['calendrier'] === 'toujours' ? [0, 1, 2, 3, 4, 5].map((k) => k * pas) : [0, 32, 80, 116, 164, 192];
    const taille = paliers.filter((p) => jours >= p - 1e-6).length;
    const [a, b] = [TAILLES_ARBRE[taille - 1]!, TAILLES_ARBRE[Math.min(5, taille)]!];
    const part = taille > 5 || choix['calendrier'] === 'printemps' ? 0 : Math.floor(((jours - paliers[taille - 1]!) / pas) * 4) / 4;
    c = { ...c, taille, fiche: a, couronne: a.couronne + (b.couronne - a.couronne) * part, adulte: Math.max(0, 4 * JOURS_ANNEE - jours) };
  }
  const e = { type: s.type };
  const [plein, fruitier] = [boisPlante(e, null), Object.hasOwn(FRUITIERS, s.type)];
  if (v === 'avant') return { c: null, bois: plein, plein, branches: fruitier && jours < 48 ? 0 : 4, souche: 1, dits: [] as string[], fruits: fruitier ? (jours < 48 ? 0 : FRUITIERS[s.type]!.paniers) : null };
  const adulte = c.taille === 6;
  const part = adulte ? 1 : choix['fruits'] === 'quatre' ? c.fiche.fruits : choix['fruits'] === 'an' ? Number(jours >= 48) : 0;
  const branches = adulte || (choix['branches'] === 'quatre' && s.age >= 3) ? 4 : Math.min(3, 1 + Math.floor(s.age + 1e-9));
  const mot = choix['noms'] === 'age' ? '' : NOMS[choix['noms']!]![c.taille - 1]!;
  const plante = jours < 1 ? 'planté aujourd’hui' : `planté il y a ${enAnnees(jours)}`;
  const dits = [mot ? `${mot}, ${plante}` : `P${plante.slice(1)}`, ...(adulte ? [] : [`Adulte dans ${enAnnees(Math.max(1, c.adulte))} : ${plein} bûches`]), ...(fruitier && !part ? ['Pas encore de fruits'] : [])];
  return { c, bois: Math.round(plein * c.fiche.bois), plein, branches, souche: c.fiche.souche ? 1 : 0, dits, fruits: fruitier ? Math.round(FRUITIERS[s.type]!.paniers * part) : null, part };
}

// ───────────── Le dessin ─────────────
const LARGE = 11;
const fonds = new Map<string, HTMLCanvasElement>();
const maison = mettreEnMurs({ version: 6, terrain: { largeur: 60, hauteur: 60, graine: 1 }, maisons: [chaumiere(-4.35, 0.6, 5, 4.6)], meubles: [], exterieurs: [], traces: [], horloge: { heure: 11, vitesse: 0 } } as never).maisons[0]!;
const CENTRE = { x: maison.x + 5 + 0.45, y: maison.y + 1.7 };
function peindre(canevas: HTMLCanvasElement, v: Version): void {
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  const [w, h] = [360 * dpr, 700 * dpr];
  if (canevas.width !== w) [canevas.width, canevas.height] = [w, h];
  const e = w / LARGE;
  const climat = climatPour(JOURS_ANNEE + SAISONS.find((x) => x[0] === s.saison)![2]);
  const env = envPourHeure(14, { climat, pxParM: e } as never);
  const vue = { cx: CENTRE.x, cy: CENTRE.y - 2.4, echelle: e, px: 0, py: 0, largeur: w, hauteur: h };
  const cle = `${s.saison}|${s.maison}|${w}`;
  let fond = fonds.get(cle);
  if (!fond) {
    fond = document.createElement('canvas');
    [fond.width, fond.height] = [w, h];
    const sol: ObjetScene = { couche: 'sol', dessiner(ctx) {
      herbe(ctx, rectangle(vue.cx, vue.cy, 13, 24), { graine: 2 });
      if (climat.neige) { ctx.fillStyle = `rgba(236,241,248,${climat.neige * 0.88})`; ctx.fillRect(vue.cx - 7, vue.cy - 13, 14, 26); }
    } };
    rendreScene(fond.getContext('2d')!, [sol, ...(s.maison ? creerMaison(maison, { opaciteToit: 1 } as never) : [])], env, vue);
    fonds.set(cle, fond);
  }
  const l = lire(v);
  const jeune = l.c && l.c.taille < 6 ? { taille: choix['fruits'] === 'adulte' ? Math.min(3, l.c.taille) : l.c.taille, couronne: l.c.couronne } : undefined;
  const ctx = canevas.getContext('2d')!;
  // Une seule scène : la maison, l'arbre et leurs ombres se mêlent comme dans le jeu.
  const R = (ficheExterieur(s.type) as { rayon: number }).rayon;
  const objets: ObjetScene[] = [
    { couche: 'sol', dessiner: (c) => { c.save(); c.setTransform(1, 0, 0, 1, 0, 0); c.drawImage(fond!, 0, 0); c.restore(); } },
    ...(l.branches ? creerBranchesAuSol(5, { reste: l.branches / 4, rayon: R * (jeune?.couronne ?? 1), essence: s.type }).map((o) => placer(o, CENTRE.x, CENTRE.y, 0.5)) : []),
    ...creerExterieur(s.type, CENTRE.x, CENTRE.y, 0.4, { graine: 7, modele: s.type === 'cerisier' ? 1 : 0, ...(jeune && { jeune }) }),
  ];
  rendreScene(ctx, objets, env, vue);
  // Ce que l'on touche est entouré, comme dans le jeu.
  ctx.setTransform(e, 0, 0, e, w / 2 - vue.cx * e, h / 2 - vue.cy * e);
  const r = Math.max(R * (jeune?.couronne ?? 1), 0.6);
  for (const [ep, teinte, tiret] of [[0.09, '#2a1a16', 0], [0.05, '#f4c84a', 0.22]] as const) {
    ctx.beginPath(); ctx.arc(CENTRE.x, CENTRE.y, r, 0, 7); ctx.setLineDash(tiret ? [tiret, 0.07] : []); ctx.strokeStyle = teinte; ctx.lineWidth = ep; ctx.stroke();
  }
  ctx.setLineDash([]); ctx.setTransform(1, 0, 0, 1, 0, 0);
}
void ovale;

// ───────────── Le petit menu ─────────────
const imageBois = (() => { const c = document.createElement('canvas'); c.width = c.height = 78; try { (dessinerRessource as (...a: unknown[]) => void)(c.getContext('2d'), 'bois', 78); } catch { /* sans image */ } return c.toDataURL(); })();
const DOIGT = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M9 13.500V5.200a1.600 1.600 0 0 1 3.200 0V11M12.200 10.500a1.500 1.500 0 0 1 3 0v1M15.200 11.500a1.500 1.500 0 0 1 3 0V15.500c0 3.500-2 5.500-5.200 5.500-2.600 0-4-1.200-5.200-3.300L5 13.600c-.8-1.500 1-2.800 2.200-1.500L9 14M5.500 5.500l-2-1M6.200 2.500l-1-1.500M15.500 5.500l2-1"/></svg>';
const buches = (n: number): string => (n ? `${n} bûche${n > 1 ? 's' : ''}` : 'aucune bûche');
/** Ce que le jeu annonce pour un personnage ordinaire. */
const heures = (n: number): string => (n ? `${Math.max(1, Math.round((n * 26) / 31))} h` : 'moins d’une heure');
const temps = (n: number): string => (n ? enJournees(n * ABATTAGE.heuresParBuche) : 'un petit moment');
function menu(v: Version): string {
  const l = lire(v);
  const crans = [
    ...(l.fruits && s.saison === (FRUITIERS[s.type]!.saison) ? [['cueillir', DOIGT, 'Cueillir les fruits', `${l.fruits} panier${l.fruits > 1 ? 's' : ''}`]] : []),
    ['couper', l.bois ? `<img src="${imageBois}" alt="">` : DOIGT, 'Couper', `${buches(l.bois)}, ${heures(l.bois)}`],
    ...(l.branches ? [['branches', `<img src="${imageBois}" alt="">`, 'Branches', `${buches(l.branches)}, ${2 * l.branches} h`]] : []),
  ];
  return `<div class="roulette" role="group" aria-label="${nom()}"><div class="tete"><b>${nom()}</b>${l.dits.map((d) => `<span>${FIXE(d)}</span>`).join('')}</div>${crans.map(([id, dessin, titre, sous]) => `<button type="button" class="cran${s.vise === `${v}/${id}` ? ' vise' : ''}" data-cran="${id}">${dessin}<span><b>${titre}</b><span>${FIXE(sous!)}</span></span></button>`).join('')}</div>`;
}
const tels = Object.fromEntries((['avant', 'apres'] as const).map((v) => [v, document.querySelector<HTMLElement>(`[data-v=${v}] .tel`)!])) as Record<Version, HTMLElement>;
for (const v of ['avant', 'apres'] as const) {
  tels[v].innerHTML = '<canvas></canvas><img class="plein" alt="" hidden><div class="barre-h"><img alt=""><span></span></div><div class="menu"></div><p class="bulle" hidden></p><img class="barre-b" alt="">';
  tels[v].querySelector<HTMLImageElement>('.barre-h img')!.src = IMAGES.haut;
  tels[v].querySelector<HTMLImageElement>('.barre-b')!.src = IMAGES.bas;
  const plein = tels[v].querySelector<HTMLImageElement>('.plein')!;
  plein.src = v === 'avant' ? IMAGES.tiroirAvant : IMAGES.tiroirApres;
  plein.alt = v === 'avant' ? 'Construire, Arbres, Chêne : 2 jours environ' : 'Construire, Arbres, Chêne : 2 jours environ. Il sera adulte dans 4 ans.';
}

// ───────────── Tout redessiner ─────────────
let demande = 0;
let avantPeint = '';
function voir(): void {
  cancelAnimationFrame(demande);
  demande = requestAnimationFrame(() => {
    const l = lire('apres');
    $('age-dit').textContent = s.age < 0.02 ? 'planté aujourd’hui' : FIXE(enAnnees(s.age * JOURS_ANNEE));
    [...$('tailles').children].forEach((b, i) => { b.textContent = NOMS[choix['noms']!]?.[i] ?? `Taille ${i + 1}`; b.setAttribute('aria-pressed', String(i + 1 === l.c!.taille)); });
    for (const g of ['saisons', 'vues'] as const) for (const b of $(g).children) b.setAttribute('aria-pressed', String((b as HTMLElement).dataset['v'] === (g === 'saisons' ? s.saison : s.vue)));
    const arbre = s.vue === 'arbre';
    for (const v of ['avant', 'apres'] as const) {
      const t = tels[v];
      t.querySelector<HTMLElement>('.plein')!.hidden = arbre;
      for (const q of ['canvas', '.barre-h', '.menu', '.barre-b']) t.querySelector<HTMLElement>(q)!.style.display = arbre ? '' : 'none';
      const bulle = t.querySelector<HTMLElement>('.bulle')!;
      bulle.hidden = !arbre || !s.bulle[v];
      bulle.textContent = FIXE(s.bulle[v]);
      if (!arbre) continue;
      t.querySelector('.barre-h span')!.innerHTML = `<b>14 h 00</b>${SAISONS.find((x) => x[0] === s.saison)![1]}, an ${2 + Math.floor(s.age)}`;
      t.querySelector('.menu')!.innerHTML = menu(v);
      const cle = JSON.stringify([s.type, s.saison, s.maison, lire('avant').branches]);
      if (v === 'avant' && cle === avantPeint) continue;
      if (v === 'avant') avantPeint = cle;
      peindre(t.querySelector('canvas')!, v);
    }
    const a = lire('avant');
    const lignes: [string, string, string][] = [
      ['Coupé maintenant', buches(a.bois), buches(l.bois)],
      ['Pour l’abattre', temps(a.bois), temps(l.bois)],
      ['Branches à son pied', String(a.branches), String(l.branches)],
      ...(a.fruits === null ? [] : [['Récolte de l’année', a.fruits ? `${a.fruits} paniers` : 'rien', l.fruits ? `${l.fruits} panier${l.fruits > 1 ? 's' : ''}` : 'rien'] as [string, string, string]]),
      ['Souche', 'oui', l.souche ? 'oui' : 'non'],
    ];
    $('bilan').querySelector('tbody')!.innerHTML = lignes.map(([t, x, y]) => `<tr><th scope="row">${t}</th><td>${FIXE(x)}</td><td>${FIXE(y)}</td></tr>`).join('');
  });
}
function mesChoix(): [string, string][] {
  return QUESTIONS.map((q) => [q.titre, q.options.find(([id]) => id === choix[q.id])![1]]);
}
const texteChoix = (): string => `Mes choix, les arbres qui grandissent\nVersion : la proposée\n${mesChoix().map(([t, r]) => `- ${t} ${r}`).join('\n')}`;
function voirChoix(): void {
  $('mes-choix').innerHTML = [['Version retenue', 'La proposée'], ...mesChoix()].map(([t, r]) => `<div><dt>${FIXE(t!)}</dt><dd>${FIXE(r!)}</dd></div>`).join('');
  $<HTMLTextAreaElement>('copie').value = texteChoix();
  $('copie-dit').textContent = '';
}

// ───────────── Les commandes ─────────────
$('type').innerHTML = TYPES.map((t) => `<option value="${t}">${ficheExterieur(t)!.nom}</option>`).join('');
$('saisons').innerHTML = SAISONS.map(([id, n]) => `<button type="button" data-v="${id}">${n}</button>`).join('');
$('vues').innerHTML = '<button type="button" data-v="arbre">Sur la carte</button><button type="button" data-v="planter">Avant de planter</button>';
$('tailles').innerHTML = TAILLES_ARBRE.map(() => '<button type="button"></button>').join('');
$('questions').innerHTML = QUESTIONS.map((q) => `<fieldset><legend>${FIXE(q.titre)}</legend><p class="pourquoi"><b>Pourquoi${'\u00a0'}:</b> ${FIXE(q.pourquoi)}</p>${q.options.map(([id, t], i) => `<label class="option${i ? '' : ' conseil'}"><input type="radio" name="${q.id}" id="q-${q.id}-${id}" value="${id}"${i ? '' : ' checked'}><span>${FIXE(t)}${i ? '' : ' <em>Recommandé</em>'}</span></label>`).join('')}</fieldset>`).join('');
const age = $<HTMLInputElement>('age');
const reglerAge = (a: number): void => { s.age = a; age.value = String(a); s.bulle = { avant: '', apres: '' }; s.vise = ''; voir(); };
age.addEventListener('input', () => { arreter(); reglerAge(Number(age.value)); });
[...$('tailles').children].forEach((b, i) => b.addEventListener('click', () => {
  arreter();
  let a = 0;
  while (a < 4 && (s.age = a, lire('apres').c!.taille) < i + 1) a += 0.01;
  reglerAge(Math.min(4, Math.round(a * 100) / 100));
}));
let joue = 0;
function arreter(): void { cancelAnimationFrame(joue); joue = 0; $('jouer').textContent = 'Faire passer 4 ans'; }
$('jouer').addEventListener('click', () => {
  if (joue) return arreter();
  const [de, t0] = [s.age >= 3.99 ? 0 : s.age, performance.now()];
  $('jouer').textContent = 'Arrêter';
  const pas = (t: number): void => { const a = Math.min(4, de + (t - t0) / 2500); reglerAge(a); if (a >= 4) arreter(); else joue = requestAnimationFrame(pas); };
  joue = requestAnimationFrame(pas);
});
$('type').addEventListener('change', () => { s.type = $<HTMLSelectElement>('type').value; reglerAge(s.age); });
$('maison').addEventListener('change', () => { s.maison = $<HTMLInputElement>('maison').checked; voir(); });
for (const g of ['saisons', 'vues'] as const) $(g).addEventListener('click', (ev) => { const v = (ev.target as HTMLElement).dataset['v']; if (!v) return; if (g === 'saisons') s.saison = v; else s.vue = v; voir(); });
$('questions').addEventListener('change', (ev) => { const i = ev.target as HTMLInputElement; choix[i.name] = i.value; voirChoix(); voir(); });
$('questions').addEventListener('submit', (ev) => ev.preventDefault());
$('copier').addEventListener('click', () => {
  const dire = (t: string): void => { $('copie-dit').textContent = t; };
  const main = (): void => { const c = $<HTMLTextAreaElement>('copie'); c.hidden = false; c.focus(); c.select(); dire('Tout est sélectionné : copie-le.'); };
  if (!navigator.clipboard) return main();
  navigator.clipboard.writeText(texteChoix()).then(() => dire('Copié. Colle-le dans la conversation.'), main);
});

// ───────────── Les deux téléphones, et celui qu'on agrandit ─────────────
const cadres = [...document.querySelectorAll<HTMLElement>('.cadre')];
let agrandi: { tel: HTMLElement; chez: HTMLElement } | null = null;
function placerTels(): void {
  for (const c of cadres) { const t = c.querySelector<HTMLElement>('.tel'); if (t) t.style.transform = `scale(${c.clientWidth / 360})`; }
  if (!agrandi) return;
  const p = document.querySelector<HTMLElement>('.place-grande')!;
  // Téléphone couché : toute la largeur utile, et l'on fait glisser.
  const k = Math.max(Math.min(1.5, (window.innerWidth - 12) / 360, (window.innerHeight - 64) / 700), Math.min(1.1, (window.innerWidth - 12) / 360) * Number(window.innerHeight < 520));
  p.style.width = `${360 * k}px`; p.style.height = `${700 * k}px`;
  agrandi.tel.style.transform = `scale(${k})`;
}
function reduire(): void {
  if (!agrandi) return;
  agrandi.chez.append(agrandi.tel); agrandi = null; $('grand').hidden = true; placerTels();
}
for (const c of cadres) c.addEventListener('click', (ev) => {
  const v = c.closest<HTMLElement>('.version')!.dataset['v'] as Version;
  // Assez grand pour y toucher : le menu répond sur place. Trop petit : on l'agrandit d'abord.
  if (c.clientWidth >= 300 && (ev.target as HTMLElement).closest('.cran')) return toucher(v, ev.target as HTMLElement);
  agrandi = { tel: c.querySelector('.tel')!, chez: c };
  $('grand').hidden = false;
  document.querySelector('.place-grande')!.append(agrandi.tel);
  placerTels(); $('reduire').focus();
});
function toucher(v: Version, cible: HTMLElement): void {
  const id = cible.closest<HTMLElement>('.cran')?.dataset['cran'];
  if (!id) return;
  const l = lire(v);
  s.vise = `${v}/${id}`;
  s.bulle[v] = id === 'couper' ? (l.bois ? `Il va le couper : ${buches(l.bois)}, en trois fois${l.souche ? ', et une souche' : ''}.` : 'Il va l’arracher. Tu perds la pousse, sans rien gagner.') : id === 'branches' ? `Il va ramasser ${l.branches} branche${l.branches > 1 ? 's' : ''}. Il en retombera dans 4 jours.` : `Il va cueillir ${l.fruits} panier${l.fruits! > 1 ? 's' : ''} de fruits.`;
  voir();
}
$('grand').addEventListener('click', (ev) => {
  const t = ev.target as HTMLElement;
  if (agrandi && t.closest('.cran')) return toucher(agrandi.chez.closest<HTMLElement>('.version')!.dataset['v'] as Version, t);
  if (t.id === 'reduire' || t.id === 'grand') reduire();
});
addEventListener('keydown', (ev) => { if (ev.key === 'Escape') reduire(); });
addEventListener('resize', placerTels);
void JOURS_TAILLE;
placerTels(); voirChoix(); voir();
