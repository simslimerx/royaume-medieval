import { beforeAll, describe, expect, it } from 'vitest';
import { climatPour, generateur } from '../../src/carte';
import type { EtatJeu } from '../../src/jeu/contrat';
import * as F from '../../src/jeu/banc/ferme';
import * as V from '../../src/jeu/banc/village';
import { type VueRoyaume, lireRoyaume } from '../../src/jeu/interface/royaume/donnees';
import { type LigneDuJour, aFaireDuJour, onTAttend } from '../../src/jeu/interface/royaume/jour';
import * as M from '../../src/modele';
import { masqueRectangle } from '../../src/modele/masque';
import * as S from '../../src/simulation';

/** « Aujourd'hui » dans une vraie grande ville : 35 familles, 40 bâtiments, 40 ouvriers, et tout ce que la simulation en dit. */
let ville: EtatJeu;
const user = (e: EtatJeu, etat: (i: number) => number): EtatJeu => F.avecSim(e, { usure: { ...e.simulation!.usure!, toits: e.simulation!.usure!.toits.map((t, i) => ({ ...t, etat: etat(i), trous: 0 })) } });
beforeAll(() => {
  M.brancherCarte(generateur, climatPour);
  let e = V.uneVille(V.auDebutDe(V.unVillage(6), 'ordinaire'), 35);
  const { cote, depart } = M.carteDe(e)!;
  e = { ...e, carte: { ...e.carte!, possede: masqueRectangle(cote, cote, 0, 0, cote, cote) } };
  const pris = e.simulation!.familles!.familles.flatMap((f) => f.terre?.parcelle ?? []);
  for (let y = 5, n = 0; y < cote - 10 && n < 40; y += 8) for (let x = 5; x < cote - 10 && n < 40; x += 8) {
    if (pris.some((p) => x + 7 > p.x && x < p.x + p.l && y + 7 > p.y && y < p.y + p.h)) continue;
    // Un arbre, de l'eau : on essaie un peu plus loin.
    try { e = F.batirPiece(e, { x, y }, { x: x + 5, y: y + 4 }); n++; } catch { /* pas ici */ }
  }
  for (let i = 0; i < 40; i++) e = F.engager(e, 'macon', { x: depart.x + (i % 8), y: depart.y + 8 + Math.floor(i / 8) }, `o-${i}`);
  e = F.donner(F.avecSim(e, { personnes: e.simulation!.personnes.map((p) => (/^o-/.test(p.id) ? { ...p, nom: `Colin ${p.id.slice(2)}` } : p)) }), 'pain', 6000, { x: depart.x + 3, y: depart.y + 3 });
  // Un jour : les toits neufs entrent dans les comptes.
  ville = S.avancer({ ...F.batiTout(e), horloge: { ...e.horloge, vitesse: 1 } }, 25);
}, 120_000);

const dit = (l: LigneDuJour): string => l.titre ?? (typeof l.phrase === 'object' ? l.phrase.court : l.phrase!);
const sorte = (l: LigneDuJour): string => l.alerte.id.split(':').slice(0, l.alerte.id.startsWith('reparer:') ? 2 : 1).join(':');
const lignes = (v: VueRoyaume): [LigneDuJour[], LigneDuJour[]] => [aFaireDuJour(v.manques), onTAttend(v.aSavoir)];

describe('une ville de 35 familles et 40 bâtiments', () => {
  it('ses toits vieillissent : une seule ligne, qui mène au premier', () => {
    expect([ville.simulation!.familles!.familles.length, ville.maisons.length >= 40, ville.simulation!.usure!.toits.length >= 40]).toEqual([35, true, true]);
    const v = lireRoyaume(user(ville, () => 0.4))!;
    const vieux = v.aSavoir.filter((m) => /vieillit/.test(m.phrase));
    expect(vieux.length).toBeGreaterThanOrEqual(40);
    const toits = onTAttend(v.aSavoir).filter((l) => /^reparer:toit/.test(l.alerte.id));
    expect(toits.map(dit)).toEqual([`${vieux.length} toits de chaume vieillissent`]);
    expect(toits[0]).toMatchObject({ bouton: 'Voir', geste: 'alerte', alerte: { ou: vieux[0]!.ou } });
    expect((toits[0]!.sous as { entier: string }).entier).toContain(vieux[1]!.phrase);
  });
  it('troués et vieillis : une ligne chacun, à sa place', () => {
    const v = lireRoyaume(user(ville, (i) => (i % 2 ? 0.4 : 0.1)))!;
    const [presse, attendent] = lignes(v);
    expect(presse.map(dit).filter((t) => /toits/.test(t))).toEqual([expect.stringMatching(/^\d+ toits de chaume sont troués$/)]);
    expect(attendent.map(dit).filter((t) => /toits/.test(t))).toEqual([expect.stringMatching(/^\d+ toits de chaume vieillissent$/)]);
  });
  it('rien ne se répète, et la page reste courte', () => {
    const v = lireRoyaume(user(ville, (i) => (i % 2 ? 0.4 : 0.1)))!;
    expect(v.manques.length + v.aSavoir.length).toBeGreaterThan(80);
    for (const l of lignes(v)) {
      expect(new Set(l.map(dit)).size).toBe(l.length);
      expect(l.length, l.map(dit).join('\n')).toBeLessThanOrEqual(12);
      // Deux lignes d'une même sorte disent deux choses différentes, et chacune en réunit plusieurs.
      for (const x of l) if (l.some((y) => y !== x && sorte(y) === sorte(x))) expect(x.titre, dit(x)).toBeDefined();
    }
  });
});
