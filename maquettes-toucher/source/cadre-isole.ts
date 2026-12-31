/** Avant le jeu : pas de stockage ni d'historique à lui dans la page, les conseils du premier jour déjà lus, et un rythme que la page peut ralentir. */
const boite = new Map<string, string>();
const vus = new Set(['royaume-indication-mur', 'royaume-conseil-modifier', 'royaume-conseil-porte', 'royaume-conseil-agir', 'royaume-conseil-ordres', 'royaume-conseil-pause', 'royaume-conseil-terrain']);
const memoire = {
  getItem: (k: string) => boite.get(k) ?? (vus.has(k) || /^royaume-conseil-tenir/.test(k) ? 'vu' : null),
  setItem: (k: string, v: string) => void boite.set(k, String(v)),
  removeItem: (k: string) => void boite.delete(k), clear: () => boite.clear(), key: (i: number) => [...boite.keys()][i] ?? null,
  get length() { return boite.size; },
};
try { Object.defineProperty(window, 'localStorage', { value: memoire, configurable: true }); } catch { /* le jeu s'en passe */ }
try { history.pushState = () => { throw new Error('pas ici'); }; } catch { /* idem */ }

const vrai = window.requestAnimationFrame.bind(window);
/** Entre deux images du téléphone que l'on ne touche pas (ms). */
const REPOS = 450;
let lent = false;
let reveiller: (() => void) | null = null;
const suites: (() => void)[] = [];
export function ralentir(oui: boolean): void {
  lent = oui;
  if (!oui) reveiller?.();
}
/** À chaque image du jeu, qu'il aille vite ou lentement. */
export const surRalenti = (f: () => void): void => { suites.push(f); };
let derniere = 0;
window.requestAnimationFrame = (f) => {
  const jouer = (): number => vrai((t) => { f(t); if (t !== derniere) { derniere = t; for (const g of suites) g(); } });
  if (!lent) return jouer();
  const m = setTimeout(() => { reveiller = null; jouer(); }, REPOS);
  const avant = reveiller;
  reveiller = () => { avant?.(); clearTimeout(m); reveiller = null; jouer(); };
  return 0;
};
