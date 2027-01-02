import { readFileSync, writeFileSync } from 'node:fs';
import { expect, it } from 'vitest';
import type { EtatJeu } from '../../src/jeu/contrat';
import { peupler } from '../../src/jeu/interface/morceaux';
import * as M from '../../src/modele';
import * as S from '../../src/simulation';
import { brancher } from './joueur';

/**
 * SONDE, à ne pas réunir. Rejoue une vraie partie avec des listes, et écrit ce que fait un employé quand sa liste ne l'explique pas.
 * Trois scènes, à lancer en même temps :
 * for s in 0 1 2; do PARTIE=/chemin/partie.json SORTIE=/chemin/sortie SCENE=$s npx vitest run tests/simulation/sonde-ramasser.test.ts & done; wait
 * Écrit /chemin/sortie-0.txt, -1.txt et -2.txt.
 */
brancher();
const { PARTIE, SORTIE = 'sonde-ramasser', SCENE = '0' } = process.env;
const [ROBIN, ANCEL] = ['journalier-224', 'journalier-264'];
const JOURS = 10;
const ouvrir = (): EtatJeu => {
  const brut = readFileSync(PARTIE!, 'utf8');
  const j = JSON.parse(brut) as { partie?: unknown };
  const r = M.deserialiser(typeof j.partie === 'string' ? j.partie : j.partie ? JSON.stringify(j.partie) : brut);
  if (!r.ok) throw new Error('illisible');
  return peupler(r.etat);
};
const de = (e: EtatJeu, id: string) => e.simulation!.personnes.find((p) => p.id === id)!;
const confier = (e: EtatJeu, id: string, consignes: S.Consigne[]): EtatJeu => ({ ...e, simulation: { ...e.simulation!, personnes: e.simulation!.personnes.map((p) => { if (p.id !== id) return p; const { consignesEnAttente: _a, ...q } = p; return { ...q, consignes }; }) } });
const carre = (c: { x: number; y: number }, l: number): S.ZoneDeTravail => S.zonePeinte(Array.from({ length: l * l }, (_, i) => ({ x: Math.floor(c.x - l / 2) + (i % l), y: Math.floor(c.y - l / 2) + Math.floor(i / l) })))!;
const quand = (e: EtatJeu): string => `j${Math.floor(e.horloge.jour ?? 0)} ${e.horloge.heure.toFixed(2)}h`;
const arbres = (e: EtatJeu, z: S.ZoneDeTravail): number => M.blocsVisibles(e, { x0: z.x - z.rayon, y0: z.y - z.rayon, x1: z.x + z.rayon, y1: z.y + z.rayon }).flatMap(({ bx, by }) => M.sauvagesDuBloc(e, bx, by)).filter((s) => s.sorte === 'arbre' && S.dansLaZone(z, s) && M.estAMoi(e, s.x, s.y)).length;
const n = (x: number): string => String(Math.round(x * 100) / 100);

function suivre(nom: string, e: EtatJeu, z: S.ZoneDeTravail): string[] {
  const l = [`## ${nom} : ${arbres(e, z)} arbres à lui dans la zone`];
  const genres: Record<string, number> = {};
  const glanes = new Map<string, string>();
  let avant = '';
  for (let i = 0; i < JOURS * 96; i++) {
    e = S.avancer(e, 0.25);
    const p = de(e, ROBIN);
    if (!p) { l.push(`${quand(e)} ROBIN PARTI`); break; }
    const a = p.activite;
    const t = e.simulation!.taches.find((x) => a.cle === `t:${x.id}`);
    genres[a.genre + (t ? `/${t.genre}` : '')] = (genres[a.genre + (t ? `/${t.genre}` : '')] ?? 0) + 0.25;
    if (t?.genre === 'glaner') glanes.set(t.id, `${Object.keys(t.produit)[0]} ${S.dansLaZone(z, t) ? 'dedans' : 'DEHORS'}`);
    const past = S.sesTravaux(e, ROBIN);
    // Rien en vert : ce qu'il fait, et ce que sa liste en dit. Une ligne par changement.
    const ligne = past.some((x) => x.couleur === 'vert') ? '' : `${past.map((x) => `${x.couleur}:${x.phrase}`).join(' | ')} <= ${a.genre}/${a.etape} ${a.cle ?? '-'} ordre:${a.ordre ?? '-'} [${S.gens(e).find((g) => g.id === ROBIN)?.phrase}]`;
    if (ligne !== avant && ligne) l.push(`${quand(e)} ${ligne} ; arbres ${arbres(e, z)} bois ${n(S.inventaire(e).bois ?? 0)}`);
    avant = ligne;
    for (const al of S.alertes(e)) if (/pain/.test(al.phrase) && !l.some((x) => x.includes(al.phrase))) {
      l.push(`${quand(e)} ALERTE ${al.id} « ${al.phrase} »`);
      for (const s of e.simulation!.stocks) if ((s.contenu as Record<string, number>).pain) l.push(`   ${s.genre} ${s.id} en ${n(s.x)},${n(s.y)} : ${JSON.stringify(Object.fromEntries(Object.entries(s.contenu).map(([r, q]) => [r, n(q as number)])))}`);
    }
  }
  l.push(`TOTAL heures : ${JSON.stringify(genres)}`, `RAMASSÉ : ${[...glanes.values()].join(', ') || 'rien'}`);
  const lu = M.deserialiser(M.serialiser(e));
  l.push(`SAUVEGARDE ${lu.ok ? 'relue' : 'ILLISIBLE'} ; gens ${e.simulation!.personnes.length} ; pièces ${S.pieces(e)}`);
  return l;
}

it.skipIf(!PARTIE)('la sonde', { timeout: 900_000 }, () => {
  const e = ouvrir();
  const l: string[] = ['## OUVERTURE'];
  let o = e;
  if (SCENE === '0') for (let i = 0; i <= 30; i++) { l.push(`${quand(o)} ${[ROBIN, ANCEL].map((id) => S.gens(o).find((g) => g.id === id)?.phrase).join(' | ')}`); o = S.avancer(o, 1 / 60); }
  const [nom, cote, travaux] = ([['abattre + ranger, 40 m', 40, ['abattre', 'ranger']], ['abattre + ranger, 70 m', 70, ['abattre', 'ranger']], ['ramasser, 40 m', 40, ['glaner']]] as const)[Number(SCENE)]!;
  const z = carre(de(e, ROBIN), cote);
  l.push(...suivre(nom, confier(confier(e, ROBIN, [{ travaux: [...travaux], zone: z }]), ANCEL, [{ travaux: ['scier'] }]), z));
  writeFileSync(`${SORTIE}-${SCENE}.txt`, `${l.join('\n')}\n`);
  expect(l.length).toBeGreaterThan(3);
});
