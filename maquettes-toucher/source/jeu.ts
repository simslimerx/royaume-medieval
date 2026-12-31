/**
 * Un téléphone de la maquette : le VRAI jeu de la branche en ligne, ouvert sur le village préparé.
 * `#gauche` : tel quel. `#droite` : le même, avec `proposition.ts` par-dessus. La page lui parle par messages.
 */
import './cadre-isole';
import '../../src/jeu/interface/styles/jeu.css';
import { climatPour, solEn } from '../../src/carte';
import { creerApplication } from '../../src/jeu/interface/application';
import { petitMenu } from '../../src/jeu/interface/actions';
import { Partie, lireInstantane } from '../../src/jeu/interface/magasin';
import { chargerCarte, generateurPret } from '../../src/jeu/moteur';
import type { EtatJeu } from '../../src/jeu/contrat';
import { brancherCarte, carteDe, creerHistorique } from '../../src/modele';
import { ralentir, surRalenti } from './cadre-isole';
import { type Reglages, proposer } from './proposition';
import village from './village.json';

type P = { x: number; y: number };
const lieux = village.lieux as unknown as Record<string, P | P[]>;
const droite = location.hash.includes('droite');
/** Pour l'inventaire : un journalier et un messager de plus. La page s'en passe, pour rester lisible. */
const tout = location.hash.includes('tout');
const dire = (m: object): void => { parent.postMessage({ de: droite ? 'droite' : 'gauche', ...m }, '*'); };
const reglages: Reglages = { version: 'A', main: 'pose', nature: 'pareil', herbe: 'agir', sol: 'personne' };

async function ouvrir(): Promise<void> {
  brancherCarte(generateurPret, climatPour);
  await chargerCarte({ graine: 1, taille: 'petite' }, (part) => dire({ quoi: 'progres', part }));
  const lu = lireInstantane(village.partie)!.etat;
  const s0 = lu.simulation!;
  const depart: EtatJeu = tout ? lu : { ...lu, simulation: { ...s0, personnes: s0.personnes.filter((p) => !p.venue && !p.visite), lettres: s0.lettres.map((l) => ({ ...l, lue: true })) } };
  const partie = new Partie(depart);
  partie.nom = 'Clairval';
  partie.ecritureAutorisee = false;
  const app = creerApplication(document.querySelector<HTMLElement>('#jeu')!, partie, (e) => { console.error(e); dire({ quoi: 'panne', texte: String(e) }); }, { nom: 'Clairval', cle: 'maquette', accueil: () => {} });
  const s = app.session;
  document.querySelector('#attente')?.remove();

  const memoire = droite ? proposer(s, app.moteur, reglages) : null;

  const ecran = (p: P): P => s.camera.versEcran(p);
  const lieu = (nom: string): P => { const l = lieux[nom]!; return Array.isArray(l) ? l[0]! : l; };
  /** La carte, assez près pour qu'un doigt tombe sur quelqu'un, et ce point au milieu de ce qui reste visible. */
  const cadrer = (p: P, d = 5.2): void => s.camera.recadrer({ x0: p.x - d, y0: p.y - d * 0.8, x1: p.x + d, y1: p.y + d * 0.8 }, { marge: 0, anime: false });
  const attendre = (ms: number): Promise<void> => new Promise((f) => setTimeout(f, ms));

  // Prise pour l'inventaire et la vérification.
  Object.assign(window, { jeu: app, reglages, lieux, cadrer, eau: (etat: EtatJeu, de: P) => { const c = carteDe(etat)!; for (let r = 2; r < 150; r++) for (let k = 0; k < 64; k++) { const p = { x: de.x + Math.cos((k * Math.PI) / 32) * r, y: de.y + Math.sin((k * Math.PI) / 32) * r }; if ([[0, 0], [3, 0], [-3, 0], [0, 3], [0, -3]].every(([x, y]) => solEn(c, p.x + x!, p.y + y!) === 'eau')) return p; } return null; } });

  let tour = 0;
  async function situation(id: string): Promise<number> {
    const moi = ++tour;
    ralentir(false);
    s.changerOutil('agir');
    (partie as unknown as { h: unknown }).h = creerHistorique(depart);
    s.guides = { marques: [] };
    s.selection.choisir(null);
    s.toits.clear();
    s.nouvelleAction();
    memoire?.oublier();
    s.version++;
    if (id === 'meuble') s.placer({ genre: 'meuble', type: 'banc', modele: 0, fixe: true });
    else if (id === 'mur') s.prendreMur();
    else s.ouvrirConstruire('abris');
    await attendre(350);
    if (moi !== tour) return -1;
    cadrer({ x: 97.7, y: 95.4 });
    await attendre(120);
    if (moi !== tour) return -1;
    if (id === 'meuble') s.placement!.viser({ x: 97, y: 93.4 });
    if (id === 'mur') for (const p of [{ x: 99.4, y: 97.6 }, { x: 94, y: 97.6 }, { x: 94, y: 93.8 }]) s.trace.toucher(ecran(p));
    s.nouvelleAction();
    s.version++;
    dire({ quoi: 'situation', id });
    return moi;
  }
  /** Un vrai toucher, comme celui d'un doigt, à cet endroit de la carte. */
  function poserLeDoigt(p: P): void {
    const q = ecran(p);
    const el = document.elementFromPoint(q.x, q.y);
    if (el?.tagName !== 'CANVAS') return dire({ quoi: 'couvert' });
    const o = { clientX: q.x, clientY: q.y, pointerId: 77, pointerType: 'touch', isPrimary: true, button: 0, bubbles: true, cancelable: true };
    el.dispatchEvent(new PointerEvent('pointerdown', { ...o, buttons: 1 }));
    // Levé aussitôt : l'autre téléphone prend le clavier au même instant, et le jeu annule un geste quand il le perd.
    el.dispatchEvent(new PointerEvent('pointerup', o));
  }
  const anneau = document.createElement('div');
  anneau.className = 'anneau-maquette';
  const style = document.createElement('style');
  style.textContent = '.anneau-maquette{position:fixed;z-index:40;width:56px;height:56px;margin:-28px 0 0 -28px;border-radius:50%;border:4px solid #ffd23f;box-shadow:0 0 0 2px #2a1a16,inset 0 0 0 2px #2a1a16;pointer-events:none;opacity:0}.anneau-maquette.vu{animation:anneau-m 1.5s ease-out}@keyframes anneau-m{0%{opacity:1;transform:scale(1.7)}35%{opacity:1;transform:scale(1)}75%{opacity:1}100%{opacity:0}}@media(prefers-reduced-motion:reduce){.anneau-maquette.vu{animation:none;opacity:1}}';
  // A, avec quelque chose en main : la phrase « Ton tracé… est retiré » passe devant le petit menu, qui la cacherait (`barres.css`, `.replie`).
  style.textContent += '.maquette-dit .annonces>.bulle.visible{visibility:visible!important;position:fixed;z-index:30;left:8px;right:8px;top:98px}';
  document.head.append(style);
  document.body.append(anneau);
  function entourer(p: P): void {
    const q = ecran(p);
    anneau.style.left = `${q.x}px`;
    anneau.style.top = `${q.y}px`;
    anneau.classList.remove('vu');
    void anneau.offsetWidth;
    anneau.classList.add('vu');
    setTimeout(() => anneau.classList.remove('vu'), 1600);
  }

  addEventListener('message', ({ data, source }: MessageEvent) => {
    if (source !== parent || !data || data.de) return;
    if (data.quoi === 'situation') void situation(data.id).then(async (moi) => {
      // « Touche pour moi » : la situation d'abord, puis le même doigt au même endroit, des deux côtés.
      if (!data.lieu || moi !== tour) return;
      const p = ouEst(data.lieu) ?? lieu(data.lieu);
      if (Math.hypot(p.x - 97.7, p.y - 95.4) > 3) { cadrer(p); await attendre(700); }
      if (moi !== tour) return;
      const q = ouEst(data.lieu) ?? p;
      entourer(q);
      await attendre(650);
      if (moi !== tour) return;
      poserLeDoigt(data.lieu === 'collet' ? { x: q.x, y: q.y - 0.7 } : q);
    });
    else if (data.quoi === 'reglages') { Object.assign(reglages, data.r); memoire?.oublier(); }
    else if (data.quoi === 'lent') ralentir(!!data.oui);
  });
  /** Un mouton broute où il veut : on va le chercher là où l'écran le montre. */
  function ouEst(nom: string): P | null {
    if (nom !== 'mouton') return null;
    const l = [...(app.moteur as unknown as { monde?: { animaux: { individus: Map<string, { ou: P; case: number }> } } }).monde?.animaux.individus.entries() ?? []].filter(([k, i]) => k.startsWith('troupeau/') && i.case >= 0);
    return l[0]?.[1].ou ?? { x: 101.5, y: 105.5 };
  }

  // Ce que l'on vient de toucher devient vif ; l'autre téléphone se repose.
  addEventListener('pointerdown', (e) => { if (!e.isTrusted) return; ralentir(false); dire({ quoi: 'touche' }); }, { capture: true });
  surRalenti(() => {
    // Ce qu'il y a à l'écran, dit en clair sous le téléphone.
    const carte = s.familles.carte && s.familles.lire();
    const petit = !s.visite && !s.main && !s.tiroir && !s.construire.retouche && (s.selection.cible || s.nature || s.solChoisi || s.champChoisi) ? petitMenu(s)?.titre : null;
    const x = {
      quoi: 'etat', mode: s.outil === 'agir' ? 'Agir' : s.visite ? 'Regarder' : 'Construire',
      menu: s.roulette.ouverte ? s.roulette.titre : s.fileOuverte ? 'Ce que je fais' : carte ? `Les ${carte.nom}` : petit || null,
      main: s.placement ? 'meuble' : s.main ? (s.main.genre === 'mur' ? 'mur' : 'serie') : null, trace: partie.enTrace, coins: s.trace.coins, tiroir: s.tiroir === 'construire', message: s.message?.texte ?? null,
    };
    const cle = JSON.stringify(x);
    if (cle !== vu) { vu = cle; dire(x); }
  });
  let vu = '';
  dire({ quoi: 'pret' });
}
ouvrir().catch((e: unknown) => { console.error(e); dire({ quoi: 'panne', texte: String(e) }); });
