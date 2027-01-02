import type { EtatJeu, MeublePose } from '../jeu/contrat';
import { MEUBLES } from '../donnees/meubles';
import { interditParLAge } from './ages';
import { estFait, meubleDe } from './bati';
import type { Activite, Personne } from './contrat';
import { HEURES_POSE } from './donnees/chantiers';
import { ID_JOUEUR } from './donnees/depart';
import { FINIR_SON_LIT } from './donnees/travaux';
import { estFemme } from './embauche';
import { maisonsPrises } from './familles-union';
import { litPourDeux, vigueur } from './gens';
import { placesDuLit } from './meubles-riches';
import { type Monde, remplacer } from './monde';
import { debuter } from './ordres';
import { logementDe } from './roche';
import { type ResultatTache, commander } from './taches';
import { type Travail, habilete, litsAttendus, raisonBlocage, travailDe } from './travaux';

/**
 * À qui est chaque lit. `Personne.lit` : celui où il a dormi, qu'il retrouve chaque soir. `Personne.litReserve` : celui que le joueur lui a
 * donné, fini ou en chantier ; il est gardé même vide. Une ancienne partie n'a que le premier : personne n'y change de lit.
 */

const estUnLit = (f: Pick<MeublePose, 'type'> | undefined): boolean => MEUBLES[f?.type ?? '']?.categorie === 'lit';
const enPlace = (etat: EtatJeu, id: string | undefined): boolean => id !== undefined && estUnLit(meubleDe(etat, id)) && estFait(etat, id);

/** Les lits que cette personne prend aux autres : celui où elle est, le sien d'habitude, celui qu'on lui a donné. Couchée ailleurs pour la nuit (au chaud, par grand froid), elle n'en garde pas deux. */
export function litsPris({ activite: a, lit, litReserve }: Personne): readonly (string | undefined)[] {
  const dans = a.genre === 'dormir' ? a.meubleId : undefined;
  return litReserve !== undefined && dans !== undefined && dans !== litReserve ? [dans, lit === litReserve ? undefined : lit] : [dans, lit, litReserve];
}
/** Les lits où il n'y a plus de place pour quelqu'un d'autre. Dans des lits superposés, on est deux, chacun chez soi. */
export function litsPleins(etat: EtatJeu, gens: readonly Personne[], siens: (p: Personne) => readonly (string | undefined)[] = litsPris): readonly (string | undefined)[] {
  const combien = new Map<string | undefined, number>();
  for (const p of gens) for (const id of new Set(siens(p))) combien.set(id, (combien.get(id) ?? 0) + 1);
  return [...combien].filter(([id, n]) => n >= placesDuLit(meubleDe(etat, id)?.type ?? '')).map(([id]) => id);
}
/** Il couche ailleurs que dans le lit qu'on lui a donné : celui-ci reste le sien, l'autre n'est que pour la nuit. */
export const couchePourLaNuit = (m: Pick<Monde, 'etat'>, p: Personne): boolean => p.litReserve !== undefined && p.activite.meubleId !== p.litReserve && enPlace(m.etat, p.litReserve);
/** Les lits que le joueur garde à d'autres : nul autre n'en fait le sien. */
export const reservesAuxAutres = (m: Pick<Monde, 'sim' | 'etat'>, p: Personne): readonly (string | undefined)[] =>
  litsPleins(m.etat, m.sim.personnes.filter((q) => q.id !== p.id && q.statut !== 'libre' && q.litReserve !== undefined), (q) => [q.litReserve]);
/**
 * Celui de ces lits libres que ses ouvriers laissent au personnage du joueur, tant qu'il n'en a pas : dans sa première maison d'abord. Il en
 * reste un autre : ils le prennent. Le lit où un ouvrier dort déjà reste le sien. `chaud`, par grand froid : le lit est-il près d'un feu garni ?
 * On lui en laisse alors un au chaud, même s'il en a un au froid.
 */
export function litPourLeJoueur(m: Pick<Monde, 'sim' | 'etat'>, p: Personne, tous: readonly MeublePose[], chaud?: (f: MeublePose) => boolean): string | undefined {
  if (p.statut !== 'solde' || p.parente) return undefined;
  const autres = tous.filter((f) => f.id !== p.lit && f.id !== p.litReserve);
  const auChaud = chaud ? autres.filter(chaud) : [];
  const libres = auChaud.length ? auChaud : autres;
  if (!libres.length) return undefined;
  const j = m.sim.personnes.find((q) => q.id === ID_JOUEUR);
  // Il en a un, ou il est en train de s'y coucher.
  if (!j || [j.lit, j.litReserve, j.activite.genre === 'dormir' ? j.activite.meubleId : undefined].some((id) => enPlace(m.etat, id) && (!auChaud.length || chaud!(meubleDe(m.etat, id)!)))) return undefined;
  const rang = (f: MeublePose): number => { const i = m.etat.maisons.findIndex((h) => h.id === f.maisonId); return i < 0 ? Infinity : i; };
  return libres.reduce((a, b) => (rang(b) < rang(a) ? b : a)).id;
}

/** Le lit qu'il bâtit pour lui, à finir avant de se coucher : tout est là, et il en reste pour une heure au plus. Null : il se couche. */
export function litAFinir(m: Monde, p: Personne): Travail | null {
  if (p.statut === 'libre' || p.etage !== undefined || p.besoins.sommeil >= FINIR_SON_LIT.sommeil || enPlace(m.etat, p.lit) || enPlace(m.etat, p.litReserve)) return null;
  // Qui attend les ordres du joueur ne s'y met pas de lui-même ; ce qu'il lui a dit de faire, il le finit.
  const deLuiMeme = p.autonome && (p.statut !== 'joueur' || m.sim.travailSeul !== false);
  for (const id of litsAttendus(m)) {
    const t = travailDe(m, `c:${id}`);
    const c = m.sim.chantiers.find((x) => x.id === id)!;
    const sien = p.litReserve === id;
    // Le sien, ou celui auquel il travaille déjà s'il n'est à personne : on ne se relève pas pour le lit d'un autre.
    if (!t || (!sien && (p.activite.cle !== t.cle || m.sim.personnes.some((q) => q.litReserve === id)))) continue;
    if ((!deLuiMeme && !(p.activite.cle === t.cle && p.activite.ordre !== undefined)) || interditParLAge(m, p, t)) continue;
    const manque = travailDe(m, `a:${id}`) !== null;
    const reste = c.etape === 'pose' ? HEURES_POSE : (t.heures - t.fait) / Math.max(0.05, habilete(p, t) * vigueur(p)) + HEURES_POSE;
    if (!manque && reste <= FINIR_SON_LIT.heures && (p.activite.cle === t.cle || !raisonBlocage(m, t, p.id))) return t;
  }
  return null;
}
/** Le même, comme une occupation ; null s'il y est déjà, `undefined` s'il n'y a rien à finir. */
export function finirSonLit(m: Monde, p: Personne): Activite | null | undefined {
  const t = litAFinir(m, p);
  return t ? (p.activite.cle === t.cle ? null : debuter(t)) : undefined;
}

// ───────────── Ce que le joueur en décide ─────────────

/** Tous ceux à qui est ce lit, ceux à qui on l'a donné d'abord : deux au plus dans des lits superposés, et un couple dans un grand lit. */
export function quiDortLa(etat: EtatJeu, meubleId: string): readonly { id: string; nom: string; donne: boolean }[] {
  const siens = (etat.simulation?.personnes ?? []).filter((p) => p.statut !== 'libre' && (p.litReserve === meubleId || p.lit === meubleId));
  return siens.map((p) => ({ id: p.id, nom: p.nom, donne: p.litReserve === meubleId })).sort((a, b) => Number(b.donne) - Number(a.donne));
}
/** À qui est ce lit : celui à qui on l'a donné, sinon celui qui y dort chaque soir. Null : au premier venu. */
export function aQuiEstLeLit(etat: EtatJeu, meubleId: string): { id: string; nom: string; donne: boolean } | null {
  const siens = etat.simulation?.personnes.filter((p) => p.statut !== 'libre') ?? [];
  const p = siens.find((q) => q.litReserve === meubleId) ?? siens.find((q) => q.lit === meubleId);
  return p ? { id: p.id, nom: p.nom, donne: p.litReserve === meubleId } : null;
}
/** Le lit de cette personne : celui qu'on lui a donné, sinon celui où elle dort. Null : elle n'en a pas (une hutte n'en est pas un). */
export function sonLit(etat: EtatJeu, personneId: string): { meubleId: string; fini: boolean } | null {
  const p = etat.simulation?.personnes.find((q) => q.id === personneId);
  const id = [p?.litReserve, p?.lit].find((x) => x !== undefined && estUnLit(meubleDe(etat, x)));
  return id === undefined ? null : { meubleId: id, fini: estFait(etat, id) };
}
/** Ce lit peut-il être donné ? Pas celui d'une maison laissée à une famille. */
export const litADonner = (etat: EtatJeu, meubleId: string): boolean => {
  const f = meubleDe(etat, meubleId);
  return !!etat.simulation && !etat.simulation.seulement && estUnLit(f) && !(f!.maisonId !== null && maisonsPrises(etat).has(f!.maisonId)) && logementDe(etat, f!) !== null;
};
/** « À qui ? » : ce lit, fini ou en chantier, est à cette personne ; null, au premier venu. Elle n'en a qu'un : celui d'avant redevient libre. L'avis dit qui n'a plus de lit. */
export const donnerLeLit = (etat: EtatJeu, meubleId: string, personneId: string | null): ResultatTache =>
  commander(etat, (m) => {
    if (!litADonner(m.etat, meubleId)) return { raison: 'Ce lit ne peut pas se donner.' };
    const p = personneId === null ? undefined : m.sim.personnes.find((q) => q.id === personneId);
    if (personneId !== null && (!p || p.statut === 'libre')) return { raison: 'Cette personne ne vit pas chez toi.' };
    const fini = estFait(m.etat, meubleId);
    const perdants: string[] = [];
    // Dans des lits superposés, l'autre garde le sien ; s'ils étaient déjà deux, c'est celui à qui il n'était pas donné qui s'en va.
    const restent = new Set(p ? quiDortLa(m.etat, meubleId).filter((q) => q.id !== p.id).slice(0, placesDuLit(meubleDe(m.etat, meubleId)!.type) - 1).map((q) => q.id) : []);
    for (const q of [...m.sim.personnes]) {
      if (q.id === p?.id || restent.has(q.id) || (q.lit !== meubleId && q.litReserve !== meubleId)) continue;
      // Un couple partage un grand lit.
      if (p && p.parente?.conjoint === q.id && litPourDeux(m.etat, meubleId)) continue;
      const { lit, litReserve, ...reste } = q;
      const garde = { ...(lit !== undefined && lit !== meubleId && { lit }), ...(litReserve !== undefined && litReserve !== meubleId && { litReserve }) };
      remplacer(m.sim.personnes, { ...reste, ...garde });
      if (p && !Object.values(garde).some((x) => estUnLit(meubleDe(m.etat, x)))) perdants.push(q.id === ID_JOUEUR ? 'Tu n’as plus de lit.' : `${q.nom} n’a plus de lit.`);
    }
    if (!p) return { avis: 'Ce lit est au premier venu.' };
    remplacer(m.sim.personnes, { ...p, litReserve: meubleId, ...(fini && { lit: meubleId }) });
    const suite = fini ? '' : p.id === ID_JOUEUR ? ' Tu y dormiras quand il sera fini.' : ` ${estFemme(p) ? 'Elle' : 'Il'} y dormira quand il sera fini.`;
    return { avis: [`Ce lit est à ${p.id === ID_JOUEUR ? 'toi' : p.nom}.${suite}`, ...perdants].join(' ') };
  });
