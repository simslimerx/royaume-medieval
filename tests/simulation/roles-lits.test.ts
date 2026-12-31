import { describe, expect, it, vi } from 'vitest';
import { MEUBLES } from '../../src/donnees/meubles';
import { CHEFS_D_OEUVRE } from '../../src/donnees/recettes';
import type { EtatJeu } from '../../src/jeu/contrat';
import * as M from '../../src/modele';
import * as S from '../../src/simulation';
import { BAINS, SEL, TAPIS, VEILLEE } from '../../src/simulation/donnees/roles';
import { avecSim, engager, ferme, nourrir } from './ferme';
import { brancher, ok, pret } from './joueur';
import { verifierComptes } from './verifier';

/**
 * ESSAI PERMANENT. Rien ne plante, à aucune heure, quel que soit le lit : une hutte de branches (un objet du dehors, pas un meuble), un lit que l'on a enlevé, un lit rangé, un
 * lit dehors, un lit dans une autre maison, pas de lit du tout. Avec chaque meuble qui a un rôle, et tout le monde DANS la maison où il est posé.
 */
brancher();
S.lecturesSeveres(true);
vi.setConfig({ testTimeout: 180_000 });

const f = ferme({ graine: 1 });
const milieu = { x: f.o.x + f.l + 9.5, y: f.o.y + 3.5 };
const base = (() => {
  let e = nourrir(f, f.e);
  const pose = (type: string, x: number, y: number): string => { e = ok(M.poserMeuble(e, { type, point: { x, y }, angle: 0 })).etat; return e.meubles.at(-1)!.id; };
  e = ok(M.poserExterieur(e, { type: 'hutte_branches', point: { x: milieu.x, y: milieu.y + 8 } })).etat;
  const hutte = e.exterieurs.at(-1)!.id;
  const dehors = pose('paillasse', milieu.x + 3, milieu.y + 8);
  e = pret(e);
  const dedans = e.meubles.find((m) => m.maisonId !== null && MEUBLES[m.type]!.categorie === 'lit')?.id;
  if (!dedans) throw new Error('la ferme n’a plus de lit');
  // Un lit rangé sous un toit : il n'est plus posé, et quelqu'un s'en souvient encore.
  const range = { id: 'lit-range', type: 'paillasse', modele: 0, graine: 1, finition: 'brut', qualite: 1, maisonId: e.maisons[0]!.id, depuis: 0 };
  e = ok(S.activerRoles(e)).etat;
  e = avecSim(e, { ranges: [range] as unknown as NonNullable<NonNullable<EtatJeu['simulation']>['ranges']> });
  const LITS: Readonly<Record<string, string | undefined>> = { hutte, dehors, dedans, 'lit-range': 'lit-range', 'lit-enleve': 'meuble-99999', aucun: undefined };
  for (const id of Object.keys(LITS).slice(1)) e = engager(e, 'paysan', milieu, id);
  const lits = (x: EtatJeu): EtatJeu => avecSim(x, { personnes: x.simulation!.personnes.map((p) => { const cle = p.id === S.ID_JOUEUR ? 'hutte' : p.id; if (!Object.hasOwn(LITS, cle)) return p; const { lit: _lit, ...q } = p; return LITS[cle] === undefined ? q : { ...q, lit: LITS[cle] }; }) });
  // Habillés, parés, un manteau sur le dos ; et ce que portait quelqu'un qui n'est plus là.
  const gens = ['joueur-parti', ...e.simulation!.personnes.map((p) => p.id)];
  const chacun = <T>(x: T): Record<string, T> => Object.fromEntries(gens.map((id) => [id, x]));
  e = avecSim(e, { roles: { ...e.simulation!.roles!, tenue: { depuis: 0 }, habits: chacun('habits_chauds' as const), fourres: chacun('manteaux' as const), parures: chacun({ tete: 'capuchons', doigt: 'bijoux' } as const) } });
  const portes = gens.length;
  e = avecSim(e, { bilan: { ...e.simulation!.bilan, ...Object.fromEntries((['depart', 'utilise'] as const).map((k) => [k, { ...e.simulation!.bilan[k], ...Object.fromEntries(['habits_chauds', 'manteaux', 'capuchons', 'bijoux'].map((r) => [r, portes])) }])) } });
  return { e, lits, maisonId: e.meubles.find((m) => m.id === dedans)!.maisonId! };
})();
/** Tout le monde dans la maison, chacun avec son lit à lui, juste avant l'heure qui vient. */
const rentres = (e: EtatJeu): EtatJeu => base.lits(avecSim(e, { personnes: e.simulation!.personnes.map((p) => (p.statut === 'libre' ? p : { ...p, x: milieu.x, y: milieu.y, chemin: [], activite: { genre: 'oisif' as const, etape: 'faire' as const } })) }));
/** Une heure de plus : chacun est dans la maison au début, et encore quand l'heure change, là où la veillée se compte. */
function uneHeure(e: EtatJeu, avant = rentres): EtatJeu {
  const x = S.avancer(avant(S.avancer(avant(e), 57 / 60)), 3 / 60);
  // Ce que l'écran lit, lui non plus, ne plante pas (`lecturesSeveres`).
  S.alertes(x);
  S.avoirDe(x);
  S.lireFours(x);
  for (const p of x.simulation!.personnes) { S.lirePlaces(x, p.id); S.lireHabits(x, p.id); }
  return x;
}
/** Ce meuble, fini, dans la maison : posé d'office, sans regarder s'il y tient. */
function garnir(e: EtatJeu, types: readonly string[]): EtatJeu {
  const h = e.maisons.find((x) => x.id === base.maisonId)!;
  const [x, y] = [milieu.x + 1 - h.x, milieu.y + 1 - h.y];
  const l = types.map((type, i) => ({ id: `role-${i}`, type, modele: 0, graine: 1, maisonId: h.id, x, y, angle: 0, ...(type === 'tapis' && { l: 2, h: 2 }) }));
  return avecSim({ ...e, meubles: [...e.meubles, ...l] }, { faits: [...(e.simulation!.faits ?? []), ...l.map((m) => ({ id: m.id, type: m.type, genre: 'meuble' as const, x: milieu.x + 1, y: milieu.y + 1, qualite: 1 }))] as unknown as NonNullable<NonNullable<EtatJeu['simulation']>['faits']> });
}
const ROLES = [...new Set([
  ...Object.keys(TAPIS), ...Object.keys(VEILLEE.instruments), ...Object.keys(BAINS), ...CHEFS_D_OEUVRE, ...SEL.types, 'bibliotheque', 'pupitre_copiste', 'etabli_orfevre', 'table_couture', 'metier_tisser',
  ...Object.values(MEUBLES).filter((m) => ['lit', 'table', 'siege', 'bureau'].includes(m.categorie)).map((m) => m.id),
])].filter((t) => Object.hasOwn(MEUBLES, t));

describe('rien ne plante, à aucune heure, quel que soit le lit', () => {
  it('chacun a bien le lit que l’on croit', () => {
    const e = rentres(base.e);
    const lit = (id: string): string | undefined => e.simulation!.personnes.find((p) => p.id === id)!.lit;
    expect(e.exterieurs.some((x) => x.id === lit(S.ID_JOUEUR))).toBe(true);
    expect(e.meubles.some((x) => x.id === lit(S.ID_JOUEUR) || x.id === lit('lit-range') || x.id === lit('lit-enleve'))).toBe(false);
    expect(lit('aucun')).toBeUndefined();
    expect(M.pieceSous(e, milieu)?.maison.id).toBe(base.maisonId);
  });
  it.each(ROLES)('%s', (type) => {
    let e = garnir(base.e, [type]);
    for (let h = 0; h < 25; h++) e = uneHeure(e);
    verifierComptes(e);
  });
  it('tapis et harpe : la veillée profite à qui est là, même s’il dort dans une hutte ; puis la maison est démolie, ou le tapis enlevé, le soir même', () => {
    let e = garnir(base.e, ['tapis_apparat', 'harpe']);
    while (Math.floor(e.horloge.heure) !== 18) e = uneHeure(e);
    const moral = (x: EtatJeu): number => x.simulation!.personnes[0]!.moral;
    const bas = (x: EtatJeu): EtatJeu => avecSim(rentres(x), { personnes: rentres(x).simulation!.personnes.map((p) => ({ ...p, moral: 0.5 })) });
    const sans = uneHeure({ ...e, meubles: e.meubles.filter((m) => !m.id.startsWith('role-')) }, bas);
    const avec = uneHeure(e, bas);
    expect(moral(avec)).toBeGreaterThan(moral(sans) + 0.05);
    const rasee = { ...e, maisons: e.maisons.filter((h) => h.id !== base.maisonId), meubles: e.meubles.filter((m) => m.maisonId !== base.maisonId) };
    for (let x = rentres(rasee), h = 0; h < 25; h++) x = uneHeure(x);
  });
});
