import { describe, expect, it } from 'vitest';
import type { EtatJeu } from '../../src/jeu/contrat';
import { type Logis, aNiveau, monter } from '../../src/jeu/banc/etages';
import { domaine, quandIlsAttendent } from '../../src/jeu/banc/domaine';
import { avecSim, batiTout } from '../../src/jeu/banc/ferme';
import { rectangle } from '../../src/jeu/banc/sous-sols';
import * as M from '../../src/modele';
import { RAISONS_TERRAIN } from '../../src/modele/sous-sol-terrain';
import * as S from '../../src/simulation';
import { brancher, ok } from './joueur';

brancher();
type P = { x: number; y: number };
const d = domaine();
const carre = (x: number, y: number, l: number, h: number): P[] => Array.from({ length: l * h }, (_, i) => ({ x: x + (i % l), y: y + Math.floor(i / l) }));
const attente = ((e: EtatJeu) => avecSim(e, { stocks: e.simulation!.stocks.filter((s) => s.genre !== 'sol') }))(quandIlsAttendent(ok(S.activerDemeures(d.e)).etat));
/** Autour de la maison vide, et trois mètres de plus au sud. */
const serre = carre(d.o.x + 25, d.o.y + 1, 9, 8);
const vide = attente.maisons.find((h) => h.x > d.o.x + 24 && h.x < d.o.x + 34 && h.y < d.o.y + 9)!;
const b = { x: vide.x, y: vide.y };
/** Un sous-sol sous elle ; `loin` : il dépasse de la terre peinte. */
const creuse = (loin: boolean): EtatJeu => {
  let L: Logis = { e: attente, id: vide.id, o: b };
  L = monter(L, { point: { x: b.x + 2, y: b.y + 2 }, mene: 'soussol' });
  return batiTout(aNiveau(L.e, -1, (v) => M.peindreSol(v, rectangle(b, 0, 0, 4, loin ? 12 : 4), 'bois')));
};
const accueil = (e: EtatJeu, sorte: 'louer' | 'vendre', cases = serre): S.Accueil => { const x = ok(S.peindreTerre(e, { sorte, cases })).etat; return S.accueilDe(x, S.lesZones(x)!.find((z) => z.sorte === sorte)!); };

describe('une maison à sous-sol, et les familles', () => {
  it('vendue, elle part avec son sous-sol ; s’il dépasse sous ma terre, il faut vendre aussi cette terre', () => {
    expect(accueil(creuse(false), 'vendre')).toEqual({ maisonId: vide.id });
    expect(accueil(creuse(true), 'vendre')).toEqual({ raison: RAISONS_TERRAIN.vendre });
    expect(accueil(creuse(true), 'vendre', carre(d.o.x + 25, d.o.y + 1, 9, 14))).toEqual({ maisonId: vide.id });
  });
  it('vendue sans terre : seulement si son sous-sol ne dépasse pas', () => {
    const f = attente.simulation!.familles!.familles[0]!.id;
    const r = S.logerFamille(creuse(true), f, vide.id, true);
    expect(r.ok || r.raison).toBe(RAISONS_TERRAIN.vendreSeule);
    const s = S.logerFamille(creuse(false), f, vide.id, true);
    expect(s.ok || s.raison).not.toBe(RAISONS_TERRAIN.vendreSeule);
    const t = S.logerFamille(creuse(true), f, vide.id, false);
    expect(t.ok || t.raison).not.toBe(RAISONS_TERRAIN.vendreSeule);
  });
  it('louée, rien à refuser ; mais mes affaires d’en bas se rangent d’abord, comme celles du bas, même là où il dépasse', () => {
    const e = creuse(true);
    expect(accueil(e, 'louer')).toEqual({ maisonId: vide.id });
    const tas = avecSim(e, { stocks: [...e.simulation!.stocks, { id: 'sol-essai', genre: 'sol', x: b.x + 1.5, y: b.y + 10.5, etage: 9, contenu: { pain: 3 } } as never] });
    expect(accueil(tas, 'louer')).toEqual({ raison: 'Tes affaires y sont encore : fais-les ranger ailleurs d’abord.' });
    const avec = batiTout(aNiveau(e, -1, (v) => M.poserMeuble(v, { type: 'tonneau', point: { x: b.x + 2, y: b.y + 10 }, angle: 0 })));
    const tonneau = avec.meubles.find((m) => m.type === 'tonneau' && m.auNiveau === -1)!.id;
    const vin = avecSim(avec, { stocks: avec.simulation!.stocks.map((s) => (s.objetId === tonneau ? { ...s, contenu: { vin: 3 } } : s)) });
    expect(accueil(avec, 'louer')).toEqual({ maisonId: vide.id });
    expect(accueil(vin, 'louer')).toEqual({ raison: 'Tes affaires y sont encore : fais-les ranger ailleurs d’abord.' });
  });
  it('une terre sous laquelle passe le sous-sol d’une autre maison ne se donne pas', () => {
    expect(accueil(creuse(true), 'louer', carre(d.o.x + 25, d.o.y + 9, 9, 8))).toEqual(expect.objectContaining({ raison: RAISONS_TERRAIN.donner }));
  });
});
