import { createHash } from 'node:crypto';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { beforeAll, describe, expect, it, vi } from 'vitest';
import { climatPour, generateur } from '../../src/carte';
import type { EtatJeu } from '../../src/jeu/contrat';
import { peupler } from '../../src/jeu/interface/morceaux';
import { brancherCarte, deserialiser, nouvellePartieCarte, serialiser } from '../../src/modele';
import * as S from '../../src/simulation';

// La météo et le rôle des meubles ne sont jamais allumés ici : ils changent ces parties, et c'est voulu. Ils ont leurs propres essais (`meteo.test.ts`, `roles.test.ts`).
// Sans eux, ces empreintes, faites avant, n'ont pas bougé : c'est la preuve qu'un pays où ils sont éteints se joue comme avant.
vi.mock('../../src/jeu/interface/ajouts', async (vrai) => ({ ...(await vrai<object>()), METEO_BRANCHEE: false, ROLES_BRANCHES: false }));

/**
 * Une partie où personne ne chasse est STRICTEMENT celle d'avant la chasse. Les empreintes de `chasse-identite.json`, une par jour, ont été calculées avec le code du commit
 * ef4982a (familles et retouches comprises), qui n'a pas une ligne de la chasse. Refaites depuis,
 * chaque fois pour une demande du créateur et une fois prouvé que rien d'autre ne change : le personnage range de lui-même ; la récolte se pose à côté du champ ; un outil ne se coupe plus en deux tas ; la santé ne tombe plus à zéro, à bout on garde le lit (première différence : la minute où elle touche `A_BOUT.plancher`) ; les gens du joueur prennent le travail avant son personnage, et un petit champ n’occupe qu’une personne ; une bête menée attend toujours hors de la cour, à l’entrée, et passe par les chemins (seules les parties où une bête est menée ou se range, seize sur trente-six, dès ce jour-là) ; tous prennent le chemin s’il existe et contournent les champs (vingt-neuf sur trente-six en tout) ; le choix d’un repas compte la marche jusqu’au feu (cette seule ligne remise comme avant, toutes les empreintes d’avant reviennent). Elles se refont seulement si une autre correction voulue change ces parties : `EMPREINTES=1 npx vitest run <ce fichier>`.
 *
 * REFAITES le 1er janvier pour « employés, zones et propriété » (chapitre 6, décisions du créateur). La preuve, contre la version 03a84616 : zones éteintes, et quatre champs qui ne
 * font qu'informer ôtés (`terres`, `eveil` : son temps libre ; `outils[].ou` : où l'outil est rangé ; `marques[].arbre` : quel arbre la souche portait ; et `fabrication`, réglage remplacé),
 * TOUTES les parties sans employé sont restées les mêmes, à l'octet, sur toute leur durée. Là où il y a un employé, la première différence est toujours une règle demandée : il ne coupe plus de
 * bois et ne fabrique plus sans que ce soit dans sa liste, et il a son propre outil, qu'il se taille au besoin ; avec une liste, il s'arrête aussi quand il y a assez de planches, et cuisine de lui-même.
 * Preuve refaite à part par un vérificateur, heure par heure, sur neuf parties sans employé et huit avec.
 */
const FICHIER = new URL('./chasse-identite.json', import.meta.url);
const lire = (nom: string): Record<string, string> => (JSON.parse(readFileSync(new URL(`../interface/${nom}`, import.meta.url), 'utf8')) as { parties: Record<string, string> }).parties;
/** La réserve de meubles, ouverte dans tous les pays depuis que l'on commande au village : vide, c'est la seule chose de plus. Elle s'ôte ici, et les empreintes d'avant tiennent. */
const sansReserve = (t: string): string => t.replace(/,"ranges":\[\]|"ranges":\[\],/, '');
const empreinte = (e: EtatJeu): string => createHash('sha256').update(sansReserve(serialiser(e))).digest('hex').slice(0, 20);
const ok = (r: { ok: true; etat: EtatJeu } | { ok: false; raison: string }): EtatJeu => { if (!r.ok) throw new Error(r.raison); return r.etat; };
const relire = (texte: string): EtatJeu => { const e = ok(deserialiser(texte)); return peupler(e.simulation?.montagne?.aRendre ? ok(S.placerJoueur(e)) : e); };


const ANCIENNES = ['parties-v3-038.json', 'parties-v3-042.json', 'parties-v4-043.json', 'parties-v4-049.json'];
const cas: [string, number, () => EtatJeu][] = [
  ...ANCIENNES.flatMap((f) => Object.entries(lire(f)).map(([nom, texte]): [string, number, () => EtatJeu] => [`${f.slice(8, -5)} : ${nom}`, 10, () => relire(texte)])),
  // Une année entière, le marchand, les journaliers et l'hiver compris.
  ...[3, 7, 31].map((graine): [string, number, () => EtatJeu] => [`pays neuf ${graine}, une année`, 48, () => peupler(nouvellePartieCarte({ taille: 'petite', graine }))]),
];
const connues = (existsSync(FICHIER) ? JSON.parse(readFileSync(FICHIER, 'utf8')) : {}) as Record<string, string[]>;
const faire = process.env['EMPREINTES'] === '1';
beforeAll(() => brancherCarte(generateur, climatPour));

describe('sans chasser, jour après jour, c’est la partie d’avant', () => {
  it.each(cas)('%s', { timeout: 600_000 }, (nom, jours, ouvrir) => {
    let e = ouvrir();
    const l = [empreinte(e)];
    for (let j = 0; j < jours; j++) l.push(empreinte((e = S.avancer(e, 24))));
    if (faire) {
      connues[nom] = l;
      writeFileSync(FICHIER, `${JSON.stringify(connues, null, 1)}\n`);
    }
    expect(l).toEqual(connues[nom]);
    expect(e.simulation!.chasse).toBeUndefined();
  });
});
