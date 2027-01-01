import { createHash } from 'node:crypto';
import { readFileSync, writeFileSync } from 'node:fs';
import { beforeAll, describe, expect, it, vi } from 'vitest';
import { climatPour, generateur } from '../../src/carte';
import { peupler } from '../../src/jeu/interface/morceaux';
import { decaler, unVillage } from '../../src/jeu/banc/village';
import type { EtatJeu } from '../../src/jeu/contrat';
import * as M from '../../src/modele';
import * as S from '../../src/simulation';

// La météo et le rôle des meubles ne sont jamais allumés ici : ils changent ces parties, et c'est voulu. Ils ont leurs propres essais (`meteo.test.ts`, `roles.test.ts`).
// Sans eux, ces empreintes, faites avant, n'ont pas bougé : c'est la preuve qu'un pays où ils sont éteints se joue comme avant.
vi.mock('../../src/jeu/interface/ajouts', async (vrai) => ({ ...(await vrai<object>()), METEO_BRANCHEE: false, ROLES_BRANCHES: false }));

/**
 * Qui n'a ni conjoint ni enfant joue EXACTEMENT la partie d'avant « Ma famille ». Les empreintes de ce fichier ont été faites avec le code du commit
 * d60cfb3, juste avant ce lot : une par jour. Refaites depuis, chaque fois pour une demande du créateur et
 * une fois prouvé que rien d'autre ne change : le personnage range de lui-même ; la récolte se pose à côté du champ ; un outil ne se coupe plus en deux tas ; la santé ne tombe plus à zéro, à bout on garde le lit (première différence : la minute où elle touche `A_BOUT.plancher`) ; les gens du joueur prennent le travail avant son personnage, et un petit champ n’occupe qu’une personne ; une bête menée attend toujours hors de la cour, à l’entrée, et passe par les chemins (seules les parties où une bête est menée ou se range, seize sur trente-six, dès ce jour-là) ; tous prennent le chemin s’il existe et contournent les champs (vingt-neuf sur trente-six en tout) ; le choix d’un repas compte la marche jusqu’au feu (cette seule ligne remise comme avant, toutes les empreintes d’avant reviennent). `EMPREINTES=écrire` les refait ; ne le faire que pour une correction voulue d'une autre partie du jeu.
 *
 * REFAITES le 1er janvier pour « employés, zones et propriété » (chapitre 6, décisions du créateur). La preuve, contre la version 03a84616 : zones éteintes, et quatre champs qui ne
 * font qu'informer ôtés (`terres`, `eveil` : son temps libre ; `outils[].ou` : où l'outil est rangé ; `marques[].arbre` : quel arbre la souche portait ; et `fabrication`, réglage remplacé),
 * TOUTES les parties sans employé sont restées les mêmes, à l'octet, sur toute leur durée. Là où il y a un employé, la première différence est toujours une règle demandée : il ne coupe plus de
 * bois et ne fabrique plus sans que ce soit dans sa liste, et il a son propre outil, qu'il se taille au besoin ; avec une liste, il s'arrête aussi quand il y a assez de planches, et cuisine de lui-même.
 * Preuve refaite à part par un vérificateur, heure par heure, sur neuf parties sans employé et huit avec.
 */
const ICI = new URL('./empreintes-seul.json', import.meta.url);
const refaire = process.env['EMPREINTES'] === 'écrire';
const connues: Record<string, string[]> = refaire ? {} : (JSON.parse(readFileSync(ICI, 'utf8')) as Record<string, string[]>);
beforeAll(() => M.brancherCarte(generateur, climatPour));
/** La réserve de meubles, ouverte dans tous les pays depuis que l'on commande au village : vide, c'est la seule chose de plus. Elle s'ôte ici, et les empreintes d'avant tiennent. */
const sansReserve = (t: string): string => t.replace(/,"ranges":\[\]|"ranges":\[\],/, '');
const empreinte = (e: EtatJeu): string => createHash('sha256').update(sansReserve(M.serialiser(e))).digest('hex').slice(0, 16);
const anciennes = (fichier: string): Record<string, string> => (JSON.parse(readFileSync(new URL(`../interface/${fichier}`, import.meta.url), 'utf8')) as { parties: Record<string, string> }).parties;
const ouvrir = (texte: string): EtatJeu => { const r = M.deserialiser(texte); if (!r.ok) throw new Error(r.raison); return peupler(r.etat); };
/** Un village où un ouvrier travaille pour le joueur, tant d'années plus tard. */
function plusTard(ans: number): EtatJeu {
  const e = unVillage(2);
  const s = e.simulation!;
  const moi = s.personnes.find((p) => p.id === S.ID_JOUEUR)!;
  const ouvrier: S.Personne = { ...moi, id: 'journalier-900', nom: 'Aubin', statut: 'solde', vocation: 'menuisier', x: moi.x + 2, metiers: { menuisier: 1, paysan: 0.7 }, contrat: { salaire: 2, payeJusqua: s.pas, depuis: s.pas, abrite: s.pas } };
  return decaler({ ...e, simulation: { ...s, numero: 900, personnes: [...s.personnes, ouvrier] } }, Math.round(ans * 48));
}
const cas: [string, number, () => EtatJeu][] = [
  ['pays neuf, graine 1', 40, () => peupler(M.nouvellePartieCarte({ taille: 'petite', graine: 1 }))],
  ['pays neuf, graine 7', 25, () => peupler(M.nouvellePartieCarte({ taille: 'moyenne', graine: 7 }))],
  ['un village de deux familles, riche', 40, () => { const e = unVillage(2); return { ...e, simulation: { ...e.simulation!, pieces: 9000 } }; }],
  // Le personnage passe trente-cinq ans, puis soixante, sans conjoint ni enfant : son âge s'affiche, et ne pèse sur rien.
  ['seul avec deux familles et un ouvrier, de 34 à 36 ans', 20, () => plusTard(14.8)],
  ['seul avec deux familles et un ouvrier, à soixante ans', 20, () => plusTard(40)],
  ...['parties-v3-042.json', 'parties-v4-043.json', 'parties-v4-049.json'].flatMap((f) => Object.entries(anciennes(f)).map(([nom, texte]): [string, number, () => EtatJeu] => [`${f} : ${nom}`, 12, () => ouvrir(texte)])),
];
describe('seul, rien n’a changé', () => {
  it.each(cas)('%s', { timeout: 300_000 }, (nom, jours, faire) => {
    let e = faire();
    const l = [empreinte(e)];
    for (let j = 0; j < jours; j++) { e = S.avancer(e, 24); l.push(empreinte(e)); }
    if (refaire) return void (connues[nom] = l);
    expect(l).toEqual(connues[nom]);
  });
  it.runIf(refaire)('écrit les empreintes', () => writeFileSync(ICI, `${JSON.stringify(connues, null, 1)}\n`));
});
