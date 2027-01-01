import { bouton, h } from './dom';

/** Un prix que l'on règle sur la carte : moins, le nombre, plus. Le nombre s'écrit aussi ; tenir le doigt sur un bouton le fait défiler. */
export interface ReglagePrix { nom: string; valeur: number; min: number; max: number; regler(n: number): void }
/** Le pas suit la somme : 1 sous 50, 5 sous 200, 10 sous 1 000, 50 au-delà. */
export const pasDuPrix = (n: number): number => (n < 50 ? 1 : n < 200 ? 5 : n < 1000 ? 10 : 50);
export function creerCompteurPrix(): { element: HTMLElement; montrer(r: ReglagePrix): void } {
  let r: ReglagePrix | null = null;
  // Sous un doigt tenu, une petite carte ne se redessine pas : le compteur avance de lui-même, et `montrer` confirme après.
  const mettre = (n: number): void => {
    if (!r) return;
    const valeur = Math.max(r.min, Math.min(r.max, Math.round(n)));
    const { regler } = r;
    r = { ...r, valeur };
    ecrire();
    regler(valeur);
  };
  const ecrire = (): void => {
    if (!r) return;
    champ.value = String(r.valeur);
    champ.classList.toggle('long-prix', r.valeur > 9999);
    borner(r);
  };
  const borner = (x: ReglagePrix): void => { moins.disabled = x.valeur <= x.min; plus.disabled = x.valeur >= x.max; };
  let attente = 0;
  const arreter = (): void => window.clearTimeout(attente);
  const pas = (sens: 1 | -1, signe: string, dit: string): HTMLButtonElement => {
    let tenu = false;
    const aller = (): void => { if (!r) return; const p = pasDuPrix(sens < 0 ? r.valeur - 1 : r.valeur); mettre(sens > 0 ? Math.floor(r.valeur / p) * p + p : Math.ceil(r.valeur / p) * p - p); };
    // Un toucher ordinaire passe par `click` ; tenu, il défile, et le `click` qui suit ne compte pas.
    const b = bouton('', () => { if (!tenu) aller(); tenu = false; }, signe);
    b.dataset.cle = `prix/${dit}`;
    const defiler = (): void => { tenu = true; aller(); attente = window.setTimeout(defiler, 90); };
    b.addEventListener('pointerdown', () => { tenu = false; arreter(); attente = window.setTimeout(defiler, 450); window.addEventListener('pointerup', arreter, { once: true }); });
    for (const fin of ['pointerup', 'pointerleave', 'pointercancel']) b.addEventListener(fin, arreter);
    return b;
  };
  const [moins, plus] = [pas(-1, '−', 'moins'), pas(1, '+', 'plus')];
  const champ = h('input');
  Object.assign(champ, { type: 'text', inputMode: 'numeric', autocomplete: 'off' });
  champ.dataset.cle = 'prix/champ';
  champ.addEventListener('focus', () => champ.select());
  champ.addEventListener('change', () => { const n = parseInt(champ.value.replace(/\D/g, ''), 10); if (Number.isFinite(n)) mettre(n); else if (r) champ.value = String(r.valeur); });
  champ.addEventListener('keydown', (e) => { e.stopPropagation(); if (e.key === 'Enter') champ.blur(); });
  return {
    // 30 pixels à l'œil, 44 pour le doigt (demande du créateur : « vraiment petit, et ce partout »).
    element: h('div', 'compteur-prix', moins, champ, plus),
    montrer(x) {
      r = x;
      if (document.activeElement !== champ || Number(champ.value) > x.max) ecrire(); else borner(x);
      champ.setAttribute('aria-label', x.nom);
      moins.setAttribute('aria-label', `${x.nom} : moins`);
      plus.setAttribute('aria-label', `${x.nom} : plus`);
    },
  };
}
