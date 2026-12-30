import type { EtatJeu } from '../../contrat';
import { bouton, h } from '../dom';
import { type EffetImpots, type VueImpots, essayerImpots, faireGrace, lireImpots, reglerImpots } from '../lectures';
import { insecables } from '../mode';
import type { Outils, Rubrique } from './outils';
import { dessinAlerte } from './standard';

/** La page « Impôts » : un cadre et un curseur par impôt, de 0 à 100 %. Tant que l'on glisse, tout se recalcule ; rien ne change avant « Appliquer ». Les règles : `simulation/village.ts`. */
type Id = VueImpots['impots'][number]['id'];
const s = (n: number): string => (n > 1 ? 's' : '');
/** Vert jusqu'à 25, doré jusqu'à 40, rouge ensuite. */
const ton = (t: number): string => (t <= 25 ? 'bien' : t <= 40 ? 'gene' : 'mal');
const motDe = (t: number): string => (t <= 0 ? 'aucun' : `${t}\u00a0%, ${t <= 25 ? 'supportable' : t <= 40 ? 'lourd' : 'insoutenable'}`);
const JUGEMENTS: Readonly<Record<EffetImpots['jugement'], readonly [mot: string, ton: string]>> = { libre: ['Très bien', 'bien'], supportable: ['Bien', 'bien'], lourd: ['Difficilement', 'gene'], insoutenable: ['Mal', 'mal'] };
/** Points d'estime d'une saison, en une phrase courte. */
const parSaison = (jour: number): string => { const n = Math.round(jour * 12); return n === 0 ? 'stable' : `${n > 0 ? '+' : '−'}${Math.abs(n)} par saison`; };

export function creerImpots(o: Outils): Rubrique {
  const { std } = o;
  let vue: VueImpots | null = null;
  let etat: EtatJeu | null = null;
  /** Ce que montrent les curseurs, tant que ce n'est pas appliqué. */
  let voulu: Partial<Record<Id, number>> = {};
  const taux = (): Partial<Record<Id, number>> => ({ ...Object.fromEntries(vue!.impots.map((i) => [i.id, i.taux])), ...voulu });
  const change = (): boolean => vue!.impots.some((i) => voulu[i.id] !== undefined && voulu[i.id] !== i.taux);
  const note = (texte: string): HTMLElement => h('p', 'doux note-r', insecables(texte));

  /** Trois cases, et l'alerte du jeu au-dessus. */
  function effets(v: VueImpots, effet: EffetImpots): (HTMLElement | null)[] {
    const n = effet.partiraient;
    const [mot, vaDe] = n ? [`${n} partirai${n > 1 ? 'en' : ''}t`, 'mal'] : JUGEMENTS[effet.jugement];
    const parAn = o.nombre(Math.round(effet.parAn));
    const bouge = parSaison(effet.estime);
    return [
      effet.alerte ? h('div', 'cadre-r alerte-r', std.ligne({ dessin: dessinAlerte(), titre: insecables(effet.alerte), mal: true })) : null,
      std.cases('effets', [
        { cle: 'effet/pieces', gros: parAn, petit: `Pièce${s(Math.round(effet.parAn))} par an`, classe: 'effet-r bien', dit: `Rentre par an, en pièces ou en récolte : ${parAn} pièce${s(Math.round(effet.parAn))}` },
        { cle: 'effet/familles', gros: mot, petit: 'Les familles', classe: `effet-r ${vaDe}`, dit: n ? `${n} famille${s(n)} s’en irai${n > 1 ? 'en' : ''}t dans l’année` : `${v.familles > 1 ? 'Les familles s’en sortent' : 'La famille s’en sort'} : ${mot.toLowerCase()}` },
        { cle: 'effet/estime', gros: bouge, petit: `Estime : ${Math.round(v.estime)}`, classe: `effet-r ${effet.estime < -0.04 ? 'mal' : 'bien'}`, dit: `Estime : ${Math.round(v.estime)}, ${bouge}` },
      ]),
    ];
  }
  function reglage(v: VueImpots): HTMLElement {
    /** Pendant que le doigt glisse, le curseur reste en place : seul ce qui l'entoure se refait. */
    const suivis: ((effet: EffetImpots) => void)[] = [];
    const refaire = (): void => { const effet = essayerImpots(etat!, taux()); for (const f of suivis) f(effet); };
    const impots = v.impots.map((i) => {
      const regler = (n: number): void => { voulu = { ...voulu, [i.id]: Math.max(0, Math.min(100, Math.round(n))) }; };
      const curseur = h('input');
      Object.assign(curseur, { type: 'range', min: '0', max: '100', step: '1', value: String(taux()[i.id]) });
      curseur.className = 'curseur-r';
      curseur.dataset.cle = `impot/${i.id}`;
      curseur.setAttribute('aria-label', `${i.nom}, en pour cent`);
      curseur.addEventListener('input', () => { regler(Number(curseur.value)); refaire(); });
      curseur.addEventListener('keydown', (e) => e.stopPropagation());
      const dit = h('b', '', '');
      const compteur = h('div', '');
      const porte = h('p', 'doux', '');
      suivis.push((effet) => {
        const t = taux()[i.id] ?? 0;
        curseur.value = String(t);
        curseur.className = `curseur-r ${ton(t)}`;
        curseur.setAttribute('aria-valuetext', motDe(t));
        dit.textContent = motDe(t);
        dit.className = `mot-r ${ton(t)}`;
        compteur.replaceChildren(o.compteur({ cle: `impot/${i.id}/compte`, nom: i.nom, valeur: t, min: 0, max: 100, regler: (n) => { regler(n); o.peindre(); } }));
        // Un seul impôt : la case « Pièces par an » le dit déjà.
        porte.textContent = `Sur ${i.porte}${v.impots.length > 1 ? ` : ${o.nombre(Math.round(effet.lignes[i.id] ?? 0))} par an` : ''}`;
      });
      return h('div', 'cadre-r impot-r', h('p', '', h('b', '', i.nom), dit), h('div', 'glisse-r', curseur, compteur), porte);
    });
    const cela = h('div', '');
    suivis.push((effet) => cela.replaceChildren(...effets(v, effet).filter((x) => x !== null)));
    const appliquer = bouton('principal', () => { if (o.agir((e) => reglerImpots(e, taux()))?.ok) voulu = {}; }, 'Appliquer');
    appliquer.dataset.cle = 'impots/appliquer';
    suivis.push(() => { appliquer.disabled = !change(); });
    // Sans retour : on demande « Oui » dessous. Le bouton garde la taille d'« Appliquer », son voisin.
    const ditGrace = v.grace ? `Grâce : encore ${v.grace} jour${s(v.grace)}` : 'Faire grâce';
    const { bouton: grace, question } = std.demanderOui({ question: 'Faire grâce ?', sous: 'Pas d’impôts pendant 12 jours', sansRetour: true, bouton: { texte: ditGrace, cle: 'impots/grace', dit: ditGrace, inactif: v.grace > 0, faire: () => void o.agir(faireGrace) } });
    grace.className = 'plat-r';
    refaire();
    // Personne encore : rien à prévoir, mais le taux se règle avant la première famille.
    if (!v.familles) return std.page('argent-r', o.vide('Aucune famille ne vit encore chez toi : personne ne te doit rien.'), std.colonnes(impots, [o.peutAgir ? h('div', 'actions-r', appliquer) : null]));
    return std.page('argent-r', std.colonnes(impots, [
      h('section', '', h('h2', '', 'Ce que cela fait'), cela),
      o.peutAgir ? h('div', 'actions-r', grace, appliquer) : null,
      question.length ? h('div', 'cadre-r', ...question) : null,
      note(v.grace ? 'Tant que dure la grâce, personne ne te doit rien.' : 'Chaque famille porte sa part tous les six jours, en pièces ou en récolte. Faire grâce arrête tout 12 jours, et l’estime monte de 15.'),
    ]));
  }
  return {
    lire(e) { etat = e; return (vue = lireImpots(e)); },
    corps() {
      if (!vue) return o.vide('Les familles ne viennent pas encore ici.');
      if (!vue.impots.length) return o.vide(insecables(vue.phrase ?? ''));
      return reglage(vue);
    },
    reculer: () => false,
    ouvrir() { voulu = {}; },
  };
}
