import './jeu/interface/styles/jeu.css';
import { climatPour } from './carte';
import { brancherCarte, deserialiser } from './modele';
import { chargerCarte, generateurPret } from './jeu/moteur';
import { type Application, creerApplication } from './jeu/interface/application';
import { Partie } from './jeu/interface/magasin';
import { peupler } from './jeu/interface/morceaux';
import type { EtatJeu } from './jeu/contrat';
import base from './maquette-base.txt?raw';
import { SITUATIONS } from './maquette-situations';

/** Le vrai jeu, ouvert sur une partie d'exemple ; la page de la maquette lui dit quelle situation montrer. Rien n'est enregistré. */
const racine = document.querySelector<HTMLElement>('#jeu')!;
let app: Application | null = null;
let depart: EtatJeu;
let tour = 0;
const attendre = (ms: number): Promise<void> => new Promise((r) => setTimeout(r, ms));
const visibles = (): HTMLElement[] => [...document.querySelectorAll<HTMLElement>('button')].filter((b) => b.getClientRects().length > 0);
async function montrer(id: string): Promise<void> {
  const moi = ++tour;
  const s = SITUATIONS[id];
  if (!s) return;
  parent.postMessage({ maquette: 'charge', id }, '*');
  await attendre(30);
  try { app?.detruire(); } catch (e) { console.error(e); }
  racine.replaceChildren();
  let e = depart;
  const debut = e;
  try { if (s.etat) e = s.etat(debut); } catch (x) { console.error('SITUATION', id, x); }
  const p = new Partie(e);
  p.ecritureAutorisee = false;
  p.nom = 'Pays d’exemple';
  app = creerApplication(racine, p, (x) => console.error(x), { nom: p.nom, cle: 'maquette', accueil: () => {} });
  Object.assign(window, { jeu: app });
  const { session } = app;
  const c = {
    session, attendre,
    async cle(k: string): Promise<boolean> {
      for (let i = 0; i < 12; i++) {
        const b = [...document.querySelectorAll<HTMLElement>(`[data-cle="${k}"]`)].find((x) => x.getClientRects().length > 0);
        if (b) { b.click(); await attendre(120); return true; }
        await attendre(60);
      }
      console.warn('PAS TROUVE', id, k);
      return false;
    },
    async mot(m: string): Promise<boolean> {
      for (let i = 0; i < 12; i++) {
        const b = visibles().find((x) => x.textContent!.replace(/\u00a0/g, ' ').trim().startsWith(m));
        if (b) { b.click(); await attendre(120); return true; }
        await attendre(60);
      }
      console.warn('PAS TROUVE', id, m);
      return false;
    },
    async page(nom: string, rubrique = ''): Promise<void> {
      visibles().filter((b) => b.closest('.outils') && b.textContent!.includes('Royaume')).at(-1)?.click();
      await attendre(300);
      if (rubrique) visibles().filter((b) => b.textContent!.trim().replace(/[A-Z]$/, '') === rubrique || b.textContent!.trim() === rubrique).at(-1)?.click();
      await attendre(200);
      const q = [...document.querySelectorAll<HTMLElement>(`[data-cle="ecran/${nom}"]`)].find((x) => x.getClientRects().length > 0);
      if (q) { q.click(); await attendre(200); }
    },
    ici: () => moi === tour,
  };
  await attendre(250);
  try { await s.montrer(c); } catch (x) { console.error('SITUATION', id, x); }
  if (moi === tour) parent.postMessage({ maquette: 'pret', id }, '*');
}
addEventListener('message', (ev: MessageEvent<{ situation?: string }>) => { if (ev.source === parent && typeof ev.data?.situation === 'string') void montrer(ev.data.situation); });
void (async () => {
  brancherCarte(generateurPret, climatPour);
  await chargerCarte({ graine: 1, taille: 'petite' });
  const lu = deserialiser(base);
  if (!lu.ok) throw new Error(lu.raison);
  depart = peupler(lu.etat);
  document.querySelector('#attente')?.remove();
  Object.assign(window, { montrer });
  parent.postMessage({ maquette: 'ouvert' }, '*');
})();
