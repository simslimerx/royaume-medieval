import './jeu/interface/styles/jeu.css';
import { climatPour } from './carte';
import { type ResultatDetaille, agrandirTerrain, boiteTerrain, brancherCarte, casesDuPinceau, casesPinceauSol, debroussailler, nouvellePartieCarte, peindreSol, planToutFait, poserExterieur, poserPlan } from './modele';
import { chargerCarte, generateurPret } from './jeu/moteur';
import { type Application, creerApplication } from './jeu/interface/application';
import { Partie } from './jeu/interface/magasin';
import { peupler } from './jeu/interface/morceaux';
import type { EtatJeu } from './jeu/contrat';
import type { Vec } from './rendu/contrat';
import { type Batie, HAUTEUR, type Image, batir, nomNiveau } from './etages-dessin';

/** MAQUETTE. Le vrai jeu, sur un pays d'exemple ; du côté « nouveau », les étages sont peints par-dessus la carte. Rien n'est enregistré. */
const racine = document.querySelector<HTMLElement>('#jeu')!;
const attendre = (ms: number): Promise<void> => new Promise((r) => setTimeout(r, ms));
let app: Application;
let maisons: Batie[] = [];
let regard = 1;
let signe = 'lucarnes';
let nouveau = false;
let n = 0;
let choisie = '';
const TYPES = ['maison_artisan', 'tour_octogonale', 'chaumiere_simple'] as const;

function pays(): EtatJeu {
  let e = nouvellePartieCarte({ taille: 'petite', graine: 2136 });
  const b = boiteTerrain(e);
  const o = { x: Math.round((b.x0 + b.x1) / 2), y: Math.round((b.y0 + b.y1) / 2) + 7 };
  const fait = (r: ResultatDetaille, quoi: string): void => { if (r.ok) e = r.etat; else console.warn('PAYS', quoi, r.raison); };
  const en = (x: number, y: number): Vec => ({ x: o.x + x, y: o.y + y });
  for (const y of [-18, -9, 0, 9, 18]) { const t = [en(0, 0), en(0, y), en(-18, y), en(18, y)]; const l = agrandirTerrain(e, casesDuPinceau(e, t, 5)); if (l.ok) e = l.etat; const d = debroussailler(e, casesDuPinceau(e, [en(-18, y), en(18, y)], 5)); if (d.ok) e = d.etat; }
  const rue = [en(-16, 4.5), en(16, 4.5)];
  fait(peindreSol(e, casesPinceauSol(e, rue, 2), 'gravier', { trait: rue, largeur: 2 }), 'rue');
  const lieux: Record<(typeof TYPES)[number], Vec> = { maison_artisan: en(-3.5, -3.5), tour_octogonale: en(5.5, -2.5), chaumiere_simple: en(-3, 9.5) };
  for (const t of TYPES) fait(poserPlan(e, planToutFait(t)!, lieux[t]), t);
  for (const [type, x, y] of [['pommier', 5.5, 9.5], ['massif_fleurs', 2, 1.5], ['puits', 1.8, 8.5], ['pommier', -7.5, 12.5], ['cerisier', 5, -9]] as const) fait(poserExterieur(e, { type, point: en(x, y) }), type);
  return { ...peupler(e), horloge: { ...e.horloge, heure: 13, vitesse: 0 } };
}

// ── La colonne des étages, dans l'habit de celle de la mine, et les planches de la version 4 ──
const toile = document.createElement('canvas');
toile.style.cssText = 'position:absolute;inset:0;width:100%;height:100%;pointer-events:none';
const colonne = document.createElement('div');
colonne.className = 'etages';
const planches = document.createElement('div');
planches.style.cssText = 'position:absolute;left:8px;right:8px;bottom:84px;display:flex;gap:8px;justify-content:center;z-index:2';
const titre = document.createElement('div');
titre.style.cssText = 'position:absolute;left:50%;transform:translateX(-50%);top:150px;background:#2a1a16e6;color:#fff3d6;border-radius:18px;padding:6px 14px;font:600 16px/1.2 system-ui,sans-serif;white-space:nowrap;pointer-events:none';
const etiquette = (x: number): string => (x === 2 ? 'G' : x < 0 ? `−${-x}` : String(x));
const ouverte = (): Batie | undefined => (nouveau ? maisons.find((m) => m.id === choisie && app.session.toits.has(m.id)) : undefined);
function aller(x: number): void { n = x; habiller(); }
function habiller(): void {
  const m = ouverte();
  racine.classList.toggle('planches', !!m && regard === 4);
  colonne.hidden = !m || regard === 4;
  planches.hidden = !m || regard !== 4;
  titre.hidden = !m;
  if (!m) return;
  titre.textContent = regard === 5 && n ? { 1: 'Tout le village : les étages', 2: 'Tout le village : les greniers', [-1]: 'Tout le village : les caves' }[n]! : nomNiveau(m.type, n);
  colonne.replaceChildren(...m.niveaux.map((x) => { const b = document.createElement('button'); b.className = 'niveau'; b.type = 'button'; b.textContent = etiquette(x); b.setAttribute('aria-pressed', String(x === n)); b.setAttribute('aria-label', nomNiveau(m.type, x)); b.onclick = () => aller(x); return b; }));
  planches.replaceChildren(...m.niveaux.map((x) => {
    const b = document.createElement('button'); b.type = 'button'; b.onclick = () => aller(x); b.setAttribute('aria-pressed', String(x === n));
    b.style.cssText = `flex:0 1 88px;min-width:0;padding:4px;border-radius:12px;border:3px solid ${x === n ? '#b3261c' : '#2a1a16'};background:#efdfba;color:#2a1a16;font:600 13px/1.2 system-ui,sans-serif`;
    const i = m.etages.get(x)!; const c = document.createElement('canvas'); c.width = 160; c.height = 150; c.style.cssText = 'display:block;width:100%';
    const z = Math.min(160 / i.l, 150 / i.h) * 1.35; c.getContext('2d')!.drawImage(i.c, 80 - (i.l * z) / 2, 75 - (i.h * z) / 2, i.l * z, i.h * z);
    b.append(c, nomNiveau(m.type, x)); return b;
  }));
}

const habit = document.createElement('style');
habit.textContent = '.annonces,.fluidite,.invite,.rangee-vie>:not(:first-child),.avis{display:none!important}.planches .petite-carte{display:none!important}.etages[hidden]{display:none}';
document.head.append(habit);

let cle = '';
function peindre(): void {
  requestAnimationFrame(peindre);
  if (!app) return;
  const { camera, toits } = app.session;
  const scene = racine.querySelector<HTMLCanvasElement>('canvas.scene')!;
  // Une maison vient d'être ouverte ou refermée d'un toucher.
  if (nouveau && !toits.has(choisie)) { const m = maisons.find((x) => toits.has(x.id)); choisie = m?.id ?? ''; n = 0; habiller(); }
  const v = camera.vue;
  const k = JSON.stringify([v.cx, v.cy, v.echelle, camera.largeur, camera.hauteur, n, regard, signe, choisie, [...toits], nouveau]);
  if (k === cle) return;
  cle = k;
  const r = Math.min(2, devicePixelRatio || 1);
  toile.width = camera.largeur * r; toile.height = camera.hauteur * r;
  const c = toile.getContext('2d')!;
  scene.style.filter = '';
  if (!nouveau) return;
  const poser = (i: Image, z = 1, centre: Vec = { x: 0, y: 0 }, a = 1): void => {
    const p = camera.versEcran({ x: centre.x + (i.x - centre.x) * z, y: centre.y + (i.y - centre.y) * z });
    c.globalAlpha = a; c.drawImage(i.c, p.x, p.y, i.l * v.echelle * z, i.h * v.echelle * z); c.globalAlpha = 1;
  };
  const voile = (t: string): void => { c.fillStyle = t; c.fillRect(0, 0, camera.largeur, camera.hauteur); };
  const silhouette = (m: Batie, z: number, t: string, flou: number, dx = 0, dy = 0): void => {
    c.save(); c.fillStyle = t; c.filter = flou ? `blur(${flou * r}px)` : 'none'; c.beginPath();
    m.contour.forEach((q, i) => { const p = camera.versEcran({ x: m.centre.x + (q.x - m.centre.x) * z + dx, y: m.centre.y + (q.y - m.centre.y) * z + dy }); if (i) c.lineTo(p.x, p.y); else c.moveTo(p.x, p.y); });
    c.closePath(); c.fill(); c.restore();
  };
  c.setTransform(r, 0, 0, r, 0, 0);
  const m = ouverte();
  const signer = (x: Batie): void => {
    poser(x.signes[signe]!);
    if (signe !== 'pastille') return;
    const p = camera.versEcran({ x: x.boite.x1 - 0.3, y: x.boite.y0 + 0.2 });
    c.fillStyle = '#f5ecd2'; c.strokeStyle = '#2a1a16'; c.lineWidth = 2; c.beginPath(); c.roundRect(p.x - 22, p.y - 14, 44, 28, 14); c.fill(); c.stroke();
    c.fillStyle = '#2a1a16'; c.font = '700 15px system-ui,sans-serif'; c.textBaseline = 'middle'; c.fillText('2', p.x + 4, p.y + 1);
    c.beginPath(); for (let i = 0; i < 3; i++) c.rect(p.x - 15 + i * 5, p.y + 3 - i * 4, 5, 3 + i * 4); c.fill();
  };
  for (const x of maisons) if (!toits.has(x.id)) signer(x);
  if (!m) return;
  if (n === 0) {
    if (regard === 4) { voile('#160e0c9c'); poser(m.etages.get(0)!); } else poser(m.escalier!);
    return;
  }
  const la = m.etages.get(n)!;
  if (regard === 1) {
    voile(n > 0 ? '#160e0ca6' : '#0b0708e8');
    poser(la);
  } else if (regard === 2) {
    // On est plus haut : le sol est plus loin, un peu flou, et l'étage plus près de l'œil. Sous terre, l'inverse : un trou dans le pays.
    if (n > 0) { scene.style.filter = `blur(${n * 1.1}px) saturate(.85) brightness(1.06)`; voile('#dfe9f033'); silhouette(m, 1 + 0.07 * n, '#1a103080', 10, 0.5 * n, 0.6 * n); poser(la, 1 + 0.07 * n, m.centre); }
    else { silhouette(m, 1.1, '#5b3d26', 0); silhouette(m, 1.05, '#1a0f0b', 0); poser(la, 0.92, m.centre); }
  } else if (regard === 3) {
    // Le dessous reste deviné, en pâle, à travers l'étage.
    if (n > 0) { voile('#efdfba55'); poser(la); if (n > 1) poser(m.etages.get(n - 1)!, 1, undefined, 0.3); else poser(m.etages.get(0)!, 1, undefined, 0.3); }
    else { voile('#160e0c8c'); poser(la); poser(m.etages.get(0)!, 1, undefined, 0.25); }
  } else if (regard === 4) {
    voile('#160e0c9c'); poser(la);
  } else if (regard === 6) {
    // Rien ne change autour : l'étage prend la place du toit, avec une ombre de sa hauteur.
    if (n > 0) silhouette(m, 1.01, '#1a103070', 5, 0.35 * n, 0.45 * n);
    poser(la);
  } else if (regard === 7) {
    // Le toit ne s'ouvre qu'autour de celui que l'on suit.
    const q = camera.versEcran({ x: m.boite.x0 + 2.6, y: m.boite.y0 + 2.5 });
    const rayon = 3.1 * v.echelle;
    poser(m.toit);
    const g = c.createRadialGradient(q.x, q.y, 0, q.x, q.y, rayon);
    for (const [p, a] of [[0, 1], [0.8, 1], [1, 0]] as const) g.addColorStop(p, `rgba(0,0,0,${a})`);
    const t = document.createElement('canvas'); t.width = toile.width; t.height = toile.height;
    const k2 = t.getContext('2d')!; k2.setTransform(r, 0, 0, r, 0, 0);
    const o = camera.versEcran({ x: la.x, y: la.y });
    k2.drawImage(la.c, o.x, o.y, la.l * v.echelle, la.h * v.echelle);
    k2.globalCompositeOperation = 'destination-in'; k2.fillStyle = g; k2.fillRect(0, 0, camera.largeur, camera.hauteur);
    if (n < 0) voile('#0b070866');
    c.drawImage(t, 0, 0, camera.largeur, camera.hauteur);
  } else if (regard === 8) {
    // En relief : l'étage se pose sur les murs de ceux du dessous. Sous terre, on voit le bord du trou.
    if (n > 0) { silhouette(m, 1.01, '#1a103070', 5, 0.7 * n, 0.3 * n); poser(m.relief(n)); poser({ ...la, y: la.y - HAUTEUR * n }); }
    else { silhouette(m, 1.12, '#6b4a2c', 0); silhouette(m, 1.06, '#1a0f0b', 0, 0, -0.25); poser(la, 0.95, { x: m.centre.x, y: m.centre.y + 1 }); }
  } else {
    voile(n > 0 ? '#dfe9f02e' : '#0b0708e0');
    for (const x of maisons) { const i = x.etages.get(n); if (i) { if (n > 0) silhouette(x, 1.02, '#1a103066', 6, 0.5, 0.6); poser(i); } }
  }
}

const SITUATIONS: Record<string, { n: number; ouvre: boolean; large: number }> = { carte: { n: 0, ouvre: false, large: 19 }, bas: { n: 0, ouvre: true, large: 14.5 }, etage: { n: 1, ouvre: true, large: 14.5 }, grenier: { n: 2, ouvre: true, large: 14.5 }, cave: { n: -1, ouvre: true, large: 14.5 } };
async function montrer(id: string): Promise<void> {
  const s = SITUATIONS[id];
  if (!s) return;
  const { session } = app;
  const a = maisons.find((m) => m.type === 'maison_artisan');
  session.toits.clear();
  choisie = '';
  if (s.ouvre && a) { session.toits.add(a.id); choisie = a.id; }
  session.version++;
  n = nouveau ? s.n : 0;
  // La version « tout le village » se juge de plus loin : on y voit la maison d'à côté.
  const loin = !s.ouvre || (nouveau && regard === 5);
  const large = loin ? 19 : s.large;
  const c = a ? { x: a.centre.x + (loin ? 3.6 : 0.6), y: a.centre.y + (loin ? 5 : 0.5) } : { x: 0, y: 0 };
  session.camera.recadrer({ x0: c.x - large / 2, x1: c.x + large / 2, y0: c.y - large * 0.55, y1: c.y + large * 0.55 }, { marge: 0, anime: false });
  habiller();
  cle = '';
  // La carte se peint par morceaux : on ne lève le voile que sur une image finie.
  const debut = performance.now();
  await attendre(500);
  while (!app.moteur.pret() && performance.now() - debut < 20000) await attendre(100);
  parent.postMessage({ maquette: 'pret', id }, '*');
}
addEventListener('message', (ev: MessageEvent<{ situation?: string; cote?: string; regard?: number; signe?: string }>) => {
  if (ev.source !== parent || !ev.data) return;
  const d = ev.data;
  if (d.cote) nouveau = d.cote === 'nouveau';
  if (d.regard) regard = d.regard;
  if (d.signe) signe = d.signe;
  if (d.situation) void montrer(d.situation); else habiller();
});
void (async () => {
  brancherCarte(generateurPret, climatPour);
  await chargerCarte({ graine: 2136, taille: 'petite' });
  const p = new Partie(pays());
  p.ecritureAutorisee = false;
  p.nom = 'Pays d’exemple';
  document.querySelector('#attente')?.remove();
  app = creerApplication(racine, p, (x) => console.error(x), { nom: p.nom, cle: 'maquette', accueil: () => {} });
  racine.querySelector('canvas.scene')!.after(toile, titre, planches, colonne);
  maisons = p.etat.maisons.flatMap((h) => { const t = TYPES.find((id) => planToutFait(id)!.maison.toit === h.toit && planToutFait(id)!.maison.pieces.length === h.pieces.length); const m = t && batir(h, t); return m ? [m] : []; });
  habiller();
  Object.assign(window, { jeu: app, montrer, regler: (d: { nouveau?: boolean; regard?: number; signe?: string }) => { nouveau = d.nouveau ?? nouveau; regard = d.regard ?? regard; signe = d.signe ?? signe; } });
  peindre();
  parent.postMessage({ maquette: 'ouvert' }, '*');
})();
