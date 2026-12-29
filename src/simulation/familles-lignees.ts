import { JOURS_ANNEE } from '../carte/contrat';
import { graineTexte, hacher } from '../rendu/alea';
import { AGES_VIE, FIN, PRENOMS_VIE, VILLAGEOIS } from './donnees/lignee';
import type { Famille, Membre, Sexe } from './familles-etat';
import { vitIci } from './familles-compte';
import { ecrireLignee, ligneeDe } from './lignee';
import type { LigneVillage } from './lignee-etat';
import type { Monde } from './monde';

/**
 * Les autres foyers vivent aussi (chapitre 5, partie B, lot B6) : on y naît, on s'y marie, on y vieillit. Une fois par nuit, et seulement quand le joueur a
 * fondé sa famille : le village d'un joueur seul reste, à l'octet près, celui d'avant. Des fonctions pures ; tout vient du numéro du pays, de la personne
 * et de l'année, jamais d'un tirage partagé. L'aîné se marie et reprend la maison du vivant de ses parents : sans cela, un village s'éteint en un siècle.
 */

const JOUR = 1440;
const AN = JOURS_ANNEE * JOUR;
const ans = (x: Pick<Membre, 'ne'>, pas: number): number => Math.floor((pas - x.ne) / AN);
/** Le pas où cette vie finit : de 66 à 76 ans, écrit d'avance. */
export const finDuMembre = (graine: number, x: Pick<Membre, 'id' | 'ne'>): number => x.ne + Math.round((FIN.ans[0] + (FIN.ans[1] - FIN.ans[0]) * hacher(graine, graineTexte(x.id), 6301)) * AN);
/** Ceux qui forment un couple : les mariés, et les deux parents venus ensemble. */
function moitieDe(f: Pick<Famille, 'membres'>, x: Membre): Membre | undefined {
  if (x.conjoint !== undefined) return f.membres.find((y) => y.id === x.conjoint);
  if (x.parents?.length || !x.metier) return undefined;
  return f.membres.find((y) => y !== x && !y.parents?.length && y.metier !== undefined && y.conjoint === undefined && y.sexe !== x.sexe && Math.abs(y.ne - x.ne) < 20 * AN);
}
const marie = (f: Pick<Famille, 'membres'>, x: Membre): boolean => moitieDe(f, x) !== undefined;
const numeroSuivant = (f: Famille): number => 1 + f.membres.reduce((n, x) => Math.max(n, x.id.startsWith(`${f.id}/`) ? Number(x.id.slice(f.id.length + 1)) || 0 : 0), f.derniers ?? 0);

export interface NuitDuVillage { familles: readonly Famille[]; lignes: LigneVillage[] }
/**
 * Une nuit dans tous ces foyers. `reserves` : ceux que le joueur courtise, que l'on ne marie pas ailleurs. `place` : combien de gens de plus le pays peut
 * encore porter.
 */
export function nuitDuVillage(graine: number, avant: readonly Famille[], pas: number, reserves: ReadonlySet<string> = new Set(), place = Infinity): NuitDuVillage {
  const lignes: LigneVillage[] = [];
  const l = [...avant];
  /** Son anniversaire tombe cette nuit : c'est là que l'année se décide pour lui. */
  const fete = (x: Membre): boolean => Math.floor((pas - x.ne) / AN) !== Math.floor((pas - JOUR - x.ne) / AN);
  const tirage = (x: Membre, sujet: number): number => hacher(graine, graineTexte(x.id), ans(x, pas), sujet);
  const dire = (quoi: LigneVillage['quoi'], f: Famille, nom: string): void => void lignes.push({ pas, quoi, nom, famille: f.nom });
  for (let i = 0; i < l.length; i++) {
    let f = l[i]!;
    if (!vitIci(f)) continue;
    const poser = (membres: readonly Membre[], plus: Partial<Famille> = {}): void => { f = { ...f, ...plus, membres } as typeof f; };
    const neuf = (x: Omit<Membre, 'id'>): Membre => { const n = numeroSuivant(f); poser(f.membres, { derniers: n }); return { id: `${f.id}/${n}`, ...x }; };
    const prenom = (sexe: Sexe, sujet: number): string => { const pris = new Set(f.membres.map((x) => x.nom)); const p = PRENOMS_VIE[sexe].filter((x) => !pris.has(x)); return p[Math.floor(hacher(graine, f.numero, sujet, numeroSuivant(f)) * p.length)]!; };

    // Les grands enfants prennent le métier de la maison.
    if (f.membres.some((x) => !x.metier && ans(x, pas) >= VILLAGEOIS.metier)) poser(f.membres.map((x) => (!x.metier && ans(x, pas) >= VILLAGEOIS.metier ? { ...x, metier: f.metier } : x)));

    // Une vie finit, la nuit, chez soi. Jamais tant qu'il ne resterait que des enfants.
    for (const x of f.membres) {
      if (pas < finDuMembre(graine, x)) continue;
      const restent = f.membres.filter((y) => y.id !== x.id);
      if (restent.length && !restent.some((y) => y.metier)) continue;
      dire('fin', f, x.nom);
      const suite = restent.map((y) => { if (y.conjoint !== x.id) return y; const { conjoint: _c, ...seul } = y; return seul; });
      poser(suite);
      // Plus personne : un neveu et sa femme reprennent la maison.
      if (!suite.length) {
        const mari = neuf({ nom: prenom('homme', 6310), sexe: 'homme', ne: pas - Math.round(25.5 * AN), metier: f.metier });
        const femme = neuf({ nom: prenom('femme', 6311), sexe: 'femme', ne: pas - Math.round(24.3 * AN), metier: 'paysan', conjoint: mari.id });
        poser([{ ...mari, conjoint: femme.id }, femme]);
        dire('reprise', f, mari.nom);
      }
      break;
    }
    // Le premier de la liste mène la maison : un adulte, marié de préférence.
    if (!f.membres[0]!.metier || (f.membres[0]!.parents?.length === undefined && ans(f.membres[0]!, pas) >= VILLAGEOIS.reprise)) {
      const chef = [...f.membres].filter((x) => x.metier && ans(x, pas) < VILLAGEOIS.reprise).sort((a, b) => Number(marie(f, b)) - Number(marie(f, a)) || Number(!!b.parents) - Number(!!a.parents) || a.ne - b.ne)[0] ?? f.membres.find((x) => x.metier);
      const moitie = chef && moitieDe(f, chef);
      if (chef && chef !== f.membres[0]) poser([chef, ...(moitie ? [moitie] : []), ...f.membres.filter((x) => x !== chef && x !== moitie)]);
    }
    // Se marier : l'aîné reprend la maison ; les cadets s'en vont vivre ailleurs.
    const jeunes = f.membres.filter((x) => x.parents?.length && x.metier && !marie(f, x)).sort((a, b) => a.ne - b.ne);
    /** Les siens : même père ou même mère. C'est entre eux que l'on choisit qui reste. */
    const freres = (x: Membre): Membre[] => f.membres.filter((y) => y.parents?.some((p) => x.parents!.includes(p)));
    for (const x of jeunes) {
      const a = ans(x, pas);
      if (!fete(x) || a < VILLAGEOIS.mariage || reserves.has(x.id)) continue;
      if (tirage(x, 6320) > (a >= VILLAGEOIS.auPlusTard ? 1 : VILLAGEOIS.chance)) continue;
      if (!freres(x).some((y) => marie(f, y)) && !jeunes.some((y) => y.ne < x.ne && freres(x).includes(y))) {
        const sexe: Sexe = x.sexe === 'homme' ? 'femme' : 'homme';
        // Quelqu'un du village, si un cadet y attend ; sinon, quelqu'un d'ailleurs.
        const k = l.findIndex((g, j) => j !== i && vitIci(g) && g.membres.length > 2 && g.membres.some((y) => y.sexe === sexe && cadet(g, y, pas) && !reserves.has(y.id)));
        const voisine = k >= 0 ? l[k]!.membres.find((y) => y.sexe === sexe && cadet(l[k]!, y, pas) && !reserves.has(y.id)) : undefined;
        if (voisine) l[k] = { ...l[k]!, membres: l[k]!.membres.filter((y) => y.id !== voisine.id) };
        const { parents: _p, ...elle } = voisine ?? neuf({ nom: prenom(sexe, 6321), sexe, ne: x.ne + Math.round((tirage(x, 6322) - 0.5) * 6 * AN), metier: 'paysan' });
        poser([...f.membres.map((y) => (y.id === x.id ? { ...y, conjoint: elle.id } : y)), { ...elle, conjoint: x.id }]);
        dire('mariage', f, `${x.nom} et ${elle.nom}`);
      } else {
        poser(f.membres.filter((y) => y.id !== x.id));
        dire('part', f, x.nom);
      }
      break;
    }
    // Naître : une chance par an, à l'anniversaire de la mère.
    for (const x of f.membres) {
      const pere = x.sexe === 'femme' ? moitieDe(f, x) : undefined;
      const a = ans(x, pas);
      if (!pere || !fete(x) || a < VILLAGEOIS.mere[0] || a > VILLAGEOIS.mere[1] || place <= 0) continue;
      const siens = f.membres.filter((y) => y.parents?.includes(x.id));
      const nes = Math.max(x.nes ?? 0, siens.length);
      if (nes >= VILLAGEOIS.enfants || f.membres.length >= VILLAGEOIS.auPlus || siens.some((y) => pas - y.ne < VILLAGEOIS.ecart * AN) || tirage(x, 6330) > VILLAGEOIS.naissance) continue;
      const sexe: Sexe = tirage(x, 6331) < 0.5 ? 'femme' : 'homme';
      const petit = neuf({ nom: prenom(sexe, 6332), sexe, ne: pas, parents: [pere.id, x.id] });
      poser([...f.membres.map((y) => (y.id === x.id ? { ...y, nes: nes + 1 } : y)), petit]);
      place--;
      dire('naissance', f, petit.nom);
      break;
    }
    if (f !== l[i]) l[i] = f;
  }
  return { familles: l.some((f, i) => f !== avant[i]) ? l : avant, lignes };
}
/** Un cadet en âge de se marier, dont l'aîné tient déjà la maison ou la tiendra. */
const cadet = (g: Famille, y: Membre, pas: number): boolean => !!y.parents?.length && !!y.metier && !marie(g, y) && ans(y, pas) >= AGES_VIE.adulte && ans(y, pas) < 32 && g.membres.some((z) => z !== y && z.parents?.length && z.metier && (marie(g, z) || z.ne < y.ne));

/** Chaque nuit à trois heures (`lignee.ts`). */
export function tenirLesLignees(m: Monde): void {
  const s = m.sim.familles;
  if (!s?.familles.length) return;
  const l = ligneeDe(m);
  const reserves = new Set([...Object.keys(l.cours ?? {}), ...(l.noces ? [l.noces.avec] : [])]);
  const gens = m.sim.personnes.length + s.familles.reduce((n, f) => n + f.membres.length, 0);
  const r = nuitDuVillage(m.etat.carte!.graine, s.familles, m.sim.pas, reserves, VILLAGEOIS.pays - gens);
  if (r.familles !== s.familles) m.sim.familles = { ...s, familles: r.familles };
  if (r.lignes.length) ecrireLignee(m, { village: [...(l.village ?? []), ...r.lignes].slice(-VILLAGEOIS.lignes) });
}
