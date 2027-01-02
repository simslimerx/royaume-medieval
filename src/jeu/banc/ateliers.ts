import type { IdMetier } from '../../donnees/metiers';
import type { IdRessource } from '../../donnees/ressources';
import type { EtatJeu } from '../contrat';
import * as M from '../../modele';
import * as S from '../../simulation';
import { ATELIERS, IDS_RECETTES_FOUR, RECETTES_FOUR, type IdAtelier, type RecetteFour } from '../../simulation/donnees/fours';
import { sauvagesPres } from '../../modele/monde';
import { type P, avecSim, batiTout, batirPiece, donner, engager, ferme } from './ferme';

/**
 * Un pays avec ses ateliers bâtis, pour les essais de leur fenêtre (`tests/`, `scripts/essai-jeu.mjs`). Les réglages sont ceux d'une vraie partie (`peupler`, dans `ferme`).
 * Le jeu lui-même ne s'en sert pas : ce fichier n'est pas dans la page.
 */
export interface PaysAteliers { e: EtatJeu; /** Où est chaque atelier, dans le monde. */ ou: Readonly<Record<string, P & { id: string }>>; /** La maison où sont les ateliers du dedans. */ maison: string; o: P }
const DEHORS: readonly (readonly [string, number, number])[] = [['four_banal', 3, 14], ['four_fondeur', 9, 14], ['bas_fourneau', 15, 14], ['cuve_tanneur', 5, 22], ['puits', 11, 22], ['meule_charbon', 17, 22]];
const DEDANS: readonly (readonly [string, number, number])[] = [['foyer', 1.6, 1], ['enclume', 4.2, 1.2], ['metier_tisser', 7.4, 1.4], ['egouttoir', 1.2, 4.7], ['metier_tapisserie', 7.4, 4.6], ['coffre', 3.4, 5.2], ['perche_peaux', 4.4, 3.2]];
const MATIERES: Partial<Record<IdRessource, number>> = { farine: 6, bois: 120, laine: 24, teinture: 1, fer: 5, charbon_bois: 20, minerai_fer: 30, minerai_cuivre: 40, cuivre: 3, etain: 6, peaux: 9, fil: 3, lait: 3, planches: 60 };
export function paysDAteliers({ metiers = [] as readonly IdMetier[], matieres = MATIERES, heure = 8, babillard = false } = {}): PaysAteliers {
  const f = ferme({ l: 24, h: 30, etable: 0, meule: false });
  const { o } = f;
  let e = batirPiece(f.e, { x: o.x + 1, y: o.y + 2 }, { x: o.x + 10, y: o.y + 8 });
  const poser = (r: M.ResultatDetaille, quoi: string): void => { if (!r.ok) throw new Error(`${quoi} : ${r.raison}`); e = r.etat; };
  poser(M.poserOuvertureAuPoint(e, 'porte', { x: o.x + 5.5, y: o.y + 8 }, 1), 'porte');
  for (const [type, x, y] of DEDANS) poser(M.poserMeuble(e, { type, point: { x: o.x + 1 + x, y: o.y + 2 + y }, angle: 0 }), type);
  for (const [type, x, y] of DEHORS) poser(M.poserExterieur(e, { type, point: { x: o.x + x, y: o.y + y }, angle: 0 }), type);
  // Un second coffre, dans le logis à côté : une quantité peut se garder à deux endroits.
  poser(M.poserMeuble(e, { type: 'coffre', point: { x: o.x + f.l + 7 + 4, y: o.y + 1 + 3.6 }, angle: 0 }), 'coffre du logis');
  // De quoi faire venir quelqu'un : un babillard, et deux lits de plus.
  if (babillard) for (const [type, x, y] of [['babillard', 14, 18], ['hutte_branches', 20, 17], ['hutte_branches', 20, 22]] as const) poser(M.poserExterieur(e, { type, point: { x: o.x + x, y: o.y + y }, angle: 0 }), type);
  e = batiTout(e);
  // De quoi manger, et les matières à terre, le long du mur.
  e = donner(e, 'pain', 300, { x: o.x + 2, y: o.y + 9.5 });
  (Object.entries(matieres) as [IdRessource, number][]).forEach(([r, q], i) => { e = donner(e, r, q, { x: o.x + 3.5 + (i % 9) * 1.6, y: o.y + 9.6 + Math.floor(i / 9) * 1.2 }); });
  metiers.forEach((x, i) => { e = engager(e, x, { x: o.x + 7 + i * 1.2, y: o.y + 11.6 }); });
  e = avecSim(e, { pas: 20 * 1440 + heure * 60, personnes: e.simulation!.personnes.map((p) => (p.id === S.ID_JOUEUR ? { ...p, x: o.x + 20, y: o.y + 10, chemin: [], ordres: [] } : p)) });
  e = { ...e, horloge: { ...e.horloge, jour: 20, heure } };
  const maison = e.maisons.at(-1)!.id;
  const ou = Object.fromEntries([...DEDANS.map(([type, x, y]) => [type, { x: o.x + 1 + x, y: o.y + 2 + y, id: e.meubles.find((m) => m.type === type && m.maisonId === maison)!.id }]), ...DEHORS.map(([type, x, y]) => [type, { x: o.x + x, y: o.y + y, id: e.exterieurs.find((m) => m.type === type)!.id }])]) as PaysAteliers['ou'];
  return { e, ou, maison, o };
}

export const TOUS_LES_ATELIERS = Object.keys(ATELIERS) as readonly IdAtelier[];
/** Cet atelier-là, seul, bâti où il peut servir : au logis près du feu, ou dehors, sans un arbre et l'eau à côté. `artisan` : quelqu'un du métier ; `garni` : de quoi faire deux tours de tout. */
export function unAtelier(type: IdAtelier, { artisan = true, garni = true } = {}): { e: EtatJeu; id: string; p: P; maison: string } {
  const f = ferme({ graine: 1 });
  const logis = { x: f.o.x + f.l + 7, y: f.o.y + 1 };
  const la = { x: f.o.x + f.l + 9, y: f.o.y + 24 };
  const poser = (r: M.ResultatDetaille): EtatJeu => { if (!r.ok) throw new Error(`${type} : ${r.raison}`); return r.etat; };
  const dedans = ATELIERS[type].dedans || type === 'enclume';
  const p = dedans ? { x: logis.x + 3.6, y: logis.y + 3.6 } : la;
  let e = f.e;
  if (dedans) e = poser(M.poserMeuble(e, { type, point: p, angle: 0 }));
  else {
    const l = sauvagesPres(e, { x0: p.x - 17, y0: p.y - 17, x1: p.x + 17, y1: p.y + 17 }).map((s) => ({ id: s.id }));
    e = { ...e, carte: { ...e.carte!, sauvages: [...e.carte!.sauvages.filter((x) => !l.some((y) => y.id === x.id)), ...l] }, exterieurs: e.exterieurs.filter((x) => !/chene|bouleau|sapin|hetre|pin|saule|pommier|cerisier|olivier|arbre/.test(x.type)) };
    e = poser(M.poserExterieur(e, { type, point: p }));
  }
  if (type === 'cuve_tanneur') e = poser(M.poserExterieur(e, { type: 'puits', point: { x: p.x - 6, y: p.y } }));
  if (type === 'moulin_eau') e = avecSim(e, { terrassement: { canaux: Array.from({ length: 7 }, (_, i) => ({ x: Math.floor(p.x + 2.2), y: Math.floor(p.y) - 3 + i, depuis: 0 })), fosses: [], remblais: [], projets: [], deblais: 0 } } as Partial<S.Simulation>);
  // De quoi manger et se chauffer, dehors : un tas dans la pièce cacherait l'atelier.
  const fours = S.activerFours(donner(donner(batiTout(e), 'pain', 400, { x: logis.x + 9, y: logis.y - 3 }), 'bois', 120, { x: logis.x + 11, y: logis.y - 3 }));
  if (!fours.ok) throw new Error(fours.raison);
  e = fours.etat;
  const recettes = IDS_RECETTES_FOUR.map((x): RecetteFour => RECETTES_FOUR[x]).filter((r) => r.atelier === type);
  // Ce qui s'ouvre à un niveau : on l'a.
  if (recettes.some((r) => 'ouvre' in r)) e = avecSim(e, { richesse: { ...e.simulation!.richesse!, niveau: 30 } });
  if (garni) recettes.flatMap((r) => [...Object.entries(r.materiaux), ...(r.chaleur ? [['charbon_bois', r.chaleur]] : [])] as [IdRessource, number][]).forEach(([r, q], i) => { e = donner(e, r, q * 2, { x: logis.x + 7 + (i % 3), y: logis.y + 3 + i }); });
  if (artisan) e = engager(e, recettes[0]!.metiers[0]!, { x: logis.x + 8, y: logis.y + 9 });
  const x = [...e.exterieurs, ...e.meubles].find((q) => q.type === type)!;
  // En pause : rien ne se mange ni ne se gâte pendant que la page s'ouvre.
  return { e: { ...e, horloge: { ...e.horloge, vitesse: 0 } }, id: x.id, p, maison: e.maisons.at(-1)!.id };
}

/** Le fumoir et le séchoir ont la même fenêtre, sans être des ateliers (`conserves.ts`) : bâtis, avec du poisson et de la viande, ou des herbes, à côté. */
export const CONSERVOIRS = ['fumoir', 'sechoir_herbes'] as const;
export function unConservoir(type: (typeof CONSERVOIRS)[number], { artisan = true, garni = true } = {}): { e: EtatJeu; id: string; p: P; maison: string } {
  const f = ferme({ graine: 1 });
  const logis = { x: f.o.x + f.l + 7, y: f.o.y + 1 };
  const p = type === 'fumoir' ? { x: logis.x + 3, y: logis.y + 14 } : { x: logis.x + 3.6, y: logis.y + 3.6 };
  const r = type === 'fumoir' ? M.poserExterieur(f.e, { type, point: p }) : M.poserMeuble(f.e, { type, point: p, angle: 0 });
  if (!r.ok) throw new Error(`${type} : ${r.raison}`);
  let e = donner(donner(batiTout(r.etat), 'pain', 400, { x: logis.x + 9, y: logis.y - 3 }), 'bois', 120, { x: logis.x + 11, y: logis.y - 3 });
  if (!e.simulation!.fours) { const x = S.activerFours(e); if (!x.ok) throw new Error(x.raison); e = x.etat; }
  if (garni && type === 'fumoir') e = donner(donner(e, 'poisson', 14, { x: p.x + 3, y: p.y }), 'viande', 4, { x: p.x + 3, y: p.y + 1.5 });
  if (garni && type === 'sechoir_herbes') {
    const c = e.simulation!.cuisine!;
    const la = e.simulation!.stocks.reduce((n, s) => n + (s.contenu.legumes ?? 0), 0) + 12;
    e = donner(avecSim(e, { cuisine: { ...c, garde: { ...c.garde, herbes: 9 }, vu: { ...c.vu, legumes: la } } }), 'legumes', 12, { x: logis.x + 7, y: logis.y + 3 });
  }
  if (artisan) e = engager(e, type === 'fumoir' ? 'saunier' : 'herboriste', { x: logis.x + 8, y: logis.y + 9 });
  const x = [...e.exterieurs, ...e.meubles].find((q) => q.type === type)!;
  return { e: { ...e, horloge: { ...e.horloge, vitesse: 0 } }, id: x.id, p, maison: e.maisons.at(-1)!.id };
}

/** Des meubles déjà faits qui attendent sous le toit : une tapisserie tissée, une ramure prise à la chasse, deux coffres pareils achetés. */
export function paysEnReserve(): PaysAteliers {
  const p = paysDAteliers();
  const mobilier = S.activerMobilier(p.e);
  if (!mobilier.ok) throw new Error(mobilier.raison);
  const ranges = ['tapisserie', 'bois_cerf', 'coffre', 'coffre'].map((type, i): S.MeubleRange => ({ id: `essai-${i}`, type, modele: 0, graine: 40 + i, finition: 'brut', qualite: 1, maisonId: p.maison, depuis: 0 }));
  const e = avecSim(mobilier.etat, { ranges, richesse: { ...mobilier.etat.simulation!.richesse!, niveau: 22 } });
  return { ...p, e: { ...e, horloge: { ...e.horloge, vitesse: 0 } } };
}
