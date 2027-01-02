import './jeu/interface/styles/jeu.css';
import { climatPour } from './carte';
import { type ResultatDetaille, agrandirTerrain, boiteTerrain, brancherCarte, casesDuPinceau, casesPinceauSol, debroussailler, nouvellePartieCarte, peindreSol, planToutFait, poserExterieur, poserPlan } from './modele';
import { chargerCarte, generateurPret } from './jeu/moteur';
import { type Application, creerApplication } from './jeu/interface/application';
import { Partie } from './jeu/interface/magasin';
import { peupler } from './jeu/interface/morceaux';
import type { EtatJeu } from './jeu/contrat';
import type { Vec } from './rendu/contrat';
import { MODELES_ECHELLES, NOMS_ECHELLES, NOMS_ESCALIERS } from './escaliers-dessin';
import { rendreTuile } from './tuiles-construire';
import { TOTAL, dessinerChantier, dessinerDehors, etapeDe } from './chantier-soussol';
import { type Temps, colorier, conseil, couleur, degres, mot as motChaleur } from './chaleur-dessin';
import { type Incident, INCIDENTS, dessinerIncident } from './incidents-dessin';
import { LANTERNES, type Source, assombrirSousSol, nuitPoele, nuitSalle, porteeDe } from './sombre-dessin';
import { SOLS, type Sol, VIVRES } from './decrepit-dessin';
import { AGES, JOURS_REPARER, type Matiere, VIES, peindreAgee, soinDe } from './vieillir-dessin';
import { CASIERS, dessinerCasier } from './casier-dessin';
import type { Dedans } from './pendu-dessin';
import { PRESENTOIRS, RANGES, type Garni } from './presentoirs-dessin';
import { type Maison as MaisonFiche, creerFiche } from './fiche-maison';
import { ETAPES_FONTE, ORS, TONNEAUX, VIANDE, dessinerFonte } from './variantes-dessin';
import { dessinerCoffres, repartir } from './coffres-dessin';
import { ETATS, MEUBLES_VIEUX, SIGNES, ageMeuble, dessinerUsure } from './meubles-vieux';
import { NEUFS, PARAVENT, PLIS, RICHESSES, dessinerNeufs } from './meubles-neufs';
import { creerMeuble } from './rendu/meubles';
import { envPourHeure } from './rendu/env';
import { type Batie, GOUT, type Gout, type Image, batir } from './etages-dessin';

/** MAQUETTE. Le vrai jeu, sur un pays d'exemple ; du côté « nouveau », les étages sont peints par-dessus la carte. Rien n'est enregistré. */
const racine = document.querySelector<HTMLElement>('#jeu')!;
const attendre = (ms: number): Promise<void> => new Promise((r) => setTimeout(r, ms));
let app: Application;
let maisons: Batie[] = [];
let nouveau = false;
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
  const lieux: Record<(typeof TYPES)[number], Vec> = { maison_artisan: en(-3.5, -3.5), tour_octogonale: en(7.2, -3), chaumiere_simple: en(-3, 9.5) };
  for (const t of TYPES) fait(poserPlan(e, planToutFait(t)!, lieux[t]), t);
  for (const [type, x, y] of [['pommier', 5.5, 9.5], ['massif_fleurs', 2, 1.5], ['puits', 1.8, 8.5], ['pommier', -7.5, 12.5], ['cerisier', 5, -9]] as const) fait(poserExterieur(e, { type, point: en(x, y) }), type);
  return { ...peupler(e), horloge: { ...e.horloge, heure: 13, vitesse: 0 } };
}

// ── La colonne des étages, dans l'habit de celle de la mine ──
/** L'échelle (px/m) à partir de laquelle on est « près » d'une maison. */
const PRES = 22;
const toile = document.createElement('canvas');
toile.style.cssText = 'position:absolute;inset:0;width:100%;height:100%;pointer-events:none';
const colonne = document.createElement('div');
colonne.className = 'etages maison';
const titre = document.createElement('div');
titre.className = 'titre-etage';
const panneau = document.createElement('div');
panneau.className = 'gout';
const habit = document.createElement('style');
habit.textContent = `.annonces,.fluidite,.invite,.rangee-vie>:not(:first-child),.avis{display:none!important}.etages[hidden],.gout[hidden],.titre-etage[hidden]{display:none}
.titre-etage{position:absolute;left:50%;transform:translateX(-50%);top:104px;background:var(--verre);border:1px solid var(--trait);color:var(--encre);border-radius:14px;padding:7px 14px;font:600 16px/1.2 system-ui,sans-serif;white-space:nowrap;pointer-events:none}
.gout{position:absolute;left:0;right:0;bottom:var(--bas,68px);background:var(--verre);border-top:1px solid var(--trait);padding:8px 10px;display:grid;gap:6px;z-index:3;color:var(--encre)}
#jeu .etages.maison{opacity:0;transform:translateX(18px) scale(.94);transform-origin:right center;transition:opacity .35s ease,transform .35s cubic-bezier(.2,.9,.3,1.15),visibility 0s .35s;visibility:hidden}#jeu .etages.maison.la{opacity:1;transform:none;visibility:visible;transition-delay:0s}
.etages.maison .niveau{transition:background .2s,color .2s}@media (prefers-reduced-motion:reduce){#jeu .etages.maison{transition:none}}
.gout .avance{display:block;position:static;box-sizing:border-box;width:100%;max-width:none;min-width:100%;height:8px;border-radius:5px;background:var(--trait);overflow:hidden}.gout .avance u{display:block;height:100%;width:0;background:#6d9a3c}.gout table{border-collapse:collapse;width:100%;font:500 15px/1.2 system-ui,sans-serif}.gout td{padding:6px 2px;border-top:1px solid var(--trait)}.gout td:first-child{font-weight:650}.gout td:not(:first-child){text-align:right}.gout .mal{color:#b3261c}.gout .tranches{display:grid;gap:5px}.gout .tranches button{display:grid;grid-template-columns:84px 76px 1fr;gap:9px;align-items:center;text-align:left;padding:3px 8px 3px 3px;min-height:48px;font-size:14px}.gout .tranches canvas{width:84px;height:42px;border-radius:7px;display:block}.gout .tranches em{font-style:normal;font-weight:500}.gout .tranches button[aria-pressed=true] .mal{color:inherit}.gout .bonne td{background:#6d9a3c38}.gout .couts tr:first-child td{border:0;font-size:13px;font-weight:600}.gout td:last-child{text-align:right;font-weight:700;font-variant-numeric:tabular-nums}.gout p{margin:0;font:600 16px/1.2 system-ui,sans-serif}.gout div{display:flex;gap:5px;align-items:center}.gout span{flex:0 0 66px;font:600 14px/1.1 system-ui,sans-serif}
.gout button{flex:1 1 auto;min-width:0;min-height:44px;padding:2px;border:1px solid var(--trait);border-radius:10px;font:600 13px/1.1 system-ui,sans-serif;color:var(--encre)}.gout button[aria-pressed=true]{background:var(--actif);color:var(--actif-texte)}
#jeu.regle .petite-carte,#jeu.regle .moi{display:none!important}#jeu.regle .etages{bottom:300px}#jeu.regle.echelles .etages{bottom:180px}#jeu.regle.dehors .etages{bottom:236px}#jeu.regle.incidents .etages{bottom:300px}.gout button:disabled{opacity:.4}#jeu.regle.boutons .etages{bottom:190px}#jeu.regle.sombre .etages{bottom:332px}#jeu.regle.chaleur .etages,#jeu.regle.places .etages{bottom:290px}#jeu.chaleur .niveau{position:relative}#jeu.chaleur .niveau i{position:absolute;right:0;top:3px;width:17px;height:21px}#jeu.chaleur .niveau i svg{display:block;width:100%;height:100%}#jeu.regle.dehors .gout button{min-height:44px}#jeu.regle.sans-etages .etages{display:none!important}`;
document.head.append(habit);
/** La maison qui vieillit : sa matière, son âge (0 neuve, 4 ruine), et les années passées sans soin. */
let matiere: Matiere = 'torchis';
let age = 2;
let ans = 0;
let soin: 'personne' | 'gens' | 'manque' = 'personne';
/** Ce que l'on a fait de la ruine. */
let ruine: 'debout' | 'ramassee' | 'deblayee' | 'laissee' = 'debout';
/** La ruine d'une maison qui avait des étages. */
let hauts = false;
/** La ruine laissée à la nature : deux, cinq ou dix ans. */
let friche: 1 | 2 | 3 = 3;
/** Le sol de la maison qui vieillit. */
let sol: Sol = 'terre_battue';
let agee: { cle: string; image: Image } | null = null;
/** Trois formes de bâtiment, pour voir que la ruine épouse la sienne. */
type Forme3 = 'rectangle' | 'l' | 'tour';
let forme: Forme3 = 'rectangle';
const FORMES: Record<Exclude<Forme3, 'rectangle'>, { contour: [number, number][]; porte: number; fenetre: number }> = {
  l: { contour: [[0, 0], [5.2, 0], [5.2, 2.4], [2.6, 2.4], [2.6, 4.6], [0, 4.6]], porte: 4, fenetre: 0 },
  tour: { contour: [[1.45, 0], [3.55, 0], [5, 1.4], [5, 3.1], [3.55, 4.5], [1.45, 4.5], [0, 3.1], [0, 1.4]], porte: 4, fenetre: 0 },
};
let planAge: EtatJeu['maisons'][number] | null = null;
/** La vraie maison du pays s'efface le temps de la page des ruines : sinon, on la verrait dépasser sous une autre forme. */
function cacher(oui: boolean): void {
  const { partie } = app.session; const e = partie.etat; const interne = partie as unknown as { h: { present: EtatJeu } };
  const la = planAge && e.maisons.some((h) => h.id === planAge!.id);
  if (oui && !la) return; if (!oui && (la || !planAge)) return;
  interne.h = { ...interne.h, present: { ...e, maisons: oui ? e.maisons.filter((h) => h.id !== planAge!.id) : [...e.maisons, planAge!] } };
  app.session.version++;
}
function imageAgee(m: Batie): Image {
  const [a, o] = [age, n === 0];
  const k = `${matiere}${a}${o}${ruine}${sol}${hauts}${friche}${forme}`;
  if (agee?.cle !== k) {
    const h = app.session.partie.etat.maisons.find((q) => q.id === m.id) ?? planAge!; const f = forme === 'rectangle' ? null : FORMES[forme];
    const plan = f ? { ...h, pieces: [{ ...h.pieces[0]!, contour: f.contour.map(([x, y]) => ({ x, y })) }], ouvertures: [{ ...h.ouvertures[0]!, cote: f.porte, position: 0.5 }, { ...h.ouvertures[1]!, cote: f.fenetre, position: 0.5 }] } : h;
    agee = { cle: k, image: peindreAgee(plan, planToutFait('chaumiere_simple')!.meubles, matiere, a, o, ruine, sol, hauts, friche) };
  }
  return agee.image;
}
const selonAns = (): number => Math.min(4, Math.floor((ans / VIES[matiere].ans) * 4 + 1e-9));
/** L'incident montré, et l'heure où l'on a commencé à le régler ; null : il dure. */
let incident: Incident = 'toit';
let regleA: number | null = null;
/** Ce qu'il en reste, de 1 à 0. */
const reste = (): number => (regleA === null ? 1 : Math.max(0, 1 - (performance.now() - regleA) / 3500));
/** La maison choisie dans l'écran des boutons. */
let ici = 'maison_artisanfalse';
/** Chaque réserve à sa place : la durée au grenier, en bas et au sous-sol. En bas, celle d'aujourd'hui. */
const PLACES = {
  grain: { mot: 'Sacs de grain', n: 2, l: ['12 ans', '8 ans', '4 ans'] }, farine: { mot: 'Farine', n: 2, l: ['5 ans', '3 ans', '2 ans'] },
  legumes: { mot: 'Jarre de légumes', n: -1, l: ['1 an', '2 ans', '4 ans'] }, viande: { mot: 'Viande au garde-manger', n: -1, l: ['7 jours', '14 jours', '28 jours'] },
  vin: { mot: 'Casier à vin', n: -1, l: ['ne se bonifie pas', 'se bonifie', 'deux fois plus vite'] },
} as const;
let denree: keyof typeof PLACES = 'legumes';
/** La chaleur : la saison, les couleurs sur le plancher, des mots ou des degrés. */
let hiver = true;
let couleurs = true;
let enDegres = false;
const temps = (): Temps => ({ hiver, feu: gout.feu, foin: gout.usage === 'foin' });
/** Le pays passe à un autre jour : la neige tombe ou s'en va. */
function saison(h: boolean): void {
  hiver = h;
  if (gout.hiver !== h) { gout = { ...gout, hiver: h }; rebatir(); }
  const { partie } = app.session;
  const e = partie.etat;
  const jour = h ? 43 : regle === 'chaleur' ? 18 : 0;
  if (e.horloge.jour === jour) return;
  // `vivre` garde toujours l'heure de la partie : ici, on change le présent lui-même.
  const interne = partie as unknown as { h: { present: EtatJeu } };
  interne.h = { ...interne.h, present: { ...e, horloge: { ...e.horloge, jour }, ...(e.simulation && { simulation: { ...e.simulation, pas: jour * 1440 + e.horloge.heure * 60 } }) } };
  app.session.version++;
}
/** L'étage montré dans tout le village ; null : les toits sont fermés. */
let n: number | null = null;
let gout: Gout = { ...GOUT };
/** Ce que le panneau du bas permet de choisir. */
let regle: 'fondre' | 'gout' | 'echelles' | 'escaliers' | 'grenier' | 'fuite' | 'creuser' | 'vin' | 'lucarnes' | 'modeles' | 'cout' | 'chantier' | 'sombre' | 'ajout' | 'dehors' | 'chaleur' | 'places' | 'boutons' | 'incidents' | 'vieillir' | 'annees' | 'ruine' | 'neufs' | 'coffres' | 'casier' | 'versions' | 'usure' | 'gerer' | null = null;
const NOMS: Record<number, string> = { 2: 'Les greniers', 1: 'Les étages', 0: 'Le bas', [-1]: 'Les sous-sols', [-2]: 'Le deuxième sous-sol' };
const pres = (): boolean => nouveau && app.session.camera.vue.echelle >= PRES;
/** La maison que l'on regarde : la plus près du milieu de l'écran libre, si on la voit. */
function visee(): Batie | null {
  const { camera } = app.session;
  const z = camera.zone;
  const bas = regle ? Math.max(0, panneau.offsetHeight) : 0;
  const q = camera.versMonde({ x: (z.x0 + z.x1) / 2, y: (z.y0 + z.y1 - bas) / 2 });
  const loin = (m: Batie): number => Math.hypot(m.centre.x - q.x, m.centre.y - q.y);
  const m = [...maisons].sort((a, b) => loin(a) - loin(b))[0];
  return m && loin(m) < 9 ? m : null;
}
const aDesEtages = (m: Batie | null): boolean => !!m && [...m.vues.keys()].some((x) => x !== 0);
let regardee = '';
function aller(x: number | null): void {
  n = x;
  const { session } = app;
  session.toits.clear();
  if (n === 0) for (const m of maisons) session.toits.add(m.id);
  // Le chaume du jeu s'ôte sous la maison qui vieillit : elle a son propre toit.
  else if (n === null && nouveau && (regle === 'vieillir' || regle === 'annees' || regle === 'ruine')) for (const m of maisons) if (m.type === 'chaumiere_simple') session.toits.add(m.id);
  session.version++;
  attendus = [...session.toits].sort().join();
  habiller();
}
/** Poser une lucarne d'un toucher : ce voile prend les touchers à la place de la carte. */
let refus = '';
const touche = document.createElement('div');
touche.style.cssText = 'position:absolute;inset:0;z-index:2;touch-action:none';
touche.addEventListener('click', (ev) => {
  const a = maisons.find((m) => m.type === 'maison_artisan');
  if (!a) return;
  const z = touche.getBoundingClientRect();
  const q = app.session.camera.versMonde({ x: ev.clientX - z.left, y: ev.clientY - z.top });
  const h = app.session.partie.etat.maisons.find((m) => m.id === a.id)!;
  const [x, y] = [q.x - h.x, q.y - h.y];
  const nord = y < 2.25;
  refus = '';
  if (x < -0.5 || x > 9.5 || y < -0.5 || y > 5) {
    const ici = maisons.find((m) => m.type === 'chaumiere_simple' && q.x > m.ferme.x + 1.4 && q.x < m.ferme.x + m.ferme.l - 1.4 && q.y > m.ferme.y + 1.4 && q.y < m.ferme.y + m.ferme.h - 1.4);
    refus = ici ? 'Cette chaumière n’a ni étage ni grenier : pas de lucarne.' : 'Touche le toit de la grande maison.';
  } else {
    const la = gout.lucarnes.find((l) => l.nord === nord && Math.abs(l.x - x) < 0.75);
    const place = Math.max(2.3, Math.min(nord ? 6.9 : 7.5, x));
    if (la) gout = { ...gout, lucarnes: gout.lucarnes.filter((l) => l !== la) };
    else if (gout.lucarnes.some((l) => l.nord === nord && Math.abs(l.x - place) < 1.4)) refus = 'Trop près d’une autre lucarne.';
    else gout = { ...gout, lucarnes: [...gout.lucarnes, { x: place, nord }] };
    rebatir();
  }
  habiller();
});
let attendus = '';
let proche = false;
function habiller(): void {
  proche = pres();
  const maison = visee();
  // Sans aucun étage, pas de boutons ; on les garde tant qu'un étage est ouvert, pour pouvoir le refermer.
  const colonneLa = proche && (aDesEtages(maison) || n !== null);
  racine.classList.toggle('regle', nouveau && !!regle);
  racine.classList.toggle('dehors', regle === 'dehors');
  racine.classList.toggle('chaleur', regle === 'chaleur'); racine.classList.toggle('sombre', regle === 'sombre');
  racine.classList.toggle('places', regle === 'places');
  racine.classList.toggle('incidents', regle === 'incidents');
  racine.classList.toggle('boutons', regle === 'boutons');
  racine.classList.toggle('echelles', regle === 'echelles' || regle === 'grenier' || regle === 'fuite' || regle === 'vin');
  racine.classList.toggle('sans-etages', regle === 'vieillir' || regle === 'annees' || regle === 'ruine' || regle === 'neufs' || regle === 'coffres' || regle === 'casier' || regle === 'versions' || regle === 'fondre' || regle === 'usure' || regle === 'gerer' || regle === 'gout' || regle === 'escaliers' || regle === 'creuser' || regle === 'lucarnes' || regle === 'modeles' || regle === 'cout' || regle === 'ajout');
  touche.hidden = !(nouveau && regle === 'lucarnes');
  colonne.classList.toggle('la', colonneLa); colonne.inert = !colonneLa; panneau.hidden = !(nouveau && !!regle && regle !== 'gerer'); titre.hidden = !nouveau || n === null || regle === 'gerer' || regle === 'coffres' || regle === 'casier' || regle === 'versions' || regle === 'fondre' || regle === 'usure' || regle === 'neufs' || regle === 'vieillir' || regle === 'annees' || regle === 'ruine';
  if (n !== null) titre.textContent = NOMS[n]! + (regle === 'chaleur' ? ` · ${enDegres ? `${degres(n, temps())}°` : motChaleur(degres(n, temps()))}` : '');
  const bouton = (mot: string, nom: string, actif: boolean, f: () => void, classe = 'niveau'): HTMLButtonElement => { const b = document.createElement('button'); b.type = 'button'; b.className = classe; b.textContent = mot; b.setAttribute('aria-label', nom); b.setAttribute('aria-pressed', String(actif)); b.onclick = f; return b; };
  const etages = [2, 1, 0, -1, -2].filter((x) => maisons.some((m) => m.vues.has(x)));
  const liste = etages.join();
  if (colonne.dataset['liste'] !== liste) { colonne.dataset['liste'] = liste; colonne.replaceChildren(...etages.map((x) => bouton(x === 2 ? 'G' : x < 0 ? `−${-x}` : String(x), NOMS[x]!, false, () => aller(x === n ? null : x)))); }
  etages.forEach((x, i) => {
    const b = colonne.children[i] as HTMLButtonElement; b.setAttribute('aria-pressed', String(x === n));
    // Grisé : la maison regardée n'a pas cet étage. Celui qui est ouvert se touche toujours, pour le refermer.
    b.disabled = x !== n && !(maison?.vues.has(x) ?? false);
    b.querySelector('i')?.remove();
    if (regle !== 'chaleur') { b.setAttribute('aria-label', NOMS[x]!); return; }
    const d = degres(x, temps()); const f = document.createElement('i');
    f.innerHTML = `<svg viewBox="0 0 16 20" aria-hidden="true"><path d="M8 1c1 3.4 5.6 5.4 5.6 10.6A5.6 5.6 0 0 1 8 18.600A5.600 5.600 0 0 1 2.400 11.600C2.400 9 4 8 4.600 6c1 .8 1.500 1.700 1.600 2.800C7.600 7 8.400 4 8 1z" fill="${couleur(d)}" stroke="#2a1a16" stroke-width="1.400"/></svg>`;
    b.append(f); b.setAttribute('aria-label', `${NOMS[x]}, ${motChaleur(d)}`);
  });
  const rang = <K extends keyof Gout>(nom: string, k: K, choix: [Gout[K], string][]): HTMLElement => {
    const d = document.createElement('div'); const s = document.createElement('span'); s.textContent = nom;
    d.append(s, ...choix.map(([x, mot]) => bouton(mot, `${nom} : ${mot}`, gout[k] === x, () => { gout = { ...gout, [k]: x }; rebatir(); aller(regle !== 'gout' ? n : gout.taille === 'sans' ? null : 1); }, ''))); return d;
  };
  const dit = (mot: string): HTMLElement => { const p = document.createElement('p'); p.textContent = mot; return p; };
  const USAGES = { grain: 'Les sacs de grain s’y gardent douze ans, au lieu de huit en bas.', dormir: 'Cinq places de plus pour dormir. Il y fait plus froid qu’en bas.', foin: 'La maison du dessous garde mieux sa chaleur l’hiver.' };
  const FUITES = { bon: 'Le toit est bon : tout reste au sec.', vieilli: 'Le toit vieillit, une tache paraît. Le jeu t’avertit : répare-le.', troue: 'Le toit est troué : tout le grenier est humide, et le grain s’abîme peu à peu.' };
  const rangs = {
    grenier: () => [dit(USAGES[gout.usage]), rang('On y met', 'usage', [['grain', 'Le grain'], ['dormir', 'Des lits'], ['foin', 'Du foin']])],
    ajout: () => { const d = document.createElement('div'); d.append(...([[1, 'Un étage'], [2, 'Un grenier'], [-1, 'Un sous-sol']] as const).map(([x, mot]) => bouton(mot, mot, n === x, () => aller(x), ''))); return [dit(n === 2 ? 'Le grenier, sous le toit. Une maison sans étage peut aussi en avoir un.' : n === -1 ? 'Le sous-sol : tu choisis la zone, puis on creuse.' : 'L’étage : tu choisis les murs et le plancher ensuite.'), d]; },
    ruine: () => {
      const l = (b: HTMLElement[]): HTMLElement => { const d = document.createElement('div'); d.append(...b); return d; };
      const f = VIES[matiere];
      const faire = (q: typeof ruine, a = 4): void => { ruine = q; age = a; cle = ''; habiller(); };
      const mot = { debout: hauts ? 'Tout s’est effondré : les étages sont tombés les uns sur les autres.' : 'Ta maison est en ruine. Tes meubles et tes réserves sont dans les débris.', ramassee: hauts ? 'Tu as repris les trois quarts de tes affaires du bas, et la moitié de celles d’en haut.' : 'Tu as repris les trois quarts de tes affaires. Le reste est brisé ou gâté.', deblayee: `Tu as repris ${f.recup}${hauts ? ', et un tiers du bois des étages' : ''}. Pour rebâtir, passe par Construire.`, laissee: ['', 'Deux ans plus tard : les herbes et le lierre arrivent.', 'Cinq ans plus tard : des buissons, des fougères et un petit bouleau.', 'Dix ans plus tard : la nature a tout repris. La ruine ne disparaît jamais seule.'][friche]! }[ruine];
      return [dit(mot), l([...([['rectangle', 'Carrée'], ['l', 'En L'], ['tour', 'Tour']] as const).map(([x, m]) => bouton(m, `Forme : ${m}`, forme === x, () => { forme = x; faire(ruine); }, '')), bouton(hauts ? 'Avec étages' : 'Sans étage', 'Étages', hauts, () => { hauts = !hauts; faire('debout'); }, '')]), l((Object.keys(VIES) as Matiere[]).map((x) => bouton(VIES[x].nom, VIES[x].nom, x === matiere, () => { matiere = x; faire(ruine); }, ''))), l([bouton('La ruine', 'La ruine', ruine === 'debout', () => faire('debout'), ''), bouton('Ramasser', 'Ramasser', ruine === 'ramassee', () => faire('ramassee'), ''), bouton('Déblayer', 'Déblayer', ruine === 'deblayee', () => faire('deblayee'), ''), bouton('La laisser', 'La laisser', ruine === 'laissee', () => faire('laissee'), '')]), ...(ruine === 'laissee' ? [l(([[1, '2 ans'], [2, '5 ans'], [3, '10 ans']] as const).map(([x, m]) => bouton(m, m, friche === x, () => { friche = x; faire('laissee'); }, '')))] : [])];
    },
    casier: () => {
      const f = CASIERS[casier]!;
      const b = Math.min(gout.bouteilles, f.places);
      const mettre = (x: number) => () => { gout = { ...gout, bouteilles: Math.max(0, Math.min(f.places, x)) }; habiller(); };
      const rangee = (q: HTMLButtonElement[]): HTMLElement => { const d = document.createElement('div'); d.append(...q); return d; };
      const moins = bouton('Prendre une bouteille', 'Prendre une bouteille', false, mettre(b - 1), ''); moins.disabled = b <= 0;
      const plus = bouton('En ranger une', 'En ranger une', false, mettre(b + 1), ''); plus.disabled = b >= f.places;
      const modeles = CASIERS.map((x, i) => bouton(`${i + 1}. ${x.nom}`, x.nom, casier === i, () => { casier = i; gout = { ...gout, bouteilles: Math.round(CASIERS[i]!.places * 0.7) }; habiller(); }, ''));
      return [dit(`${f.dit} ${b ? `${b} bouteille${b > 1 ? 's' : ''} sur ${f.places}.` : 'Il est vide.'}`), rangee(modeles.slice(0, 3)), rangee(modeles.slice(3)), rangee([moins, plus]), rangee([['Vide', 0], ['À moitié', f.places / 2], ['Plein', f.places]].map(([m, x]) => bouton(String(m), String(m), b === x, mettre(Number(x)), '')))];
    },
    versions: () => {
      const q = FAMILLES[famille]!; const f = q.v[q.i]!; const pas = f.pas ?? 1;
      const beau = (x: number): string => x.toLocaleString('fr-CA');
      const mettre = (x: number) => () => { q.n = Math.max(0, Math.min(f.places, x)); habiller(); };
      const rangee = (b: HTMLButtonElement[]): HTMLElement => { const d = document.createElement('div'); d.append(...b); return d; };
      const b = q.v.map((x, i) => bouton(`${i + 1}. ${x.nom}`, x.nom, q.i === i, () => { q.n = Math.round((q.n / f.places) * x.places); q.i = i; if (x.nom === 'Robinet' && dedans !== 'biere') dedans = 'vin'; habiller(); }, ''));
      const moins = bouton(pas > 1 ? `Prendre ${beau(pas)}` : 'En prendre', 'Prendre', false, mettre(q.n - pas), ''); moins.disabled = q.n <= 0;
      const plus = bouton(pas > 1 ? `Ajouter ${beau(pas)}` : 'En ajouter', 'Ajouter', false, mettre(q.n + pas), ''); plus.disabled = q.n >= f.places;
      const quoi = ([['vin', 'Vin'], ['biere', 'Bière'], ['viande', 'Viande'], ['poisson', 'Poisson'], ['pommes', 'Pommes']] as const).filter((_, i) => f.nom !== 'Robinet' || i < 2).map(([x, m]) => bouton(m, m, dedans === x, () => { dedans = x; habiller(); }, ''));
      return [dit(`${f.dit} ${q.n ? `${beau(q.n)} ${famille === 'tonneaux' && dedans !== 'vin' && dedans !== 'biere' ? 'morceaux' : f.de ?? q.de} sur ${beau(f.places)}.` : 'Vide.'}`), ...(b.length === 4 ? [rangee(b.slice(0, 2)), rangee(b.slice(2))] : [rangee(b.slice(0, 3)), ...(b.length > 3 ? [rangee(b.slice(3))] : [])]), ...(famille === 'tonneaux' ? [rangee(quoi)] : []), ...(f.choix ? [rangee(f.choix.map(([x, m]) => bouton(m, m, garniDe(f) === x, () => { garni[f.nom] = x; habiller(); }, '')))] : []), rangee([moins, plus]), rangee([['Vide', 0], ['À moitié', f.places / 2], ['Plein', f.places]].map(([m, x]) => bouton(String(m), String(m), q.n === x, mettre(Number(x)), '')))];
    },
    fondre: () => { const d = document.createElement('div'); const b = ETAPES_FONTE.map((x, i) => bouton(x.nom, x.nom, fonte === i, () => { fonte = i; habiller(); }, '')); d.append(...b.slice(0, 2)); const e = document.createElement('div'); e.append(...b.slice(2)); const o = document.createElement('div'); o.append(...([['pieces', 'Avec des pièces'], ['pepites', 'Avec des pépites']] as const).map(([x, m]) => bouton(m, m, avecQuoi === x, () => { avecQuoi = x; fonte = 0; habiller(); }, ''))); return [dit(!fonte && avecQuoi === 'pepites' ? ETAPES_FONTE[0].pepites : ETAPES_FONTE[fonte]!.dit), o, d, e]; },
    coffres: () => {
      const regler = (g: Partial<Gout>, seul = false) => () => { if (!seul) verse = false; gout = { ...gout, ...g }; habiller(); };
      const plus = (x: number) => regler({ or: Math.max(0, Math.min(30000, gout.or + x)) });
      const l = (nom: string, b: [string, boolean, () => void][]): HTMLElement => { const d = document.createElement('div'); const s = document.createElement('span'); s.textContent = nom; d.append(s, ...b.map(([m, a, f]) => bouton(m, `${nom} ${m}`, a, f, ''))); return d; };
      return [dit(motDesCoffres()),
        l('Ajouter', [['100', false, plus(100)], ['1 000', false, plus(1000)], [verse ? 'Arrêter' : 'Remplir', verse, () => { verse = !verse; if (verse && gout.or >= 30000) gout = { ...gout, or: 0 }; habiller(); if (verse) verser(); }]]),
        l('Enlever', [['100', false, plus(-100)], ['1 000', false, plus(-1000)], ['Tout', false, regler({ or: 0 })]]),
        l('Couvercles', [['Ouverts', gout.ouvert, regler({ ouvert: true }, true)], ['Fermés', !gout.ouvert, regler({ ouvert: false }, true)]]),
        l('On range', [['Dans les coffres', !gout.parTerre, regler({ parTerre: false }, true)], ['Par terre', gout.parTerre, regler({ parTerre: true }, true)]])];
    },
    usure: () => {
      const l = (b: HTMLElement[]): HTMLElement => { const d = document.createElement('div'); d.append(...b); return d; };
      const m = MEUBLES_VIEUX[meubleVu]; const b = MEUBLES_VIEUX.map((x, i) => bouton(x.nom, x.nom, meubleVu === i, () => { meubleVu = i; habiller(); }, ''));
      const e = Math.max(0, ETATS.findIndex((x) => x.age === ageMeuble(age))); const s = ETATS[e]!;
      return [dit(`${s.maison}. ${m ? m.de.map((x) => SIGNES[x][e]).join(' ') : ['Les meubles ne bougent pas.', 'Les meubles s’abîment, chacun selon sa matière.', 'Les meubles sont brisés.'][e]}`), l(ETATS.map((x, i) => bouton(x.nom, x.nom, i === e, () => { age = x.age; habiller(); }, ''))), l(b.slice(0, 4)), l(b.slice(4)), l([bouton('Voir les huit', 'Voir les huit', meubleVu < 0, () => { meubleVu = -1; habiller(); }, '')])];
    },
    neufs: () => {
      const l = (b: HTMLElement[]): HTMLElement => { const d = document.createElement('div'); d.append(...b); return d; };
      const voir = (i: number) => () => { gout = { ...gout, modele: i }; while (richesse > 0 && ilFaut(richesse) > niveauJoueur) richesse--; habiller(); };
      const b = NEUFS.map((x, i) => bouton(x.nom, x.nom, gout.modele === i, voir(i), ''));
      /** Le niveau qu'il faut pour cette richesse ; pour les sept ensemble, le plus bas des sept. */
      const ilFaut = (i: number): number => NEUFS[gout.modele]?.rangs[i]![0] ?? Math.min(...NEUFS.map((x) => x.rangs[i]![0]));
      const m = NEUFS[gout.modele]; const q = m?.rangs[richesse];
      const mot = !m ? `Les sept meubles, ${['simples', 'bons', 'beaux', 'superbes'][richesse]}. Touche un nom pour le voir de près.` : gout.modele === PARAVENT && lampe ? 'La lanterne n’éclaire que son côté : derrière le paravent, il fait noir.' : `${m.nom}, niveau ${q![0]}. ${q![1]}`;
      return [dit(mot), l(RICHESSES.map((x, i) => { const il = ilFaut(i); const ferme = il > niveauJoueur; const z = bouton(`${x}\n${ferme ? 'Dès le niveau' : 'Niveau'} ${il}`, `Richesse : ${x}`, richesse === i, () => { richesse = i; habiller(); }, ''); z.disabled = ferme; z.style.cssText = 'white-space:pre-line;line-height:1.15;font-size:12px;padding-inline:2px'; return z; })), l([Object.assign(document.createElement('span'), { textContent: 'Ton niveau' }), ...[3, 6, 10, 15, 20].map((x) => bouton(String(x), `Ton niveau : ${x}`, niveauJoueur === x, () => { niveauJoueur = x; while (richesse > 0 && ilFaut(richesse) > x) richesse--; habiller(); }, ''))]), l(b.slice(0, 3)), l(b.slice(3, 6)), l([...b.slice(6), bouton('Voir les sept', 'Voir les sept', gout.modele < 0, voir(-1), '')]),
        ...(gout.modele !== PARAVENT ? [l([bouton('Le jour', 'Le jour', !nuitNeufs, () => { nuitNeufs = false; cle = ''; habiller(); }, ''), bouton('La nuit', 'La nuit', nuitNeufs, () => { nuitNeufs = true; cle = ''; habiller(); }, '')])] : []),
        ...(gout.modele === PARAVENT ? [l(([['', 'Le jour'], ['dessus', 'Lanterne derrière'], ['dessous', 'Devant']] as const).map(([x, mot2]) => bouton(mot2, mot2, lampe === x, () => { lampe = x; cle = ''; habiller(); }, '')))] : [])];
    },
    gerer: () => [],
    vieillir: () => {
      const l = (nom: string, b: HTMLElement[]): HTMLElement => { const d = document.createElement('div'); if (nom) { const s = document.createElement('span'); s.textContent = nom; d.append(s); } d.append(...b); return d; };
      const f = VIES[matiere];
      return [dit(n === 0 ? `${AGES[age]}. ${SOLS[sol].signes[age]}` : `${AGES[age]} : ${f.signes[age]![0]!.toLowerCase()}${f.signes[age]!.slice(1)}`), l('', (Object.keys(VIES) as Matiere[]).map((x) => bouton(VIES[x].nom, VIES[x].nom, x === matiere, () => { matiere = x; cle = ''; habiller(); }, ''))), l('', AGES.map((mot, i) => bouton(mot, mot, i === age, () => { age = i; cle = ''; habiller(); }, ''))), l('Le toit', [bouton('Fermé', 'Toit fermé', n === null, () => aller(null), ''), bouton('Ouvert', 'Toit ouvert', n === 0, () => aller(0), '')]), ...(n === 0 ? [l('Le sol', (Object.keys(SOLS) as Sol[]).map((x) => bouton(SOLS[x].nom, `Sol : ${SOLS[x].nom}`, x === sol, () => { sol = x; cle = ''; habiller(); }, '')))] : [])];
    },
    annees: () => {
      const l = (nom: string, b: HTMLElement[]): HTMLElement => { const d = document.createElement('div'); if (nom) { const s = document.createElement('span'); s.textContent = nom; d.append(s); } d.append(...b); return d; };
      const f = VIES[matiere];
      const pas = f.ans > 20 ? 5 : 1;
      const suite = Math.ceil(((age + 1) * f.ans) / 4) + (soin === 'manque' ? 1 : 0) - ans;
      const mot = soin === 'gens' ? (ans ? `Après ${ans} an${ans > 1 ? 's' : ''}, elle est toujours comme neuve.` : 'Tes gens passent une fois par année.') : age === 0 ? `Elle est neuve. Premier signe dans ${suite} an${suite > 1 ? 's' : ''}.` : age === 4 ? 'Elle est en ruine. Le jeu t’avait averti quatre fois.' : `Attention : elle est ${AGES[age]!.toLowerCase()}. ${age === 3 ? 'Ruine' : AGES[age + 1]!} dans ${suite} an${suite > 1 ? 's' : ''}.`;
      const passer = (): void => { ans = soin !== 'gens' && age === 4 ? ans : ans + pas; age = soin === 'gens' ? 0 : soin === 'manque' ? Math.max(0, Math.min(4, Math.floor(((ans - 1) / VIES[matiere].ans) * 4 + 1e-9))) : selonAns(); cle = ''; habiller(); };
      const refaire = (): void => { ans = 0; age = 0; cle = ''; habiller(); };
      return [dit(mot), dit(soin === 'gens' ? 'Chaque année, ils y passent une demi-journée. Aucun matériau à fournir.' : soin === 'manque' && !age ? (ans ? 'Personne n’est libre : elle attend un an, puis elle recommence à vieillir.' : 'Tes gens sont tous occupés ailleurs.') : age ? `${VIVRES[age]} ${age === 4 ? 'On ne répare plus : il faut déblayer.' : `Réparer : ${soinDe(matiere, age)}, ${JOURS_REPARER[age as 1 | 2 | 3]} jour${age > 1 ? 's' : ''}${age === 3 ? ', et les meubles abîmés en plus' : ''}.`}` : 'Rien à réparer.'), l('', (Object.keys(VIES) as Matiere[]).map((x) => bouton(VIES[x].nom, VIES[x].nom, x === matiere, () => { matiere = x; refaire(); }, ''))), l('Le sol', (Object.keys(SOLS) as Sol[]).map((x) => bouton(SOLS[x].nom, `Sol : ${SOLS[x].nom}`, x === sol, () => { sol = x; cle = ''; habiller(); }, ''))), l('Entretien', [bouton('Personne', 'Entretien : personne', soin === 'personne', () => { soin = 'personne'; refaire(); }, ''), bouton('Mes gens', 'Entretien : mes gens', soin === 'gens', () => { soin = 'gens'; refaire(); }, ''), bouton('Gens occupés', 'Entretien : gens occupés', soin === 'manque', () => { soin = 'manque'; refaire(); }, '')]),
        l('', [bouton(pas > 1 ? 'Cinq ans passent' : 'Une année passe', 'Le temps passe', true, passer, ''), bouton(age === 4 ? 'Recommencer' : 'Réparer', 'Réparer', false, refaire, '')])];
    },
    incidents: () => {
      const f = INCIDENTS[incident];
      const rangee = (...b: HTMLElement[]): HTMLElement => { const d = document.createElement('div'); d.append(...b); return d; };
      /** Le toit se peint percé tant qu'on ne l'a pas réparé ; la neige lourde ne se voit que l'hiver. */
      const montrerLe = (x: Incident, froid: boolean): void => { incident = x; regleA = null; gout = { ...gout, tuiles: x === 'toit' ? 'troue' : 'bon' }; rebatir(); saison(froid || x === 'neige'); aller(INCIDENTS[x].n); };
      const nom = document.createElement('span'); nom.textContent = 'Saison';
      const [h, e] = [bouton('Hiver', 'Saison : Hiver', hiver, () => montrerLe(incident, true), ''), bouton('Été', 'Saison : Été', !hiver, () => montrerLe(incident, false), '')];
      e.disabled = incident === 'neige';
      return [rangee(...(Object.keys(INCIDENTS) as Incident[]).map((x) => bouton(INCIDENTS[x].nom, INCIDENTS[x].nom, x === incident, () => montrerLe(x, hiver), ''))), rangee(nom, h, e), dit(regleA !== null ? f.fait : hiver ? f.malHiver ?? f.mal : f.mal),
        rangee(bouton(regleA === null ? f.remede : 'Revoir l’incident', f.remede, regleA === null, () => { if (regleA !== null) return montrerLe(incident, hiver); regleA = performance.now(); if (incident === 'toit') { gout = { ...gout, tuiles: 'bon' }; rebatir(); } habiller(); }, ''))];
    },
    boutons: () => {
      const d = document.createElement('div');
      const voir = (type: string, grenier: boolean) => () => {
        gout = { ...gout, chaumiere: grenier }; rebatir(); aller(null);
        const m = maisons.find((x) => x.type === type)!;
        app.session.camera.recadrer({ x0: m.centre.x - 6, x1: m.centre.x + 6, y0: m.centre.y - 5, y1: m.centre.y + 8 }, { marge: 0, anime: true });
        ici = `${type}${grenier}`; habiller();
      };
      d.append(...([['Grande maison', 'maison_artisan', false], ['Tour', 'tour_octogonale', false], ['Chaumière et grenier', 'chaumiere_simple', true], ['Chaumière', 'chaumiere_simple', false]] as const).map(([mot, type, g]) => bouton(mot, mot, ici === `${type}${g}`, voir(type, g), '')));
      return [dit({ maison_artisanfalse: 'Elle a tout : les quatre boutons sont là.', tour_octogonalefalse: 'Un étage seulement : G et −1 sont grisés.', chaumiere_simpletrue: 'Un grenier sans étage : 1 et −1 sont grisés.', chaumiere_simplefalse: 'Aucun étage : les boutons n’apparaissent pas.' }[ici] ?? ''), d];
    },
    places: () => {
      const f = PLACES[denree];
      const table = document.createElement('table');
      ([['Grenier', 2], ['Le bas et l’étage', 0], ['Sous-sol', -1]] as const).forEach(([nom, x], i) => { const l = table.insertRow(); l.insertCell().textContent = nom; l.insertCell().textContent = x === f.n ? 'Bonne place' : x === 0 ? 'Comme aujourd’hui' : ''; l.insertCell().textContent = f.l[i]!; if (x === f.n) l.className = 'bonne'; });
      const d = document.createElement('div');
      d.append(...([['grain', 'Grain'], ['farine', 'Farine'], ['legumes', 'Légumes'], ['viande', 'Viande'], ['vin', 'Vin']] as const).map(([x, m]) => bouton(m, m, denree === x, () => { denree = x; gout = { ...gout, usage: 'grain', fini: 'pierre', reserve: x === 'vin' ? 'vin' : 'vivres' }; rebatir(); aller(PLACES[x].n); }, '')));
      return [dit(`${f.mot} : ${f.n === 2 ? 'mieux au sec, en haut.' : 'mieux au frais, en bas.'}`), table, d];
    },
    chaleur: () => {
      const choix = (nom: string, l: readonly [string, boolean, () => void][]): HTMLElement => { const d = document.createElement('div'); const s = document.createElement('span'); s.textContent = nom; d.append(s, ...l.map(([m, a, f]) => bouton(m, `${nom} : ${m}`, a, () => { f(); habiller(); cle = ''; }, ''))); return d; };
      const regler = (g: Partial<Gout>) => () => { gout = { ...gout, ...g }; rebatir(); };
      const foin = gout.usage === 'foin';
      return [dit(conseil(temps(), n ?? 0)), choix('Saison', [['Hiver', hiver, () => saison(true)], ['Été', !hiver, () => saison(false)]]), choix('L’âtre', [['Allumé', gout.feu, regler({ feu: true })], ['Éteint', !gout.feu, regler({ feu: false })]]), choix('Foin en haut', [['Oui', foin, regler({ usage: 'foin' })], ['Non', !foin, regler({ usage: 'grain' })]]), choix('Montrer', [['Couleurs', couleurs, () => { couleurs = !couleurs; }], ['Mots', !enDegres, () => { enDegres = false; }], ['Degrés', enDegres, () => { enDegres = true; }]])];
    },
    sombre: () => {
      const choix = (nom: string, l: readonly [string, boolean, () => void][]): HTMLElement => { const d = document.createElement('div'); const s = document.createElement('span'); s.textContent = nom; d.append(s, ...l.map(([m, a, f]) => bouton(m, `${nom} : ${m}`, a, () => { f(); habiller(); }, ''))); return d; };
      const prendre = (x: Source) => () => { source = x; };
      const foyer = (x: boolean) => () => { gout = { ...gout, foyer: x }; rebatir(); };
      const l = LANTERNES[qualite]!;
      return [dit(source === 'rien' ? 'Sans lumière : tu vois à peine tes pieds, et tu avances lentement.' : `${source === 'torche' ? 'Torche' : `Lanterne ${l.nom.toLowerCase()}`} : elle éclaire à ${String(porteeDe(source, qualite)).replace('.', ',')} mètres et dure ${source === 'torche' ? 'une demi-nuit' : l.nuits === 1 ? 'une nuit' : `${l.nuits} nuits`}.`), choix('Dans ta main', [['Rien', source === 'rien', prendre('rien')], ['Torche', source === 'torche', prendre('torche')], ['Lanterne', source === 'lanterne', prendre('lanterne')]]), ...(source === 'lanterne' ? [choix('Qualité', LANTERNES.map((x, i): [string, boolean, () => void] => [x.nom, qualite === i, () => { qualite = i; }]))] : []), choix('Un foyer', [['Aucun', !gout.foyer, foyer(false)], ['Allumé', gout.foyer, foyer(true)]]), choix('Lanternes posées', [['Éteintes', !posees, () => { posees = false; }], ['Allumées', posees, () => { posees = true; }]])];
    },
    dehors: () => [dit(`Niveau ${gout.niveau} : ${NOMS_ESCALIERS[gout.niveau]}`), rang('Forme', 'dehors', [['droit', 'Droit'], ['tournant', 'En coin']]), rang('Richesse', 'niveau', [3, 4, 5, 6, 7, 8, 9].map((x): [number, string] => [x, String(x)]))],
    chantier: () => { const d = document.createElement('div'); d.append(bouton(parti === null ? 'Lancer le chantier' : 'Recommencer', 'Lancer le chantier', parti !== null, () => { parti = performance.now(); habiller(); }, '')); const p = dit(etapeDe(depuis()).mot); p.className = 'etape'; const b = document.createElement('i'); b.className = 'avance'; b.append(document.createElement('u')); return [p, b, d]; },
    cout: () => {
      // Une pièce de 5 m sur 4, tout en bois, aux recettes d'aujourd'hui : 18 m de murs (72 bûches, 7,2 jours, 310 pièces) et 20 m² de plancher (80 planches, 4 jours, 277 pièces).
      const table = document.createElement('table');
      const ligne = (...mots: string[]): void => { const l = table.insertRow(); for (const mot of mots) l.insertCell().textContent = mot; };
      ligne('', 'Bûches', 'Planches', 'Jours', 'Pièces');
      for (const [nom, murs, k, creuser] of [['Grenier', 0, 1.1, 0], ['Deuxième étage', 1, 1.2, 0], ['Premier étage', 1, 1.1, 0], ['Le bas', 1, 1, 0], ['Sous-sol', 1, 1, 5]] as const) {
        const plus = (x: number): string => String(Math.ceil(x * k - 1e-9));
        ligne(nom, murs ? plus(72) : '–', plus(80), ((7.2 * murs + 4) * k + creuser).toFixed(1).replace('.', ','), String(Math.round((310 * murs + 277) * k + creuser * 10)));
      }
      table.className = 'couts';
      return [dit('Une pièce de 5 m sur 4, tout en bois'), table];
    },
    modeles: () => [dit(gout.modele < 0 ? 'De gauche à droite : 1, 2, 3, 4, 5' : `Modèle ${gout.modele + 1} : ${MODELES_ECHELLES[gout.modele]}`), rang('Modèle', 'modele', [[-1, 'Tous'], [0, '1'], [1, '2'], [2, '3'], [3, '4'], [4, '5']]), rang('Richesse', 'echelle', [[1, '1'], [2, '2'], [3, '3'], [4, '4']])],
    lucarnes: () => [dit(refus || (gout.lucarnes.length ? (gout.lucarnes.length === 1 ? 'Une lucarne posée par toi. Touche-la pour l’ôter.' : `${gout.lucarnes.length} lucarnes posées par toi. Touches-en une pour l’ôter.`) : 'Aucune posée par toi : le jeu met les siennes. Touche le toit pour poser la tienne.')), (() => { const d = document.createElement('div'); const b = bouton('Tout ôter', 'Ôter mes lucarnes', false, () => { refus = ''; gout = { ...gout, lucarnes: [] }; rebatir(); habiller(); }, ''); b.disabled = !gout.lucarnes.length; d.append(b); return d; })()],
    creuser: () => [dit(gout.fosse === 'terre' ? 'Ligne rouge : la terre d’une famille. On ne creuse pas plus loin.' : gout.fosse === 'jardin' ? 'Deux pièces de plus, sous le balcon et la rue.' : 'Le sous-sol s’arrête aux murs de la maison.'), rang('Jusqu’où', 'fosse', [['maison', 'La maison'], ['jardin', 'Le jardin'], ['terre', 'Ta terre']]), rang('Les murs', 'fini', [['terre', 'Terre'], ['bois', 'Planches'], ['pierre', 'Pierre']])],
    vin: () => [dit({ vin: 'Au frais et dans le noir, ton vin se bonifie plus vite.', vivres: 'Légumes, viande et fromage se gardent au frais.', tresor: 'Tes coffres, loin des regards.' }[gout.reserve]), rang('On y met', 'reserve', [['vin', 'Le vin'], ['vivres', 'Les vivres'], ['tresor', 'Le trésor']])],
    fuite: () => [dit(FUITES[gout.tuiles]), rang('Le toit', 'tuiles', [['bon', 'Bon'], ['vieilli', 'Vieilli'], ['troue', 'Troué']])],
    gout: () => [rang('L’étage', 'taille', [['sans', 'Aucun'], ['petit', 'Petit'], ['grand', 'Grand']]), rang('Murs', 'mur', [['colombages', 'Colombages'], ['pierre', 'Pierre'], ['brique', 'Brique'], ['bois', 'Bois']]), rang('Plancher', 'sol', [['bois', 'Planches'], ['pierre', 'Pierre'], ['carreaux', 'Carreaux']]), rang('Monter', 'monte', [['echelle', 'Échelle'], ['escalier', 'Escalier']])],
    echelles: () => [dit(`Niveau ${gout.echelle} : ${NOMS_ECHELLES[gout.echelle]}`), rang('Richesse', 'echelle', [[1, '1'], [2, '2'], [3, '3'], [4, '4']])],
    escaliers: () => [dit(`Niveau ${gout.niveau} : ${NOMS_ESCALIERS[gout.niveau]}`), rang('Forme', 'forme', [['droit', 'Droit'], ['tournant', 'En coin'], ['rond', 'Rond']]), rang('Largeur', 'double', [[false, 'Simple'], [true, 'Double']]), rang('Richesse', 'niveau', [3, 4, 5, 6, 7, 8, 9].map((x): [number, string] => [x, String(x)]))],
  };
  panneau.replaceChildren(...(regle ? rangs[regle]() : []));
}
/** Les tuiles neuves, dans le vrai tiroir de Construire, à la suite des siennes. Le tiroir se refait seul : on regarde à chaque image. */
let tuiles = false;
const NEUVES: readonly (readonly [id: string, nom: string, vers: string])[] = [['etage', 'Étage', 'ajout'], ['lucarne', 'Lucarne', 'lucarnes'], ['echelle', 'Échelle', 'echelles'], ['escalier', 'Escalier', 'escaliers']];
function ranger(): void {
  const cases = tuiles ? racine.querySelector<HTMLElement>('.cases-k') : null;
  const modele = cases?.querySelector<HTMLElement>('[data-cle="k-portillon"]');
  if (!cases || !modele || cases.querySelector('[data-cle="neuve-lucarne"]')) return;
  for (const [id, nom, vers] of NEUVES) {
    const b = document.createElement('button'); b.type = 'button'; b.className = modele.className; b.dataset['cle'] = `neuve-${id}`;
    const cadre = document.createElement('div'); cadre.className = 'cadre-vignette';
    const v = document.createElement('canvas'); v.className = 'vignette'; v.width = v.height = 130; rendreTuile(v, id);
    const mot = document.createElement('b'); mot.textContent = nom;
    cadre.append(v); b.append(cadre, mot); b.onclick = () => void montrer(vers); cases.append(b);
  }
  requestAnimationFrame(() => { let e: HTMLElement | null = cases; while (e && e.scrollWidth <= e.clientWidth + 4) e = e.parentElement; e?.scrollTo({ left: 9999, behavior: 'smooth' }); });
}
const barre = (mot: string): void => [...racine.querySelectorAll<HTMLElement>('.bas button')].find((b) => b.textContent!.includes(mot))?.click();
function rebatir(): void {
  maisons = app.session.partie.etat.maisons.flatMap((h) => { const t = TYPES.find((id) => planToutFait(id)!.maison.toit === h.toit && planToutFait(id)!.maison.pieces.length === h.pieces.length); return t ? [batir(h, t, gout)] : []; });
  cle = '';
}

/** Le chantier du sous-sol, en accéléré : l'heure du départ, et la maison telle qu'elle sera. */
let parti: number | null = null;
let finie: Batie | null = null;
const depuis = (): number | null => (parti === null ? null : Math.min(TOTAL, (performance.now() - parti) / 1000));

/** Le casier à vin que l'on regarde, parmi les cinq. */
let casier = 1;
/** Les pages à cinq versions : celle que l'on regarde, et combien il en reste. */
let dedans: Dedans = 'vin';
const FAMILLES: Record<string, { v: readonly (Omit<(typeof VIANDE)[number], 'dessiner'> & Partial<Omit<Garni, 'dessiner'>> & { dessiner: (c: CanvasRenderingContext2D, n: number, quoi: never) => void })[]; i: number; n: number; de: string }> = {
  viande: { v: VIANDE, i: 0, n: 9, de: 'quartiers' }, tonneaux: { v: TONNEAUX, i: 0, n: 27, de: 'mesures' }, ors: { v: ORS, i: 0, n: 12000, de: 'pièces' }, rangements: { v: RANGES, i: 0, n: 56, de: '' }, presentoirs: { v: PRESENTOIRS, i: 0, n: 12, de: '' },
};
let famille = 'viande';
/** Ce que l'on met dans un rangement ou sur un présentoir, pour ceux qui laissent le choix. */
const garni: Record<string, string> = {};
const garniDe = (f: { nom: string; choix?: Garni['choix'] }): string => garni[f.nom] ?? f.choix?.[0]![0] ?? '';
/** Où en est la fonte du lingot. */
let fonte = 0;
let avecQuoi: 'pieces' | 'pepites' = 'pieces';
/** Le banc-coffre, du plus simple au plus riche ; et la lanterne, d'un côté ou de l'autre du paravent. */
let richesse = 1;
/** Le niveau du joueur, pour voir ce qui se débloque. */
let niveauJoueur = 20;
let lampe: '' | 'dessus' | 'dessous' = '';
/** La page des meubles neufs, la nuit. */
let nuitNeufs = false;
/** Le meuble que l'on regarde vieillir ; -1 : les huit. */
let meubleVu = -1;
/** L'argent qui tombe petit à petit : une image à chaque poignée de pièces. */
let verse = false;
function motDesCoffres(): string {
  const beau = (x: number): string => x.toLocaleString('fr-CA');
  const { terre } = repartir(gout.or, gout.parTerre);
  return !gout.or ? 'Plus une pièce : tout est vide.' : gout.parTerre ? `${beau(gout.or)} pièces, toutes par terre.` : `${beau(gout.or)} pièces${terre ? `, dont ${beau(terre)} par terre` : ''}.`;
}
function verser(): void {
  if (!verse || regle !== 'coffres') { verse = false; return; }
  gout = { ...gout, or: Math.min(30000, gout.or + 110) };
  // Le panneau reste en place, pour que « Arrêter » se touche bien : seule la phrase change.
  panneau.querySelector('p')!.textContent = motDesCoffres();
  if (gout.or >= 30000) { verse = false; habiller(); return; }
  setTimeout(verser, 50);
}
/** La lumière que l'on porte au sous-sol, et les lanternes posées. */
let source: Source = 'torche';
let posees = true;
let qualite = 0;

let cle = '';
const peints = document.createElement('canvas');
let peintsCle = '';
let derniere = 0;
function peindre(): void {
  requestAnimationFrame(peindre);
  if (!app) return;
  const { camera, toits } = app.session;
  ranger();
  if (nouveau) {
    // Une maison touchée : elle s'ouvre, et tout le village avec elle ; une autre fois, tout se referme.
    const la = [...toits].sort().join();
    if (la !== attendus) aller(n === null ? 0 : null);
    if (pres() !== proche) { if (proche) aller(null); habiller(); }
    const la2 = visee()?.id ?? ''; if (la2 !== regardee) { regardee = la2; habiller(); }
  }
  const w = camera.vue;
  const k = JSON.stringify([avecQuoi, garni, fonte, regle === 'fondre' && (fonte === 1 || fonte === 2) ? Math.floor(performance.now() / 90) : 0, richesse, lampe, casier, meubleVu, age, dedans, famille, FAMILLES[famille]!.i, FAMILLES[famille]!.n, w.cx, w.cy, w.echelle, camera.largeur, camera.hauteur, n, nouveau, gout]);
  const joue = nouveau && regle === 'chantier' && (n === -1 || n === 0);
  const bouge = nouveau && regle === 'incidents' && n === INCIDENTS[incident].n;
  const noir = nouveau && regle === 'sombre' && n === -1;
  const veille = nouveau && regle === 'neufs' && n === 0 && (gout.modele === PARAVENT ? !!lampe : nuitNeufs);
  if (k === cle && !joue && !bouge && !noir && !veille) return;
  // Une flamme n'a pas besoin de plus de douze images par seconde : le téléphone chauffe moins.
  if (k === cle && veille && performance.now() - derniere < 80) return;
  derniere = performance.now();
  cle = k;
  const r = Math.min(2, devicePixelRatio || 1);
  toile.width = camera.largeur * r; toile.height = camera.hauteur * r;
  if (!nouveau) return;
  const c = toile.getContext('2d')!;
  c.setTransform(r, 0, 0, r, 0, 0);
  const poser = (i: Image): void => { const p = camera.versEcran(i); c.drawImage(i.c, p.x, p.y, i.l * w.echelle, i.h * w.echelle); };
  if (n !== null && n < 0) { c.fillStyle = n < -1 ? '#000000' : '#0b0708e0'; c.fillRect(0, 0, camera.largeur, camera.hauteur); }
  if (joue && n === 0) {
    const s = depuis();
    for (const m of maisons) poser(m.vues.get(0) ?? m.ferme);
    const h = app.session.partie.etat.maisons.find((q) => q.id === maisons.find((m) => m.type === 'maison_artisan')!.id)!;
    const o = camera.versEcran({ x: 0, y: 0 });
    c.save(); c.translate(o.x, o.y); c.scale(w.echelle, w.echelle); dessinerDehors(c, { x: h.x, y: h.y }, s, performance.now() / 1000); c.restore();
  } else if (joue) {
    const s = depuis();
    const a = maisons.find((m) => m.type === 'maison_artisan')!;
    const h = app.session.partie.etat.maisons.find((m) => m.id === a.id)!;
    finie ??= batir(h, 'maison_artisan', { ...gout, fosse: 'chantier' });
    poser(a.vues.get(-1)!);
    const o = camera.versEcran({ x: 0, y: 0 });
    c.save(); c.translate(o.x, o.y); c.scale(w.echelle, w.echelle);
    dessinerChantier(c, { x: h.x, y: h.y }, s, finie, performance.now() / 1000);
    c.restore();
  }
  if (joue) {
    const s = depuis();
    const e = panneau.querySelector('.etape'); const mot = etapeDe(s).mot;
    if (e && e.textContent !== mot) e.textContent = mot;
    const u = panneau.querySelector<HTMLElement>('.avance u'); if (u) u.style.width = `${(100 * (s ?? 0)) / TOTAL}%`;
    return;
  }
  for (const m of maisons) {
    if ((regle === 'vieillir' || regle === 'annees' || regle === 'ruine') && m.type === 'chaumiere_simple') { poser(imageAgee(m)); continue; }
    const i = n === null ? null : m.vues.get(n);
    if (i) { poser(i); if (regle === 'chaleur' && couleurs && m.type === 'maison_artisan' && n !== null) { const h = app.session.partie.etat.maisons.find((q) => q.id === m.id)!; const o = camera.versEcran(h); c.save(); c.translate(o.x, o.y); c.scale(w.echelle, w.echelle); colorier(c, n, temps(), w.echelle, enDegres); c.restore(); } } else if (n === null || n > 0) poser(n !== null && m.type === 'maison_artisan' ? m.toit : m.ferme);
  }
  if (((regle === 'coffres' || regle === 'usure' || regle === 'neufs') && n === 0) || ((regle === 'casier' || regle === 'versions' || regle === 'fondre') && n === -1)) {
    const o = camera.versEcran(app.session.partie.etat.maisons.find((q) => q.id === maisons.find((m) => m.type === 'maison_artisan')!.id)!);
    c.save(); c.translate(o.x, o.y); c.scale(w.echelle, w.echelle);
    if (regle === 'coffres') dessinerCoffres(c, 0, 0, gout.or, gout.ouvert, gout.parTerre);
    else if (regle === 'neufs') {
      if (veille) {
        // La nuit bouge à chaque image, pas les meubles : on les garde peints.
        if (peintsCle !== k) { peintsCle = k; peints.width = toile.width; peints.height = toile.height; const d = peints.getContext('2d')!; d.setTransform(c.getTransform()); dessinerNeufs(d, gout.modele, richesse); }
        c.save(); c.setTransform(1, 0, 0, 1, 0, 0); c.drawImage(peints, 0, 0); c.restore();
      } else dessinerNeufs(c, gout.modele, richesse);
      if (gout.modele === PARAVENT && lampe) {
        const feu = { x: 2.75, y: lampe === 'dessus' ? 1.05 : 3.55 }; for (const q of creerMeuble('lanterne', feu.x, feu.y, 0, { graine: 3 })) q.dessiner(c, { ...envPourHeure(13), pxParM: 110 });
        const plis = PLIS.map((p) => ({ x: 2.75 + p.x * 1.45, y: 2.3 + p.y * 1.45 })); nuitSalle(c, [feu], plis.slice(1).map((p, i) => [plis[i]!, p] as const), performance.now() / 1000);
      }
      else if (nuitNeufs && gout.modele !== PARAVENT) {
        const s = performance.now() / 1000;
        if (gout.modele === 3) nuitPoele(c, 2.75, 2.3, 1.6, s);
        else if (gout.modele < 0) nuitPoele(c, 4.6, 1.35, 0.68, s);
        else { const feu = { x: 1.1, y: 3.6 }; for (const q of creerMeuble('lanterne', feu.x, feu.y, 0, { graine: 3 })) q.dessiner(c, { ...envPourHeure(13), pxParM: 110 }); nuitSalle(c, [feu], [], s); }
      }
    }
    else if (regle === 'usure') dessinerUsure(c, 0, 0, meubleVu, ageMeuble(age));
    else if (regle === 'fondre') dessinerFonte(c, fonte, avecQuoi);
    else if (regle === 'versions') { const q = FAMILLES[famille]!; const f = q.v[q.i]!; if (f.de) { c.save(); c.translate(2.1, 1.72); } f.dessiner(c, q.n, (f.de ? garniDe(f) : dedans) as never); if (f.de) c.restore(); }
    else dessinerCasier(c, casier === 4 ? 1.94 : 2.05, casier === 3 ? 0.62 : casier === 4 ? 0.2 : 0.14, casier, gout.bouteilles, 1.32);
    c.restore();
  }
  if (noir) {
    const o = camera.versEcran(app.session.partie.etat.maisons.find((q) => q.id === maisons.find((m) => m.type === 'maison_artisan')!.id)!);
    c.save(); c.translate(o.x, o.y); c.scale(w.echelle, w.echelle); assombrirSousSol(c, { x: 0, y: 0 }, source, qualite, posees, gout.foyer, performance.now() / 1000); c.restore();
  }
  if (bouge) {
    const a = maisons.find((m) => m.type === 'maison_artisan')!;
    const o = camera.versEcran(app.session.partie.etat.maisons.find((m) => m.id === a.id)!);
    c.save(); c.translate(o.x, o.y); c.scale(w.echelle, w.echelle); c.lineJoin = c.lineCap = 'round';
    dessinerIncident(c, incident, reste(), performance.now() / 1000, hiver);
    c.restore();
  }
}

const SITUATIONS: Record<string, { n: number | null; large: number; dx?: number; dy?: number; gout?: Partial<Gout>; regle?: 'fondre' | 'gout' | 'echelles' | 'escaliers' | 'grenier' | 'fuite' | 'creuser' | 'vin' | 'lucarnes' | 'modeles' | 'cout' | 'chantier' | 'sombre' | 'ajout' | 'dehors' | 'chaleur' | 'places' | 'boutons' | 'incidents' | 'vieillir' | 'annees' | 'ruine' | 'neufs' | 'coffres' | 'casier' | 'versions' | 'usure' | 'gerer' }> = {
  ruine: { n: 0, large: 7.8, dx: 0.5, dy: 16.1, regle: 'ruine' }, viande: { n: -1, large: 4.2, dx: -2.5, dy: -0.8, gout: { bouteilles: 0, fini: 'pierre' }, regle: 'versions' }, tonneaux: { n: -1, large: 2.9, dx: -2.25, dy: -0.55, gout: { bouteilles: 0, fini: 'pierre' }, regle: 'versions' }, ors: { n: -1, large: 4.2, dx: -2.5, dy: -0.8, gout: { bouteilles: 0, fini: 'pierre' }, regle: 'versions' }, fondre: { n: -1, large: 4.2, dx: -2.5, dy: -0.8, gout: { bouteilles: 0, fini: 'pierre' }, regle: 'fondre' }, rangements: { n: -1, large: 2.5, dx: -2.3, dy: -0.72, gout: { bouteilles: 0, fini: 'pierre' }, regle: 'versions' }, presentoirs: { n: -1, large: 2.5, dx: -2.3, dy: -0.72, gout: { bouteilles: 0, fini: 'pierre' }, regle: 'versions' }, casier: { n: -1, large: 4.2, dx: -2.5, dy: -0.95, gout: { bouteilles: 17, fini: 'pierre' }, regle: 'casier' }, usure: { n: 0, large: 6.6, dx: -1.65, dy: 0.6, gout: { essai: 'coffres' }, regle: 'usure' }, coffres: { n: 0, large: 6.8, dx: -1.65, dy: 0.5, gout: { essai: 'coffres' }, regle: 'coffres' }, neufs: { n: 0, large: 6.8, dx: -1.65, dy: 1, gout: { essai: 'neufs' }, regle: 'neufs' }, gerer: { n: 0, large: 12, dx: 0.3, dy: 5.2, regle: 'gerer' }, vieillir: { n: null, large: 7.6, dx: 0.5, dy: 15.9, regle: 'vieillir' }, annees: { n: 0, large: 7.6, dx: 0.5, dy: 16.1, regle: 'annees' }, incidents: { n: 2, large: 11.6, dx: 0.6, dy: 3.4, gout: { tuiles: 'troue' }, regle: 'incidents' }, boutons: { n: null, large: 12, dy: 1.5, regle: 'boutons' }, places: { n: -1, large: 12, dx: 0.6, dy: 3.4, gout: { fini: 'pierre', reserve: 'vivres' }, regle: 'places' }, chaleur: { n: 0, large: 11, dx: 0.9, dy: 3.9, regle: 'chaleur' }, ajout: { n: 1, large: 13, dx: 0.3, dy: 3.2, regle: 'ajout' }, 'grenier-seul': { n: 2, large: 9, dx: 0.5, dy: 13.6, gout: { chaumiere: true } }, cout: { n: 1, large: 13, dx: 0.3, dy: 4.6, regle: 'cout' }, tuiles: { n: null, large: 19, dx: 3.6, dy: 8 }, carte: { n: null, large: 19, dx: 3.6, dy: 5 }, zoom: { n: null, large: 13 }, lucarnes: { n: null, large: 15, dx: 1.2, dy: 5.2, regle: 'lucarnes' }, etage: { n: 1, large: 17.2, dx: 2.6, dy: 3 }, grenier: { n: 2, large: 17.2, dx: 2.6, dy: 3 }, 'grenier-usage': { n: 2, large: 11, dx: 0.3, dy: 0.5, regle: 'grenier' }, fuite: { n: 2, large: 11, dx: 0.3, dy: 0.5, regle: 'fuite' }, cave: { n: -1, large: 15, dy: 4 }, 'deux-soussols': { n: -2, large: 12, dx: 0.5, dy: 2.4, gout: { profond: true, fini: 'pierre' } }, sombre: { n: -1, large: 12, dx: 0.4, dy: 4.6, gout: { noir: true, fini: 'pierre' }, regle: 'sombre' }, chantier: { n: -1, large: 9.6, dx: 0.3, dy: 3.6, gout: { fosse: 'maison' }, regle: 'chantier' }, creuser: { n: -1, large: 17.5, dx: 2.1, dy: 6.2, gout: { fini: 'terre' }, regle: 'creuser' }, vin: { n: -1, large: 10.5, dx: 0.2, dy: 1, gout: { fini: 'pierre' }, regle: 'vin' },
  balcon: { n: 1, large: 11.5, dx: 1.4, dy: 1.5 }, dessous: { n: 0, large: 11.5, dx: 1.4, dy: 1.5 }, gout: { n: 1, large: 13, dx: 0.3, dy: 3.2, regle: 'gout' },
  echelles: { n: 1, large: 5.6, dx: 0.35, dy: -1.1, regle: 'echelles' }, modeles: { n: 0, large: 6.2, dx: -1.75, dy: 0.1, gout: { essai: 'echelles' }, regle: 'modeles' }, escaliers: { n: 0, large: 6.6, dx: -1.75, dy: 0.2, gout: { essai: true }, regle: 'escaliers' }, dehors: { n: 1, large: 11, dx: 3.4, dy: 3.2, gout: { dehors: 'droit', niveau: 4 }, regle: 'dehors' }, 'places-escaliers': { n: 0, large: 11, dx: 0.5, dy: 0.5, gout: { monte: 'escalier', niveau: 4 } },
};
/** La fiche s'ouvre dans Royaume, Domaine, Maisons : la vraie page du jeu, où « Voir » devient « Gérer ». */
const fiche = creerFiche({
  temps, changer: (x) => { if (x.hiver !== undefined) hiver = x.hiver; if (x.feu !== undefined) { gout = { ...gout, feu: x.feu }; rebatir(); } },
  carte: (id) => {
    fiche.fermer(); toucher('Retour'); const h = app.session.partie.etat.maisons.find((m) => m.id === id)!; const q = h.pieces.flatMap((p) => p.contour); const [x, y] = [h.x + Math.max(...q.map((p) => p.x)) / 2, h.y + Math.max(...q.map((p) => p.y)) / 2];
    setTimeout(() => app.session.camera.recadrer({ x0: x - 6, x1: x + 6, y0: y - 6.6, y1: y + 6.6 }, { marge: 0, anime: false }), 150);
  },
});
const toucher = (mot: string): void => [...racine.querySelectorAll<HTMLButtonElement>('button')].find((b) => b.getClientRects().length > 0 && b.textContent!.trim().startsWith(mot))?.click();
racine.addEventListener('click', (ev) => {
  const q = ev.target as Element; if (!nouveau || regle !== 'gerer' || fiche.boite.contains(q)) return;
  const ligne = q.closest('.ligne-r'); const voir = q.closest<HTMLElement>('button'); const cleLa = (voir?.dataset['cle'] ? voir : ligne?.querySelector<HTMLElement>('button[data-cle]'))?.dataset['cle'] ?? '';
  const id = /^logement\/(.+)$/.exec(cleLa)?.[1] ?? (voir ? undefined : /^meubler\/(.+)$/.exec(cleLa)?.[1]);
  const h = id && app.session.partie.etat.maisons.find((m) => m.id === id);
  if (!h) { fiche.fermer(); return; }
  ev.preventDefault(); ev.stopImmediatePropagation();
  const a = maisons.find((m) => m.id === id); const grande = a?.type === 'maison_artisan';
  const vues = new Map<number, { c: HTMLCanvasElement; x: number; y: number }>(a?.vues ?? []);
  if (a && !vues.has(0)) vues.set(0, a.ferme);
  fiche.ouvrir({ id: h.id, nom: ligne?.querySelector('b')?.textContent ?? 'Maison', x: h.x, y: h.y, vues, grande, pieces: h.pieces.map((p) => p.contour), lit: !!ligne?.querySelector('[data-cle^="logement/"]') } satisfies MaisonFiche);
}, true);
setInterval(() => { if (!nouveau || regle !== 'gerer') return; for (const b of racine.querySelectorAll<HTMLElement>('.maisons-r button[data-cle^="logement/"]')) if (b.textContent === 'Voir') { b.textContent = 'Gérer'; b.setAttribute('aria-label', b.getAttribute('aria-label')!.replace('Voir sur la carte', 'Gérer')); } }, 120);
async function montrer(id: string): Promise<void> {
  const s = SITUATIONS[id];
  if (!s) return;
  fiche.fermer();
  if (racine.querySelector('.royaume')?.getClientRects().length) { toucher('Retour'); await attendre(200); }
  const { session } = app;
  const a = maisons.find((m) => m.type === 'maison_artisan');
  if (!a) return;
  if (app.session.outil !== 'regarder') { barre('Regarder'); await attendre(250); }
  regle = s.regle ?? null;
  if (id in FAMILLES) famille = id;
  tuiles = nouveau && id === 'tuiles';
  refus = ''; parti = null; finie = null;
  gout = { ...GOUT, ...s.gout };
  cacher(false); forme = 'rectangle';
  rebatir();
  planAge = app.session.partie.etat.maisons.find((h) => h.id === maisons.find((m) => m.type === 'chaumiere_simple')?.id) ?? planAge;
  if (nouveau && id === 'ruine') cacher(true);
  denree = 'legumes'; ici = 'maison_artisanfalse';
  if (id === 'chaleur') { couleurs = true; enDegres = false; }
  incident = 'toit'; regleA = null; hauts = id === 'ruine'; meubleVu = -1;
  matiere = 'torchis'; age = id === 'usure' ? 3 : id === 'annees' ? 0 : id === 'ruine' ? 4 : 2; ans = 0; soin = id === 'gerer' ? 'gens' : 'personne'; ruine = 'debout';
  saison(nouveau && (id === 'chaleur' || id === 'incidents'));
  const c = { x: a.centre.x + (s.dx ?? 0.6), y: a.centre.y + (s.dy ?? 0.5) };
  session.camera.recadrer({ x0: c.x - s.large / 2, x1: c.x + s.large / 2, y0: c.y - s.large * 0.55, y1: c.y + s.large * 0.55 }, { marge: 0, anime: false });
  aller(nouveau ? s.n : s.n === null ? null : 0);
  if (id === 'tuiles') { barre('Construire'); await attendre(300); }
  // La carte se peint par morceaux : on ne lève le voile que sur une image finie.
  const debut = performance.now();
  await attendre(500);
  while (!app.moteur.pret() && performance.now() - debut < 20000) await attendre(100);
  if (id === 'gerer') { hiver = true; for (const q of ['Royaume', 'Domaine', 'Maisons']) { toucher(q); await attendre(250); } }
  parent.postMessage({ maquette: 'pret', id }, '*');
}
addEventListener('message', (ev: MessageEvent<{ situation?: string; cote?: string }>) => {
  if (ev.source !== parent || !ev.data) return;
  if (ev.data.cote) nouveau = ev.data.cote === 'nouveau';
  if (ev.data.situation) void montrer(ev.data.situation);
});
void (async () => {
  brancherCarte(generateurPret, climatPour);
  await chargerCarte({ graine: 2136, taille: 'petite' });
  const p = new Partie(pays());
  p.ecritureAutorisee = false;
  p.nom = 'Pays d’exemple';
  document.querySelector('#attente')?.remove();
  app = creerApplication(racine, p, (x) => console.error(x), { nom: p.nom, cle: 'maquette', accueil: () => {} });
  racine.querySelector('canvas.scene')!.after(toile, touche, titre, colonne, panneau); racine.append(fiche.boite);
  rebatir();
  habiller();
  Object.assign(window, { jeu: app, montrer, avancer: (s: number) => { parti = performance.now() - s * 1000; }, regler: (x: boolean) => { nouveau = x; } });
  peindre();
  parent.postMessage({ maquette: 'ouvert' }, '*');
})();
