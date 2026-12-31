import { beforeAll, describe, expect, it } from 'vitest';
import { climatPour, generateur } from '../../src/carte';
import type { EtatJeu } from '../../src/jeu/contrat';
import { peupler } from '../../src/jeu/interface/morceaux';
import { aSesDebuts, debuts } from '../../src/jeu/interface/recolte';
import { brancherCarte, nouvellePartieCarte, poserExterieur } from '../../src/modele';
import * as S from '../../src/simulation';
import { telephone } from './outils';

/** Pendant les « Débuts », un simple toucher envoie le personnage même s'il bâtit ou bêche. (décision du créateur) */
beforeAll(() => brancherCarte(generateur, climatPour));
const J = S.ID_JOUEUR;
const moi = (e: EtatJeu) => e.simulation!.personnes.find((p) => p.id === J)!;
/** Une hutte à bâtir et un champ à bêcher, comme le panneau le propose. */
function trace(graine: number): EtatJeu {
  let e = peupler(nouvellePartieCarte({ taille: 'petite', graine }));
  const p = moi(e);
  let [hutte, champ] = [false, false];
  for (let k = 0; k < 40 && !hutte; k++) { const r = poserExterieur(e, { type: 'hutte_branches', point: { x: p.x - 4 - (k % 8), y: p.y - 4 + Math.floor(k / 8) * 2 } }); if (r.ok) { e = r.etat; hutte = true; } }
  for (let k = 0; k < 30 && !champ; k++) { const r = S.creerChamp(e, Array.from({ length: 30 }, (_, i) => ({ x: Math.floor(p.x) + 3 + k + (i % 6), y: Math.floor(p.y) + 4 + Math.floor(i / 6) })), 'legumes'); if (r.ok) { e = r.etat; champ = true; } }
  expect([hutte, champ]).toEqual([true, true]);
  return e;
}
const agir = (e: EtatJeu) => { const t = telephone(e); t.s.changerOutil('agir'); return t; };
/** La même partie, ses débuts derrière elle. */
const passes = (e: EtatJeu): EtatJeu => ({ ...e, simulation: { ...e.simulation!, grace: 0 } });
const auTravail = (e0: EtatJeu): EtatJeu => { let e = e0; for (let i = 0; i < 200 && !/^[cap]:/.test(moi(e).activite.cle ?? ''); i++) e = S.avancer(e, 1 / 12); expect(moi(e).activite.cle).toMatch(/^[cap]:/); return e; };

describe('toucher le sol pendant les « Débuts »', { timeout: 120_000 }, () => {
  it('une hutte et un champ tracés : dix minutes, un toucher toutes les dix secondes, aucun refus', () => {
    let ouvrage = 0;
    for (const graine of [1, 2, 3, 4, 5, 6]) {
      let e = trace(graine);
      for (let i = 0; i < 60; i++) {
        e = S.avancer(e, 0.5);
        if (/^[caps]:/.test(moi(e).activite.cle ?? '')) ouvrage++;
        expect(aSesDebuts(e)).toBe(true);
        expect(agir(e).s.promeneur.occupe, `graine ${graine}, ${i}`).toBe(false);
      }
    }
    // L'essai a bien touché en plein ouvrage.
    expect(ouvrage).toBeGreaterThan(100);
  });
  it('il y va, puis reprend son ouvrage tout seul', () => {
    const e = auTravail(trace(1));
    const { cle } = moi(e).activite;
    const t = agir(e);
    t.s.promeneur.toucher({ x: moi(e).x + 3, y: moi(e).y + 1 });
    let f = t.s.partie.etat;
    expect(moi(f).activite.genre).toBe('se_deplacer');
    for (let i = 0; i < 90 && moi(f).activite.genre !== 'travailler'; i++) f = S.avancer(f, 1 / 60);
    expect(moi(f).activite.cle).toBe(cle);
  });
  it('un ordre direct, lui, reste protégé', () => {
    const e = trace(1);
    const r = S.ordonner(e, J, { genre: 'champ', parcelleId: e.simulation!.parcelles[0]!.id });
    if (!r.ok) throw new Error(r.raison);
    const t = agir(r.etat);
    expect(t.s.promeneur.toucher({ x: moi(e).x + 3, y: moi(e).y })).toBeNull();
    expect(t.s.message?.texte).toMatch(/^Il fait ce que tu lui as demandé/);
    expect(moi(t.s.partie.etat).activite.genre).not.toBe('se_deplacer');
  });
  it('les débuts finis, ou une ancienne partie : ce qu’il a demandé est protégé aussitôt', () => {
    const e = auTravail(trace(1));
    expect(debuts(passes(e))).toBeNull();
    expect([agir(e).s.promeneur.occupe, agir(passes(e)).s.promeneur.occupe]).toEqual([false, true]);
  });
  it('au moment où ils finissent, une bulle dit le nouveau geste, une seule fois ; jamais dans une ancienne partie', () => {
    const e = trace(1);
    const vus = (t: ReturnType<typeof agir>, n: number): number => { let k = 0; let avant: unknown = null; for (let i = 0; i < n; i++) { t.s.avancer(0.5); const m = t.s.message; if (m && m !== avant && /^Désormais/.test(m.texte)) k++; avant = m; } return k; };
    let lus = 0;
    const conseil = (): string | null => (lus++ ? null : 'Désormais, un toucher ne dérange plus ce que tu lui as demandé.');
    const t = agir(e);
    t.s.promeneur.conseilFin = conseil;
    expect(vus(t, 10)).toBe(0);
    t.s.partie.vivre(passes(e));
    expect(vus(t, 60)).toBe(1);
    t.s.partie.vivre(e);
    vus(t, 6);
    t.s.partie.vivre(passes(e));
    expect(vus(t, 60)).toBe(0);
    lus = 0;
    const ancienne = agir(passes(e));
    ancienne.s.promeneur.conseilFin = conseil;
    expect(vus(ancienne, 60)).toBe(0);
  });
});
