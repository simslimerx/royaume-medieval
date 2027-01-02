import { METIERS, type IdMetier } from '../../donnees/metiers';
import { type IdRessource, RESSOURCES } from '../../donnees/ressources';
import { coutRessource, nombre, quantiteEnClair } from '../../economie';
import type { EtatJeu } from '../contrat';
import { type ChoseVue, type OuvrageVue, type QuiVue, type SuiteVue, TITRES, type VueAtelier, ceuxQuiPeuvent, direDuree, dureeTotale, petit, sansLui, un } from './atelier';
import { type Conserve, type OffreConserve, type VueConserves, ID_JOUEUR, estFait, lireConserves, metierPour, ordonner, veutFabriquer } from './lectures';
import { heuresPour } from './temps';

/**
 * Le fumoir et le séchoir, dans la MÊME fenêtre que les ateliers (demande du créateur). Ce n'en sont pas : leur règle (`rangement.ts`) prend ce qu'il y a autour, et le résultat y reste.
 * Ce fichier ne fait que traduire (`lireConserves` → `VueAtelier`), et dit au joueur ce qui diffère. Sans élément de page.
 */
export const CLE = 'conserve/';
const METIER: Readonly<Record<string, IdMetier>> = { fumoir: 'saunier', sechoir_herbes: 'herboriste' };
/** Ce qui en sort : la matière, son nom, et comment on la compte. */
const SORTIES: Readonly<Record<Conserve, { ressource: IdRessource; nom: string; dire(n: number): string }>> = {
  poisson: { ressource: 'poisson_fume', nom: 'Poisson fumé', dire: (n) => quantiteEnClair('poisson_fume', n) },
  viande: { ressource: 'viande', nom: 'Viande fumée', dire: (n) => `${quantiteEnClair('viande', n)}, fumé${n > 1 ? 's' : ''}` },
  herbes: { ressource: 'legumes', nom: 'Herbes séchées', dire: (n) => `${nombre(n)} botte${n > 1 ? 's' : ''} d’herbes` },
};
export const estConserve = (recette: string): boolean => recette.startsWith(CLE);
export const quoiDe = (recette: string): Conserve => recette.slice(CLE.length) as Conserve;
/** Un fumoir ou un séchoir bâti, que l'on sait faire servir. */
export const estConservoir = (etat: EtatJeu, id: string): boolean => {
  if (!etat.simulation?.cuisine) return false;
  const type = (etat.exterieurs.find((e) => e.id === id) ?? etat.meubles.find((m) => m.id === id))?.type;
  return type !== undefined && Object.hasOwn(METIER, type) && estFait(etat, id);
};

/** Celui du métier d'abord ; sinon un ouvrier, qui y vient de lui-même ; enfin le joueur. `prets` : ceux qui s'y mettraient vite ; on ne promet pas les autres. */
function mainsPour(etat: EtatJeu, metier: IdMetier, prets: readonly string[]): QuiVue[] {
  const l = ceuxQuiPeuvent(etat, [metier], false);
  const autres = etat.simulation!.personnes.filter((p) => prets.includes(p.id) && !l.some((q) => q.id === p.id)).map((p): QuiVue => ({ id: p.id, nom: p.nom, titre: metierPour(p.vocation, p), toi: false, sait: false, metier }));
  return [...l.filter((q) => prets.includes(q.id)), ...autres, ...l.filter((q) => q.toi)];
}
const entier = (q: number): number => Math.floor(q + 1e-6);
/** Combien on en pendrait, en compte rond : ce qu'il y a, jusqu'à une fournée ; une fournée s'il n'y a rien. */
const combienDe = (o: OffreConserve): number => Math.max(1, Math.min(o.auPlus, entier(o.la) || o.auPlus));
const sortie = (quoi: Conserve, n: number): ChoseVue['sort'] => ({ ressource: SORTIES[quoi].ressource, nom: SORTIES[quoi].nom, quantite: n, dit: SORTIES[quoi].dire(n) });
/** Ce qui diffère d'un atelier, et ce qu'il y a déjà dedans. */
function dire(v: VueConserves, o: OffreConserve): string {
  const dedans = v.contenu.filter((c) => c.quantite >= 1).map((c) => (c.ressource === 'legumes' ? SORTIES.herbes.dire(entier(c.quantite)) : quantiteEnClair(c.ressource, entier(c.quantite))));
  return `Rien à apporter d’avance : on prend ce qu’il y a à moins de 40 mètres, ${nombre(o.auPlus)} au plus à la fois. Cela reste ici, à l’abri : ${dedans.length ? `${dedans.join(' et ')}, ` : 'rien encore, '}${nombre(entier(v.occupe))} sur ${nombre(v.capacite)} places.`;
}
function choseDe(etat: EtatJeu, v: VueConserves, o: OffreConserve, l: readonly QuiVue[]): ChoseVue {
  const heures = (q?: QuiVue): number => heuresPour(etat, { genre: 'conserver', metier: METIER[v.type]! }, o.heures, q?.id);
  const mains = l.filter((q, i) => i < 2 || q.toi || (i === 2 && !l.some((x) => x.toi))).slice(0, 3);
  const n = combienDe(o);
  const matieres = [
    { ressource: o.ressource, nom: o.quoi === 'herbes' ? 'Herbes' : RESSOURCES[o.ressource].nom, faut: n, a: entier(o.autour) },
    ...(o.bois ? [{ ressource: 'bois' as const, nom: RESSOURCES.bois.nom, faut: o.bois, a: entier(o.boisAutour) }] : []),
  ];
  const plein = v.capacite - v.occupe < 0.25;
  return {
    recette: `${CLE}${o.quoi}`, nom: SORTIES[o.quoi].nom, sort: sortie(o.quoi, n), matieres, qui: l[0] ?? null, mains: mains.map((q) => ({ ...q, temps: dureeTotale(heures(q), 0), detail: direDuree(heures(q), 0), quantite: n })),
    temps: dureeTotale(heures(l[0]), 0), detail: direDuree(heures(l[0]), 0), par: l[0]?.nom ?? un(METIER[v.type]!), valeur: Math.round(matieres.reduce((q, m) => q + coutRessource(m.ressource) * m.faut, 0)), dit: dire(v, o),
    ...(plein && { empeche: `${v.nom} plein : vide-le d’abord` }),
  };
}
/** « fumage/<objet>/<ordre> » : ce que tiennent les boutons de l'ouvrage en cours. */
const idOuvrage = (v: VueConserves): string => `fumage/${v.objetId}/${v.cours?.ordre?.id ?? ''}`;
export const ordreDe = (id: string): { objetId: string; ordre: string } | null => { const m = /^fumage\/([^/]+)\/(.*)$/.exec(id); return m ? { objetId: m[1]!, ordre: m[2]! } : null; };
/** Ce que l'on répond à « Y renoncer » : rien n'y avait été porté ; et ses ouvriers, eux, y viennent toujours d'eux-mêmes. */
export const renonce = (v: Pick<VueAtelier, 'toujours' | 'type'>): string => (v.toujours ? `Ce n’est plus commandé. Tes gens ${v.type === 'fumoir' ? 'fument' : 'sèchent'} toujours d’eux-mêmes.` : 'C’est arrêté : rien n’avait été porté.');
/** « M'en occuper » : le joueur y va tout de suite. */
export const menerConserve = (etat: EtatJeu, objetId: string): ReturnType<typeof ordonner> => ordonner(etat, ID_JOUEUR, { genre: 'conserver', objetId }, { file: false });

export function lireConservoir(etat: EtatJeu, id: string): VueAtelier | null {
  const v = estConservoir(etat, id) ? lireConserves(etat, id) : null;
  if (!v) return null;
  const metier = METIER[v.type]!;
  const l = mainsPour(etat, metier, v.mains);
  const qui = l[0] ?? null;
  const c = v.cours;
  const nomDe = (p: string | undefined): string | undefined => (p === undefined ? undefined : p === ID_JOUEUR ? 'Toi' : etat.simulation!.personnes.find((x) => x.id === p)?.nom);
  const ouvrage: OuvrageVue | null = c && {
    id: idOuvrage(v), recette: `${CLE}${c.quoi}`, nom: SORTIES[c.quoi].nom, sort: sortie(c.quoi, Math.max(1, Math.round(c.quantite))), fois: c.ordre?.combien ?? 1, etat: c.personneId !== undefined ? 'Au travail' : 'Tout est là, à son tour', avance: c.personneId !== undefined,
    temps: dureeTotale(heuresPour(etat, { genre: 'conserver', metier }, c.heures * (1 - c.avancement), c.personneId ?? c.ordre?.pour ?? qui?.id), 0), par: nomDe(c.personneId) ?? nomDe(c.ordre?.pour) ?? qui?.nom ?? 'Personne', mal: false, part: c.avancement, matieres: [],
    mener: c.personneId !== ID_JOUEUR && menerConserve(etat, id).ok, presse: !!c.ordre?.presse, annulable: !!c.ordre,
  };
  const aLui = etat.simulation!.personnes.filter((p) => p.statut === 'solde');
  // Comme toute transformation : dans sa liste, ou « Produire tout seul ».
  const gens = aLui.some((p) => (p.autonome && veutFabriquer(etat, p.id)) || p.consignes.some((c) => c.travaux.includes('conserver')));
  return {
    objetId: id, type: v.type, titre: TITRES[v.type]!, nom: v.nom, ou: { x: v.x, y: v.y }, qui,
    dit: !qui ? 'Personne' : qui.toi ? (qui.sait ? `Toi, ${qui.titre}` : `Toi, à défaut d’${un(metier)}`) : `${qui.nom}, ${qui.titre}`,
    sans: qui?.sait ? null : sansLui(etat, { offres: [] }, metier, false), probleme: null, note: null, ouvrage,
    suite: v.ordres.map((o): SuiteVue => ({ id: o.id, recette: `${CLE}${o.quoi}`, nom: SORTIES[o.quoi].nom, sort: sortie(o.quoi, combienDe(v.offres.find((x) => x.quoi === o.quoi)!)), fois: o.combien, etat: o.raison ? `Attend : ${petit(o.raison.replace(/\.$/, ''))}` : 'À son tour', attend: !!o.raison, ...(o.pour !== undefined && nomDe(o.pour) !== undefined && { par: petit(nomDe(o.pour)!) === 'toi' ? 'toi' : nomDe(o.pour)! }) })),
    sections: [{ titre: TITRES[v.type]!, choses: v.offres.map((o) => choseDe(etat, v, o, l)) }],
    // Un ouvrier à qui c'est confié y vient de lui-même ; le personnage du joueur, sur ordre.
    seul: null, pasSeul: gens ? `${METIERS[metier].nom === 'saunier' ? 'Tes gens fument' : 'Tes gens sèchent'} d’eux-mêmes, toi sur ton ordre` : aLui.length ? 'Sur ton ordre, ou dans la liste d’un employé' : 'Ici, toujours sur ton ordre', ...(gens && { toujours: true as const }),
  };
}
