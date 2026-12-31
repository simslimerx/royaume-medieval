import type { LigneFiche } from './fiches';

/**
 * La deuxième ligne d'une action, dans le petit menu d'Agir : ce qu'elle donne et combien de temps, ce qu'elle change, où elle en est, ou
 * pourquoi elle ne se peut pas. En quelques mots ; la phrase entière du jeu reste à la voix. Rien n'est inventé ici : tout vient de la fiche.
 */

/** Ce que des phrases trop longues veulent dire. Seulement pour une action que l'on peut demander. */
const COURTS: Readonly<Record<string, string>> = {
  'a-qui': 'Dire qui y dort',
  quantites: 'Ce que tes gens regarnissent', montrer: 'Puis touche la chose', conduire: 'Puis touche l’endroit', maison: 'Puis touche l’endroit', 'sac-deplacer': 'Puis touche l’endroit', 'bete-attacher': 'Puis touche l’endroit', 'charger-la': 'Puis touche le tas', lit: 'Pose-le où tu veux',
  changer: 'Ce qui poussera ici', abandonner: 'Annuler le fait revenir', donner: 'Triche : tout arrive', rencontre: 'Se promener, offrir', garnir: 'S’allume seul s’il fait froid', chauffer: 'Quand il a froid', dormir: 'Jusqu’à être reposé',
  'tas-ranger': 'Il le porte dans une réserve', ranger: 'Le plus proche d’abord', 'scier-tout': 'Sauf le bois de ton feu', arroser: 'L’eau du puits ou de la rive', becher: 'Avant de semer', avis: 'Un travail pour tes gens', marchand: 'Il y va d’abord',
  'enclos-voir': 'Ses bêtes, et quoi y faire', mangeoire: 'Du grain ou du foin', 'tous-les-jours': 'Sans qu’on le lui dise', 'pre-enlever': 'Elle ne sera plus fauchée', 'pinceau-pre': 'Deux coupes par an', 'semer-pre': 'Deux coupes par an',
  'roche-galerie': 'Peins ensuite les cases', 'roche-carriere': 'Peins ensuite les cases', 'roche-salle': 'Peins ensuite les cases', 'roche-suite': 'Peins la suite', effondrer: 'Quatre heures de travail', 'arreter-ameliorer': 'Il reste comme il est',
  'metiers-tous': 'Et ceux qui viendront', 'plat-libre': 'Le meilleur, en variant', 'chef-personne': 'Chacun pour soi', 'gibier-observer': 'Ce qu’une prise donne', charger: 'Les tas autour d’elle', annuler: 'Tout revient à terre, à côté', confier: 'Brouette, bête ou charrette',
};
/** De même, une fois demandé pour de bon. */
const REGLES: Readonly<Record<string, string>> = { fumer: 'Avant chaque récolte', priorite: 'Avant tout le reste', 'tous-les-jours': 'Il y va de lui-même' };
/** Un refus déjà dit en un mot, mais qui n'apprend rien : la vraie raison le remplace. */
const VAGUES = /^(?:Pas possible|Pas encore|Il manque|Déjà en cours|Plus tard|Tisserand|Sans charron|Écuyer|Une? .*|\d+ (?:pièces?|fourrures?))$/;
const REFUS: readonly [RegExp, string][] = [
  [/dans (\d+) jours?/, 'Dans $1 j'], [/saison/, 'Hors saison'], [/faut (une? [\p{L}]+)/u, 'Il faut $1'], [/[Tt]rop tard/, 'Trop tard'], [/pas de poisson/, 'Pas de poisson'], [/plus de bois/, 'Tu n’as plus de bois'], [/outil/, 'Il manque l’outil'],
];
/** Au-delà, une phrase se raccourcit : deux lignes de la carte (lettres). */
const LONGUE = 50;

const majuscule = (t: string): string => t.charAt(0).toUpperCase() + t.slice(1);
/** « Donne 7 bûches · 12 h de travail » → « 7 bûches, 12 h ». Trop longue : la phrase qui a un nombre, sinon la première ; puis ce qui précède « : ». */
export function raccourcir(phrase: string): string {
  let x = phrase.replace(/^Donne /, '').replace(/ · /g, ', ').replace(/ de travail(?=[.,]|$)/, '').replace(/^Pour [^,:]+, (?=il )/, '').replace(/^Il apporte (?:ce qu’il faut|les étais), /, 'Il apporte tout, ').trim();
  if (x.length > LONGUE) {
    const p = x.split(/(?<=[.?!]) /);
    x = p.find((q) => q.length <= LONGUE && /\d/.test(q)) ?? p[0]!;
  }
  if (x.length > LONGUE && x.includes(' : ')) x = x.split(' : ')[0]!;
  return majuscule(x.replace(/\.$/, ''));
}
function raison(l: LigneFiche): string {
  if (l.court && !VAGUES.test(l.court)) return l.court;
  if (l.petit && l.muet) return majuscule(l.petit);
  const rang = /dès ([^.:]*niveau \d+)/.exec(l.detail);
  if (rang) return `Dès ${rang[1]}`;
  const quand = /dans (\d+) jours?/.exec(l.detail);
  if (quand) return `Dans ${quand[1]} j`;
  const debut = raccourcir(l.detail) || l.court || 'Pas possible';
  if (debut.length <= LONGUE) return debut;
  for (const [r, mot] of REFUS) {
    const m = r.exec(l.detail);
    if (m) return mot.replace('$1', m[1] ?? '');
  }
  return debut;
}
const petite = (t: string): string => t.replace(/^\p{Lu}(?=[\p{Ll}’ ])/u, (x) => x.toLowerCase());
const joindre = (...l: (string | undefined)[]): string => majuscule(l.filter(Boolean).map((x, i) => (i ? petite(x!) : x!)).join(', '));
const pourcent = (x: number): string => `${Math.floor(x * 100 + 1e-6)} %`;

/** `cle` : l'identifiant de la ligne, sans la marque de ce qui est sous un tas. */
export function sousLigne(l: LigneFiche, cle: string): string {
  if (l.section) return '';
  if (l.sorte === 'refusee') return l.refus ?? raison(l);
  if (l.sorte === 'demandee') {
    const dit = REGLES[cle] ?? raccourcir(l.detail);
    return !l.avancement || l.avancement < 0.01 || /%/.test(dit) ? dit : `${dit}, ${pourcent(l.avancement)}`;
  }
  if (l.sous !== undefined) return l.sous;
  if (l.petit && !/^confiée?$/.test(l.petit)) return joindre(l.petit, l.court);
  // Une jauge : son mot et son nombre.
  if (l.court && /^\d+ %$/.test(l.court) && l.detail && l.detail.length <= 30) return joindre(l.detail.replace(/\.$/, ''), l.court);
  if (l.sorte === 'etat' || l.avancement !== undefined || l.pale) return l.court ? majuscule(l.court) : COURTS[cle] ?? raccourcir(l.detail);
  return COURTS[cle] ?? (l.court && /\d/.test(l.court) && !/\d/.test(raccourcir(l.detail)) ? majuscule(l.court) : raccourcir(l.detail));
}

// ───────────── Les quatre plus utiles ─────────────

/** Au-delà de tant d'actions, on n'en montre que quatre : les autres sont derrière « Le reste ». */
const TOUTES = 5;
const PREMIERES = 4;
/** Pour quelqu'un à ta solde : ce que l'on vient lui dire le plus souvent. Et d'abord ce qui n'attend pas : ce qu'on lui doit, un ordre qu'il n'a pas entendu. */
const UTILES: ReadonlySet<string> = new Set(['montrer', 'son-lit', 'travaux', 'salaire']);
const PRESSE: ReadonlySet<string> = new Set(['prevenir', 'payer', 'garder-depart']);
/** Défaire, renvoyer : jamais parmi les premières tant qu'il y a mieux. */
const DEFAIRE = /^(?:supprimer|abandonner|renvoyer|enclos-retirer|pre-enlever|effondrer|effacer|arreter-ameliorer|annuler)$/;
/**
 * Lesquelles se voient d'abord. La même règle partout, et l'ordre du menu ne change jamais : ce qui presse ou se fait déjà, le choix en
 * place, ce que l'on peut faire, ce qui est refusé, enfin ce qui défait. Ce qui est posé sur le champ passe toujours avant le champ.
 */
export function lesPremieres(lignes: readonly LigneFiche[], sansMarque: (id: string) => string): ReadonlySet<string> {
  const actions = lignes.filter((l) => !l.section);
  if (actions.length <= TOUTES) return new Set(actions.map((l) => l.id));
  const titre = lignes.findIndex((l) => l.section);
  const rang = (l: LigneFiche): number => {
    const cle = sansMarque(l.id);
    if (titre >= 0 && lignes.indexOf(l) < titre) return -1;
    if (PRESSE.has(cle) || l.choisie || (l.sorte === 'demandee' && l.bouton === 'Arrêter')) return 0;
    if (UTILES.has(cle)) return 1;
    return DEFAIRE.test(cle) ? 4 : l.sorte === 'refusee' ? 3 : 2;
  };
  return new Set(actions.map((l, i) => ({ id: l.id, i, r: rang(l) })).sort((a, b) => a.r - b.r || a.i - b.i).slice(0, PREMIERES).map((x) => x.id));
}
