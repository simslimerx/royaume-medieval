import type { Peintre } from '../../catalogue/peintre';
import { COUR } from '../../simulation/donnees/lignee';
import { type BoutonCarte, type CarteGens, type VueCarte, creerCarteGens, gestes, phrase } from './carteGens';
import { h } from './dom';
import { icone } from './icones';
import type { VueBijou, VuePromis } from './lectures';
import { insecables, nouer } from './mode';
import { iconeRoyaume } from './royaume/icones';
import { portrait } from './royaume/images';
import { creerRangeeBijoux } from './rangeeBijoux';
import type { Session } from './session';

/**
 * La petite carte d'une rencontre (carnet des menus, 30 décembre) : la même forme que celle d'une famille ; à quel point vous vous plaisez, qui c'est,
 * et trois cases qui disent ce qu'elles donnent, ou combien attendre. Les chiffres viennent de `COUR`.
 */

/** Ce que l'on offre faute de ce qu'il ou elle aime : le mot de la simulation (`cadeauPour`). */
const PANIER = 'un panier de vivres';
/** Les raisons de la simulation, en deux ou trois mots. Un essai vérifie qu'aucune n'est oubliée. */
const COURTS: readonly (readonly [RegExp, string | ((n: string) => string)])[] = [
  // Se promener
  [/^Vous êtes déjà en promenade/, 'En promenade'], [/déjà promenés aujourd’hui/, 'Demain'], [/^On se promène de jour/, 'La nuit'], [/tous les deux dehors/, 'Pas dehors'], [/l’ouvrage en cours/, 'Occupé'], [/dort encore/, 'Quelqu’un dort'], [/^Approche-toi/, 'Trop loin'],
  // Offrir
  [/^Ton dernier cadeau .* (\d+) jour/, (n) => `Dans ${n} jour${Number(n) > 1 ? 's' : ''}`], [/^Il te faut .*panier/, 'Rien à offrir'],
  // Demander
  [/^C’est déjà oui/, 'C’est oui'], [/promis ta main/, 'Main promise'], [/réfléchir : encore (\d+) jour/, (n) => `Dans ${n} jour${Number(n) > 1 ? 's' : ''}`], [/connaissez pas encore assez/, `Dès ${COUR.oser}`],
  [/maison couverte/, 'Une maison'], [/lit pour deux/, 'Un lit'], [/estime du village/, `Estime ${COUR.estime}`],
];
/** Rien ne convient : « Pas maintenant ». */
export function motCourt(raison: string): string {
  for (const [quoi, mot] of COURTS) { const m = quoi.exec(raison); if (m) return typeof mot === 'string' ? mot : mot(m[1]!); }
  return 'Pas maintenant';
}
/** Le mot court de chaque case, et la phrase entière. */
export function casesDe(v: VuePromis): Record<'promener' | 'offrir' | 'demander', { mot: string; dit: string; possible: boolean }> {
  const { promener: p, offrir: o, demander: d } = v;
  const il = v.sexe === 'femme' ? 'Elle' : 'Il';
  const gain = o.dit === PANIER ? COUR.offrir : COUR.aSonGout;
  return {
    promener: { possible: p.possible, mot: p.possible ? `+${COUR.promenade}` : motCourt(p.raison ?? ''), dit: p.raison ?? `Se promener ensemble : vous vous plairez un peu plus, ${COUR.promenade} points.` },
    offrir: { possible: o.possible, mot: o.possible ? `+${gain}` : motCourt(o.dit), dit: o.possible ? `Offrir ${o.dit}${gain === COUR.aSonGout ? ', à son goût' : ''} : ${gain} points.` : o.dit },
    demander: { possible: d.possible, mot: !d.possible ? motCourt(d.raison ?? '') : d.risque ? 'Pas certain' : `${il} dira oui`, dit: d.raison ?? (d.risque ? 'Tu peux demander, mais c’est encore tôt : la réponse peut être non.' : `Tu peux demander ${v.nom.split(' ')[0]} en mariage : ${il.toLowerCase()} dira oui.`) },
  };
}

export function creerCarteRencontre(session: Session, peintre: Peintre): Pick<CarteGens, 'element'> & { suivre(maintenant: number): void } {
  const f = session.maFamille;
  /** La case pâle que l'on vient de toucher : sa raison se lit dessous. */
  let pourquoi: string | null = null;
  const carte = creerCarteGens('carte-rencontre', peintre, { fermer: () => f.fermer() });

  const bijoux = creerRangeeBijoux(peintre, () => carte.refaire());

  function barre(v: VuePromis): HTMLElement {
    const plein = h('i', '');
    plein.style.width = `${v.barre}%`;
    const seuil = (n: number): HTMLElement => { const e = h('em', ''); e.style.left = `${n}%`; return e; };
    const x = h('div', 'amour-gens', h('p', '', h('b', '', v.humeur), h('span', '', String(v.barre))), h('span', 'barre-gens', plein, seuil(COUR.oser), seuil(COUR.sur)));
    x.setAttribute('role', 'img');
    x.setAttribute('aria-label', `${v.humeur} : ${v.barre} sur 100. On peut demander à partir de ${COUR.oser}, et c’est oui à partir de ${COUR.sur}.`);
    return x;
  }
  const trois = (v: VuePromis, l: readonly VueBijou[]): HTMLElement[] => {
    const b = bijoux.choisi(l);
    const c = { ...casesDe(v), ...(b && { offrir: { possible: true, mot: `+${b.cour}`, dit: `Offrir ${b.nom} : ${b.cour} points.` } }) };
    const geste = (cle: keyof typeof c, nom: string, image: Element, faire: () => void): BoutonCarte => {
      const { mot, dit, possible } = c[cle];
      return {
        nom, cle, image, mot, dit: `${nom}. ${dit}`, refus: !possible, ...(possible && cle === 'demander' && { ton: 'fort' as const }), ...(!possible && { ouvert: pourquoi === cle }),
        faire: () => { if (possible) { pourquoi = null; faire(); } else pourquoi = pourquoi === cle ? null : cle; carte.refaire(); },
      };
    };
    const raison = pourquoi && !c[pourquoi as keyof typeof c].possible ? c[pourquoi as keyof typeof c].dit : null;
    // Ce que l'on donnera se lit avant de le donner.
    const donne = b || v.offrir.possible ? h('p', 'phrase-gens', nouer(`Offrir : ${b ? b.nom : v.offrir.dit}`)) : null;
    return [gestes([geste('promener', 'Se promener', icone('promener'), () => f.promener()), geste('offrir', 'Offrir', icone('cadeau'), () => (b ? f.offrirBijou(b) : f.offrir())), geste('demander', 'Demander', iconeRoyaume('coeur'), () => f.demander())]), ...(donne ? [donne] : []), ...(raison ? [phrase(raison, 'mal')] : []), ...bijoux.dessiner(l, (x) => `Vous vous plairez plus : +${x.cour}.`)];
  };
  function lire(): VueCarte | null {
    const v = f.lire();
    if (!v) return null;
    const q = f.lireQuestion();
    const l = f.bijoux();
    return {
      cle: JSON.stringify([v.id, v.nom, v.barre, v.humeur, v.age, v.metier, v.qui, v.aime, v.promener, v.offrir, v.demander, q, pourquoi, l.map((x) => [x.ressource, x.libres])]), nom: v.nom, sous: `${v.metier.charAt(0).toUpperCase()}${v.metier.slice(1)}, ${v.age} ans`, dit: `${v.qui}. Aime ${v.aime}.`,
      portrait: { cle: v.id, dessiner: () => portrait(peintre, `rencontre/${v.id}`, v.nom, v.personne) },
      corps: () => [
        barre(v), h('div', 'qui-gens', h('span', '', iconeRoyaume('gens'), h('b', '', insecables(v.qui))), h('span', '', iconeRoyaume('coeur'), h('b', '', nouer(`Aime ${v.aime}`)))),
        ...(q ? [carte.question(q, () => f.renoncer(), () => f.repondre())] : trois(v, l)),
      ],
    };
  }
  let montree: string | null = null;
  return {
    element: carte.element,
    suivre(maintenant) {
      if (f.carte !== montree) { montree = f.carte; pourquoi = null; bijoux.oublier(); carte.refaire(true); }
      carte.suivre(maintenant, f.carte !== null && session.visite && !session.tiroir, lire);
    },
  };
}
