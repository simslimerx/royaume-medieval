import type { EtatJeu } from '../../contrat';
import { bouton, h } from '../dom';
import { icone } from '../icones';
import { type EffetImpots, type VueImpots, essayerImpots, faireGrace, lireImpots, reglerImpots } from '../lectures';
import { insecables } from '../mode';
import { type NomIconeRoyaume, iconeRoyaume } from './icones';
import type { Outils, Rubrique } from './outils';

/** L'écran Impôts (maquette b17) : un curseur par impôt, de 0 à 100 %. Tant que l'on glisse, tout se recalcule ; rien ne change avant « Appliquer ». Les règles : `simulation/village.ts`. */
type Id = VueImpots['impots'][number]['id'];
const s = (n: number): string => (n > 1 ? 's' : '');
/** Vert jusqu'à 25, doré jusqu'à 40, rouge ensuite : les mêmes mots que la légende. */
const ton = (t: number): string => (t <= 25 ? 'bien' : t <= 40 ? 'gene' : 'mal');
const JUGEMENTS: Readonly<Record<EffetImpots['jugement'], string>> = { libre: 'Très bien', supportable: 'Bien', lourd: 'Difficilement', insoutenable: 'Mal' };
/** Points d'estime d'une saison, en une phrase courte. */
const parSaison = (jour: number): string => { const n = Math.round(jour * 12); return n === 0 ? 'stable' : `${n > 0 ? '+' : '−'}${Math.abs(n)} par saison`; };

export function creerImpots(o: Outils): Rubrique {
  let vue: VueImpots | null = null;
  let etat: EtatJeu | null = null;
  /** Ce que montrent les curseurs, tant que ce n'est pas appliqué. */
  let voulu: Partial<Record<Id, number>> = {};
  const taux = (): Partial<Record<Id, number>> => ({ ...Object.fromEntries(vue!.impots.map((i) => [i.id, i.taux])), ...voulu });
  const change = (): boolean => vue!.impots.some((i) => voulu[i.id] !== undefined && voulu[i.id] !== i.taux);
  const enPieces = (n: number): string => `${o.nombre(Math.round(n))} pièce${s(Math.round(n))}`;

  function reglage(v: VueImpots): HTMLElement {
    const suivis: (() => void)[] = [];
    let effet = essayerImpots(etat!, taux());
    const refaire = (): void => { effet = essayerImpots(etat!, taux()); for (const f of suivis) f(); };
    const lignes = v.impots.map((i) => {
      const curseur = h('input');
      Object.assign(curseur, { type: 'range', min: '0', max: '100', step: '1', value: String(taux()[i.id]) });
      curseur.className = 'curseur-r';
      curseur.dataset.cle = `impot/${i.id}`;
      curseur.setAttribute('aria-label', `${i.nom}, en pour cent`);
      const [parAn, dit] = [h('span', 'doux', ''), h('b', 'taux-r', '')];
      const regler = (n: number): void => { voulu = { ...voulu, [i.id]: Math.max(0, Math.min(100, Math.round(n))) }; refaire(); };
      curseur.addEventListener('input', () => regler(Number(curseur.value)));
      curseur.addEventListener('keydown', (e) => e.stopPropagation());
      const pas = (d: number, signe: string, nom: string): HTMLButtonElement => { const b = bouton('pas-r', () => regler((taux()[i.id] ?? 0) + d), signe); b.dataset.cle = `impot/${i.id}/${nom}`; b.setAttribute('aria-label', `${i.nom} : ${nom}`); return b; };
      suivis.push(() => {
        const t = taux()[i.id] ?? 0;
        curseur.value = String(t);
        curseur.className = `curseur-r ${ton(t)}`;
        curseur.style.setProperty('--part', `${t}%`);
        parAn.textContent = `${o.nombre(Math.round(effet.lignes[i.id] ?? 0))} par an`;
        dit.textContent = `${t}\u00a0%`;
        dit.className = `taux-r ${ton(t)}`;
      });
      return h('div', 'impot-r', h('p', '', h('b', '', i.nom), parAn), h('div', 'glisse-r', pas(-1, '−', 'moins'), curseur, pas(1, '+', 'plus'), dit), h('p', 'doux', `Sur ${i.porte}.`));
    });
    const alerte = h('div', 'cadre-r avis-r impots-alerte', h('div', 'ligne-r', iconeRoyaume('alerte'), h('p', '', '')));
    const texteAlerte = alerte.querySelector('p')!;
    const rang = (ic: NomIconeRoyaume | 'commerce', valeur: HTMLElement, texte: HTMLElement): HTMLElement => h('div', 'ligne-r', ic === 'commerce' ? icone(ic) : iconeRoyaume(ic), texte, valeur);
    const [rentre, sort, estime] = [h('b', '', ''), h('b', '', ''), h('b', '', '')];
    const [quiPart, combien] = [h('p', '', ''), h('p', '', `Estime : ${Math.round(v.estime)}`)];
    const appliquer = bouton('principal', () => { if (o.agir((e) => reglerImpots(e, taux()))?.ok) voulu = {}; }, 'Appliquer');
    appliquer.dataset.cle = 'impots/appliquer';
    const grace = bouton('plat-r', () => void o.agir(faireGrace), v.grace ? `Grâce : encore ${v.grace} jour${s(v.grace)}` : 'Faire grâce');
    grace.dataset.cle = 'impots/grace';
    grace.disabled = v.grace > 0 || !v.familles;
    suivis.push(() => {
      alerte.hidden = !effet.alerte || !v.familles;
      texteAlerte.textContent = insecables(effet.alerte ?? '');
      rentre.textContent = enPieces(effet.parAn);
      rentre.className = effet.parAn > 0 ? 'gagne-r' : '';
      const n = effet.partiraient;
      quiPart.textContent = !v.familles ? 'Aucune famille ne paie encore' : n ? `${n} famille${s(n)} s’en irai${n > 1 ? 'en' : ''}t dans l’année` : v.familles > 1 ? 'Les familles s’en sortent' : 'La famille s’en sort';
      sort.textContent = v.familles && !n ? JUGEMENTS[effet.jugement] : '';
      sort.className = effet.jugement === 'lourd' || effet.jugement === 'insoutenable' ? 'manque-r' : 'gagne-r';
      estime.textContent = v.familles ? parSaison(effet.estime) : '';
      estime.className = effet.estime < -0.04 ? 'manque-r' : 'gagne-r';
      appliquer.disabled = !change();
    });
    for (const f of suivis) f();
    return h('div', 'une-r',
      o.section('Impôts', o.cadre('', lignes), h('p', 'legende-r', h('span', 'bien', 'supportable'), h('span', 'gene', 'lourd'), h('span', 'mal', 'insoutenable'))),
      alerte, o.section('Ce que cela fait', o.cadre('', [rang('commerce', rentre, h('p', '', 'Rentre par an, en pièces ou en récolte')), rang('gens', sort, quiPart), rang('coeur', estime, combien)])),
      o.peutAgir ? h('div', 'actions-r', grace, appliquer) : null,
      h('p', 'doux note-r', insecables(v.grace ? 'Tant que dure la grâce, personne ne te doit rien.' : 'Chaque famille porte sa part chez toi tous les six jours. Faire grâce arrête tout pendant 12 jours : l’estime monte de 15.')));
  }
  return {
    lire(e) { etat = e; return (vue = lireImpots(e)); },
    corps() {
      if (!vue) return o.vide('Les familles ne viennent pas encore ici.');
      return vue.impots.length ? reglage(vue) : o.vide(insecables(vue.phrase ?? ''));
    },
    reculer: () => false,
    ouvrir() { voulu = {}; },
  };
}
