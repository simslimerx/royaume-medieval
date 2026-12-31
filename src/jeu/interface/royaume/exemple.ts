import { climatPour, generateur } from '../../../carte';
import { PLANS, blocsVisibles, brancherCarte, carteDe, estAMoi, nouvellePartieCarte, poserExterieur, poserPlan, sauvagesDuBloc } from '../../../modele';
import { activerCultures, activerEtages, activerFours, activerMontagne, BABILLARD, BOUQUETS, ID_JOUEUR, MARCHAND, activerVisiteurs, avancer, commencer, creerChamp, designer, donnerConsignes, estFait, ordonner, preparerAvis } from '../lectures';
import { COFFRE } from '../../../simulation/donnees/commerce';
import { POCHES } from '../../../simulation/donnees/montagne';
import type { EtatJeu } from '../../contrat';

/** États d'exemple pour l'essai et les tests : des parties jouées par la simulation, avec ses commandes. Absent du jeu. */
export const EXEMPLES = ['debut', 'campement', 'hameau', 'village'] as const;
export type Exemple = (typeof EXEMPLES)[number];

type Rendu = { ok: true; etat: EtatJeu } | { ok: false; raison: string };
const bon = (r: Rendu): EtatJeu => {
  if (!r.ok) throw new Error(`Exemple refusé : ${r.raison}`);
  return r.etat;
};

/** Le même départ, sans la caravane : un pays d'avant elle, ou un essai qui compte ses matériaux. */
export function sansCaravane(e: EtatJeu): EtatJeu {
  const c = e.simulation?.caravane;
  if (!c) return e;
  const { caravane: _caravane, ...simulation } = e.simulation!;
  const { faits } = simulation;
  return { ...e, exterieurs: e.exterieurs.filter((x) => x.id !== c.objetId), simulation: { ...simulation, stocks: simulation.stocks.filter((s) => s.objetId !== c.objetId), ...(faits && { faits: faits.filter((x) => x.id !== c.objetId) }) } };
}

export function creerExemple(nom: Exemple): EtatJeu {
  brancherCarte(generateur, climatPour);
  let e = sansCaravane(bon(commencer(nouvellePartieCarte({ taille: 'petite', graine: 1 }))));
  if (nom === 'debut') return e;
  const { x, y } = carteDe(e)!.depart;
  const rect = (dx: number, dy: number, l: number, h: number) => Array.from({ length: l * h }, (_, i) => ({ x: x + dx + (i % l), y: y + dy + Math.floor(i / l) }));
  e = bon(creerChamp(e, rect(13, 24, 6, 6), 'legumes'));
  e = bon(creerChamp(e, rect(21, 24, 12, 10), 'ble'));
  e = bon(poserExterieur(e, { type: 'bucher', point: { x: x + 30, y: y + 18 } }));
  e = bon(poserPlan(e, PLANS.find((p) => p.id === 'chaumiere_simple')!, { x: x + 20, y: y + 14 }));
  const arbres = blocsVisibles(e, { x0: x, y0: y, x1: x + 40, y1: y + 40 }).flatMap(({ bx, by }) => sauvagesDuBloc(e, bx, by)).filter((s) => s.sorte === 'arbre' && estAMoi(e, s.x, s.y)).slice(0, 3);
  for (const s of arbres) {
    const r = designer(e, { genre: 'abattre', sauvageId: s.id });
    if (r.ok) e = r.etat;
  }
  if (nom === 'campement') return avancer(e, 24 * 5 + 5);
  // Personne ne s'engage encore : deux voisins sont ajoutés à la main, comme dans les tests de la simulation.
  const p = e.simulation!.personnes.find((q) => q.id === ID_JOUEUR)!;
  const venus = [{ id: 'aubin', nom: 'Aubin', vocation: 'bucheron' as const, dx: 4 }, { id: 'margot', nom: 'Margot', vocation: 'paysan' as const, dx: -4 }]
    .map((q) => ({ ...p, contrat: { salaire: q.id === 'aubin' ? 4 : 0, payeJusqua: e.simulation!.pas + 1440, depuis: e.simulation!.pas, abrite: e.simulation!.pas }, id: q.id, nom: q.nom, statut: 'solde' as const, vocation: q.vocation, metiers: { [q.vocation]: 1 }, x: p.x + q.dx, y: p.y }));
  e = { ...e, simulation: { ...e.simulation!, personnes: [...e.simulation!.personnes, ...venus] } };
  // Jusqu'à ce que le bûcher soit là, et un peu après.
  for (let i = 0; i < 12 && !e.exterieurs.every((q) => estFait(e, q.id)); i++) e = avancer(e, 24);
  e = avancer(e, 24 * 2 + 3);
  const r = ordonner(e, 'aubin', { genre: 'aller', vers: { x: x + 6.5, y: y + 6.5 } });
  if (r.ok) e = r.etat;
  return nom === 'hameau' ? e : village(e);
}

/** Le hameau, quelqu'un qui cherche du travail, un babillard et ses feuilles, et de quoi vendre : ajoutés à la main, le reste par les commandes. */
function village(depart: EtatJeu): EtatJeu {
  let e = bon(activerVisiteurs(depart));
  const s = e.simulation!;
  const p = s.personnes.find((q) => q.id === ID_JOUEUR)!;
  const panneau = { id: 'exemple-babillard', type: BABILLARD.type, modele: 0, x: p.x + 4, y: p.y + 2, angle: 0, echelle: 1, graine: 3 };
  const venu = { ...p, id: 'perrin', nom: 'Perrin', statut: 'libre' as const, vocation: 'charpentier' as const, metiers: { charpentier: 1 }, x: p.x + 3, y: p.y, ordres: [], consignes: [], autonome: false, activite: { genre: 'oisif' as const, etape: 'faire' as const }, chemin: [], venue: { etape: 'attendre' as const, sortie: { x: p.x, y: p.y }, depuis: s.pas, attente: { x: p.x + 3, y: p.y } } };
  const { contrat: _c, ...sansContrat } = venu as typeof venu & { contrat?: unknown };
  // Les gens se rapprochent : on peut leur parler.
  const pres = s.personnes.map((q, i) => (q.statut === 'solde' ? { ...q, x: p.x - 1 - i, y: p.y + 1, chemin: [] } : q));
  const stocks = s.stocks.map((x, i) => (i ? x : { ...x, contenu: { ...x.contenu, bois: 46, pierre: 21, paille: 14, legumes: 9, osier: 6, pain: 12 } }));
  e = { ...e, exterieurs: [...e.exterieurs, panneau], simulation: { ...s, stocks, personnes: [...pres, sansContrat], faits: [...(s.faits ?? []), { id: panneau.id, genre: 'exterieur', type: panneau.type, x: panneau.x, y: panneau.y, qualite: 1 }] } };
  const travaux = (id: string) => ({ travaux: BOUQUETS.find((b) => b.id === id)!.travaux });
  e = bon(donnerConsignes(e, 'margot', [travaux('champs'), travaux('feux')]));
  for (const [id, permanent, bras] of [['bois', true, 1], ['pierre', false, 2], ['chantiers', false, 1]] as const) e = bon(preparerAvis(e, panneau.id, { travail: travaux(id), permanent, bras, priorite: id === 'bois' ? 3 : 2 }));
  // Les deux premières sont clouées, l'une est prise.
  const avis = e.simulation!.avis!.map((a, i) => (i < 2 ? { ...a, etat: 'affiche' as const, pris: i ? [] : ['aubin'] } : a));
  return { ...e, simulation: { ...e.simulation!, avis } };
}

/** Le marchand à son étal, juste à côté : ajouté à la main, pour ne pas attendre son jour. */
export function avecMarchand(depart: EtatJeu): EtatJeu {
  const e = bon(activerVisiteurs(depart));
  const s = e.simulation!;
  const p = s.personnes.find((q) => q.id === ID_JOUEUR)!;
  const la = { x: p.x + 4, y: p.y - 2 };
  const venu = {
    ...p, ...la, id: 'exemple-marchand', nom: MARCHAND.nom, statut: 'libre' as const, vocation: 'copiste' as const, metiers: {}, porte: {}, ordres: [], consignes: [], autonome: false, chemin: [], activite: { genre: 'oisif' as const, etape: 'faire' as const },
    etal: { etape: 'tenir' as const, sortie: la, depuis: s.pas, bourse: MARCHAND.bourse, coffre: Object.fromEntries(COFFRE.slice(0, MARCHAND.sortes)), achetes: {} },
  };
  return { ...e, simulation: { ...s, personnes: [...s.personnes, venu] } };
}

/** Les quatre rangements des minéraux, garnis, des pierres à tailler et deux filons ouverts sous terre : ajoutés à la main. */
export function avecMineraux(depart: EtatJeu): EtatJeu {
  let e = bon(activerFours(bon(activerEtages(bon(activerMontagne(bon(activerCultures(depart))))))));
  const p = e.simulation!.personnes.find((q) => q.id === ID_JOUEUR)!;
  const garnis = [
    ['parc_minerai', { minerai_fer: 96, minerai_cuivre: 48, minerai_etain: 21, charbon: 14 }], ['appentis_charbon', { charbon_bois: 72, charbon: 31 }],
    ['ratelier_barres', { fer: 18, cuivre: 9, bronze: 6, acier: 2 }], ['ecrin_gemmes', { diamant_brut: 17, lapis_brut: 8, emeraude: 1, or: 3 }],
  ] as const;
  garnis.forEach(([type, contenu], i) => {
    const o = { id: `exemple-${type}`, type, x: p.x + 6 + 6 * i, y: p.y + 6, angle: 0, modele: 0, graine: 1 };
    const dedans = i > 1;
    const s = e.simulation!;
    e = { ...e, ...(dedans ? { meubles: [...e.meubles, { ...o, maisonId: null } as unknown as EtatJeu['meubles'][number]] } : { exterieurs: [...e.exterieurs, { ...o, echelle: 1 }] }),
      simulation: { ...s, faits: [...(s.faits ?? []), { id: o.id, genre: dedans ? 'meuble' : 'exterieur', type, x: o.x, y: o.y, qualite: 1 }], stocks: [...s.stocks, { id: `k:${o.id}`, genre: 'reserve', objetId: o.id, x: o.x, y: o.y, contenu }] } };
  });
  const s = e.simulation!;
  const m = s.montagne!;
  const { x, y } = { x: Math.floor(p.x), y: Math.floor(p.y) };
  const bloc = `${Math.floor(x / POCHES.cote)},${Math.floor(y / POCHES.cote)}`;
  return { ...e, simulation: { ...s, montagne: { ...m, creusees: [...m.creusees, ...([-1, -2] as const).map((etage) => ({ x, y, forme: 'galerie' as const, depuis: s.pas, ...(etage < -1 && { etage }) }))],
    filons: [...m.filons!, { bloc, etage: -1, ressource: 'minerai_fer', reste: 43 }, { bloc, etage: -2, ressource: 'minerai_cuivre', reste: 119 }] } } };
}
