import { createHash } from 'node:crypto';
import { readFileSync, writeFileSync } from 'node:fs';
import { beforeAll, describe, expect, it } from 'vitest';
import { climatPour, generateur } from '../../src/carte';
import type { EtatJeu } from '../../src/jeu/contrat';
import { type PaysAteliers, paysDAteliers, unConservoir } from '../../src/jeu/banc/ateliers';
import { batiTout } from '../../src/jeu/banc/ferme';
import * as M from '../../src/modele';
import * as S from '../../src/simulation';

/**
 * Tant qu'on ne se sert pas de la file, les ateliers jouent EXACTEMENT la partie d'avant. Empreintes faites avec le code sans la file, ni celle des ateliers ni celle du fumoir, une par demi-journée : la version en
 * ligne 6dbbfe3, le coucher 1e2f76d, puis l'âne, les chemins, les repas et la navette (9b3b569a et 09cba7b8), avec le même `banc/ateliers.ts` qu'ici ;
 * les sauvegardes du dépôt, elles, sont suivies par `ma-famille-identite.test.ts`. `EMPREINTES=écrire` les refait : seulement depuis un code sans la file.
 *
 * REFAITES le 1er janvier pour « employés, zones et propriété » (chapitre 6, décisions du créateur). La preuve, contre la version 03a84616 : zones éteintes, et quatre champs qui ne
 * font qu'informer ôtés (`terres`, `eveil` : son temps libre ; `outils[].ou` : où l'outil est rangé ; `marques[].arbre` : quel arbre la souche portait ; et `fabrication`, réglage remplacé),
 * TOUTES les parties sans employé sont restées les mêmes, à l'octet, sur toute leur durée. Là où il y a un employé, la première différence est toujours une règle demandée : il ne coupe plus de
 * bois et ne fabrique plus sans que ce soit dans sa liste, et il a son propre outil, qu'il se taille au besoin ; avec une liste, il s'arrête aussi quand il y a assez de planches, et cuisine de lui-même.
 * Preuve refaite à part par un vérificateur, heure par heure, sur neuf parties sans employé et huit avec.
 */
const ICI = new URL('./empreintes-ateliers.json', import.meta.url);
const refaire = process.env['EMPREINTES'] === 'écrire';
const connues: Record<string, string[]> = refaire ? {} : (JSON.parse(readFileSync(ICI, 'utf8')) as Record<string, string[]>);
beforeAll(() => M.brancherCarte(generateur, climatPour));
/** La réserve de meubles, ouverte dans tous les pays depuis que l'on commande au village : vide, c'est la seule chose de plus. Elle s'ôte ici, et les empreintes d'avant tiennent. */
const sansReserve = (t: string): string => t.replace(/,"ranges":\[\]|"ranges":\[\],/, '');
const empreinte = (e: EtatJeu): string => createHash('sha256').update(sansReserve(M.serialiser(e))).digest('hex').slice(0, 16);
const ok = (r: S.ResultatTache): EtatJeu => { if (!r.ok) throw new Error(r.raison); return r.etat; };
const TOUS = ['boulanger', 'tisserand', 'forgeron', 'tanneur', 'fondeur'] as const;
/** Une fournée en cours, d'autres à la suite, comme en laissait l'ancienne fiche. */
const lancees = ({ e, ou }: PaysAteliers): EtatJeu => ([['four_banal', 'pain', 2], ['metier_tisser', 'tissu_laine', 3], ['enclume', 'clous', 1], ['cuve_tanneur', 'cuir', 1], ['four_fondeur', 'cuivre', 1], ['meule_charbon', 'charbon_bois', 1], ['egouttoir', 'fromage', 0]] as const)
  .reduce((x, [t, recette, encore]) => { const r = S.lancerFournee(x, { objetId: ou[t]!.id, recette, encore }); return r.ok ? r.etat : x; }, e);
const garder = (e: EtatJeu, l: readonly (readonly ['tissu' | 'clous' | 'cuir' | 'laine', number])[]): EtatJeu => l.reduce((x, [r, q]) => {
  const lieu = S.lireEntrepots(x).find((v) => S.lireEntrepot(x, v.cle)!.autres.some((y) => y.ressource === r && y.auPlus >= q));
  return lieu ? ok(S.reglerEntrepot(x, lieu.cle, r, q)) : x;
}, e);
/** Quatre arbres désignés, les plus proches ; peu de bois au départ : les feux attendent le sien. */
function bucheron(): PaysAteliers {
  const p = paysDAteliers({ metiers: ['bucheron', 'boulanger', 'fondeur'], matieres: { farine: 40, minerai_fer: 40, charbon_bois: 12, bois: 14 } });
  const [i, j] = [Math.floor(p.o.x / 32), Math.floor(p.o.y / 32)];
  const l = [-2, -1, 0, 1, 2].flatMap((a) => [-2, -1, 0, 1, 2].flatMap((b) => M.sauvagesDuBloc(p.e, i + a, j + b)));
  const loin = (q: { x: number; y: number }): number => Math.hypot(q.x - p.o.x - 12, q.y - p.o.y - 15);
  let [e, n] = [p.e, 0];
  for (const x of [...l].sort((a, b) => loin(a) - loin(b))) { const r = n < 4 ? S.designer(e, { genre: 'abattre', sauvageId: x.id }) : null; if (r?.ok) [e, n] = [r.etat, n + 1]; }
  if (n < 4) throw new Error('pas assez d’arbres');
  return { ...p, e };
}
const cas: [string, () => EtatJeu][] = [
  ['un bûcheron qui abat quatre arbres, des fournées qui brûlent son bois', () => lancees(bucheron())],
  ['cinq artisans, sans un ordre', () => paysDAteliers({ metiers: TOUS }).e],
  ['des fournées lancées, d’autres à la suite', () => lancees(paysDAteliers({ metiers: TOUS }))],
  ['les mêmes, sans aucun artisan', () => lancees(paysDAteliers())],
  ['des quantités à garder, qui se fabriquent', () => garder(paysDAteliers({ metiers: TOUS }).e, [['tissu', 8], ['clous', 6], ['laine', 4]])],
  ['un avis au babillard, des lits libres : ceux qui passent', () => {
    const p = paysDAteliers();
    const poser = (e: EtatJeu, type: string, x: number, y: number): EtatJeu => { const r = M.poserExterieur(e, { type, point: { x: p.o.x + x, y: p.o.y + y }, angle: 0 }); if (!r.ok) throw new Error(r.raison); return r.etat; };
    const e = batiTout(poser(poser(p.e, 'babillard', 14, 18), 'hutte_branches', 20, 17));
    return ok(S.preparerAvis(e, e.exterieurs.find((x) => x.type === 'babillard')!.id, { travail: { travaux: ['abattre'] }, permanent: true }));
  }],
  ['un fumoir et son saunier, sans un ordre', () => unConservoir('fumoir').e],
  ['un fumage en cours sur ordre du joueur, dans une partie d’avant', () => { const x = unConservoir('fumoir', { artisan: false }); return S.avancer(ok(S.ordonner(x.e, S.ID_JOUEUR, { genre: 'conserver', objetId: x.id }, { file: false })), 0.75); }],
  ['un séchoir et son herboriste, sans un ordre', () => unConservoir('sechoir_herbes').e],
  ['un atelier arrêté, une priorité, une annulée', () => {
    const p = paysDAteliers({ metiers: TOUS });
    let e = lancees(p);
    const f = (t: string): string => S.lireFours(e)!.fours.find((x) => x.objetId === p.ou[t]!.id)!.fournee!.id;
    e = ok(S.reglerFournee(e, f('enclume'), { priorite: 3 }));
    e = S.avancer(e, 3);
    e = ok(S.annulerFournee(e, f('metier_tisser')));
    return ok(S.reglerAtelier(e, p.ou['four_banal']!.id, false));
  }],
];
describe('sans file, rien n’a changé', () => {
  it.each(cas)('%s', { timeout: 120_000 }, (nom, faire) => {
    let e = faire();
    const l = [empreinte(e)];
    // Rouverte à mi-chemin, comme le ferait un joueur.
    for (let k = 0; k < 24; k++) { e = S.avancer(e, 12); l.push(empreinte(e)); if (k === 11) { const r = M.deserialiser(M.serialiser(e)); if (!r.ok) throw new Error(r.raison); e = r.etat; } }
    if (nom.startsWith('un bûcheron')) expect(e.simulation!.bilan.recolte.bois ?? 0, 'des arbres sont tombés').toBeGreaterThan(30);
    if (refaire) return void (connues[nom] = l);
    expect(l).toEqual(connues[nom]);
  });
  it.runIf(refaire)('s’écrit', () => writeFileSync(ICI, `${JSON.stringify(connues, null, 1)}\n`));
});
