import { TOITS } from '../../../donnees/materiaux';
import { estHalle } from '../../../modele';
import type { EtatJeu } from '../../contrat';
import { type DetailAvoir, type FamilleAvoir, ELEVAGE, avoirDe, detaillerAvoir, estCouverte, familleDansMaison, lirePrets, nomDuBatiment } from '../lectures';
import { RUBRIQUES, rubriqueDe, sorteDehors, sorteDuMeuble } from '../meubler/rubriques';

/** Ce que vaut chaque chose de l'avoir, une ligne chacune, pour la page « Rang ». Sans DOM : les montants viennent de `simulation/avoir.ts`. */
export interface LigneAvoir { titre: string; sous?: string; /** En pièces entières ; les lignes font le total de la case. */ valeur: number }
export interface VueDetail { lignes: LigneAvoir[]; phrase: string }

/** Plus de maisons que cela : les plus chères, puis « Les 14 autres ». */
const MAISONS_MONTREES = 10;
/** Des sortes nommées sous une rubrique ; le reste est compté. */
const SORTES_DITES = 3;
const enTete = (t: string): string => t.charAt(0).toUpperCase() + t.slice(1);
const enPhrase = (t: string): string => t.charAt(0).toLowerCase() + t.slice(1);
const compte = (n: number, un: string, plusieurs = `${un}s`): string => `${n} ${n > 1 ? plusieurs : un}`;
const surface = (m2: number): string => `${Math.round(m2).toLocaleString('fr-FR')} m²`;
const nomDuToit = (id: string): string => { const n = TOITS[id]?.nom.toLowerCase(); return n ? `toit ${/^[aeiouyéè]/.test(n) ? 'd’' : 'de '}${n}` : 'toit'; };

/** Arrondit chaque ligne ; ce que l'arrondi a pris ou donné va à la plus grosse : le compte tombe juste. */
function arrondir(l: readonly LigneAvoir[], total: number): LigneAvoir[] {
  const res = l.map((x) => ({ ...x, valeur: Math.round(x.valeur) })).filter((x, i) => x.valeur || l[i]!.valeur === 0);
  const ecart = Math.round(total) - res.reduce((s, x) => s + x.valeur, 0);
  const grosse = res.reduce<LigneAvoir | null>((g, x) => (!g || Math.abs(x.valeur) > Math.abs(g.valeur) ? x : g), null);
  if (ecart && grosse) grosse.valeur += ecart;
  return res;
}
const usure = (x: number, titre: string, sous: string): LigneAvoir[] => (Math.round(x) ? [{ titre, sous, valeur: -x }] : []);
const siVaut = (l: LigneAvoir): LigneAvoir[] => (Math.round(l.valeur) ? [l] : []);

function maisons(etat: EtatJeu, d: DetailAvoir): VueDetail {
  const gages = new Set([...(etat.simulation?.prets?.liste ?? []), ...(etat.simulation?.prets?.demandes ?? [])].flatMap((p) => p.gages.flatMap((g) => (g.genre === 'maison' ? [g.id] : []))));
  let murs = 0;
  const bati = d.maisons.flatMap((x): LigneAvoir[] => {
    const h = etat.maisons.find((m) => m.id === x.id)!;
    if (!h.pieces.length) { murs += x.valeur; return []; }
    const n = h.pieces.filter((p) => !estHalle(h, p.id)).length;
    const famille = familleDansMaison(etat, h.id)?.nom;
    const etatDit = x.vendue ? 'vendue, reste à payer' : !estCouverte(etat, h) ? 'en chantier' : famille ? `les ${famille} y vivent` : gages.has(h.id) ? 'en garantie d’un prêt' : nomDuToit(h.toit);
    return [{ titre: nomDuBatiment(etat, h.id), sous: n ? `${compte(n, 'pièce')}, ${etatDit}` : enTete(etatDit), valeur: x.valeur }];
  });
  bati.push(...d.demeures.map((valeur, i): LigneAvoir => ({ titre: d.demeures.length > 1 ? `Demeure creusée ${i + 1}` : 'Demeure creusée', sous: 'Dans la montagne', valeur })));
  const triees = bati.length > MAISONS_MONTREES ? [...bati].sort((a, b) => b.valeur - a.valeur) : bati;
  const autres = triees.slice(MAISONS_MONTREES);
  // Dehors, ce qui pèse le plus d'abord.
  const sortes = new Map<string, number>([['clôtures', d.dehors.clotures], ['sols', d.dehors.sols], ['canaux et fossés', d.dehors.canaux], ['murs', murs]]);
  for (const o of d.dehors.objets) { const nom = enPhrase(sorteDehors(o.type)?.nom ?? 'autres'); sortes.set(nom, (sortes.get(nom) ?? 0) + o.valeur); }
  const noms = [...sortes].filter(([, v]) => v >= 0.5).sort((a, b) => b[1] - a[1]).map(([n]) => n);
  const rien = !bati.length && !noms.length && !Math.round(d.caravane.maison);
  return {
    lignes: arrondir([
      ...triees.slice(0, MAISONS_MONTREES), ...(autres.length ? [{ titre: autres.length > 1 ? `Les ${autres.length} autres` : 'Une autre', sous: 'Les moins chères', valeur: autres.reduce((s, x) => s + x.valeur, 0) }] : []),
      ...siVaut({ titre: 'Dans ta caravane', sous: 'La maison à monter', valeur: d.caravane.maison }),
      ...siVaut({ titre: 'Dehors', sous: `${enTete(noms.slice(0, SORTES_DITES).join(', '))}${noms.length > SORTES_DITES ? '…' : ''}`, valeur: [...sortes.values()].reduce((s, v) => s + v, 0) }),
      ...usure(d.use.toits, 'Usure des toits', 'À réparer'), ...usure(d.use.clotures, 'Usure des clôtures', 'À redresser'),
    ], avoirDe(etat).familles.maisons),
    phrase: rien ? 'Aucune maison pour le moment.' : Math.round(d.use.toits) ? 'Répare tes toits, et tu retrouves ces pièces.' : Math.round(d.use.clotures) ? 'Redresse tes clôtures, et tu retrouves ces pièces.' : 'Une maison en chantier compte pour ce qui est déjà bâti.',
  };
}

/** Le mot pour compter une sorte de meuble, quand son nom ne se compte pas. */
const MOTS: Readonly<Record<string, readonly [string, string?]>> = {
  rangees: ['rangée de casiers', 'rangées de casiers'], peaux: ['rangement à peaux', 'rangements à peaux'], provisions: ['garde-manger', 'garde-manger'], tresor: ['cache à trésor', 'caches à trésor'], mineraux: ['rangement à métaux', 'rangements à métaux'],
  plan: ['plan de travail', 'plans de travail'], ustensiles: ['ustensile'], bureau: ['bureau', 'bureaux'], outils: ['râtelier à outils', 'râteliers à outils'], soufflet_forge: ['soufflet de forge', 'soufflets de forge'], ratelier_foin: ['râtelier à foin', 'râteliers à foin'], ateliers: ['atelier'], eclairer: ['lumière'], tapis: ['tapis', 'tapis'], fleurs: ['pot de fleurs', 'pots de fleurs'],
  murs: ['décor au mur', 'décors au mur'], animaux: ['animal', 'animaux'], musique: ['instrument'], objets: ['objet'], autres: ['autre'],
};
function meubles(etat: EtatJeu, d: DetailAvoir): VueDetail {
  const par = new Map<string, { valeur: number; sortes: Map<string, number> }>();
  for (const m of [...d.meubles, ...(Math.round(d.caravane.lit) ? [{ type: 'lit_planches', valeur: d.caravane.lit }] : [])]) {
    const s = sorteDuMeuble(m.type);
    const r = (s && rubriqueDe(s.id)?.id) ?? 'decorer';
    const x = par.get(r) ?? { valeur: 0, sortes: new Map<string, number>() };
    x.valeur += m.valeur;
    x.sortes.set(s?.id ?? 'autres', (x.sortes.get(s?.id ?? 'autres') ?? 0) + 1);
    par.set(r, x);
  }
  const dire = ([id, n]: [string, number]): string => { const nom = RUBRIQUES.flatMap((r) => r.sortes).find((s) => s.id === id)?.nom.toLowerCase() ?? 'autre'; return compte(n, ...(MOTS[id] ?? [nom]) as [string, string?]); };
  return {
    lignes: arrondir(RUBRIQUES.flatMap((r): LigneAvoir[] => {
      const x = par.get(r.id);
      if (!x) return [];
      const l = [...x.sortes].sort((a, b) => b[1] - a[1]);
      const reste = l.slice(SORTES_DITES).reduce((s, [, n]) => s + n, 0);
      return [{ titre: r.nom, sous: `${l.slice(0, SORTES_DITES).map(dire).join(', ')}${reste ? ` et ${compte(reste, 'autre')}` : ''}`, valeur: x.valeur }];
    }), avoirDe(etat).familles.meubles),
    phrase: par.size ? 'Un meuble plus beau vaut plus. Ceux que tu as rangés comptent aussi.' : 'Aucun meuble pour le moment.',
  };
}

const ATTELEES = { ane: ['âne', 'ânes'], cheval: ['cheval', 'chevaux'] } as const;
const MATERIEL = { charrette: 'charrette', araire: 'araire', brouette: 'brouette' } as const;
function betes(etat: EtatJeu, d: DetailAvoir): VueDetail {
  const l = d.betes.map((b): LigneAvoir => {
    const f = b.espece === 'ane' || b.espece === 'cheval' ? null : ELEVAGE[b.espece];
    const [un, plusieurs] = f ? [f.nom, f.noms] : ATTELEES[b.espece as keyof typeof ATTELEES];
    const petits = f && b.petits ? compte(b.petits, f.petit, f.petits) : '';
    return b.adultes ? { titre: compte(b.adultes, un, plusieurs), ...(petits && { sous: `Et ${petits}` }), valeur: b.valeur } : { titre: petits, valeur: b.valeur };
  });
  return {
    lignes: arrondir([...l, ...d.materiel.map((x) => ({ titre: compte(x.nombre, MATERIEL[x.quoi]), valeur: x.valeur }))], avoirDe(etat).familles.betes),
    phrase: l.length ? 'Une bête fatiguée vaut moins : nourris-la.' : d.materiel.length ? 'Aucune bête pour le moment.' : 'Ni bête ni charrette pour le moment.',
  };
}
function terres(etat: EtatJeu, d: DetailAvoir): VueDetail {
  const { depart, recues, achetees, vendue } = d.terres;
  return {
    lignes: arrondir([
      { titre: 'Terre du départ', sous: surface(depart.surface), valeur: depart.valeur },
      ...(recues.surface ? [{ titre: 'Terre reçue par lettre', sous: `${surface(recues.surface)}, compte peu à peu`, valeur: recues.valeur }] : []),
      ...(achetees.surface ? [{ titre: 'Terre achetée', sous: surface(achetees.surface), valeur: achetees.valeur }] : []),
    ], avoirDe(etat).familles.terres),
    phrase: `${recues.surface ? 'Une terre reçue compte tout entière au bout de quatre ans. ' : ''}${vendue ? 'La part vendue à des familles est déjà ôtée.' : 'Une terre achetée compte ce que tu l’as payée.'}`,
  };
}
function reserves(etat: EtatJeu, d: DetailAvoir): VueDetail {
  const r = d.reserves;
  const n = Math.floor(r.nombreOutils);
  return {
    lignes: arrondir([
      ...siVaut({ titre: 'Outils', sous: compte(n, 'outil'), valeur: r.outils }), ...usure(d.use.outils, 'Usure des outils', 'À entretenir'), ...siVaut({ titre: 'Métaux et pierres', sous: 'Comptés en entier', valeur: r.metaux }),
      ...siVaut({ titre: 'Matériaux', sous: 'Comptés aux trois quarts', valeur: r.materiaux }), ...siVaut({ titre: 'Vivres', sous: 'Ceux qui se gardent, pour moitié', valeur: r.vivres }),
    ], avoirDe(etat).familles.reserves),
    phrase: r.plafond ? 'Matériaux et vivres ne comptent jamais pour plus d’un cinquième de ton avoir.' : 'Le frais ne compte pas : il sera bientôt mangé.',
  };
}
function pieces(etat: EtatJeu, d: DetailAvoir): VueDetail {
  const { bourse, dette, du = 0, four = 0 } = d.pieces;
  const marchand = [...(du ? [{ titre: 'Le marchand te doit', valeur: du }] : []), ...(four ? [{ titre: 'À fondre en lingots', sous: 'Données au four', valeur: four }] : [])];
  if (!dette && du) return { lignes: arrondir([{ titre: 'Ta bourse', valeur: bourse }, ...marchand], avoirDe(etat).familles.pieces), phrase: 'Il te rend sa dette peu à peu, à chaque passage.' };
  if (!dette && four) return { lignes: arrondir([{ titre: 'Ta bourse', valeur: bourse }, ...marchand], avoirDe(etat).familles.pieces), phrase: 'Elles sont toujours à toi : y renoncer te les rend.' };
  if (!dette) return { lignes: [], phrase: 'Les pièces de ta bourse, une par une.' };
  const jours = lirePrets(etat)?.prets.filter((p) => !p.attend).map((p) => p.jours) ?? [];
  return {
    lignes: arrondir([{ titre: 'Ta bourse', valeur: bourse }, ...marchand, { titre: 'Ta dette', sous: jours.length ? `À rendre dans ${compte(Math.min(...jours), 'jour')}` : 'À rendre', valeur: -dette }], avoirDe(etat).familles.pieces),
    phrase: 'Ce que tu dois n’est pas à toi : emprunter ne fait pas monter de niveau.',
  };
}
const DETAILS: Readonly<Record<FamilleAvoir, (etat: EtatJeu, d: DetailAvoir) => VueDetail>> = { maisons, meubles, terres, betes, reserves, pieces };
export function detailDe(etat: EtatJeu, famille: FamilleAvoir): VueDetail {
  const d = detaillerAvoir(etat);
  return d ? DETAILS[famille](etat, d) : { lignes: [], phrase: '' };
}
